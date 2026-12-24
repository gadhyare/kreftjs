// The backend keeps prepared statements, middleware files and an index of the routes, to answer faster.
// These tests check that what is kept never gives an old or a wrong answer.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { connect } = require('../bin/db.js');
const { createBackend, installAlias } = require('../bin/backend/index.js');
const { createRouter, isClass } = require('../bin/backend/http.js');

installAlias();

const quietLog = { error() {}, warn() {}, info() {}, log() {} };

function temporaryFolder(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-speed-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function writeFiles(dir, files) {
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), text);
  }
}

async function ask(backend, url, method = 'GET') {
  const answer = { status: null, headers: {}, body: '' };
  const res = {
    writeHead(status, headers) { answer.status = status; answer.headers = headers; },
    end(body) { answer.body = String(body || ''); },
  };
  answer.found = await backend({ method, url, headers: { host: 'localhost' } }, res, url.split('?')[0]);
  return answer;
}

test('a query sees the new columns after another program changed the table', async (t) => {
  const url = 'sqlite:' + path.join(temporaryFolder(t), 'app.db');
  const app = await connect(url);
  const migration = await connect(url);
  t.after(async () => { await app.close(); await migration.close(); });
  await app.exec("CREATE TABLE posts (id INTEGER, title TEXT); INSERT INTO posts VALUES (1, 'One')");
  const readPost = async () => ({ ...(await app.query('SELECT * FROM posts'))[0] });

  assert.deepStrictEqual(await readPost(), { id: 1, title: 'One' });
  await migration.exec('ALTER TABLE posts ADD COLUMN likes INTEGER DEFAULT 5');
  assert.deepStrictEqual(await readPost(), { id: 1, title: 'One', likes: 5 });
  await migration.exec('ALTER TABLE posts DROP COLUMN title');
  assert.deepStrictEqual(await readPost(), { id: 1, likes: 5 });
});

test('a query kept inside a transaction that was undone is not used for a later change of the table', async (t) => {
  const url = 'sqlite:' + path.join(temporaryFolder(t), 'app.db');
  const app = await connect(url);
  const migration = await connect(url);
  t.after(async () => { await app.close(); await migration.close(); });
  await app.exec("CREATE TABLE posts (id INTEGER, title TEXT); INSERT INTO posts VALUES (1, 'One')");
  await assert.rejects(app.transaction(async () => {
    await app.exec('ALTER TABLE posts ADD COLUMN likes INTEGER');
    await app.query('SELECT * FROM posts');
    throw new Error('undo');
  }), /undo/);
  await migration.exec('ALTER TABLE posts DROP COLUMN title'); // gets the schema version the undone change had
  assert.deepStrictEqual({ ...(await app.query('SELECT * FROM posts'))[0] }, { id: 1 });
});

test('a query reads a temporary table that hides a table of the same name', async (t) => {
  const db = await connect('sqlite::memory:');
  t.after(() => db.close());
  await db.exec("CREATE TABLE posts (id INTEGER); INSERT INTO posts VALUES (1)");
  assert.deepStrictEqual({ ...(await db.query('SELECT * FROM posts'))[0] }, { id: 1 });
  await db.run('CREATE TEMP TABLE posts (name TEXT)');
  await db.run("INSERT INTO temp.posts VALUES ('temporary')");
  assert.deepStrictEqual({ ...(await db.query('SELECT * FROM posts'))[0] }, { name: 'temporary' });
});

test('a read guard also stops a query that ran before the guard was set', async (t) => {
  const db = await connect('sqlite::memory:');
  t.after(() => db.close());
  await db.exec("CREATE TABLE secrets (value TEXT); INSERT INTO secrets VALUES ('hidden')");
  const sql = 'SELECT * FROM secrets';
  assert.strictEqual((await db.query(sql)).length, 1);

  const release = db.guardReads((table) => (table === 'secrets' ? 'deny' : 'ok'));
  if (!release) return t.skip('this Node.js has no SQLite authorizer');
  await assert.rejects(db.query(sql), /prohibited|not authorized/);
  release();
  assert.strictEqual((await db.query(sql)).length, 1);
});

test('more different queries than are kept all give their own answer', async (t) => {
  const db = await connect('sqlite::memory:');
  t.after(() => db.close());
  for (let round = 0; round < 2; round++) {
    for (let i = 0; i < 250; i++) assert.strictEqual((await db.query(`SELECT ${i} AS n`))[0].n, i);
  }
});

test('the first route that fits wins, and a fallback comes last', () => {
  const Route = createRouter();
  Route.fallback('fallback');
  Route.get('/{page}', 'any page');
  Route.get('/posts', 'posts');
  Route.get('/users/new', 'new user');
  Route.get('/users/{user}', 'user');
  Route.get('/', 'home');
  const actionFor = (address, method = 'GET') => (Route.find(method, address).route || {}).action;

  assert.strictEqual(actionFor('/posts'), 'any page', '/{page} was written first');
  assert.strictEqual(actionFor('/users/new'), 'new user');
  assert.strictEqual(actionFor('/USERS/5'), 'user', 'addresses do not care about case');
  assert.strictEqual(actionFor('/'), 'home');
  assert.strictEqual(actionFor('/nothing/here'), 'fallback');
  assert.deepStrictEqual(Route.find('GET', '/users/a%20b').params, { user: 'a b' });
});

test('a route added or removed after a request is noticed, and a wrong method is told apart from no route', () => {
  const Route = createRouter();
  const posts = Route.apiResource('posts', class {});
  assert.ok(Route.find('DELETE', '/posts/1').route);
  posts.except('destroy');
  assert.deepStrictEqual(Route.find('DELETE', '/posts/1'), { route: null, params: null, wrongMethod: true });
  assert.strictEqual(Route.find('GET', '/later').wrongMethod, false);
  Route.get('/later', 'later');
  assert.strictEqual(Route.find('GET', '/later').route.action, 'later');
});

test('while developing, a changed middleware file is used by the next requests', async (t) => {
  const dir = temporaryFolder(t);
  const middleware = (word) => `module.exports = async (req, next) => (await next(req)).header('X-Word', '${word}')`;
  writeFiles(dir, {
    'routes/api.js': "const { Route } = require('kreftjs/server'); Route.get('/hi', () => 'hi').middleware('word')",
    'app/Http/Middleware/Word.js': middleware('first'),
  });
  const backend = createBackend(dir, { db: 'sqlite::memory:', log: quietLog });
  assert.strictEqual((await ask(backend, '/api/hi')).headers['X-Word'], 'first');
  writeFiles(dir, { 'app/Http/Middleware/Word.js': middleware('the second') });
  await new Promise((resolve) => setTimeout(resolve, 350)); // the files are looked at again after 300 ms
  assert.strictEqual((await ask(backend, '/api/hi')).headers['X-Word'], 'the second');
});

test('an answer has its length in bytes, unless the app gave one, and an empty answer has none', async (t) => {
  const dir = temporaryFolder(t);
  writeFiles(dir, {
    'routes/api.js': `
      const { Route, response } = require('kreftjs/server')
      Route.get('/greeting', (req) => ({ text: 'مرحبا', name: req.input('name') }))
      Route.get('/own', () => response('abc', 200, { 'content-length': '3' }))
      Route.get('/empty', () => response.noContent())`,
  });
  const backend = createBackend(dir, { db: 'sqlite::memory:', log: quietLog });
  const greeting = await ask(backend, '/api/greeting?name=Ada');
  assert.deepStrictEqual(JSON.parse(greeting.body), { text: 'مرحبا', name: 'Ada' });
  assert.strictEqual(greeting.headers['Content-Length'], Buffer.byteLength(greeting.body));
  assert.strictEqual((await ask(backend, '/api/own')).headers['Content-Length'], undefined);
  assert.strictEqual((await ask(backend, '/api/empty')).headers['Content-Length'], undefined);
});

test('isClass tells a class from a function', () => {
  assert.deepStrictEqual([class {}, class Named {}, () => {}, function old() {}, null, {}].map(isClass), [true, true, false, false, false, false]);
});
