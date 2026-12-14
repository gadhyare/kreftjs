'use strict';
// kreft-bridge.js against a fake Laravel server whose fetch() follows redirects the way browsers do:
// after a 301/302 a POST becomes a GET, after a 303 every method becomes a GET, and otherwise the method is repeated.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// KREFT_TEST_BRIDGE names another copy to test: test/laravel-minified.test.js runs this file on the minified bridge.
const BRIDGE = fs.readFileSync(process.env.KREFT_TEST_BRIDGE
  || path.join(__dirname, '..', 'templates', 'integrations', 'laravel', 'public', 'js', 'kreft-bridge.js'), 'utf8');
const ORIGIN = 'http://localhost';

function header(headers, name) {
  const key = Object.keys(headers || {}).find((k) => k.toLowerCase() === name.toLowerCase());
  return key ? headers[key] : undefined;
}

// What Laravel sees: a POST with X-HTTP-Method-Override is routed as the method it names.
function routedMethod(init) {
  const method = (init.method || 'GET').toUpperCase();
  const override = header(init.headers, 'X-HTTP-Method-Override');
  return method === 'POST' && override ? override.toUpperCase() : method;
}

function response(status, { headers = {}, json } = {}) {
  const body = json === undefined ? '' : JSON.stringify(json);
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (name) => (header(headers, name) === undefined ? null : header(headers, name)) },
    json: async () => JSON.parse(body),
    text: async () => body,
  };
}

// Runs the bridge with a page mounted and `routes` as the server: routes['PUT /posts/1'] = (init) => response(...)
function startBridge(routes, routeTable = {}) {
  const requests = [];
  const mounted = [];
  const pageEl = {
    innerHTML: '',
    attrs: { 'data-kreft': '/kreft/Posts.kreft' },
    hasAttribute: (k) => k === 'data-kreft-page',
    getAttribute: (k) => pageEl.attrs[k] || null,
    setAttribute: (k, v) => { pageEl.attrs[k] = v; },
    querySelector: () => ({ textContent: '{}' }),
  };
  async function fetch(url, init = {}) {
    let current = { url, init: { ...init, method: (init.method || 'GET').toUpperCase() } };
    for (let hops = 0; hops < 5; hops++) {
      const seen = `${routedMethod(current.init)} ${current.url}`;
      requests.push(seen);
      const handler = routes[seen];
      const res = handler ? handler(current.init) : response(405, { json: { message: 'Method not allowed' } });
      const location = res.status >= 300 && res.status < 400 && res.status !== 304 ? res.headers.get('Location') : null;
      if (!location) return Object.assign(res, { url: current.url, redirected: hops > 0 });
      const method = current.init.method;
      const toGet = res.status === 303 ? method !== 'HEAD' : (res.status === 301 || res.status === 302) && method === 'POST';
      // The browser keeps the request headers; only the method and the body change.
      current = { url: location, init: toGet ? { ...current.init, method: 'GET', body: undefined } : current.init };
    }
    throw new Error('too many redirects');
  }
  const window = {
    Kreftjs: { api: { setup: () => {} }, app: (src, props) => ({ mount: () => mounted.push({ src, props }), unmount: () => {} }) },
    history: { pushState: () => {}, replaceState: () => {} },
    location: { href: `${ORIGIN}/posts/1/edit`, origin: ORIGIN },
    scrollTo: () => {},
    addEventListener: () => {},
    __KREFT_ROUTES__: routeTable,
  };
  window.window = window;
  const ctx = {
    console, setInterval, clearInterval, setTimeout, clearTimeout, URL,
    Intl, Date, Math, JSON, Promise, Set, Map, Array, Number, String, Object, Error, encodeURIComponent,
    fetch,
    document: {
      readyState: 'complete',
      title: '',
      querySelector: (sel) => (sel === '[data-kreft-page]' ? pageEl : null),
      querySelectorAll: () => [],
      addEventListener: () => {},
    },
    window,
  };
  vm.runInNewContext(BRIDGE, ctx);
  return { kreft: window.kreft, window, requests, mounted };
}

const postsPage = () => response(200, {
  headers: { 'X-Kreft': 'true', Vary: 'X-Kreft' },
  json: { component: 'Posts', src: '/kreft/Posts.kreft', props: { flash: { success: 'Saved.' } }, title: 'Posts', url: '/posts', deferred: [], merge: [] },
});
const backToPosts = () => response(302, { headers: { Location: '/posts' } });

test('kreft.call on a PUT route whose controller returns back() shows the page it redirects to, without a second PUT', async () => {
  const { kreft, requests, mounted } = startBridge(
    { 'PUT /posts/1': backToPosts, 'GET /posts': postsPage },
    { 'posts.update': { uri: '/posts/{post}', methods: ['PUT', 'PATCH'] } },
  );
  const result = await kreft.call('posts.update', 1, { title: 'New' });
  assert.deepEqual(requests, ['PUT /posts/1', 'GET /posts']);
  assert.equal(result.ok, true);
  assert.equal(mounted[mounted.length - 1].src, '/kreft/Posts.kreft');
});

test('kreft.update, kreft.delete and kreft.visit with a method are not repeated on the URL a 302 points to', async () => {
  const { kreft, requests } = startBridge({
    'PATCH /posts/1': backToPosts,
    'DELETE /posts/1': backToPosts,
    'PUT /posts/1': backToPosts,
    'GET /posts': postsPage,
  });
  assert.equal((await kreft.update('/posts/1', { title: 'New' }, { patch: true })).ok, true);
  assert.equal((await kreft.delete('/posts/1')).ok, true);
  assert.equal((await kreft.visit('/posts/1', { method: 'PUT', data: { title: 'New' } })).ok, true);
  assert.deepEqual(requests, ['PATCH /posts/1', 'GET /posts', 'DELETE /posts/1', 'GET /posts', 'PUT /posts/1', 'GET /posts']);
});

test('a PUT to another site is sent as a real PUT, since only this site is known to honour X-HTTP-Method-Override', async () => {
  const seen = [];
  const { kreft } = startBridge({
    'PUT https://api.example.com/posts/1': (init) => {
      seen.push(init.method);
      return response(200, { json: { id: 1 } });
    },
  });
  const result = await kreft.update('https://api.example.com/posts/1', { title: 'New' });
  assert.equal(result.ok, true);
  assert.deepEqual(seen, ['PUT']);
});

test('kreft.call on a POST route follows Kreft::location() (409 + X-Kreft-Location) to a full page load', async () => {
  const { kreft, window } = startBridge(
    { 'POST /checkout': () => response(409, { headers: { 'X-Kreft-Location': 'https://pay.example.com/session/42' } }) },
    { 'checkout.store': { uri: '/checkout', methods: ['POST'] } },
  );
  const result = await kreft.call('checkout.store', { plan: 'pro' });
  assert.equal(result.ok, true);
  assert.equal(result.redirected, true);
  assert.equal(window.location.href, 'https://pay.example.com/session/42');
});

test('kreft.call ignores an X-Kreft-Location that is not a path or an http(s) URL', async () => {
  const { kreft, window } = startBridge(
    { 'POST /checkout': () => response(409, { headers: { 'X-Kreft-Location': 'javascript:alert(1)' } }) },
    { 'checkout.store': { uri: '/checkout', methods: ['POST'] } },
  );
  const result = await kreft.call('checkout.store', { plan: 'pro' });
  assert.equal(result.ok, false);
  assert.equal(result.status, 409);
  assert.equal(window.location.href, `${ORIGIN}/posts/1/edit`);
});

// Laravel answers a guest's JSON request with 401 (Authenticate, when the session has expired).
const unauthenticated = () => response(401, { json: { message: 'Unauthenticated.' } });

test('a link to a page for signed-in users, after the session expired, loads it in full so the server sends the login page', async () => {
  const { kreft, window, requests } = startBridge({ 'GET /dashboard': unauthenticated });
  const result = await kreft.visit('/dashboard');
  assert.equal(result.status, 401);
  assert.equal(result.navigated, true);
  assert.equal(window.location.href, '/dashboard', 'the browser asks again, as HTML, and Laravel redirects it to /login');
  assert.deepEqual(requests, ['GET /dashboard']);
});

test('a form sent after the session expired reloads the page it is on, which then goes to the login page', async () => {
  const { kreft, window } = startBridge({ 'PATCH /profile': unauthenticated });
  const result = await kreft.visit('/profile', { method: 'patch', data: { name: 'Ann' } });
  assert.equal(result.navigated, true);
  assert.equal(window.location.href, `${ORIGIN}/posts/1/edit`);
});

test('kreft.form gets a 401 back as a result, without leaving the page', async () => {
  const { kreft, window } = startBridge({ 'POST /api/notes': unauthenticated });
  const result = await kreft.form({ text: 'hi' }).post('/api/notes');
  assert.equal(result.ok, false);
  assert.equal(result.status, 401);
  assert.equal(window.location.href, `${ORIGIN}/posts/1/edit`);
});
