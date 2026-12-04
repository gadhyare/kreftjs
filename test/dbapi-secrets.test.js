const test = require('node:test');
const assert = require('node:assert');
const { connect } = require('../bin/db.js');
const { createDbApi } = require('../bin/db-api.js');

test('db api: credential columns are hidden (and not filterable), credential tables are not opened', async () => {
  const db = await connect('sqlite::memory:');
  await db.exec("CREATE TABLE users(id INTEGER PRIMARY KEY, email TEXT, password TEXT, api_token TEXT, name TEXT); INSERT INTO users(email,password,api_token,name) VALUES('a@b.c','$scrypt$x','tok123','Ann'); CREATE TABLE sessions(id TEXT, payload TEXT);");
  const api = createDbApi(db, {});
  const run = async (url) => {
    const req = { method: 'GET', url, headers: {}, socket: {} };
    const res = { writeHead(s) { this.status = s; }, setHeader() {}, end(b) { this.body = b; } };
    await api(req, res, url.split('?')[0]);
    return res;
  };
  const users = await run('/api/users');
  assert.strictEqual(users.status, 200);
  assert.deepStrictEqual(JSON.parse(users.body), [{ id: 1, email: 'a@b.c', name: 'Ann' }]);
  // filtering by a hidden column would let a visitor guess its value one character at a time: it is ignored
  const probe = JSON.parse((await run('/api/users?password=nope')).body);
  assert.strictEqual(probe.length, 1);
  assert.strictEqual((await run('/api/sessions')).status, 404);
});

test('db api: write "dev" is read-only in production, and maxRows caps inserts', async () => {
  const db = await connect('sqlite::memory:');
  await db.exec('CREATE TABLE notes(id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL);');
  const tables = { notes: { write: 'dev', maxRows: 2 } };
  const call = async (api, method, url, body) => {
    const raw = body ? JSON.stringify(body) : '';
    const req = {
      method,
      url,
      headers: raw ? { 'content-type': 'application/json' } : {},
      socket: {},
      on(ev, fn) { if (ev === 'data' && raw) fn(Buffer.from(raw)); if (ev === 'end') fn(); return req; },
    };
    const res = { writeHead(s) { this.status = s; }, setHeader() {}, end(b) { this.body = b; } };
    await api(req, res, url);
    return res;
  };

  const prevEnv = process.env.APP_ENV;
  process.env.APP_ENV = 'local';
  try {
    const devApi = createDbApi(db, { tables, production: false });
    assert.strictEqual((await call(devApi, 'POST', '/api/notes', { title: 'first' })).status, 201);
    assert.strictEqual((await call(devApi, 'POST', '/api/notes', { title: 'second' })).status, 201);
    assert.strictEqual((await call(devApi, 'POST', '/api/notes', { title: 'third' })).status, 422);

    const prodApi = createDbApi(db, { tables, production: true });
    assert.strictEqual((await call(prodApi, 'GET', '/api/notes')).status, 200);
    assert.strictEqual((await call(prodApi, 'POST', '/api/notes', { title: 'blocked' })).status, 403);
    assert.strictEqual((await call(prodApi, 'PATCH', '/api/notes/1', { title: 'blocked' })).status, 403);
    assert.strictEqual((await call(prodApi, 'DELETE', '/api/notes/1')).status, 403);
  } finally {
    if (prevEnv === undefined) delete process.env.APP_ENV;
    else process.env.APP_ENV = prevEnv;
  }
});
