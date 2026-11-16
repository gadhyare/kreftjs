'use strict';
// File-based routing: frontend/pages/ becomes routes by file names (bin/pages.js), in kreft dev, on the server
// (pages drawn with KREFT_SSR=all), in kreft build (the list goes into app.js), and in kreft sitemap.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn, spawnSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const CLI = path.join(ROOT, 'bin', 'kreftjs.js');
const { scan } = require('../bin/pages.js');
const w = (f, text) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };

function app() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-pages-'));
  fs.copyFileSync(path.join(ROOT, 'kreftjs.js'), path.join(dir, 'kreftjs.js'));
  w(path.join(dir, 'index.html'), `<!doctype html><html><head><meta charset="utf-8"><base href="/"><title>Files</title></head><body><div id="app"></div>
<script src="kreftjs.js"></script>
<script>
  const router = Kreftjs.router({ routes: ['pages/'], middleware: { admin: () => '/' } })
  Kreftjs.app('App.kreft').use(router).mount('#app')
</script></body></html>`);
  w(path.join(dir, 'App.kreft'), '<view><kreft-view></kreft-view></view>\n');
  w(path.join(dir, 'pages', 'index.kreft'), '<view><h1>Home page</h1></view>\n');
  w(path.join(dir, 'pages', 'About.kreft'), "title 'About us'\n\n<view><h1>About page</h1></view>\n");
  w(path.join(dir, 'pages', 'ForgotPassword.kreft'), '<view><h1>Forgot</h1></view>\n');
  w(path.join(dir, 'pages', 'posts', 'index.kreft'), '<view><h1>All posts</h1></view>\n');
  w(path.join(dir, 'pages', 'posts', '[slug].kreft'), 'prop slug\n\n<view><h1>Post: { slug }</h1></view>\n');
  w(path.join(dir, 'pages', 'users', '[[id]].kreft'), '<view><h1>User</h1></view>\n');
  w(path.join(dir, 'pages', '(admin)', 'Reports.kreft'), "title 'Reports'\nmiddleware admin\n\n<view><h1>Reports page</h1></view>\n");
  w(path.join(dir, 'pages', '_Card.kreft'), '<view><b>a part, not a page</b></view>\n');
  w(path.join(dir, 'pages', '[...missing].kreft'), '<view><h1>Not found here</h1></view>\n');
  return dir;
}
const freePort = () => new Promise((r) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });

test('file names become routes: index, kebab-case, [param], [[optional]], [...catchAll], (group), _parts', () => {
  const dir = app();
  try {
    const routes = scan(dir, 'pages');
    const byPath = Object.fromEntries(routes.map((r) => [r.path, r]));
    assert.deepEqual(Object.keys(byPath).sort(), ['*', '/', '/about', '/forgot-password', '/posts', '/posts/:slug', '/reports', '/users/:id?'].sort());
    assert.equal(byPath['/about'].title, 'About us');
    assert.deepEqual(byPath['/reports'].middleware, ['admin']);
    assert.equal(byPath['/reports'].component, 'pages/(admin)/Reports.kreft');
    assert.ok(!routes.some((r) => /_Card/.test(r.component)), 'a _part is not a page');
    assert.equal(routes[routes.length - 1].path, '*', 'the catch-all comes last');
    assert.ok(routes.findIndex((r) => r.path === '/posts') < routes.findIndex((r) => r.path === '/posts/:slug'), 'static before dynamic');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('a page\'s `title` and `middleware` lines are route settings, not code; `title = …` stays code', () => {
  const K = require('../kreftjs.js');
  const r = K.__internal.splitKreft("title 'Users'\nmiddleware auth, admin\nstate title = 'x'\nconst y = middleware(1)\n\n<view><p>{ title }</p></view>", 'p.kreft');
  assert.doesNotMatch(r.code, /'Users'|auth, admin/);
  assert.match(r.code, /state\("title"/);
  assert.match(r.code, /middleware\(1\)/);
});

test('kreft dev: the page list, pages drawn on the server by file route, and no folder outside the app', async () => {
  const dir = app();
  const port = await freePort();
  const proc = spawn(process.execPath, [CLI, 'dev', '--port', String(port)], { cwd: dir, env: { ...process.env, KREFT_SSR: 'all' }, stdio: 'ignore' });
  const B = `http://127.0.0.1:${port}`;
  try {
    for (let i = 0; i < 80; i++) { try { await fetch(B + '/'); break; } catch (_) { await new Promise((r) => setTimeout(r, 150)); } }
    const list = await (await fetch(B + '/__kreft/pages.json')).json();
    assert.ok(list.some((r) => r.path === '/posts/:slug'));
    assert.equal((await fetch(B + '/__kreft/pages.json?dir=../etc')).status, 400);
    const page = async (p) => { const h = await (await fetch(B + p)).text(); return { drawn: h.includes('data-kreft-ssr'), h1: (h.match(/<h1>([^<]*)<\/h1>/) || [])[1], title: (h.match(/<title[^>]*>([^<]*)/) || [])[1] }; };
    assert.deepEqual(await page('/about'), { drawn: true, h1: 'About page', title: 'About us' });
    assert.deepEqual(await page('/posts/hello-world'), { drawn: true, h1: 'Post: hello-world', title: 'Files' });
    assert.equal((await page('/somewhere/else')).h1, 'Not found here');
    assert.equal((await page('/reports')).drawn, false, 'a guarded page that sends the visitor away is not drawn as itself');
  } finally { proc.kill(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('kreft build puts the page list in app.js; kreft sitemap lists the pages a search engine may see', () => {
  const dir = app();
  try {
    const r = spawnSync(process.execPath, [CLI, 'build', dir, '--out', path.join(dir, 'dist'), '--no-minify'], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const appJs = fs.readFileSync(path.join(dir, 'dist', 'app.js'), 'utf8');
    const m = appJs.match(/Kreftjs\.__pages\('pages\/', (\[.*\])\);/);
    assert.ok(m, 'the page list is in app.js');
    assert.ok(JSON.parse(m[1]).some((p) => p.path === '/about' && p.title === 'About us'));
    const builtPages = fs.readdirSync(path.join(dir, 'dist', 'pages'), { recursive: true });
    assert.ok(!builtPages.some((f) => /\.kreft$/.test(f)), 'the .kreft files are compiled, not copied');
    assert.ok(builtPages.includes('About.js'), 'each page is its own built file');
    const s = spawnSync(process.execPath, [CLI, 'sitemap', '--url', 'https://site.test'], { cwd: dir, encoding: 'utf8' });
    assert.equal(s.status, 0, s.stdout + s.stderr);
    const xml = fs.readFileSync(path.join(dir, 'public', 'sitemap.xml'), 'utf8');
    for (const u of ['https://site.test/', 'https://site.test/about', 'https://site.test/forgot-password', 'https://site.test/posts']) assert.ok(xml.includes(`<loc>${u}</loc>`), u);
    assert.ok(!xml.includes('/reports'), 'a page behind a middleware is not in the sitemap');
    assert.ok(!/:slug|\*/.test(xml));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('a page that a hand-written route already shows is not added again by its file name; sitemap follows groups', async () => {
  const dir = app();
  w(path.join(dir, 'routes', 'web.kreft'), "Route.view('/', 'pages/About.kreft')\nRoute.prefix('/admin').middleware('admin').group(() => { Route.view('/stats', 'pages/(admin)/Reports.kreft') })\nRoute.middleware('guest').group(() => { Route.view('/sign-in', 'pages/ForgotPassword.kreft') })\n");
  fs.writeFileSync(path.join(dir, 'index.html'), fs.readFileSync(path.join(dir, 'index.html'), 'utf8').replace("routes: ['pages/']", "routes: ['routes/web.kreft', 'pages/']"));
  const port = await freePort();
  const proc = spawn(process.execPath, [CLI, 'dev', '--port', String(port)], { cwd: dir, env: { ...process.env, KREFT_SSR: 'all' }, stdio: 'ignore' });
  const B = `http://127.0.0.1:${port}`;
  try {
    for (let i = 0; i < 80; i++) { try { await fetch(B + '/'); break; } catch (_) { await new Promise((r) => setTimeout(r, 150)); } }
    const h1 = async (p) => ((await (await fetch(B + p)).text()).match(/<h1>([^<]*)<\/h1>/) || [])[1];
    assert.equal(await h1('/'), 'About page', 'the hand-written route');
    assert.equal(await h1('/about'), 'Not found here', '/about is not a second address of the same page');
    assert.equal(await h1('/posts'), 'All posts', 'pages no route file shows still get their file route');
  } finally { proc.kill(); }
  try {
    const s = spawnSync(process.execPath, [CLI, 'sitemap', '--url', 'https://site.test'], { cwd: dir, encoding: 'utf8' });
    assert.equal(s.status, 0, s.stdout + s.stderr);
    const locs = [...fs.readFileSync(path.join(dir, 'public', 'sitemap.xml'), 'utf8').matchAll(/<loc>https:\/\/site\.test([^<]*)<\/loc>/g)].map((m) => m[1]);
    assert.ok(locs.includes('/sign-in'), 'a guest page is for search engines');
    assert.ok(!locs.includes('/stats') && !locs.includes('/admin/stats'), 'a page behind a group middleware is not');
    assert.ok(!locs.includes('/about') && !locs.includes('/forgot-password'), 'no second address for a routed page');
    assert.ok(locs.includes('/posts'));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('k-for over a load value itself warns but the page still shows; a link with no address does not break it; push = go', async () => {
  const dir = app();
  w(path.join(dir, 'pages', 'Loaded.kreft'), "load posts = Promise.resolve([{ slug: 'a' }])\n\n<view><h1>Loaded page</h1><ul><li k-for=\"post in posts\"><kreft-link to={'/x/' + post.slug}>x</kreft-link></li></ul><kreft-link to={undefined}>nowhere</kreft-link></view>\n");
  const port = await freePort();
  const proc = spawn(process.execPath, [CLI, 'dev', '--port', String(port)], { cwd: dir, stdio: 'ignore' });
  const origin = `http://127.0.0.1:${port}`;
  try {
    for (let i = 0; i < 80; i++) { try { await fetch(origin + '/'); break; } catch (_) { await new Promise((r) => setTimeout(r, 150)); } }
    const { createLightRenderer } = require('../bin/ssr/light.js');
    const page = await createLightRenderer({ origin, userAgent: 'kreft-test' })('/loaded');
    assert.match(page.html, /<h1>Loaded page<\/h1>/, 'the page is drawn, not left blank');
    assert.ok(page.problems.some((p) => /comes from load, so its list is posts\.data/.test(p)), page.problems.join('\n'));
    assert.ok(page.problems.some((p) => /got no address/.test(p)));
    assert.ok(!page.problems.some((p) => /reading 'query'/.test(p)));
  } finally { proc.kill(); fs.rmSync(dir, { recursive: true, force: true }); }
  const K = require('../kreftjs.js');
  assert.equal(typeof K.router({ routes: [] }).push, 'function');
});
