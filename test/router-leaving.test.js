'use strict';
// A page being left must not run its `load` or `watch` with the next page's params. The route used to change
// while the old page was still mounted (the next page's file loading, or a layout swapping the page one batch
// later), so `load listing = api.get('/api/listings/' + $route.params.slug)` asked for /api/listings/undefined.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let JSDOM = null;
try { ({ JSDOM } = require('jsdom')); } catch (_) { /* not installed */ }
const needDom = JSDOM ? {} : { skip: 'jsdom is not installed' };
const ROOT = path.join(__dirname, '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const BUSINESS = `
load listing = api.get('/api/listings/' + $route.params.slug)
watch $route.params.slug { listing.reload() }

<view>
  <h1 k-if="listing.data">{listing.data.name}</h1>
  <p k-else>Loading</p>
</view>
`;

async function boot({ layout = false, slowFiles = [] } = {}) {
  const dom = new JSDOM('<!doctype html><html><body><div id="app"></div></body></html>', { runScripts: 'outside-only', pretendToBeVisual: true, url: 'http://localhost/b/one' });
  const w = dom.window;
  const warns = [];
  w.console.warn = (...a) => warns.push(a.join(' '));
  w.scrollTo = () => {};
  w.eval(fs.readFileSync(path.join(ROOT, 'kreftjs.js'), 'utf8'));
  const K = w.Kreftjs;
  const files = {
    'App.kreft': '<view><kreft-view></kreft-view></view>',
    'site.kreft': '<view><header>Site</header><slot></slot></view>',
    'Business.kreft': BUSINESS,
    'Explore.kreft': '<view><h1>Explore</h1></view>',
  };
  const apiCalls = [];
  w.fetch = async (url) => {
    const u = String(url);
    if (u.includes('/api/')) {
      apiCalls.push(new w.URL(u, 'http://localhost/').pathname);
      const slug = u.split('/').pop();
      const found = slug !== 'undefined';
      return {
        ok: found,
        status: found ? 200 : 404,
        statusText: found ? 'OK' : 'Not Found',
        headers: { get: () => 'application/json' },
        text: async () => JSON.stringify(found ? { name: 'Listing ' + slug } : { message: 'No listing' }),
      };
    }
    const name = u.split('/').pop();
    if (slowFiles.includes(name)) await sleep(80);
    const f = files[name];
    return { ok: !!f, status: f ? 200 : 404, headers: { get: () => '' }, text: async () => f };
  };
  const routes = [
    { path: '/explore', component: 'Explore.kreft' },
    { path: '/b/:slug', component: 'Business.kreft' },
  ];
  const router = K.router(layout ? { routes, layout: 'site' } : { routes });
  const root = w.document.getElementById('app');
  await K.app('App.kreft').use(router).mount(root);
  await router.ready();
  await sleep(60);
  return { w, router, root, apiCalls, warns };
}

test('leaving a page for one whose file is still loading: no request with the next page\'s params', needDom, async () => {
  const { router, root, apiCalls, warns } = await boot({ slowFiles: ['Explore.kreft'] });
  assert.match(root.textContent, /Listing one/);
  assert.deepEqual(apiCalls, ['/api/listings/one']);
  await router.go('/explore');
  await sleep(200);
  assert.match(root.textContent, /Explore/);
  assert.deepEqual(apiCalls, ['/api/listings/one'], 'no /api/listings/undefined while Explore.kreft loads');
  assert.deepEqual(warns.filter((m) => /load failed/.test(m)), []);
});

test('leaving a page inside a layout: no request with the next page\'s params', needDom, async () => {
  const { router, root, apiCalls } = await boot({ layout: true });
  assert.match(root.textContent, /Site[\s\S]*Listing one/);
  await router.go('/explore');
  await sleep(100);
  assert.match(root.textContent, /Explore/);
  await router.go('/b/two');
  await sleep(100);
  await router.go('/explore');
  await sleep(100);
  assert.ok(!apiCalls.includes('/api/listings/undefined'), apiCalls.join(', '));
});

test('the same page with new params still loads again, and a page left and opened again works', needDom, async () => {
  const { router, root, apiCalls } = await boot();
  await router.go('/b/two');
  await sleep(100);
  assert.match(root.textContent, /Listing two/, 'load follows the new slug on the same page');
  assert.ok(apiCalls.includes('/api/listings/two'));
  await router.go('/explore');
  await sleep(100);
  await router.go('/b/three');
  await sleep(100);
  assert.match(root.textContent, /Listing three/);
  await router.go('/b/four');
  await sleep(100);
  assert.match(root.textContent, /Listing four/, 'a page opened again after being left reacts as before');
  assert.ok(!apiCalls.includes('/api/listings/undefined'), apiCalls.join(', '));
});
