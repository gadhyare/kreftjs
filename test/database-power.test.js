'use strict';
// High-power database & query builder features: multi-connection, read/write split, query logging/profiling,
// transaction retries, CTEs, upsert, insertOrIgnore, cursorPaginate, JSON queries, multi-column search,
// unions, query caching, lazyById streaming, EXPLAIN, and Model relation aggregates (withSum/withAvg/withExists).
const test = require('node:test');
const assert = require('node:assert/strict');
const { connect } = require('../bin/db.js');
const { DB, setConnection } = require('../bin/backend/query.js');
const { Model, forgetTables } = require('../bin/backend/model.js');

class Author extends Model {
  static table = 'authors';
  static timestamps = false;
  static fillable = ['name', 'meta'];
  books() { return this.hasMany(Book, 'author_id'); }
}

class Book extends Model {
  static table = 'books';
  static timestamps = false;
  static fillable = ['author_id', 'title', 'body', 'price', 'tags', 'meta'];
}

async function setupDb() {
  const db = await connect('sqlite::memory:');
  await db.exec(`
    CREATE TABLE authors (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, meta TEXT);
    CREATE TABLE books (id INTEGER PRIMARY KEY AUTOINCREMENT, author_id INTEGER NOT NULL, title TEXT NOT NULL, body TEXT, price REAL NOT NULL DEFAULT 0, tags TEXT, meta TEXT);
  `);
  setConnection(db);
  forgetTables();
  return db;
}

test('DB: upsert, insertOrIgnore, cursorPaginate, lazyById, search, whereAny, JSON queries, CTEs, union, remember & explain', async (t) => {
  const db = await setupDb();
  t.after(async () => { DB.clearQueryCache(); DB.disableQueryLog(); DB.flushQueryLog(); DB.clearReadReplicas(); await db.close(); });

  assert.equal(await db.ping(), true);

  // Atomic upsert & insertOrIgnore
  await DB.table('authors').upsert([
    { name: 'Ada', meta: JSON.stringify({ role: 'lead', theme: 'dark' }) },
    { name: 'Linus', meta: JSON.stringify({ role: 'core', theme: 'light' }) },
  ], ['name'], ['meta']);
  await DB.table('authors').upsert([
    { name: 'Ada', meta: JSON.stringify({ role: 'founder', theme: 'dark' }) },
  ], ['name'], ['meta']);
  assert.equal(await DB.table('authors').count(), 2);
  assert.match((await DB.table('authors').where('name', 'Ada').value('meta')), /founder/);

  await DB.table('authors').insertOrIgnore([{ name: 'Ada' }, { name: 'Grace' }]);
  assert.equal(await DB.table('authors').count(), 3);

  const adaId = await DB.table('authors').where('name', 'Ada').value('id');
  const linusId = await DB.table('authors').where('name', 'Linus').value('id');

  await DB.table('books').insert([
    { author_id: adaId, title: 'Kreft Fast Guide', body: 'Reactive fullstack framework', price: 20, tags: JSON.stringify(['js', 'reactive']), meta: JSON.stringify({ level: 'pro', stats: { pages: 200 } }) },
    { author_id: adaId, title: 'SQL Mastery', body: 'Fast queries and indexing', price: 30, tags: JSON.stringify(['sql', 'db', 'perf']), meta: JSON.stringify({ level: 'pro', stats: { pages: 350 } }) },
    { author_id: linusId, title: 'Kernel Notes', body: 'Systems programming', price: 15, tags: JSON.stringify(['c']), meta: JSON.stringify({ level: 'core', stats: { pages: 120 } }) },
  ]);

  // Cross-dialect JSON queries
  const proBooks = await DB.table('books').whereJson('meta->level', 'pro').get();
  assert.equal(proBooks.length, 2);
  const jsBooks = await DB.table('books').whereJsonContains('tags', 'js').get();
  assert.equal(jsBooks.length, 1);
  assert.equal(jsBooks[0].title, 'Kreft Fast Guide');
  const multiTagBooks = await DB.table('books').whereJsonLength('tags', '>=', 2).get();
  assert.equal(multiTagBooks.length, 2);

  // Smart multi-term search & whereAny
  const found = await DB.table('books').search(['title', 'body'], 'fast reactive').get();
  assert.equal(found.length, 1);
  assert.equal(found[0].title, 'Kreft Fast Guide');
  const anyMatch = await DB.table('books').whereAny(['title', 'body'], 'ilike', '%systems%').get();
  assert.equal(anyMatch.length, 1);

  // CTE (WITH)
  const cteRows = await DB.table('expensive_books')
    .withExpression('expensive_books', (q) => q.from('books').where('price', '>=', 20))
    .orderBy('price', 'desc')
    .get();
  assert.deepEqual([...cteRows.map((r) => r.title)], ['SQL Mastery', 'Kreft Fast Guide']);

  // UNION
  const unionRows = await DB.table('books').select('title').where('price', '<', 16)
    .union(DB.table('books').select('title').where('price', '>', 25))
    .get();
  assert.equal(unionRows.length, 2);

  // O(1) Cursor pagination
  const p1 = await DB.table('books').orderBy('id', 'asc').cursorPaginate(2);
  assert.equal(p1.data.length, 2);
  assert.equal(p1.has_more, true);
  assert.ok(p1.next_cursor);
  const p2 = await DB.table('books').orderBy('id', 'asc').cursorPaginate(2, p1.next_cursor);
  assert.equal(p2.data.length, 1);
  assert.equal(p2.has_more, false);
  assert.equal(p2.next_cursor, null);

  // Async generator streaming (lazyById)
  const streamed = [];
  for await (const row of DB.table('books').lazyById(2)) streamed.push(row.id);
  assert.equal(streamed.length, 3);

  // Built-in query cache (remember) + query log + explain
  DB.enableQueryLog();
  DB.flushQueryLog();
  const c1 = await DB.table('books').remember(60, 'all-books').get();
  const c2 = await DB.table('books').remember(60, 'all-books').get();
  assert.equal(c1.length, 3);
  assert.equal(c2.length, 3);
  assert.equal(DB.getQueryLog().length, 1, 'second call served from query cache');

  const plan = await DB.table('books').where('price', '>', 10).explain();
  assert.ok(plan.length >= 1, 'EXPLAIN QUERY PLAN returns rows');

  // Model relation aggregates: withSum, withAvg, withExists
  const authors = await Author.query()
    .withSum('books', 'price')
    .withAvg('books', 'price')
    .withExists('books')
    .orderBy('id', 'asc')
    .get();
  assert.equal(authors[0].name, 'Ada');
  assert.equal(Number(authors[0].books_sum_price), 50);
  assert.equal(Number(authors[0].books_avg_price), 25);
  assert.equal(Boolean(authors[0].books_exists), true);
  assert.equal(Boolean(authors[2].books_exists), false);
});

test('DB: named multi-connections, DB.using(), read/write replica routing, and transaction deadlock retry', async (t) => {
  const primary = await setupDb();
  const analytics = await connect('sqlite::memory:');
  const replica = await connect('sqlite::memory:');
  t.after(async () => {
    DB.clearReadReplicas();
    await DB.disconnect('analytics');
    await replica.close();
    await primary.close();
  });

  await analytics.exec('CREATE TABLE events (id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL)');
  await replica.exec('CREATE TABLE authors (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, meta TEXT)');
  await replica.run('INSERT INTO authors (name) VALUES (?)', ['FromReplica']);

  await DB.addConnection('analytics', analytics);
  await DB.on('analytics').table('events').insert({ kind: 'signup' });
  const evCount = await DB.using('analytics', () => DB.table('events').count());
  assert.equal(evCount, 1);

  // Read/write split routes SELECT to replica, writes & transactions to primary
  DB.configureReadWrite({ write: primary, read: [replica] });
  const readFromReplica = await DB.table('authors').get();
  assert.equal(readFromReplica[0].name, 'FromReplica');

  await DB.transaction(async () => {
    await DB.table('authors').insert({ name: 'OnPrimary' });
    const insideTx = await DB.table('authors').where('name', 'OnPrimary').get();
    assert.equal(insideTx.length, 1, 'reads inside transaction stay on primary write connection');
  });

  // Transaction auto-retry on transient SQLITE_BUSY / deadlock errors
  let attempts = 0;
  const val = await DB.transaction(async () => {
    attempts++;
    if (attempts < 3) throw Object.assign(new Error('SQLITE_BUSY: database is locked'), { code: 'SQLITE_BUSY' });
    return 'recovered';
  }, { retries: 3, delayMs: 5 });
  assert.equal(val, 'recovered');
  assert.equal(attempts, 3);
});

test('Multi-tenant isolation: Tenant.run, auto-stamping, strict fail-closed, withoutTenant, database-per-tenant, middleware & TeamRoles', async (t) => {
  const { Tenant, TeamRoles } = require('../bin/backend/tenant.js');
  const db = await connect('sqlite::memory:');
  await db.exec('CREATE TABLE projects (id INTEGER PRIMARY KEY AUTOINCREMENT, tenant_id INTEGER NOT NULL, name TEXT NOT NULL)');
  setConnection(db);
  forgetTables();

  class Project extends Model {
    static table = 'projects';
    static timestamps = false;
    static tenantScoped = true;
    static fillable = ['name'];
  }

  t.after(async () => {
    Tenant.strict(false);
    Tenant.clearDatabases();
    await db.close();
  });

  // Auto-stamps tenant_id on create and isolates reads & updates
  await Tenant.run(10, async () => {
    await Project.create({ name: 'Acme App' });
    await Project.create({ name: 'Acme Mobile' });
  });
  await Tenant.run(20, async () => {
    await Project.create({ name: 'Beta Portal' });
  });

  const t10 = await Tenant.run(10, () => Project.all());
  const t20 = await Tenant.run(20, () => Project.all());
  assert.deepEqual([...t10.map((p) => p.name)], ['Acme App', 'Acme Mobile']);
  assert.deepEqual([...t20.map((p) => p.name)], ['Beta Portal']);

  // Super-admin bypass sees all tenants
  const all = await Tenant.withoutTenant(() => Project.all());
  assert.equal(all.length, 3);

  // Strict mode fails closed when no tenant context is active
  Tenant.strict(true);
  await assert.rejects(() => Project.all(), (err) => err.status === 403);
  assert.equal((await Project.withoutTenant().get()).length, 3);
  assert.equal((await Project.forTenant(20).get()).length, 1);
  Tenant.strict(false);

  // Tenant.middleware resolves header & enforces authorization
  const mw = Tenant.middleware({
    required: true,
    authorize: async (req, _tenant, id) => Number(id) === 10,
  });
  const fakeReq = (tenantHeader) => ({
    header: (k) => (k === 'x-tenant-id' ? tenantHeader : null),
    param: () => null,
    user: null,
  });
  await assert.rejects(() => mw(fakeReq(null), async () => 'ok'), (err) => err.status === 400);
  await assert.rejects(() => mw(fakeReq('20'), async () => 'ok'), (err) => err.status === 403);
  const res = await mw(fakeReq('10'), async (req) => ({ id: req.tenantId, count: (await Project.all()).length }));
  assert.deepEqual(res, { id: '10', count: 2 });

  // Database-per-tenant isolation
  const tenantADb = await connect('sqlite::memory:');
  await tenantADb.exec('CREATE TABLE items (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT)');
  await tenantADb.run('INSERT INTO items (title) VALUES (?)', ['Isolated Tenant A']);
  await Tenant.registerDatabase('acme', tenantADb);
  const isolated = await Tenant.run('acme', () => DB.table('items').get());
  assert.equal(isolated[0].title, 'Isolated Tenant A');
  await tenantADb.close();

  // TeamRoles wildcard RBAC
  assert.equal(TeamRoles.can('owner', 'billing:delete'), true);
  assert.equal(TeamRoles.can('admin', 'members:invite'), true);
  assert.equal(TeamRoles.can('viewer', 'projects:read'), true);
  assert.equal(TeamRoles.can('viewer', 'projects:delete'), false);
});

test('Controller safety: make:controller generates Request validation & kreft check flags raw req.all()/req.body mass-assignment; make:teams scaffolds teams', (t) => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const { spawnSync } = require('node:child_process');
  const CLI = path.join(__dirname, '..', 'bin', 'kreftjs.js');

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-ctrl-teams-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dir, 'frontend'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'backend', 'routes'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'saas-app', version: '1.0.0' }));
  fs.writeFileSync(path.join(dir, 'frontend', 'index.html'), '<!doctype html><div id="app"></div>');
  fs.writeFileSync(path.join(dir, 'backend', 'routes', 'api.js'), "const { Route } = require('kreftjs/server')\n");

  // make:controller auto-generates Store/Update Request classes and wires validate(req)
  const r1 = spawnSync(process.execPath, [CLI, 'make:controller', 'InvoiceController', '--model', 'Invoice'], { cwd: dir, encoding: 'utf8' });
  assert.equal(r1.status, 0, r1.stdout + r1.stderr);
  assert.ok(fs.existsSync(path.join(dir, 'backend/app/Http/Requests/StoreInvoiceRequest.js')));
  assert.ok(fs.existsSync(path.join(dir, 'backend/app/Http/Requests/UpdateInvoiceRequest.js')));
  const ctrl = fs.readFileSync(path.join(dir, 'backend/app/Http/Controllers/InvoiceController.js'), 'utf8');
  assert.match(ctrl, /StoreInvoiceRequest\.validate\(req\)/);
  assert.match(ctrl, /UpdateInvoiceRequest\.validate\(req\)/);

  // make:teams scaffolds migration, Team model, EnsureTenant middleware, and TeamController
  const r2 = spawnSync(process.execPath, [CLI, 'make:teams'], { cwd: dir, encoding: 'utf8' });
  assert.equal(r2.status, 0, r2.stdout + r2.stderr);
  assert.ok(fs.existsSync(path.join(dir, 'backend/app/Models/Team.js')));
  assert.ok(fs.existsSync(path.join(dir, 'backend/app/Http/Middleware/EnsureTenant.js')));
  assert.ok(fs.existsSync(path.join(dir, 'backend/app/Http/Controllers/TeamController.js')));
  assert.ok(fs.readdirSync(path.join(dir, 'backend/database/migrations')).some((f) => /create_teams_tables\.js$/.test(f)));

  // kreft check flags unsafe unvalidated req.all() / req.body in controllers
  fs.writeFileSync(path.join(dir, 'backend/app/Http/Controllers/UnsafeController.js'), `class UnsafeController {
  async store(req) { return Post.create(req.all()) }
  async update(req) { return post.update(req.body) }
}
module.exports = UnsafeController
`);
  const chk = spawnSync(process.execPath, [CLI, 'check', '--json'], { cwd: dir, encoding: 'utf8' });
  assert.equal(chk.status, 1);
  const sec = JSON.parse(chk.stdout).problems.filter((p) => p.kind === 'security');
  assert.equal(sec.length, 2, JSON.stringify(sec));
  assert.match(sec[0].message, /Unvalidated input/);
});

test('several server copies can open one new SQLite file at the same moment (pm2 cluster mode)', async () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const { spawn } = require('node:child_process');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-sqlite-copies-'));
  const opener = `require(${JSON.stringify(path.join(__dirname, '..', 'bin', 'db.js'))}).connect('sqlite:' + process.argv[1])`
    + '.then((db) => { db.close(); console.log("ok") }, (e) => console.log(e.message))';
  const openFrom = (file) => new Promise((done) => {
    let out = '';
    const child = spawn(process.execPath, ['-e', opener, file]);
    child.stdout.on('data', (chunk) => (out += chunk));
    child.on('close', () => done(out.trim()));
  });
  try {
    // switching a new file to WAL takes a lock: before busy_timeout was set first, some copies stopped at once
    for (let round = 0; round < 5; round++) {
      const file = path.join(dir, `app-${round}.db`);
      const results = await Promise.all(Array.from({ length: 8 }, () => openFrom(file)));
      assert.deepEqual(results.filter((r) => r !== 'ok'), [], `round ${round}`);
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
