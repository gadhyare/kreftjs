'use strict';
// kreft extension:init and kreft extension:build: a Kreft app as a Chrome, Edge and Firefox extension (Manifest V3).
// The extension itself was also loaded in Chrome and Edge by hand; these tests check the files.   Run: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { spawnSync } = require('node:child_process');

const CLI = path.join(__dirname, '..', 'bin', 'kreftjs.js');
const run = (cwd, ...args) => spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8', input: '1\n' });
const read = (dir, rel) => fs.readFileSync(path.join(dir, rel), 'utf8');
const json = (dir, rel) => JSON.parse(read(dir, rel));
const exists = (dir, rel) => fs.existsSync(path.join(dir, rel));

let base = null;
let app = null;
test.before(() => {
  base = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-extension-'));
  const made = run(base, 'new', 'tab-notes', '--no-auth');
  assert.equal(made.status, 0, made.stdout + made.stderr);
  app = path.join(base, 'tab-notes');
});
test.after(() => { if (base) fs.rmSync(base, { recursive: true, force: true }); });

// changes a file for one test and puts it back afterwards
function withFile(t, rel, change) {
  const file = path.join(app, rel);
  const original = fs.readFileSync(file, 'utf8');
  t.after(() => fs.writeFileSync(file, original));
  fs.writeFileSync(file, change(original));
}

test('extension:init writes the manifest, the pages and their routes; kreft add extension changes nothing after it', () => {
  const r = run(app, 'extension:init');
  assert.equal(r.status, 0, r.stdout + r.stderr);

  const manifest = json(app, 'extension/manifest.json');
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.name, 'Tab Notes');
  assert.equal(manifest.action.default_popup, 'popup.html');
  assert.equal(manifest.options_ui.page, 'options.html');
  assert.equal(manifest.background.service_worker, 'background.js');
  assert.deepEqual(manifest.permissions, ['storage', 'activeTab'], 'activeTab gives the popup the tab you are on, with no warning at install');
  assert.equal(manifest.browser_specific_settings.gecko.id, 'tab-notes@example.com');
  assert.equal(manifest.version, undefined, 'the version comes from package.json at build time');
  assert.deepEqual(json(app, 'extension/pages.json'), { 'popup.html': '/popup', 'options.html': '/options' });
  for (const rel of ['extension/background.js', 'extension/icon.png', 'frontend/pages/Popup.kreft', 'frontend/pages/Options.kreft']) {
    assert.ok(exists(app, rel), rel);
  }

  const routes = read(app, 'frontend/routes/web.kreft');
  assert.match(routes, /Route\.view\('\/popup', 'pages\/Popup\.kreft'\)\.layout\('none'\)/);
  assert.match(routes, /Route\.view\('\/options', 'pages\/Options\.kreft'\)/);
  assert.match(read(app, 'frontend/index.html'), /mode: \/\^https\?:\$\/\.test\(location\.protocol\) \? 'history' : 'hash'/);
  const pkg = json(app, 'package.json');
  assert.equal(pkg.scripts['extension:build'], 'kreft extension:build');

  const mine = JSON.stringify({ ...manifest, description: 'mine' }, null, 2) + '\n';
  fs.writeFileSync(path.join(app, 'extension', 'manifest.json'), mine);
  const again = run(app, 'add', 'extension');
  assert.equal(again.status, 0, again.stdout + again.stderr);
  assert.equal(read(app, 'extension/manifest.json'), mine, 'a file that is there is never overwritten');
  assert.equal(read(app, 'frontend/routes/web.kreft'), routes, 'the routes are added once');
  assert.match(again.stdout, /nothing overwritten/);
  fs.writeFileSync(path.join(app, 'extension', 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
});

test('extension:build makes a folder for Chrome and Edge and one for Firefox, each with its own manifest', () => {
  const r = run(app, 'extension:build', '--zip');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const version = json(app, 'package.json').version;
  const chrome = path.join(app, 'dist-extension', 'chrome');
  const firefox = path.join(app, 'dist-extension', 'firefox');

  const forChrome = json(chrome, 'manifest.json');
  assert.equal(forChrome.version, version);
  assert.equal(forChrome.background.service_worker, 'background.js');
  assert.equal(forChrome.browser_specific_settings, undefined, 'Chrome does not know the Firefox key');
  const forFirefox = json(firefox, 'manifest.json');
  assert.deepEqual(forFirefox.background, { scripts: ['background.js'] }, 'Firefox runs the background as a script');
  assert.equal(forFirefox.browser_specific_settings.gecko.id, 'tab-notes@example.com');

  for (const dir of [chrome, firefox]) {
    assert.match(read(dir, 'popup.html'), /<meta name="kreft-start" content="\/popup">/);
    assert.match(read(dir, 'options.html'), /<meta name="kreft-start" content="\/options">/);
    assert.match(read(dir, 'popup.html'), /<base href="popup\.html">/, '#/addresses stay on the page');
    assert.match(read(dir, 'options.html'), /<base href="options\.html">/);
    assert.match(read(dir, 'popup.html'), /<script src="kreft-extension\.js"><\/script>\s*<script src="(kreftjs|vendor\.[0-9a-f]+)\.js/, 'the start address is set before the app starts');
    assert.doesNotMatch(read(dir, 'popup.html'), /fonts\.googleapis|fonts\.gstatic/, 'no stylesheet from another site');
    for (const rel of ['background.js', 'icon.png', 'app.js', 'main.js']) assert.ok(exists(dir, rel), rel);
    for (const rel of ['index.html', 'pages.json', 'sitemap.xml', 'robots.txt', 'llms.txt', '_redirects', 'web.config', 'nginx-kreft.conf', '404.html', '.htaccess', 'sw.js']) {
      assert.ok(!exists(dir, rel), rel + ' is for websites, not for an extension');
    }
    const runtime = fs.readdirSync(dir).find((f) => /^(kreftjs|vendor\.[0-9a-f]+)\.js$/.test(f));
    assert.match(read(dir, runtime), /"extension"/, 'built for an extension');
  }
  assert.match(r.stdout, /fonts\.googleapis\.com/, 'says which stylesheet it left out');

  for (const browser of ['chrome', 'firefox']) {
    const zip = fs.readFileSync(path.join(app, 'dist-extension', `tab-notes-${version}-${browser}.zip`));
    assert.equal(zip.subarray(0, 2).toString(), 'PK');
    assert.ok(zip.includes(Buffer.from('manifest.json')) && !zip.includes(Buffer.from(browser + '/manifest.json')), 'the manifest is at the top of the zip');
  }
});

test('the start script opens each page at its own address, and keeps an address that is there', () => {
  const code = read(path.join(app, 'dist-extension', 'chrome'), 'kreft-extension.js');
  const page = (hash) => {
    const went = [];
    const meta = { getAttribute: () => '/options' };
    vm.runInNewContext(code, { document: { querySelector: () => meta }, location: { hash, pathname: '/options.html', search: '' }, history: { replaceState: (a, b, url) => went.push(url) } });
    return went;
  };
  assert.deepEqual(page(''), ['/options.html#/options'], 'the file name stays, so a reload finds the page');
  assert.deepEqual(page('#/options/advanced'), []);
});

test('--api-url lets the extension reach that server, in the built manifest only', () => {
  const before = read(app, 'extension/manifest.json');
  const r = run(app, 'extension:build', '--api-url', 'https://api.example.com/v1');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  for (const browser of ['chrome', 'firefox']) {
    assert.deepEqual(json(path.join(app, 'dist-extension', browser), 'manifest.json').host_permissions, ['https://api.example.com/*']);
  }
  assert.equal(read(app, 'extension/manifest.json'), before);
  assert.match(read(app, '.env'), /^PUBLIC_API_URL=https:\/\/api\.example\.com\/v1$/m);
});

test('a script from another site stops the build, with the address and the fix', (t) => {
  withFile(t, 'frontend/index.html', (html) => html.replace('</head>', '  <script src="https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4" defer></script>\n</head>'));
  const r = run(app, 'extension:build');
  assert.notEqual(r.status, 0);
  assert.match(r.stdout + r.stderr, /https:\/\/cdn\.jsdelivr\.net\/npm\/@tailwindcss\/browser@4/);
  assert.match(r.stdout + r.stderr, /Manifest V3/);
});

test('a page the manifest names that is not in pages.json or extension/ stops the build, naming it', (t) => {
  withFile(t, 'extension/manifest.json', (text) => text.replace('"popup.html"', '"panel.html"'));
  const r = run(app, 'extension:build');
  assert.notEqual(r.status, 0);
  assert.match(r.stdout + r.stderr, /panel\.html/);
  assert.match(r.stdout + r.stderr, /extension\/pages\.json/);
});

test('a side panel becomes a Firefox sidebar', (t) => {
  withFile(t, 'extension/manifest.json', (text) => JSON.stringify({ ...JSON.parse(text), side_panel: { default_path: 'popup.html' }, permissions: ['storage', 'activeTab', 'sidePanel'] }));
  const r = run(app, 'extension:build');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const forChrome = json(path.join(app, 'dist-extension', 'chrome'), 'manifest.json');
  assert.deepEqual(forChrome.side_panel, { default_path: 'popup.html' });
  const forFirefox = json(path.join(app, 'dist-extension', 'firefox'), 'manifest.json');
  assert.equal(forFirefox.side_panel, undefined);
  assert.deepEqual(forFirefox.sidebar_action, { default_panel: 'popup.html' });
  assert.deepEqual(forFirefox.permissions, ['storage', 'activeTab'], 'Firefox does not know the sidePanel permission');
});
