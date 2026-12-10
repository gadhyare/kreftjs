// The administrator signs in with a password and a 6-digit code sent by email. The code gives a cookie
// session; a change needs the XSRF header; a password reset signs every browser out. There is no register route.
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');

const { connect } = require('../bin/db.js');
const { migrate, seed } = require('../bin/backend/migrator.js');
const { createBackend } = require('../bin/backend/index.js');
const { Mail } = require('../server.js');

const DEMO = path.join(__dirname, '..', 'demo');

// one request through the backend, with a body the real server can read
async function request(backend, method, url, body, headers = {}) {
  const raw = body == null ? '' : JSON.stringify(body);
  const requestHeaders = {
    host: 'localhost',
    ...(body == null ? {} : { 'content-type': 'application/json', 'content-length': String(Buffer.byteLength(raw)) }),
    ...headers,
  };
  const req = {
    method,
    url,
    headers: requestHeaders,
    socket: { remoteAddress: '127.0.0.1' },
    on(event, fn) {
      if (event === 'data' && raw) fn(Buffer.from(raw));
      if (event === 'end') fn();
      return req;
    },
  };
  const outHeaders = {};
  let text = '';
  let status = 0;
  const res = {
    writeHead(code, values = {}) { status = code; Object.assign(outHeaders, values); },
    setHeader(name, value) { outHeaders[name] = value; },
    end(value) { text = value == null ? '' : String(value); },
  };
  await backend(req, res, url);
  return { status, headers: outHeaders, body: text, data: () => JSON.parse(text) };
}

function setCookies(response) {
  return [].concat(response.headers['Set-Cookie'] || []);
}

function cookieHeader(list) {
  return list.map((cookie) => cookie.split(';')[0]).join('; ');
}

function xsrfToken(list) {
  const found = list.find((cookie) => cookie.startsWith('XSRF-TOKEN='));
  return found ? found.split(';')[0].slice('XSRF-TOKEN='.length) : '';
}

function emailedCode() {
  const message = Mail.sent.at(-1);
  assert.ok(message, 'an email was sent');
  const found = message.text.match(/\b(\d{6})\b/);
  assert.ok(found, 'the email has a 6-digit code');
  return found[1];
}

test('administrator: password + emailed code, protected dashboard changes, logout, and reset', async () => {
  process.env.APP_ENV = 'local';
  process.env.APP_KEY = 'base64:' + Buffer.alloc(32, 7).toString('base64');
  delete process.env.MAIL_URL;
  const originalLog = console.log;
  console.log = () => {};

  try {
    const db = await connect('sqlite::memory:');
    await migrate(db, path.join(DEMO, 'database/migrations'));
    await seed(db, DEMO, { className: 'AdminSeeder', log: () => {} });
    await seed(db, DEMO, { className: 'ContentSeeder', log: () => {} });
    const backend = createBackend(DEMO, { db, log: { error() {}, warn() {}, info() {}, log() {} } });
    await backend.ready();

    const email = 'admin@kreftjs.com';

    // a wrong password sends no email
    Mail.sent.length = 0;
    let response = await request(backend, 'POST', '/api/admin/login', { email, password: 'not-the-password' });
    assert.strictEqual(response.status, 422);
    assert.strictEqual(Mail.sent.length, 0);

    // the right password emails a code
    response = await request(backend, 'POST', '/api/admin/login', { email, password: 'admin12345' });
    assert.strictEqual(response.status, 200);
    assert.strictEqual(response.data().otp, true);
    emailedCode();

    // resend replaces it with a new code
    response = await request(backend, 'POST', '/api/admin/resend-otp', { email, password: 'admin12345' });
    assert.strictEqual(response.status, 200);
    const code = emailedCode();

    // a wrong code does not sign in
    const wrongCode = code === '000000' ? '111111' : '000000';
    response = await request(backend, 'POST', '/api/admin/verify-otp', { email, code: wrongCode });
    assert.strictEqual(response.status, 422);

    // the right code gives a cookie session
    response = await request(backend, 'POST', '/api/admin/verify-otp', { email, code });
    assert.strictEqual(response.status, 200);
    const cookies = setCookies(response);
    const cookie = cookieHeader(cookies);
    const xsrf = xsrfToken(cookies);
    assert.match(cookie, /kreft_session=/);
    assert.ok(xsrf, 'the XSRF cookie is set too');

    response = await request(backend, 'GET', '/api/admin/me', null, { cookie });
    assert.strictEqual(response.status, 200);
    assert.strictEqual(response.data().user.email, email);

    // a change without the XSRF header is refused
    response = await request(backend, 'POST', '/api/admin/news', { title: 'No token', body: 'No token' }, { cookie });
    assert.strictEqual(response.status, 419);

    // with the header, the administrator adds a product and its installer
    response = await request(backend, 'POST', '/api/admin/products', {
      name: 'Ledger',
      version: '1.0.0',
      built_with: ['Kreft', 'DeepSeek'],
      tags: ['Test'],
      downloads: [{ os: 'macOS', file: 'downloads/ledger.dmg', size: '1 MB' }],
    }, { cookie, 'x-xsrf-token': xsrf });
    assert.strictEqual(response.status, 201);
    const product = response.data();
    assert.deepStrictEqual(product.built_with, ['Kreft', 'DeepSeek']);
    assert.strictEqual(product.downloads.length, 1);
    assert.strictEqual(product.downloads[0].file, 'downloads/ledger.dmg');

    // a second installer can be added and removed on its own
    response = await request(backend, 'POST', '/api/admin/products/' + product.id + '/downloads', {
      os: 'Windows',
      file: 'downloads/ledger-setup.exe',
      size: '2 MB',
    }, { cookie, 'x-xsrf-token': xsrf });
    assert.strictEqual(response.status, 201);
    const installer = response.data();
    assert.strictEqual(installer.os, 'Windows');
    response = await request(backend, 'DELETE', '/api/admin/downloads/' + installer.id, {}, { cookie, 'x-xsrf-token': xsrf });
    assert.strictEqual(response.status, 204);

    // the public list shows it
    response = await request(backend, 'GET', '/api/products');
    assert.strictEqual(response.status, 200);
    assert.ok(response.data().some((item) => item.slug === 'ledger'));

    // a download adds one to that installer and to the product, once per visitor address in ten minutes
    response = await request(backend, 'POST', '/api/downloads/' + product.downloads[0].id + '/count');
    assert.strictEqual(response.status, 200);
    assert.strictEqual(response.data().download_count, 1);
    assert.strictEqual(response.data().product_download_count, 1);

    response = await request(backend, 'POST', '/api/downloads/' + product.downloads[0].id + '/count');
    assert.strictEqual(response.status, 200);
    assert.strictEqual(response.data().download_count, 1, 'a repeat click from the same address does not inflate the count');

    // sample tasks work locally, and become read-only (without leaking heap details) in production
    response = await request(backend, 'POST', '/api/tasks', { title: 'Local sample task', priority: 'normal' });
    assert.strictEqual(response.status, 201);
    response = await request(backend, 'GET', '/api/tasks-summary');
    assert.strictEqual(typeof response.data().heapMB, 'number');

    process.env.APP_ENV = 'production';
    try {
      response = await request(backend, 'POST', '/api/tasks', { title: 'Blocked in prod', priority: 'normal' });
      assert.strictEqual(response.status, 403);
      response = await request(backend, 'DELETE', '/api/tasks/1', null, { 'x-demo-key': 'kreftjs' });
      assert.strictEqual(response.status, 403);
      response = await request(backend, 'POST', '/api/tasks/complete-all');
      assert.strictEqual(response.status, 403);
      response = await request(backend, 'GET', '/api/tasks-summary');
      assert.strictEqual(response.status, 200);
      assert.strictEqual(response.data().heapMB, undefined, 'production summary hides process heap telemetry');
      assert.strictEqual(response.data().driver, undefined, 'production summary hides database driver name');
    } finally {
      process.env.APP_ENV = 'local';
    }

    // there is no register route
    const apiRoutes = backend.routes().map((route) => route.uri);
    assert.ok(!apiRoutes.some((uri) => /register/.test(uri)), 'no API route registers an account');

    // logout ends the session
    response = await request(backend, 'POST', '/api/admin/logout', {}, { cookie, 'x-xsrf-token': xsrf });
    assert.strictEqual(response.status, 204);
    response = await request(backend, 'GET', '/api/admin/me', null, { cookie });
    assert.strictEqual(response.status, 401);

    // forgot password emails a code; the code changes the password and signs everyone out
    Mail.sent.length = 0;
    response = await request(backend, 'POST', '/api/admin/forgot-password', { email });
    assert.strictEqual(response.status, 200);
    const resetCode = emailedCode();

    response = await request(backend, 'POST', '/api/admin/reset-password', {
      email,
      code: resetCode,
      password: 'new-password-123',
      password_confirmation: 'new-password-123',
    });
    assert.strictEqual(response.status, 200);

    response = await request(backend, 'POST', '/api/admin/login', { email, password: 'admin12345' });
    assert.strictEqual(response.status, 422);
    response = await request(backend, 'POST', '/api/admin/login', { email, password: 'new-password-123' });
    assert.strictEqual(response.status, 200);
  } finally {
    console.log = originalLog;
  }
});

test('the Users page of a new app does not offer Revoke Admin on the signed-in account, which the server refuses (422)', () => {
  const fs = require('node:fs');
  const app = path.join(__dirname, '..', 'templates', 'app');
  const page = fs.readFileSync(path.join(app, 'frontend', 'pages', 'Users.kreft'), 'utf8');
  const button = page.split('\n').find((line) => line.includes('@click="toggleAdmin(u)"'));
  assert.ok(button, 'the page has the admin toggle');
  assert.match(button, /disabled=\{[^}]*u\.id === \$store\.auth\.user\.id/, 'it is disabled on your own row, like Delete');
  // the server still refuses it, for a request sent some other way
  const controller = fs.readFileSync(path.join(app, 'backend', 'app', 'Http', 'Controllers', 'Admin', 'UserController.js'), 'utf8');
  assert.match(controller, /abort\(422, "You can't take away your own admin rights\."\)/);
});
