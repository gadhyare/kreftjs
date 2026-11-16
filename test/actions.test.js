'use strict';
// Server actions: backend/app/Actions/*.js functions wrapped in action(), called by pages as POST /api/_actions/<file>/<name>.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Readable } = require('node:stream');

const server = require('../server.js');

function backendApp() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-actions-'));
  const w = (f, t) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), t); };
  w('routes/api.js', "const { Route } = require('kreftjs/server')\nRoute.get('/ok', () => ({ ok: true }))\n");
  w('app/Http/Middleware/Authenticate.js', "const { abort } = require('kreftjs/server')\nmodule.exports = class { async handle(req, next) { const id = req.header('x-test-user'); if (!id) abort(401, 'Unauthenticated.'); req.user = { id: Number(id), admin: id === '1' }; return next(req) } }\n");
  w('app/Actions/Posts.js', `const { action } = require('kreftjs/server')
exports.create = action({ rules: { title: 'required|max:20' } }, async (input, { user }) => ({ input, by: user.id }))
exports.latest = action({ public: true }, async () => [{ id: 1 }])
exports.echo = action(async (input) => ({ keys: Object.keys(input), polluted: ({}).polluted === true }))
exports.wipe = action({ authorize: (user) => user.admin }, async () => ({ wiped: true }))
exports.quiet = action(async () => undefined)
exports.helper = async () => 'never from a page'
`);
  w('app/Actions/Admin/UserRoles.js', "const { action } = require('kreftjs/server')\nexports.list = action(async () => ['admin'])\n");
  const backend = server.createBackend(dir, { db: 'sqlite::memory:', log: { error: (e) => console.error(e), warn() {}, info() {}, log() {} } });
  const call = async (uri, { user, body = {} } = {}) => {
    const req = Readable.from([Buffer.from(JSON.stringify(body))]);
    Object.assign(req, { method: 'POST', url: uri, headers: { host: 'localhost', 'content-type': 'application/json', ...(user ? { 'x-test-user': String(user) } : {}) }, socket: { remoteAddress: '127.0.0.1' } });
    let status = 0, out = '';
    const handled = await backend(req, { writeHead(s) { status = s; }, setHeader() {}, end(b) { out = String(b || ''); }, headersSent: false }, uri);
    if (!handled) status = 404; // no route here: the server answers 404
    return { status, body: out ? JSON.parse(out) : null };
  };
  return { dir, backend, call };
}

test('actions become POST routes; only action() exports, signed-in by default, public when said', async () => {
  const { dir, backend, call } = backendApp();
  try {
    await backend.ready();
    const uris = backend.routes().map((r) => r.uri).filter((u) => u.includes('_actions')).sort();
    assert.deepEqual(uris, ['/_actions/admin/user-roles/list', '/_actions/posts/create', '/_actions/posts/echo', '/_actions/posts/latest', '/_actions/posts/quiet', '/_actions/posts/wipe']);
    assert.deepEqual(await call('/api/_actions/posts/latest'), { status: 200, body: [{ id: 1 }] });
    assert.equal((await call('/api/_actions/posts/create', { body: { title: 'x' } })).status, 401);
    assert.equal((await call('/api/_actions/posts/helper', { user: 2 })).status, 404, 'a plain export is not reachable');
    assert.deepEqual(await call('/api/_actions/admin/user-roles/list', { user: 2 }), { status: 200, body: ['admin'] });
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('rules check the input first (422) and the action gets only the checked fields; authorize gives 403', async () => {
  const { dir, backend, call } = backendApp();
  try {
    await backend.ready();
    const bad = await call('/api/_actions/posts/create', { user: 2, body: { title: '' } });
    assert.equal(bad.status, 422);
    assert.ok(bad.body.errors.title);
    const ok = await call('/api/_actions/posts/create', { user: 2, body: { title: 'Hello', is_admin: true } });
    assert.equal(ok.status, 200);
    assert.deepEqual(ok.body, { input: { title: 'Hello' }, by: 2 }, 'is_admin, not in the rules, never reaches the action');
    assert.equal((await call('/api/_actions/posts/wipe', { user: 2 })).status, 403);
    assert.deepEqual((await call('/api/_actions/posts/wipe', { user: 1 })).body, { wiped: true });
    assert.equal((await call('/api/_actions/posts/quiet', { user: 2 })).status, 204, 'no return value: 204');
    const echo = await call('/api/_actions/posts/echo', { user: 2, body: JSON.parse('{"a":1,"__proto__":{"polluted":true}}') });
    assert.deepEqual(echo.body, { keys: ['a'], polluted: false }, 'prototype keys are removed');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('the browser: Kreftjs.action and Kreftjs.actions post to the right address through Kreftjs.api', async () => {
  const K = require('../kreftjs.js');
  const sent = [];
  const realFetch = global.fetch;
  global.fetch = async (url, init) => { sent.push({ url: String(url), method: init.method, body: init.body }); return new Response(JSON.stringify({ done: true }), { headers: { 'content-type': 'application/json' } }); };
  try {
    assert.deepEqual(await K.actions.posts.create({ title: 'x' }), { done: true });
    await K.action('admin/user-roles/list')();
    await K.actions.admin['user-roles'].list();
    assert.deepEqual(sent.map((s) => [s.method, s.url]), [['POST', '/api/_actions/posts/create'], ['POST', '/api/_actions/admin/user-roles/list'], ['POST', '/api/_actions/admin/user-roles/list']]);
    assert.equal(sent[0].body, '{"title":"x"}');
    assert.throws(() => K.action('nope'), /file\/action/);
    assert.throws(() => K.action('../../etc/passwd'), /file\/action/);
    assert.equal(K.actions.then, undefined, 'not a thenable');
  } finally { global.fetch = realFetch; }
});
