'use strict';
// Route.dev(() => { … }) holds the pages for the developer only (the error monitor, tests/).
// kreft dev has them; a built app (its kreftjs.js stamped with a BUILD_TARGET) leaves them out,
// so visitors can never open them. router.has(name) tells a layout whether to show a link to one.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let JSDOM = null;
try { ({ JSDOM } = require('jsdom')); } catch (_) { /* not installed */ }
const needDom = JSDOM ? {} : { skip: 'jsdom is not installed' };

const ROOT = path.join(__dirname, '..');
const SOURCE_RUNTIME = fs.readFileSync(path.join(ROOT, 'kreftjs.js'), 'utf8');
const TARGET_LINE = "const BUILD_TARGET = '';";

// the runtime as kreft build writes it for the web
function builtRuntime() {
  assert.ok(SOURCE_RUNTIME.includes(TARGET_LINE), 'kreftjs.js has its BUILD_TARGET line');
  return SOURCE_RUNTIME.replace(TARGET_LINE, 'const BUILD_TARGET = "web";');
}

const ROUTE_FILE = `
Route.view('/', 'Home.kreft').name('home')
Route.dev(() => {
  Route.view('/error-monitor', 'Home.kreft').name('error-monitor')
  Route.prefix('/tests').name('tests.').group(() => {
    Route.view('/', 'Home.kreft').name('index')
  })
})
`;

async function routerFrom(runtime) {
  const dom = new JSDOM('<!doctype html><html><body><div id="app"></div></body></html>', { runScripts: 'outside-only', pretendToBeVisual: true, url: 'http://localhost/' });
  const w = dom.window;
  w.scrollTo = () => {}; // jsdom has none
  w.console.warn = () => {};
  w.eval(runtime);
  const files = {
    'web.kreft': ROUTE_FILE,
    'App.kreft': '<view><kreft-view></kreft-view></view>',
    'Home.kreft': '<view><h1>Home</h1></view>',
  };
  w.fetch = async (url) => {
    const body = files[String(url).split('/').pop()];
    return { ok: Boolean(body), status: body ? 200 : 404, text: async () => body };
  };
  const router = w.Kreftjs.router({ routes: 'web.kreft' });
  await w.Kreftjs.app('App.kreft').use(router).mount(w.document.getElementById('app'));
  await router.ready();
  return router;
}

test('kreft dev has the Route.dev pages', needDom, async () => {
  const router = await routerFrom(SOURCE_RUNTIME);
  assert.equal(router.has('home'), true);
  assert.equal(router.has('error-monitor'), true);
  assert.equal(router.has('tests.index'), true);
});

test('a built app leaves the Route.dev pages out', needDom, async () => {
  const router = await routerFrom(builtRuntime());
  assert.equal(router.has('home'), true);
  assert.equal(router.has('error-monitor'), false);
  assert.equal(router.has('tests.index'), false);
  assert.equal(router.routes.map((r) => r.path).join(' '), '/');
});

test('a new app puts the error monitor and tests/ inside Route.dev', () => {
  const routes = fs.readFileSync(path.join(ROOT, 'templates/app/frontend/routes/web.kreft'), 'utf8');
  const devBlock = routes.slice(routes.indexOf('Route.dev('));
  assert.match(devBlock, /'\/error-monitor'/);
  assert.match(devBlock, /prefix\('\/tests'\)/);
  const layout = fs.readFileSync(path.join(ROOT, 'templates/app/frontend/layouts/app.kreft'), 'utf8');
  assert.match(layout, /\$router\.has\(link\.to\)/, 'the side menu hides links to pages a build left out');
});
