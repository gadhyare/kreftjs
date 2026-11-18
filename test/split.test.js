'use strict';
// kreft build: each page of pages/ is its own file, loaded when the page is visited; app.js keeps the shell.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { spawnSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const CLI = path.join(ROOT, 'bin', 'kreftjs.js');
const w = (f, t) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); };

function app() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-split-'));
  fs.copyFileSync(path.join(ROOT, 'kreftjs.js'), path.join(dir, 'kreftjs.js'));
  w(path.join(dir, 'index.html'), `<!doctype html><html><head><meta charset="utf-8"><base href="/"><title>Split</title></head><body><div id="app"></div>
<script src="kreftjs.js"></script>
<script>Kreftjs.app('App.kreft').use(Kreftjs.router({ routes: ['pages/'] })).mount('#app')</script></body></html>`);
  w(path.join(dir, 'App.kreft'), '<view><nav><kreft-link to="/">Home</kreft-link></nav><kreft-view></kreft-view></view>\n');
  w(path.join(dir, 'components', 'Badge.kreft'), 'prop text\n\n<view><b class="badge">{ text }</b></view>\n');
  w(path.join(dir, 'pages', 'index.kreft'), '<view><h1>Home page</h1></view>\n');
  w(path.join(dir, 'pages', 'posts', '[slug].kreft'), "import Badge from '../../components/Badge.kreft'\nprop slug\nstate n = 2\n\n<view><h1>Post { slug }</h1><Badge text=\"new\"></Badge><p k-if=\"n > 1\">{ n } likes</p></view>\n");
  return dir;
}
const build = (dir, ...flags) => {
  const r = spawnSync(process.execPath, [CLI, 'build', dir, '--out', path.join(dir, 'dist'), '--no-minify', ...flags], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  return path.join(dir, 'dist');
};

test('each page is its own file with a content hash; app.js keeps the shell, components and the map', () => {
  const dir = app();
  try {
    const dist = build(dir);
    const appJs = fs.readFileSync(path.join(dist, 'app.js'), 'utf8');
    const map = JSON.parse(appJs.match(/Kreftjs\.__chunks\((\{.*?\})\);/)[1]);
    assert.deepEqual(Object.keys(map).sort(), ['pages/index.kreft', 'pages/posts/[slug].kreft']);
    assert.match(map['pages/posts/[slug].kreft'], /^pages\/posts\/\[slug\]\.js\?v=[0-9a-f]{8}$/);
    assert.ok(fs.existsSync(path.join(dist, 'pages', 'posts', '[slug].js')));
    assert.doesNotMatch(appJs, /Post \{ slug \}|Home page/, 'the pages are not in app.js');
    assert.match(appJs, /components\/Badge\.kreft/, 'a shared component stays in app.js');
    const page = fs.readFileSync(path.join(dist, 'pages', 'posts', '[slug].js'), 'utf8');
    assert.match(page, /Kreft\.__define\("pages\/posts\/\[slug\]\.kreft"/);
    assert.match(page, /F\[/, 'the page carries its own precompiled expressions');
    const one = build(dir, '--no-split');
    assert.ok(!fs.existsSync(path.join(one, 'pages')), '--no-split keeps every page in app.js');
    assert.match(fs.readFileSync(path.join(one, 'app.js'), 'utf8'), /Post \{ slug \}/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('a page in its own file is loaded when needed, also when the server draws it', async () => {
  const dir = app();
  const dist = build(dir);
  const types = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css' };
  const loaded = [];
  const srv = http.createServer((req, res) => {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let f = path.join(dist, p);
    if (!f.startsWith(dist) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(dist, 'index.html');
    if (/\/pages\//.test(p)) loaded.push(p);
    res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'text/plain' });
    res.end(fs.readFileSync(f));
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  try {
    const { createLightRenderer } = require('../bin/ssr/light.js');
    const render = createLightRenderer({ origin: `http://127.0.0.1:${srv.address().port}`, userAgent: 'kreft-test' });
    const page = await render('/posts/hello');
    assert.match(page.html, /<h1>Post hello<\/h1>/);
    assert.match(page.html, /<b class="badge">new<\/b>/, 'the shared component from app.js');
    assert.match(page.html, /2 likes/);
    assert.deepEqual(loaded, ['/pages/posts/[slug].js'], 'only the page that is shown was loaded');
  } finally { srv.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('a .js module a page imports is asked for with its content hash, so a cached old copy is never used', () => {
  const dir = app();
  try {
    w(path.join(dir, 'util.js'), 'export const twice = (n) => n * 2\n');
    w(path.join(dir, 'pages', 'Calc.kreft'), "import { twice } from '../util.js'\n\n<view><p>{ twice(2) }</p></view>\n");
    const dist = build(dir);
    const hash = require('crypto').createHash('sha1').update(fs.readFileSync(path.join(dir, 'util.js'))).digest('hex').slice(0, 8);
    assert.match(fs.readFileSync(path.join(dist, 'pages', 'Calc.js'), 'utf8'), new RegExp('"util\\.js\\?v=' + hash + '"'));
    w(path.join(dir, 'util.js'), 'export const twice = (n) => n + n\n');
    const again = build(dir);
    assert.doesNotMatch(fs.readFileSync(path.join(again, 'pages', 'Calc.js'), 'utf8'), new RegExp('util\\.js\\?v=' + hash), 'a changed module gets a new address');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

