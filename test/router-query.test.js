'use strict';
// $router.replace({ query }), $router.push({ query }) and <kreft-link :to="{ query }"> with no path and no name
// keep the current page, as in Vue Router; they used to go to '/'.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let JSDOM = null;
try { ({ JSDOM } = require('jsdom')); } catch (_) { /* not installed */ }
const needDom = JSDOM ? {} : { skip: 'jsdom is not installed' };
const ROOT = path.join(__dirname, '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function boot() {
  const dom = new JSDOM('<!doctype html><html><body><div id="app"></div></body></html>', { runScripts: 'outside-only', pretendToBeVisual: true, url: 'http://localhost/posts?page=2' });
  const w = dom.window;
  const warns = [];
  w.console.warn = (...a) => warns.push(a.join(' '));
  w.scrollTo = () => {}; // jsdom has none
  w.eval(fs.readFileSync(path.join(ROOT, 'kreftjs.js'), 'utf8'));
  const K = w.Kreftjs;
  const files = {
    'App.kreft': '<view><kreft-view></kreft-view></view>',
    'Home.kreft': '<view><h1>Home</h1></view>',
    'Posts.kreft': '<view><h1>Posts</h1><kreft-link class="only-query" :to="{ query: { sort: \'new\' } }">newest</kreft-link><kreft-link class="only-hash" :to="{ hash: \'#end\' }">end</kreft-link></view>',
  };
  w.fetch = async (url) => { const f = files[String(url).split('/').pop()]; return { ok: !!f, status: f ? 200 : 404, text: async () => f }; };
  const router = K.router({ routes: [{ path: '/', component: 'Home.kreft' }, { path: '/posts', component: 'Posts.kreft', name: 'posts' }] });
  const root = w.document.getElementById('app');
  await K.app('App.kreft').use(router).mount(root);
  await router.ready();
  await sleep(50);
  return { w, router, root, warns };
}

test('replace({ query }) and push({ query }) keep the current path', needDom, async () => {
  const { w, router } = await boot();
  assert.equal(router.route.path, '/posts');
  await router.replace({ query: { q: 'kreft' } });
  assert.equal(w.location.pathname + w.location.search, '/posts?q=kreft');
  assert.equal(router.route.path, '/posts');
  assert.equal(router.route.name, 'posts');
  assert.deepEqual({ ...router.route.query }, { q: 'kreft' });
  await router.push({ query: { q: 'vue', page: '3' } });
  assert.equal(w.location.pathname + w.location.search, '/posts?q=vue&page=3');
  assert.equal(router.route.fullPath, '/posts?q=vue&page=3');
  await router.go({ hash: '#top' });
  assert.equal(router.route.fullPath, '/posts#top');
  assert.equal(router.resolve({ query: { a: '1' } }).fullPath, '/posts?a=1');
  // an explicit path still wins, and an empty one is still the home page
  assert.equal(router.resolve({ path: '/', query: { a: '1' } }).fullPath, '/?a=1');
  assert.equal(router.resolve({ path: '', query: { a: '1' } }).fullPath, '/?a=1');
  assert.equal(router.resolve({ name: 'posts', query: { a: '1' } }).fullPath, '/posts?a=1');
});

test('<kreft-link :to="{ query }"> points at the current page and stays there when clicked', needDom, async () => {
  const { w, router, root, warns } = await boot();
  const link = root.querySelector('a.only-query');
  assert.ok(link, root.innerHTML);
  assert.equal(link.getAttribute('href'), '/posts?sort=new');
  assert.equal(root.querySelector('a.only-hash').getAttribute('href'), '/posts#end');
  link.click();
  await sleep(50);
  assert.equal(w.location.pathname + w.location.search, '/posts?sort=new');
  assert.equal(router.route.path, '/posts');
  assert.match(root.innerHTML, /<h1>Posts<\/h1>/);
  assert.deepEqual(warns, []);
});
