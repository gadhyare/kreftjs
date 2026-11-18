'use strict';
// Server rendering with no jsdom: the small DOM (bin/ssr/dom.js), the light renderer (bin/ssr/light.js), pages drawn for
// a signed-in visitor with their own data, the data the browser reuses, and what must never leak.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const { parseDocument, Event } = require('../bin/ssr/dom.js');
const { createLightRenderer, composeLight } = require('../bin/ssr/light.js');

test('the DOM: parsing and writing HTML back, entities, void and raw elements, svg, <template>', () => {
  const doc = parseDocument('<!doctype html><html><head><title>A &amp; B</title></head><body><div id="a" class="x y" data-user-id="7">Tom &lt;3 <br><img src="/p.png" alt=""><script>if (a < b) x()</script><svg viewBox="0 0 1 1"><path d="M0"/></svg><template><li>t</li></template><ul><li>one<li>two</ul><p>a<div>b</div></body></html>', 'http://x.test/page');
  assert.equal(doc.title, 'A & B');
  const a = doc.getElementById('a');
  assert.equal(a.dataset.userId, '7');
  assert.ok(a.classList.contains('y'));
  assert.equal(a.querySelector('script').textContent, 'if (a < b) x()');
  assert.equal(a.querySelector('template').content.firstElementChild.localName, 'li');
  assert.equal(a.querySelectorAll('ul > li').length, 2, 'an open <li> closes at the next one, like a browser');
  assert.equal(doc.body.lastElementChild.localName, 'div', 'a <div> closes an open <p>, like a browser');
  const out = a.outerHTML;
  assert.match(out, /Tom &lt;3 <br><img src="\/p.png" alt="">/);
  assert.match(out, /<script>if \(a < b\) x\(\)<\/script>/, 'script text is written as it is');
  assert.match(out, /<path d="M0"\/>/);
  assert.equal(doc.querySelector('img').src, 'http://x.test/p.png', 'src reads as a full address');
});

test('the DOM: attributes, classList, style, form values, selectors and events', () => {
  const doc = parseDocument('<body><form><input name="q" value="a"><select><option value="1">One</option><option value="2" selected>Two</option></select><textarea>hi</textarea></form></body>');
  const input = doc.querySelector('input[name="q"]');
  input.value = 'b';
  assert.equal(input.getAttribute('value'), 'b');
  assert.equal(doc.querySelector('select').value, '2');
  doc.querySelector('select').value = '1';
  assert.equal(doc.querySelector('option[value="1"]').selected, true);
  assert.equal(doc.querySelector('option[value="2"]').selected, false);
  assert.equal(doc.querySelector('textarea').value, 'hi');
  input.style.backgroundColor = 'red';
  input.style.setProperty('--gap', '4px');
  assert.equal(input.getAttribute('style'), 'background-color: red; --gap: 4px;');
  input.classList.add('a', 'b'); input.classList.toggle('a');
  assert.equal(input.className, 'b');
  assert.ok(input.matches('form input.b[name=q]'));
  assert.equal(input.closest('form').localName, 'form');
  let got = null;
  doc.body.addEventListener('ping', (e) => { got = e.target; });
  input.dispatchEvent(new Event('ping', { bubbles: true }));
  assert.equal(got, input);
});

test('the Kreft runtime renders on this DOM (loops, conditions, classes, pipes, escaping)', () => {
  const doc = parseDocument('<html><body><div id="app"></div></body></html>', 'http://localhost/');
  const win = { document: doc, location: new URL('http://localhost/'), navigator: { userAgent: 'test' }, console, setTimeout, clearTimeout, setInterval, clearInterval, queueMicrotask, Promise, URL, URLSearchParams, addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), requestAnimationFrame: (f) => setTimeout(f, 0) };
  win.window = win; doc.defaultView = win;
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'kreftjs.js'), 'utf8'), vm.createContext(win));
  const html = win.Kreftjs.render('<ul><li k-for="u in users" :class="{ admin: u.admin }">{ u.name | upper }</li></ul><p k-if="users.length > 1">{ users.length } users</p><p>{ evil }</p>', { users: [{ name: 'ayaan', admin: true }, { name: 'bilan' }], evil: '<script>x</script>' });
  assert.equal(html, '<ul><li class="admin">AYAAN</li><li>BILAN</li></ul><p>2 users</p><p>&lt;script&gt;x&lt;/script&gt;</p>');
});

// a tiny app: /api/me answers with the visitor named in their cookie; the page shows it
function appServer() {
  const runtime = fs.readFileSync(path.join(ROOT, 'kreftjs.js'), 'utf8');
  const seen = [];
  const page = `<!doctype html><html><head><title>Home</title><base href="/"></head><body>
<div id="app"></div>
<script src="kreftjs.js"></script>
<script>
  const me = Kreftjs.resource(() => Kreftjs.api.get('/api/me'))
  Kreftjs.app({ template: '<p id="who">{ me.data ? me.data.name : "guest" }</p><p id="other">{ other }</p>', init: () => ({ me, other: 'x' }) }).mount('#app')
  fetch('http://127.0.0.1:1/steal').catch(() => {})
</script></body></html>`;
  const server = http.createServer((req, res) => {
    seen.push({ url: req.url, cookie: req.headers.cookie || null });
    if (req.url === '/kreftjs.js') { res.writeHead(200, { 'Content-Type': 'text/javascript' }); return res.end(runtime); }
    if (req.url === '/api/me') {
      const m = /kreft_session=(\w+)/.exec(req.headers.cookie || '');
      res.writeHead(m ? 200 : 401, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify(m ? { name: m[1] === 'ayaan' ? 'Ayaan </script><b>' : m[1] } : { message: 'no' }));
    }
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(page);
  });
  return new Promise((r) => server.listen(0, '127.0.0.1', () => r({ server, seen, origin: `http://127.0.0.1:${server.address().port}` })));
}

test('the light renderer draws a page with the visitor\'s data, and keeps the data for the browser', async () => {
  const { server, seen, origin } = await appServer();
  try {
    const render = createLightRenderer({ origin, userAgent: 'kreft-ssr-test' });
    const guest = await render('/');
    assert.match(guest.html, /<p id="who">guest<\/p>/);
    assert.deepEqual(guest.data, {}, 'a 401 is not kept');
    const page = await render('/', { headers: { cookie: 'kreft_session=ayaan' } });
    assert.match(page.html, /<p id="who">Ayaan &lt;\/script&gt;&lt;b&gt;<\/p>/, 'the visitor\'s own data, escaped');
    assert.deepEqual(page.data['/api/me'], { status: 200, body: { name: 'Ayaan </script><b>' } });
    assert.equal(page.title, 'Home');
    assert.ok(page.problems.some((p) => /another site/.test(p)), 'a request to another site is not made while drawing');
    assert.ok(seen.filter((s) => s.url === '/api/me' && s.cookie === 'kreft_session=ayaan').length >= 1, 'the cookie went to this server');
    // composed: the drawn view, the data in a script block that cannot be closed early
    const html = composeLight(page.shell, page, '/');
    assert.match(html, /<div id="app" data-kreft-ssg data-kreft-ssr><p id="who">Ayaan/);
    const block = html.match(/<script type="application\/json" id="kreft-data">([^<]*)<\/script>/);
    assert.ok(block, 'the data block');
    assert.equal(JSON.parse(block[1])['/api/me'].body.name, 'Ayaan </script><b>');
    assert.doesNotMatch(block[1], /<\/script>/);
  } finally { server.close(); }
});

test('signed-in pages are drawn for that visitor alone; guest pages are shared from the cache', async () => {
  const { server, origin } = await appServer();
  const prev = process.env.KREFT_SSR;
  process.env.KREFT_SSR = 'all';
  try {
    const ssr = require('../bin/ssr.js').create({ root: ROOT, origin: () => origin, cached: true });
    assert.equal(ssr.engine, 'light');
    const a = await ssr.render('/', '', { headers: { cookie: 'kreft_session=ayaan' } });
    const b = await ssr.render('/', '', { headers: { cookie: 'kreft_session=bilan' } });
    assert.equal(a.personal, true);
    assert.match(a.html, /Ayaan/);
    assert.match(b.html, /<p id="who">bilan<\/p>/);
    assert.doesNotMatch(b.html, /Ayaan/, 'one visitor never sees another\'s page');
    const g1 = await ssr.render('/', '', { headers: {} });
    const g2 = await ssr.render('/', '', { headers: {} });
    assert.ok(!g1.personal);
    assert.equal(g1, g2, 'the guest page comes from the cache');
    assert.doesNotMatch(g1.html, /Ayaan|bilan/, 'the shared page has nobody\'s data');
    // a cookie that is not a login (analytics, or one made up to skip the cache) gets the shared guest page
    const junk = await ssr.render('/', '', { headers: { cookie: '_ga=GA1.1.1; theme=dark; kreft_session=' } });
    assert.equal(junk, g1, 'a made-up cookie cannot make the server draw the page again');
  } finally {
    if (prev === undefined) delete process.env.KREFT_SSR; else process.env.KREFT_SSR = prev;
    server.close();
  }
});

test('kreft view:clear (another process) empties the page cache of a running server within a second', async () => {
  const os = require('node:os');
  const { spawnSync } = require('node:child_process');
  const { server, origin } = await appServer();
  const app = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-viewclear-'));
  fs.mkdirSync(path.join(app, 'backend'));
  fs.mkdirSync(path.join(app, 'frontend')); // a project as kreft new makes it
  fs.writeFileSync(path.join(app, 'frontend', 'index.html'), '<div id="app"></div>');
  fs.writeFileSync(path.join(app, 'package.json'), '{"name":"t","private":true}');
  const signal = path.join(app, 'backend', 'storage', 'framework', 'views-cleared');
  const prev = process.env.KREFT_SSR;
  process.env.KREFT_SSR = 'all';
  const logged = [];
  try {
    const ssr = require('../bin/ssr.js').create({ root: ROOT, origin: () => origin, cached: true, signal, log: (l) => logged.push(l) });
    const g1 = await ssr.render('/', '', { headers: {} });
    assert.equal(await ssr.render('/', '', { headers: {} }), g1, 'cached');
    const r = spawnSync(process.execPath, [path.join(ROOT, 'bin/kreftjs.js'), 'view:clear'], { cwd: app, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /DONE/);
    assert.ok(fs.existsSync(signal), 'the signal file is written');
    await new Promise((ok) => setTimeout(ok, 1100)); // a server looks at the signal at most once a second
    const g2 = await ssr.render('/', '', { headers: {} });
    assert.notEqual(g2, g1, 'drawn again');
    assert.ok(logged.some((l) => /Pages cleared \(kreft view:clear\): 1 cached page/.test(l)), logged.join('\n'));
    assert.equal(await ssr.render('/', '', { headers: {} }), g2, 'and cached again: one clear, not a cache that never fills');
  } finally {
    if (prev === undefined) delete process.env.KREFT_SSR; else process.env.KREFT_SSR = prev;
    server.close();
    fs.rmSync(app, { recursive: true, force: true });
  }
});

test('kreft optimize:clear clears everything Kreft keeps; config:clear, route:clear and event:clear say there is nothing', () => {
  const os = require('node:os');
  const { spawnSync } = require('node:child_process');
  const app = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-optclear-'));
  try {
    fs.mkdirSync(path.join(app, 'backend', 'storage', 'cache'), { recursive: true });
    fs.mkdirSync(path.join(app, 'frontend'));
    fs.writeFileSync(path.join(app, 'frontend', 'index.html'), '<div id="app"></div>');
    fs.writeFileSync(path.join(app, 'backend', 'storage', 'cache', 'old.json'), '{}');
    fs.writeFileSync(path.join(app, 'package.json'), '{"name":"t","private":true}');
    const run = (cmd) => spawnSync(process.execPath, [path.join(ROOT, 'bin/kreftjs.js'), cmd], { cwd: app, encoding: 'utf8', env: { ...process.env, CACHE_STORE: 'file' } });
    for (const cmd of ['config:clear', 'route:clear', 'event:clear']) {
      const r = run(cmd);
      assert.equal(r.status, 0, cmd + ': ' + r.stdout + r.stderr);
      assert.match(r.stdout, /Nothing to clear/, cmd);
    }
    const r = run('optimize:clear');
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /views \(server-drawn pages\) \.* DONE/);
    assert.match(r.stdout, /config \.* nothing cached/);
    assert.ok(fs.existsSync(path.join(app, 'backend', 'storage', 'framework', 'views-cleared')), 'the pages are cleared');
    assert.ok(!fs.existsSync(path.join(app, 'backend', 'storage', 'cache', 'old.json')), 'the file cache is emptied');
    fs.mkdirSync(path.join(app, 'backend', 'storage', 'cache'), { recursive: true });
    fs.writeFileSync(path.join(app, 'backend', 'storage', 'cache', 'old.json'), '{}');
    const env = { ...process.env }; delete env.CACHE_STORE; delete env.DATABASE_URL;
    const c = spawnSync(process.execPath, [path.join(ROOT, 'bin/kreftjs.js'), 'cache:clear'], { cwd: app, encoding: 'utf8', env });
    assert.equal(c.status, 0, 'cache:clear with no database set: ' + c.stdout + c.stderr);
    assert.match(c.stdout, /DONE.*no database set/);
    assert.ok(!fs.existsSync(path.join(app, 'backend', 'storage', 'cache', 'old.json')));
  } finally { fs.rmSync(app, { recursive: true, force: true }); }
});

test('the browser uses the data the server loaded instead of asking again (once per address)', async () => {
  const doc = parseDocument('<html><body><div id="app"></div><script type="application/json" id="kreft-data">{"/api/me":{"status":200,"body":{"name":"Ayaan"}}}</script></body></html>', 'http://localhost/');
  let calls = 0;
  const win = { document: doc, location: new URL('http://localhost/'), navigator: { userAgent: 'test' }, console, setTimeout, clearTimeout, setInterval, clearInterval, queueMicrotask, Promise, URL, URLSearchParams, Headers, Response, AbortController, addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), requestAnimationFrame: (f) => setTimeout(f, 0),
    fetch: async () => { calls++; return new Response(JSON.stringify({ name: 'from network' }), { headers: { 'Content-Type': 'application/json' } }); } };
  win.window = win; doc.defaultView = win;
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'kreftjs.js'), 'utf8'), vm.createContext(win));
  const json = async (p) => JSON.stringify(await p); // objects made in the sandbox have its own Object prototype
  assert.equal(await json(win.Kreftjs.api.get('/api/me')), '{"name":"Ayaan"}');
  assert.equal(calls, 0, 'no request');
  assert.equal(doc.getElementById('kreft-data'), null, 'the block is read once and removed');
  assert.equal(await json(win.Kreftjs.api.get('/api/me')), '{"name":"from network"}', 'the second time it asks the server');
  assert.equal(calls, 1);
});

test('an animation never holds the page when the browser gives no frames (background tab, frozen webview)', async () => {
  const doc = parseDocument('<html><body><div id="app"></div></body></html>', 'http://localhost/');
  const win = { document: doc, location: new URL('http://localhost/'), navigator: { userAgent: 'test' }, console, setTimeout, clearTimeout, setInterval, clearInterval, queueMicrotask, Promise, URL, URLSearchParams, addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    requestAnimationFrame: () => 0, // frames never come
    getComputedStyle: () => ({ transitionDuration: '0s', transitionDelay: '0s', animationDuration: '0s', animationDelay: '0s' }), CustomEvent: require('../bin/ssr/dom.js').CustomEvent };
  win.window = win; doc.defaultView = win;
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'kreftjs.js'), 'utf8'), vm.createContext(win));
  const ctx = win.Kreftjs.app({ template: '<p k-if="show" k-animate="fade">bye</p><span>{ show }</span>', init: () => ({ show: true }) }).mount(doc.getElementById('app'));
  assert.match(doc.getElementById('app').innerHTML, /<p[^>]*>bye<\/p>/);
  ctx.show = false;
  await new Promise((r) => setTimeout(r, 400));
  assert.doesNotMatch(doc.getElementById('app').innerHTML, /bye/, 'the leaving element is removed without frames');
});

test('cached pages: an expired page is sent at once and drawn again behind the scenes; revalidate() draws it again now', async () => {
  const runtime = fs.readFileSync(path.join(ROOT, 'kreftjs.js'), 'utf8');
  let version = 'v1';
  const srv = http.createServer((req, res) => {
    if (req.url === '/kreftjs.js') { res.writeHead(200, { 'Content-Type': 'text/javascript' }); return res.end(runtime); }
    if (req.url === '/api/news') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ v: version })); }
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(`<!doctype html><html><head><title>N</title><base href="/"></head><body><div id="app"></div><script src="kreftjs.js"></script><script>
      const news = Kreftjs.resource(() => Kreftjs.api.get('/api/news'))
      Kreftjs.app({ template: '<p id="v">{ news.data ? news.data.v : "…" }</p>', init: () => ({ news }) }).mount('#app')
    </script></body></html>`);
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const prev = { mode: process.env.KREFT_SSR, ttl: process.env.KREFT_SSR_TTL };
  process.env.KREFT_SSR = 'all'; process.env.KREFT_SSR_TTL = '1';
  try {
    const ssr = require('../bin/ssr.js');
    const inst = ssr.create({ root: ROOT, origin: () => `http://127.0.0.1:${srv.address().port}`, cached: true });
    const shown = async () => (/<p id="v">(\w+)<\/p>/.exec((await inst.render('/', '', { headers: {} })).html) || [])[1];
    assert.equal(await shown(), 'v1');
    version = 'v2';
    assert.equal(await shown(), 'v1', 'within KREFT_SSR_TTL: the cached page');
    await new Promise((r) => setTimeout(r, 1100));
    const t = Date.now();
    assert.equal(await shown(), 'v1', 'expired: the old page at once…');
    assert.ok(Date.now() - t < 50, 'without waiting for a new drawing');
    await new Promise((r) => setTimeout(r, 400));
    assert.equal(await shown(), 'v2', '…and the next visitor gets the new one');
    version = 'v3';
    assert.ok(ssr.revalidate('/') >= 1, 'every cached copy of / (this server and any other in this process)');
    assert.equal(await shown(), 'v3', 'revalidate: drawn again on the next request');
    assert.equal(require('../server.js').revalidatePage('/nothing/here'), 0);
  } finally {
    for (const [k, v] of [['KREFT_SSR', prev.mode], ['KREFT_SSR_TTL', prev.ttl]]) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    srv.close();
  }
});
