'use strict';
// An app built for a desktop, phone or TV shell does not start in a plain web browser; it starts inside its shell.
// A web build runs anywhere. kreft dev for a shell runs in the browser under a notice.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

let JSDOM = null;
try { ({ JSDOM } = require('jsdom')); } catch (_) { /* not installed */ }
const needDom = JSDOM ? {} : { skip: 'jsdom is not installed' };

const ROOT = path.join(__dirname, '..');
const CLI = path.join(ROOT, 'bin', 'kreftjs.js');
const w = (f, t) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); };

let dir = null;
const dists = {};
function app(lang = 'en') {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-target-'));
  fs.copyFileSync(path.join(ROOT, 'kreftjs.js'), path.join(d, 'kreftjs.js'));
  w(path.join(d, 'index.html'), `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><title>Target</title></head><body><div id="app"></div>
<script src="kreftjs.js"></script>
<script>window.mounted = !!Kreftjs.app('App.kreft').mount('#app')</script></body></html>`);
  w(path.join(d, 'App.kreft'), 'state n = 1\n\n<view><h1 class="home">Hello { n }</h1></view>\n');
  return d;
}
function build(target, extra = []) {
  const out = path.join(dir, 'dist-' + (target || 'default'));
  const r = spawnSync(process.execPath, [CLI, 'build', dir, '--out', out, '--no-minify', ...(target ? ['--target', target] : []), ...extra], { encoding: 'utf8' });
  return { r, out };
}

test.before(() => {
  dir = app();
  for (const t of [null, 'web', 'electron', 'tauri', 'desktop', 'mobile', 'harmony', 'tv', 'extension']) {
    const { r, out } = build(t);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    dists[t || 'default'] = out;
  }
});
test.after(() => { if (dir) fs.rmSync(dir, { recursive: true, force: true }); });

// open a built app: shell sets the globals a native shell gives the page before its scripts run
function open(dist, { shell = {}, url = 'http://localhost/', ua } = {}) {
  const dom = new JSDOM(fs.readFileSync(path.join(dist, 'index.html'), 'utf8').replace(/<script\b[^>]*><\/script>/g, ''), { runScripts: 'outside-only', url });
  const win = dom.window;
  if (ua) Object.defineProperty(win.navigator, 'userAgent', { get: () => ua });
  const warns = [];
  win.console.warn = (...a) => warns.push(a.join(' '));
  Object.assign(win, shell);
  win.eval(fs.readFileSync(path.join(dist, 'kreftjs.js'), 'utf8'));
  win.eval(fs.readFileSync(path.join(dist, 'app.js'), 'utf8'));
  win.eval(fs.readFileSync(path.join(dist, 'main.js'), 'utf8'));
  const doc = win.document;
  return {
    win, warns,
    mounted: Boolean(doc.querySelector('h1.home')),
    refused: doc.querySelector('[data-kreft-not-in-browser]'),
    notice: doc.querySelector('[data-kreft-dev-target]'),
  };
}

const capacitor = (native) => ({ Capacitor: { isNativePlatform: () => native, getPlatform: () => (native ? 'android' : 'web') } });
const SHELLS = {
  electron: [{ shell: { kreftDesktop: {} } }, { ua: 'Mozilla/5.0 (Macintosh) AppleWebKit/537.36 Chrome/128.0 Electron/32.0.0 Safari/537.36' }],
  tauri: [{ shell: { __TAURI_INTERNALS__: {} } }],
  desktop: [{ shell: { __KREFT_ELECTRON__: true } }, { shell: { __TAURI__: {} } }],
  mobile: [{ shell: capacitor(true) }],
  harmony: [{ url: 'resource://rawfile/index.html' }],
  extension: [{ url: 'chrome-extension://abcdefghijklmnop/popup.html' }, { url: 'moz-extension://0a1b2c3d-1111-2222-3333-444455556666/popup.html' }, { url: 'safari-web-extension://0A1B2C3D/popup.html' }],
  tv: [{ shell: capacitor(true) }, { shell: { webOS: {} } }, { shell: { tizen: {} } }],
};

test('the build writes its target into the framework file, once', () => {
  const src = fs.readFileSync(path.join(ROOT, 'kreftjs.js'), 'utf8');
  assert.equal(src.match(/const BUILD_TARGET = '';/g).length, 1, 'the source runtime is not built for anything');
  assert.match(fs.readFileSync(path.join(dists.default, 'kreftjs.js'), 'utf8'), /const BUILD_TARGET = "web";/, 'a plain build is a web build');
  assert.match(fs.readFileSync(path.join(dists.electron, 'kreftjs.js'), 'utf8'), /const BUILD_TARGET = "electron";/);
  assert.match(fs.readFileSync(path.join(dists.harmony, 'kreftjs.js'), 'utf8'), /const BUILD_TARGET = "harmony";/);
});

test('minified, the target is still there', () => {
  const min = path.join(dir, 'dist-min');
  const m = spawnSync(process.execPath, [CLI, 'build', dir, '--out', min, '--target', 'mobile'], { encoding: 'utf8' });
  assert.equal(m.status, 0, m.stdout + m.stderr);
  const src = fs.readFileSync(path.join(min, 'kreftjs.js'), 'utf8');
  assert.match(src, /"mobile"/);
  assert.doesNotMatch(src, /BUILD_TARGET = ''/);
});

test('a wrong target, or --prerender for a shell, stops the build', () => {
  let { r } = build('watch');
  assert.notEqual(r.status, 0);
  assert.match(r.stdout + r.stderr, /--target must be one of: web, electron, tauri, desktop, mobile, harmony, tv, extension/);
  ({ r } = build('electron', ['--prerender']));
  assert.notEqual(r.status, 0);
  assert.match(r.stdout + r.stderr, /--prerender is for websites/);
});

test('a web app runs in a plain browser and in every shell', needDom, () => {
  for (const key of ['default', 'web']) {
    const o = open(dists[key]);
    assert.ok(o.mounted, key + ' build mounts in a browser');
    assert.equal(o.refused, null);
    assert.equal(o.notice, null);
    assert.equal(o.win.Kreftjs.target, 'web');
    assert.equal(o.win.Kreftjs.shell, null);
  }
  assert.ok(open(dists.web, { shell: { kreftDesktop: {} } }).mounted, 'a web build also runs in Electron');
  assert.ok(open(dists.web, { shell: capacitor(true) }).mounted, 'and in the phone app');
});

for (const target of Object.keys(SHELLS)) {
  test(`a ${target} app is refused in a plain browser and does not mount`, needDom, () => {
    const o = open(dists[target]);
    assert.equal(o.mounted, false, 'the app is not mounted');
    assert.equal(o.win.mounted, false, 'mount() returns nothing');
    assert.ok(o.refused, 'the page says what the app is for');
    assert.equal(o.refused.getAttribute('data-kreft-not-in-browser'), target);
    assert.match(o.refused.querySelector('h1').textContent, /desktop app|phone app|HarmonyOS app|TV app|browser extension/);
    assert.equal(o.win.document.getElementById('app'), null, 'the app container is gone');
    assert.ok(o.warns.some((m) => m.includes(`built for "${target}"`)));
    assert.equal(o.win.Kreftjs.target, target);
  });

  test(`a ${target} app runs inside its shell`, needDom, () => {
    for (const env of SHELLS[target]) {
      const o = open(dists[target], env);
      assert.ok(o.mounted, `${target} mounts with ${JSON.stringify(env.shell || env.url || env.ua)}`);
      assert.equal(o.refused, null);
      assert.equal(o.notice, null, 'no development notice in a built app');
    }
  });
}

test('the wrong shell is not enough: a phone app in Electron, a desktop app in a browser that loaded Capacitor', needDom, () => {
  assert.equal(open(dists.mobile, { shell: { kreftDesktop: {} } }).mounted, false);
  assert.equal(open(dists.electron, { shell: { __TAURI_INTERNALS__: {} } }).mounted, false);
  assert.equal(open(dists.mobile, { shell: capacitor(false) }).mounted, false, '@capacitor/core in a browser is not the native app');
  assert.equal(open(dists.harmony, { url: 'file:///Users/me/app/dist/index.html' }).mounted, false, 'opening the file from disk is a browser');
});

test('a built app ignores a page that claims to be in kreft dev', needDom, () => {
  const o = open(dists.electron, { shell: { __KREFT_TARGET__: { target: 'web', dev: true } } });
  assert.equal(o.mounted, false);
  assert.ok(o.refused);
});

test('the page speaks the app language (Arabic)', needDom, () => {
  const d = app('ar');
  try {
    const out = path.join(d, 'dist');
    const r = spawnSync(process.execPath, [CLI, 'build', d, '--out', out, '--no-minify', '--target', 'mobile'], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const o = open(out);
    assert.equal(o.refused.getAttribute('dir'), 'rtl');
    assert.equal(o.refused.querySelector('h1').textContent, 'هذا تطبيق للهاتف');
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});

test('the refusal page is shown even when the app code never calls mount()', needDom, () => {
  const html = '<!doctype html><html><head></head><body><div id="app">secret</div></body></html>';
  const dom = new JSDOM(html, { runScripts: 'outside-only', url: 'http://localhost/' });
  dom.window.eval(fs.readFileSync(path.join(dists.tauri, 'kreftjs.js'), 'utf8'));
  assert.ok(dom.window.document.querySelector('[data-kreft-not-in-browser="tauri"]'));
  assert.doesNotMatch(dom.window.document.body.textContent, /secret/);
});

// kreft dev: the runtime is not built; the dev server tells the page its target (window.__KREFT_TARGET__)
function devOpen(told, shell = {}) {
  const dom = new JSDOM('<!doctype html><html><body><div id="app"><h1 class="home">Hi</h1></div></body></html>', { runScripts: 'outside-only', url: 'http://localhost:8000/' });
  Object.assign(dom.window, shell, told ? { __KREFT_TARGET__: told } : {});
  dom.window.eval(fs.readFileSync(path.join(ROOT, 'kreftjs.js'), 'utf8'));
  dom.window.Kreftjs.app({}).mount('#app');
  const doc = dom.window.document;
  return { mounted: Boolean(doc.querySelector('h1.home')), notice: doc.querySelector('[data-kreft-dev-target]'), refused: doc.querySelector('[data-kreft-not-in-browser]'), K: dom.window.Kreftjs };
}

test('kreft dev for a shell: the app runs in a browser, under a notice; in its shell, without one', needDom, () => {
  for (const target of Object.keys(SHELLS)) {
    const o = devOpen({ target, dev: true });
    assert.ok(o.mounted, target + ' runs in kreft dev');
    assert.equal(o.refused, null);
    assert.ok(o.notice, 'with a notice');
    assert.match(o.notice.textContent, /Development preview: .*the built app will not start in a browser/);
    assert.equal(o.K.target, target);
  }
  const inShell = devOpen({ target: 'electron', dev: true }, { kreftDesktop: {} });
  assert.ok(inShell.mounted);
  assert.equal(inShell.notice, null);
  const plain = devOpen(null);
  assert.ok(plain.mounted);
  assert.equal(plain.notice, null, 'a web app in kreft dev has no notice');
  assert.equal(devOpen({ target: 'nonsense' }).notice, null, 'an unknown target is the web');
});

test('Kreftjs.render still works in an app that is refused here', needDom, () => {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { runScripts: 'outside-only', url: 'http://localhost/' });
  dom.window.eval(fs.readFileSync(path.join(dists.electron, 'kreftjs.js'), 'utf8'));
  assert.match(dom.window.Kreftjs.render('<p>{ a }</p>', { a: 'x' }), /<p>x<\/p>/);
});

test('the shell builds and dev servers say their target', () => {
  const read = (f) => fs.readFileSync(path.join(ROOT, 'bin', f), 'utf8');
  assert.match(read('electron.js'), /'build', '--base', '\.\/', '--no-deploy', \.\.\.split\.site, '--target', 'electron'\]/, 'last, so it cannot be overridden');
  assert.match(read('tauri.js'), /\.\.\.forBuild, '--target', 'tauri'\]/);
  assert.match(read('mobile.js'), /'--no-htaccess', '--target', 'mobile'\]/);
  assert.match(read('harmony.js'), /'--no-htaccess', '--target', 'harmony'\]/);
  assert.match(read('extension.js'), /'--no-seo', '--target', 'extension'\]/, 'last, so it cannot be overridden');
  assert.match(read('electron.js'), /KREFT_TARGET: 'electron'/);
  assert.match(read('tauri.js'), /KREFT_TARGET: 'tauri'/);
  assert.match(read('mobile.js'), /KREFT_TARGET: 'mobile'/);
  assert.match(read('kreftjs.js'), /window\.__KREFT_TARGET__ = /);
});

test('the template runtime is the same file', () => {
  assert.equal(fs.readFileSync(path.join(ROOT, 'kreftjs.js'), 'utf8'), fs.readFileSync(path.join(ROOT, 'templates', 'app', 'frontend', 'kreftjs.js'), 'utf8'));
});

test('a JSON import is inlined at build time, because a browser refuses a JSON module', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-json-'));
  fs.copyFileSync(path.join(ROOT, 'kreftjs.js'), path.join(d, 'kreftjs.js'));
  w(path.join(d, 'index.html'), '<!doctype html><html><body><div id="app"></div><script src="kreftjs.js"></script><script>Kreftjs.app("App.kreft").mount("#app")</script></body></html>');
  w(path.join(d, 'data', 'goods.json'), '{"title":"Market","items":[{"name":"Tomato"}]}');
  w(path.join(d, 'App.kreft'), "import goods from './data/goods.json'\n\n<view><h1>{goods.title} · {goods.items.length}</h1></view>\n");
  const out = path.join(d, 'dist');
  const r = spawnSync(process.execPath, [CLI, 'build', d, '--out', out, '--no-minify'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const code = fs.readFileSync(path.join(out, 'App.js'), 'utf8');
  assert.match(code, /Object\.assign\(\{ default: /, 'the JSON is a value in the page module');
  assert.ok(!/__import\(.*goods\.json/.test(code), 'no JSON module import is left for the browser');
  assert.ok(code.includes('Market') && code.includes('Tomato'), 'the data itself is inside the build');
  fs.rmSync(d, { recursive: true, force: true });
});
