// The phone UI kit: edge components, Kreftjs.native, edge.css, the mobile layout, icons and splash
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const zlib = require('zlib');
const { spawnSync } = require('child_process');

const root = path.join(__dirname, '..');
const kit = path.join(root, 'templates', 'mobile');
const cli = path.join(root, 'bin', 'kreftjs.js');
const run = (args, cwd) => spawnSync(process.execPath, [cli, ...args], { cwd, encoding: 'utf8' });
const read = (...p) => fs.readFileSync(path.join(...p), 'utf8');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-ui-'));
const comps = fs.readdirSync(path.join(kit, 'edge')).filter((f) => f.endsWith('.kreft'));
const kebab = (n) => n.replace(/\.kreft$/, '').replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase();

function app(flags = []) {
  const dir = tmp();
  const r = run(['new', 'a1', '--js', ...flags], dir);
  assert.strictEqual(r.status, 0, r.stdout + r.stderr);
  return path.join(dir, 'a1');
}

test('the map and the web view demos need no key and no page that refuses to be framed', () => {
  // the map: OpenStreetMap tiles drawn by Kreft itself, the free service with attribution — no CARTO, no key
  const map = read(kit, 'edge', 'EdgeMap.kreft');
  assert.match(map, /tile\.openstreetmap\.org/, 'the map draws OpenStreetMap tiles');
  assert.ok(!/cartocdn|basemaps\.carto/i.test(map), 'the map uses no provider that asks for a key');
  assert.ok(!/api[_-]?key/i.test(map), 'the map needs no API key');
  assert.match(map, /© OpenStreetMap contributors/, 'OpenStreetMap is credited');

  // the demos: kreftjs.com refuses to be framed (X-Frame-Options), so it goes in the native browser, not an iframe
  const gallery = read(kit, 'pages', 'EdgeGallery.kreft');
  assert.match(gallery, /<edge-web-view src="web-demo\.html"/, 'the web view shows a page the app serves itself');
  assert.ok(!/<edge-web-view src="https?:/.test(gallery), 'the web view demo needs no network');
  assert.ok(fs.existsSync(path.join(kit, 'web-demo.html')), 'that page is in the kit');
  assert.ok(!/<edge-web-view src="https:\/\/kreftjs\.com/.test(gallery), 'the web view demo does not embed a site that refuses frames');
  assert.ok(!/browser\.open\('https:\/\/kreftjs\.com'[^)]*embed: true/.test(gallery), 'the in-app sheet opens a page that can be framed');
  assert.match(gallery, /kreft mobile:plugin scanner/, 'the scanner says which plugin gives it a camera');

  const layout = read(kit, 'layouts', 'mobile.kreft');
  assert.ok(!/browser\.open\('https:\/\/kreftjs\.com'[^)]*embed: true/.test(layout), 'the sidebar browser opens a page that can be framed');
});

test('the top bar keeps one left icon: Menu on a phone root, Back on a subpage, neither under the rail', () => {
  const layout = read(kit, 'layouts', 'mobile.kreft');
  assert.match(layout, /state wide = .*matchMedia\('\(min-width: 840px\)'\)/, 'the layout watches the rail breakpoint');
  assert.match(layout, /wideQuery\.addEventListener\('change', onWide\)/, 'and follows a fold or unfold');
  assert.match(layout, /window\.addEventListener\('resize', onResize/, 'and a WebView that only sends resize');
  assert.match(layout, /derive leftButtons = \(wide \|\| showBack\) \? edge\.top\.left\.filter/, 'the menu leaves when Back or the rail is there');
  assert.match(layout, /left=\{leftButtons\}/, 'the bar renders the filtered list');
  assert.ok(!/left=\{edge\.top\.left\}/.test(layout), 'the raw menu list is never passed to the bar');
});

/* ---------------- the components themselves ---------------- */

test('there are 44 edge components, and each one starts with a comment that says how to use it', () => {
  assert.strictEqual(comps.length, 44);
  for (const c of comps) assert.match(read(kit, 'edge', c), /^<!--[\s\S]*?-->/, c);
});

test('every edge component is in the docs', () => {
  const docs = read(root, 'docs', 'README.md');
  for (const c of comps) assert.ok(docs.includes('`' + kebab(c) + '`') || docs.includes('<' + kebab(c)), kebab(c) + ' is not in docs/README.md');
});

test('the mistakes I made once are never made again (lint over every component)', () => {
  const uiClasses = new Set(read(root, 'templates', 'app', 'frontend', 'ui.css').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\{[^}]*\}/g, '{}').match(/\.[a-zA-Z_][\w-]*/g).map((c) => c.slice(1)));
  for (const c of comps) {
    const src = read(kit, 'edge', c);
    const [script] = src.split('<view>');
    const view = src.split('<view>')[1].split('</view>')[0];
    const css = (src.split('<style scoped>')[1] || '').split('</style>')[0];
    assert.ok(!/k-else-if/.test(src), c + ': k-else-if is not a directive, use k-elif');
    assert.ok(!/\$router\.push/.test(src), c + ': the router method is go()');
    assert.ok(!/>\s*:deep\(\*\)/.test(css), c + ': `> :deep(*)` compiles to broken CSS; style slotted children from script');
    for (const m of view.matchAll(/k-ref="(\w+)"/g)) assert.match(script, new RegExp('^state ' + m[1] + ' = null', 'm'), c + ': k-ref="' + m[1] + '" needs `state ' + m[1] + ' = null`, not let');
    for (const tag of view.match(/<(button|input|select|textarea)\b[^>]*>/g) || []) assert.ok(tag.includes('data-edge'), c + ': ' + tag.slice(0, 40) + ' needs data-edge (keeps ui.css from leaking in)');
    for (const tag of view.match(/<[a-z][^>]*>/gi) || []) {
      assert.ok(!/\sstyle="/.test(tag), c + ': a style="" attribute breaks a strict CSP, bind :style instead');
      assert.ok(!(/(?<![:\w-])class="[^"]*\{/.test(tag) && /\s:class=/.test(tag)), c + ': class="…{x}…" together with :class loses the static part: ' + tag.slice(0, 60));
    }
    const own = new Set((css.replace(/\{[^}]*\}/g, '{}').match(/\.[a-zA-Z_][\w-]*/g) || []).map((x) => x.slice(1)));
    const clash = [...own].filter((x) => uiClasses.has(x));
    assert.deepStrictEqual(clash, [], c + ': these class names are also global classes in ui.css: ' + clash);
  }
});

test('the gallery shows every component', () => {
  const g = read(kit, 'pages', 'EdgeGallery.kreft');
  const missing = comps.map(kebab).filter((t) => !g.includes('<' + t) && !['edge-shell', 'edge-top-bar', 'edge-bottom-nav'].includes(t));
  assert.deepStrictEqual(missing, [], 'only the shell and the two bars (the layout shows them) may be missing from the gallery: ' + missing);
});

/* ---------------- installing the kit ---------------- */

test('kreft new --mobile: kit, layout, gallery, native plugins; every template compiles', () => {
  const dir = app(['--mobile', '--no-auth']);
  const f = path.join(dir, 'frontend');
  assert.strictEqual(fs.readdirSync(path.join(f, 'components', 'edge')).length, 44);
  const html = read(f, 'index.html');
  assert.match(html, /<link rel="stylesheet" href="edge\.css">/);
  assert.match(html, /<script src="kreftjs-native\.js"><\/script>/);
  assert.match(html, /layout: 'mobile'/);
  assert.ok(html.includes(".components('edge-', 'components/edge/')"), 'index.html uses one-line auto-registration');
  assert.doesNotMatch(html, /\.component\('EdgeAccordion'/, 'index.html should not repeat 43 manual Edge component lines');
  assert.match(read(f, 'routes', 'web.kreft'), /Route\.view\('\/edge', 'pages\/EdgeGallery\.kreft'\)/);
  assert.match(read(f, 'routes', 'web.kreft'), /Route\.view\('\/', 'pages\/Home\.kreft'\)\.layout\('mobile'\)/);
  // Auth apps also keep auth routes inside the mobile layout (so top/bottom/sidebar never disappear)
  const withAuth = app(['--mobile']);
  assert.match(read(withAuth, 'frontend', 'routes', 'web.kreft'), /Route\.layout\('mobile'\)\.group\(/);
  assert.doesNotMatch(read(withAuth, 'frontend', 'routes', 'web.kreft'), /Route\.layout\('guest'\)\.group\(/);
  const layout = read(f, 'layouts', 'mobile.kreft');
  assert.match(layout, /label: 'Home'/);
  assert.doesNotMatch(layout, /\/dashboard|\/profile|\/users/, 'a --no-auth app has no such pages');
  const pkg = JSON.parse(read(dir, 'package.json'));
  for (const p of require('../bin/mobile.js').PLUGINS) assert.ok(pkg.dependencies['@capacitor/' + p], p);
  const b = run(['build'], dir);
  assert.strictEqual(b.status, 0, b.stdout + b.stderr);
  const distFiles = fs.readdirSync(path.join(dir, 'dist'));
  assert.ok((distFiles.includes('kreftjs-native.js') || distFiles.some((x) => /^bridge\.[0-9a-f]{8}\.js$/.test(x))) && distFiles.includes('edge.css'));
  // Gallery-only Edge components (like EdgeCanvas) are split out of app.js into lazy chunks
  const appJs = read(dir, 'dist', 'app.js');
  assert.ok(!appJs.includes('__define("components/edge/EdgeCanvas.kreft"'), 'gallery-only EdgeCanvas must not be defined inside app.js');
  assert.ok(fs.existsSync(path.join(dir, 'dist', 'components', 'edge', 'EdgeCanvas.js')), 'EdgeCanvas emitted as lazy chunk');
  // Removing EdgeGallery tree-shakes unused Edge components out of dist/ completely
  fs.rmSync(path.join(f, 'pages', 'EdgeGallery.kreft'), { force: true });
  const b2 = run(['build'], dir);
  assert.strictEqual(b2.status, 0, b2.stdout + b2.stderr);
  assert.ok(!read(dir, 'dist', 'app.js').includes('EdgeCanvas'), 'pruned EdgeCanvas absent from app.js');
  assert.ok(!fs.existsSync(path.join(dir, 'dist', 'components', 'edge', 'EdgeCanvas.js')), 'pruned EdgeCanvas has no chunk');
});

test('kreft new --mobile --empty: clean blank starter without demo gallery/tasks and tree-shaken build', () => {
  const dir = app(['--mobile', '--empty', '--no-auth']);
  const f = path.join(dir, 'frontend');
  assert.ok(!fs.existsSync(path.join(f, 'pages', 'EdgeGallery.kreft')), 'no demo gallery in empty template');
  assert.ok(!fs.existsSync(path.join(f, 'pages', 'Todos.kreft')), 'no demo todos in empty template');
  assert.ok(!fs.existsSync(path.join(f, 'components', 'HomeMobile.kreft')), 'no demo HomeMobile in empty template');
  assert.ok(!fs.existsSync(path.join(f, 'web-demo.html')), 'no web-demo.html in empty template');
  assert.match(read(f, 'pages', 'Home.kreft'), /Edit <code>frontend\/pages\/Home\.kreft<\/code>/);
  assert.doesNotMatch(read(f, 'routes', 'web.kreft'), /EdgeGallery|Todos/);
  const b = run(['build'], dir);
  assert.strictEqual(b.status, 0, b.stdout + b.stderr);
  assert.ok(!read(dir, 'dist', 'app.js').includes('EdgeCanvas'), 'unused Edge components are tree-shaken');
  assert.ok(!fs.existsSync(path.join(dir, 'dist', 'components', 'edge', 'EdgeCanvas.js')));
});

test('kreft new --mobile --offline: local SQLite only with no backend/ or server.js', () => {
  const dir = app(['--mobile', '--offline']);
  const f = path.join(dir, 'frontend');
  assert.ok(!fs.existsSync(path.join(dir, 'backend')), 'no backend/ folder in offline SQLite mode');
  assert.ok(!fs.existsSync(path.join(dir, 'server.js')), 'no server.js in offline SQLite mode');
  assert.doesNotMatch(read(dir, '.env'), /^DATABASE_URL=/m, 'no server DATABASE_URL in .env');
  assert.ok(JSON.parse(read(dir, 'package.json')).dependencies['@capacitor-community/sqlite'], 'sqlite plugin included');
  assert.match(read(f, 'pages', 'Home.kreft'), /Kreftjs\.native\.db\.migrate/);
  const b = run(['build'], dir);
  assert.strictEqual(b.status, 0, b.stdout + b.stderr);
  assert.ok(fs.existsSync(path.join(dir, 'dist', 'index.html')));
  assert.ok(!fs.existsSync(path.join(dir, 'dist', 'components', 'edge', 'EdgeCanvas.js')), 'unused Edge components tree-shaken');
});

test('kreft new --mobile --offline --empty --auth: local SQLite login, register, profile and dashboard with zero server', async () => {
  const dir = app(['--mobile', '--offline', '--empty', '--auth']);
  const f = path.join(dir, 'frontend');
  assert.ok(!fs.existsSync(path.join(dir, 'backend')), 'no backend/ folder');
  assert.ok(!fs.existsSync(path.join(dir, 'server.js')), 'no server.js');
  assert.doesNotMatch(read(dir, '.env'), /^DATABASE_URL=/m, 'server db-api must not intercept /api/login');
  assert.ok(JSON.parse(read(dir, 'package.json')).dependencies['@capacitor-community/sqlite']);
  assert.ok(fs.existsSync(path.join(f, 'offline-auth.js')), 'offline-auth.js installed');
  assert.match(read(f, 'index.html'), /<script src="offline-auth\.js"><\/script>/);
  assert.match(read(f, 'pages', 'Home.kreft'), /Kreftjs\.native\.db\.open\(\)/, 'empty offline home initializes local SQLite');
  assert.strictEqual(run(['mobile:setup'], dir).status, 0, 'mobile:setup succeeds on offline app');
  const b = run(['build'], dir);
  assert.strictEqual(b.status, 0, b.stdout + b.stderr);
  assert.ok(fs.existsSync(path.join(dir, 'dist', 'offline-auth.js')), 'offline-auth.js copied into dist/');

  // Flag order independence: --auth before --offline produces the same offline auth setup
  const dir2 = app(['--mobile', '--auth', '--offline', '--empty']);
  assert.ok(fs.existsSync(path.join(dir2, 'frontend', 'offline-auth.js')));

  // Run kreftjs.js + kreftjs-native.js + offline-auth.js in a browser-shaped VM and exercise login/register/CRUD
  const storage = {};
  const ls = {
    getItem: (k) => (k in storage ? storage[k] : null),
    setItem: (k, v) => { storage[k] = String(v); },
    removeItem: (k) => { delete storage[k]; },
  };
  const node = () => ({ setAttribute() {}, getAttribute: () => null, remove() {}, className: '', style: { setProperty() {} }, classList: { add() {}, remove() {}, toggle() {} }, appendChild() {}, addEventListener() {}, click() {} });
  const vmCtx = vm.createContext({
    console, setTimeout, clearTimeout, URL, URLSearchParams, Uint8Array, Array, Object, Promise, Math, Date, Number, String, Boolean, RegExp, JSON, encodeURIComponent, decodeURIComponent, escape, unescape, btoa: (s) => Buffer.from(s, 'binary').toString('base64'), atob: (s) => Buffer.from(s, 'base64').toString('binary'),
    localStorage: ls, location: { href: 'http://localhost/', origin: 'http://localhost' }, navigator: { userAgent: 'Android', onLine: false, language: 'en' }, screen: { width: 390, height: 844 }, history: { length: 1, back() {} },
    document: { readyState: 'complete', baseURI: 'http://localhost/', cookie: '', documentElement: node(), body: node(), head: node(), createElement: node, querySelector: () => null, getElementById: () => null, addEventListener() {}, removeEventListener() {} },
    getComputedStyle: () => ({ paddingTop: '0px', paddingRight: '0px', paddingBottom: '0px', paddingLeft: '0px' }),
    addEventListener() {}, removeEventListener() {}, requestAnimationFrame: (fn) => fn(),
  });
  vmCtx.window = vmCtx;
  vmCtx.globalThis = vmCtx;
  vm.runInContext(read(root, 'kreftjs.js'), vmCtx);
  vm.runInContext(read(kit, 'kreftjs-native.js'), vmCtx);
  vm.runInContext(read(kit, 'offline-auth.js'), vmCtx);

  const api = vmCtx.Kreftjs.api;
  await assert.rejects(() => api.post('/api/login', { email: 'test@example.com', password: 'wrong' }), (e) => e.status === 422 && /credentials/.test(e.message));
  const loginRes = await api.post('/api/login', { email: 'test@example.com', password: 'password' });
  assert.strictEqual(loginRes.user.email, 'test@example.com');
  assert.strictEqual(loginRes.user.is_admin, true);

  const me = await api.get('/api/user');
  assert.strictEqual(me.email, 'test@example.com');

  const stats = await api.get('/api/admin/stats');
  assert.strictEqual(stats.users, 1);

  await api.post('/api/logout');
  await assert.rejects(() => api.get('/api/user'), (e) => e.status === 401);

  const regRes = await api.post('/api/register', { name: 'Amina', email: 'amina@example.com', password: 'strongpassword', password_confirmation: 'strongpassword' });
  assert.strictEqual(regRes.user.name, 'Amina');
  const updated = await api.patch('/api/profile', { name: 'Amina H.', email: 'amina@example.com' });
  assert.strictEqual(updated.name, 'Amina H.');

  const rows = await vmCtx.Kreftjs.native.db.query('SELECT email FROM users ORDER BY id ASC');
  assert.strictEqual(rows.length, 2);
});

test('with auth the bottom bar gates dashboard, users and profile behind login', () => {
  const layout = read(app(['--mobile', '--auth']), 'frontend', 'layouts', 'mobile.kreft');
  for (const to of ['/dashboard', '/users', '/profile']) assert.ok(layout.includes(`to: '${to}', auth: true`), to);
  assert.ok(layout.includes("to: '/login', guest: true"), 'guests see Sign in');
  assert.ok(layout.includes('visibleBottomItems'), 'bottom bar filters by signedIn');
});

test('--mobile with --electron keeps the dashboard layout; the phone home page draws its own bars', () => {
  const f = path.join(app(['--mobile', '--electron', '--no-auth']), 'frontend');
  assert.doesNotMatch(read(f, 'index.html'), /layout: 'mobile'/);
  assert.ok(!fs.existsSync(path.join(f, 'layouts', 'mobile.kreft')));
  const m = read(f, 'components', 'HomeMobile.kreft');
  assert.match(m, /<edge-shell>/);
  assert.match(m, /<edge-bottom-nav items=\{tabs\}/);
});

test('mobile:ui adds the kit to an existing app, once, and --layout / --gallery add the rest', () => {
  const dir = app(['--no-auth']);
  const f = path.join(dir, 'frontend');
  assert.ok(!fs.existsSync(path.join(f, 'components', 'edge')));
  assert.strictEqual(run(['mobile:ui'], dir).status, 0);
  const once = read(f, 'index.html');
  assert.strictEqual(run(['mobile:ui'], dir).status, 0);
  assert.strictEqual(read(f, 'index.html'), once, 'a second run changes nothing');
  assert.doesNotMatch(once, /layout: 'mobile'/);
  assert.strictEqual(run(['mobile:ui', '--layout', '--gallery'], dir).status, 0);
  assert.match(read(f, 'index.html'), /layout: 'mobile'/);
  assert.ok(fs.existsSync(path.join(f, 'pages', 'EdgeGallery.kreft')));
  assert.ok(fs.existsSync(path.join(f, 'web-demo.html')), 'the page the gallery shows in its web view');
  assert.strictEqual((read(f, 'routes', 'web.kreft').match(/EdgeGallery/g) || []).length, 1);
  fs.writeFileSync(path.join(f, 'components', 'edge', 'EdgeBadge.kreft'), 'my change');
  run(['mobile:ui'], dir);
  assert.strictEqual(read(f, 'components', 'edge', 'EdgeBadge.kreft'), 'my change', 'your edits are never overwritten');
});

test('mobile:ui gives an old layout one left icon: Menu on a phone, Back on a subpage, none under the rail', () => {
  const dir = app(['--mobile', '--no-auth']);
  const file = path.join(dir, 'frontend', 'layouts', 'mobile.kreft');
  let old = read(file);
  old = old.replace(/\/\/ the rail replaces[\s\S]*?let onResize = null\n/, '');
  old = old.replace(/  if \(typeof window !== 'undefined' && window\.matchMedia\) \{[\s\S]*?\n  \}\n/, '');
  old = old.replace(/; if \(wideQuery && onWide\) wideQuery\.removeEventListener\('change', onWide\)/, '');
  old = old.replace(/\/\/ one icon on the left:[\s\S]*?derive leftButtons = [^\n]*\n/, '');
  old = old.replace('left={leftButtons}', 'left={edge.top.left}');
  fs.writeFileSync(file, old);
  assert.match(old, /left=\{edge\.top\.left\}/, 'the old layout draws the raw menu beside Back');

  assert.strictEqual(run(['mobile:ui'], dir).status, 0);
  const now = read(file);
  assert.match(now, /state wide = .*min-width: 840px/);
  assert.match(now, /wideQuery\.addEventListener\('change', onWide\)/, 'follows a fold or unfold');
  assert.match(now, /window\.addEventListener\('resize', onResize/, 'and a WebView that only sends resize');
  assert.match(now, /derive leftButtons = \(wide \|\| showBack\)/);
  assert.match(now, /left=\{leftButtons\}/);
  assert.doesNotMatch(now, /left=\{edge\.top\.left\}/);
  assert.ok(fs.existsSync(path.join(dir, '.kreft', 'backup', 'frontend', 'layouts', 'mobile.kreft')), 'the old layout is backed up');
  run(['mobile:ui'], dir);
  assert.strictEqual(read(file), now, 'a second run leaves it alone');
  assert.strictEqual(run(['build'], dir).status, 0, 'the patched layout builds');
});

test('the starter app points the API at your server, and says so at once when a phone app has none', () => {
  const dir = app(['--mobile']);
  const html = read(dir, 'frontend', 'index.html');
  assert.match(html, /Kreftjs\.api\.setup\(\{ base: Kreftjs\.env\.PUBLIC_API_URL \|\| '' \}\)/, 'the API base comes from PUBLIC_API_URL (--api-url)');
  assert.match(html, /__KREFT_LOCAL_API__/, 'an offline app that answers /api itself is left alone');
  assert.match(read(root, 'templates', 'mobile', 'offline-auth.js'), /__KREFT_LOCAL_API__ = true/, 'offline auth marks itself as the local API');
  assert.match(html, /Kreftjs\.native\.isNative\(\)/, 'only a phone app takes the no-server path');
  assert.match(html, /has no server yet/, 'and it says what to do');
  assert.match(html, /\/\^\\\/api/, 'local files and other sites still load');

  // the account pages of a new app are web pages: on a phone they need padding and finger-sized fields
  for (const page of ['Login', 'Register', 'ForgotPassword', 'ResetPassword', 'VerifyEmail', 'ConfirmPassword']) {
    assert.match(read(dir, 'frontend', 'pages', 'auth', page + '.kreft'), /class="auth-page"/, page + ' has the phone wrapper');
  }
  const css = read(root, 'templates', 'mobile', 'edge.css');
  assert.match(css, /\.auth-page \{ max-width/, 'the phone stylesheet pads them');
  assert.match(css, /\.auth-page input:not\(\[type="checkbox"\]\)/, 'and makes the fields finger-sized');
});

test('a phone database that stops answering falls back to storage in the app instead of a spinner', async () => {
  const { JSDOM } = require('jsdom');
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.matchMedia = w.matchMedia || (() => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  w.console = { ...console, warn: () => {} };
  // the Android shell, with a SQLite plugin that never answers (not compiled in, or wedged)
  w.Capacitor = { getPlatform: () => 'android', isNativePlatform: () => true, isPluginAvailable: () => true,
    Plugins: { CapacitorSQLite: { isConnection: () => new Promise(() => {}) } } };
  w.eval(read(kit, '..', 'app', 'frontend', 'kreftjs.js'));
  w.eval(read(kit, 'kreftjs-native.js'));

  const started = Date.now();
  const opened = await w.Kreftjs.native.db.open('login-test');
  const ms = Date.now() - started;
  assert.equal(opened.engine, 'local', 'it falls back to storage inside the app');
  assert.ok(ms < 6000, 'and it does not hang (took ' + ms + ' ms)');
  await w.Kreftjs.native.db.execute('CREATE TABLE t (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT)');
  await w.Kreftjs.native.db.execute('INSERT INTO t (name) VALUES (?)', ['x']);
  assert.deepEqual(await w.Kreftjs.native.db.query('SELECT name FROM t'), [{ name: 'x' }], 'the fallback still stores and reads');
});

test('--empty is a blank phone starter: the bars, and no drawer to open', () => {
  const dir = app(['--mobile', '--empty']);
  const layout = read(dir, 'frontend', 'layouts', 'mobile.kreft');
  assert.ok(!layout.includes('<edge-side-nav'), 'no side drawer');
  assert.match(layout, /left: \[\],/, 'no menu button in the top bar');
  assert.ok(!layout.includes("icon: 'menu'"), 'nothing opens a drawer');
  assert.ok(!fs.existsSync(path.join(dir, 'frontend', 'pages', 'EdgeGallery.kreft')), 'no component gallery');
  assert.ok(!fs.existsSync(path.join(dir, 'frontend', 'pages', 'Todos.kreft')), 'no demo tasks page');
  const home = read(dir, 'frontend', 'pages', 'Home.kreft');
  assert.match(home, /Edit <code>frontend\/pages\/Home\.kreft/, 'the home page is a blank card');

  // a one-person app: a floating pill with Home, merged Account (dashboard+profile), Sign in and Back — no users list
  assert.match(layout, /floating: true/, 'the bar floats');
  for (const item of ["{ label: 'Home', icon: 'home', to: '/' }", "{ label: 'Account', icon: 'user', to: '/dashboard', auth: true }",
    "{ label: 'Sign in', icon: 'lock', to: '/login', guest: true }"]) {
    assert.ok(layout.includes(item), 'the bar has ' + item);
  }
  assert.ok(!layout.includes("to: '/users'"), 'no users list in the bar');
  assert.ok(!layout.includes("to: '/profile'"), 'profile is merged into Account in the bar');
  assert.ok(layout.includes("id: 'back'"), 'back button stays in the bottom bar');

  // a blank app with no auth has one page, so its bar keeps Home and Back
  const bare = app(['--mobile', '--empty', '--no-auth']);
  const bareLayout = read(bare, 'frontend', 'layouts', 'mobile.kreft');
  assert.match(bareLayout, /\{ label: 'Home', icon: 'home', to: '\/' \}/, 'Home');
  assert.match(bareLayout, /id: 'back'/, 'and Back');
});

test('the app pages pad themselves inside the phone shell (dashboard, users, profile)', () => {
  for (const page of ['Dashboard', 'Users', 'Profile']) {
    const css = read(root, 'templates', 'app', 'frontend', 'pages', page + '.kreft');
    assert.match(css, /@media \(max-width: 640px\)/, page + ' has a phone block');
    assert.match(css, /padding: 14px 16px 32px/, page + ' pads the page on a phone');
  }
  // the home quick actions are a grid, not a strip that cuts a card at the edge
  const home = read(root, 'bin', 'home-variants.js');
  assert.match(home, /\.quick-strip \{ display: grid; grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/, 'quick actions are a 2×2 grid');
  assert.ok(!home.includes('<edge-scroll-view horizontal hideBar>'), 'no horizontal strip to cut off');
  assert.match(home, /44 native UI parts/, 'the components tile counts the kit');
});

test('--empty --auth is one account: your dashboard, your user page, and no second registration', () => {
  const dir = app(['--mobile', '--empty', '--auth']);
  const dash = read(dir, 'frontend', 'pages', 'Dashboard.kreft');
  const users = read(dir, 'frontend', 'pages', 'Users.kreft');
  assert.match(dash, /One account, your data, nothing else to manage/, 'the dashboard is personal');
  assert.match(dash, /Sign out/, 'and offers a way out (the empty layout has no drawer)');
  assert.match(users, /This app has one account/, 'the users page is the one user');
  assert.ok(!users.includes('/api/admin/users'), 'there is no user list to fetch');
  const controller = read(dir, 'backend', 'app', 'Http', 'Controllers', 'Auth', 'RegisteredUserController.js');
  assert.match(controller, /already has its user/, 'a second registration is refused');
  assert.match(controller, /User\.count\(\)/, 'by looking at the users there are');
});

test('--empty --offline --auth also keeps one account, with no demo user', async () => {
  const dir = app(['--mobile', '--empty', '--offline', '--auth']);
  const html = read(dir, 'frontend', 'index.html');
  const at = html.indexOf('__KREFT_EMPTY_APP__'), auth = html.indexOf('offline-auth.js');
  assert.ok(at > -1 && auth > -1 && at < auth, 'the flag is set before offline-auth.js runs');
  const offline = read(dir, 'frontend', 'offline-auth.js');
  assert.match(offline, /if \(global\.__KREFT_EMPTY_APP__\) return;/, 'no demo user in an empty app');
  assert.match(offline, /already has its user/, 'and one registration only');

  // Exercise single-user offline auth in a browser-shaped VM: starts with 0 users, accepts 1, rejects 2nd
  const storage = {};
  const ls = {
    getItem: (k) => (k in storage ? storage[k] : null),
    setItem: (k, v) => { storage[k] = String(v); },
    removeItem: (k) => { delete storage[k]; },
  };
  const node = () => ({ setAttribute() {}, getAttribute: () => null, remove() {}, className: '', style: { setProperty() {} }, classList: { add() {}, remove() {}, toggle() {} }, appendChild() {}, addEventListener() {}, click() {} });
  const vmCtx = vm.createContext({
    __KREFT_EMPTY_APP__: true,
    console, setTimeout, clearTimeout, URL, URLSearchParams, Uint8Array, Array, Object, Promise, Math, Date, Number, String, Boolean, RegExp, JSON, encodeURIComponent, decodeURIComponent, escape, unescape, btoa: (s) => Buffer.from(s, 'binary').toString('base64'), atob: (s) => Buffer.from(s, 'base64').toString('binary'),
    localStorage: ls, location: { href: 'http://localhost/', origin: 'http://localhost' }, navigator: { userAgent: 'Android', onLine: false, language: 'en' }, screen: { width: 390, height: 844 }, history: { length: 1, back() {} },
    document: { readyState: 'complete', baseURI: 'http://localhost/', cookie: '', documentElement: node(), body: node(), head: node(), createElement: node, querySelector: () => null, getElementById: () => null, addEventListener() {}, removeEventListener() {} },
    getComputedStyle: () => ({ paddingTop: '0px', paddingRight: '0px', paddingBottom: '0px', paddingLeft: '0px' }),
    addEventListener() {}, removeEventListener() {}, requestAnimationFrame: (fn) => fn(),
  });
  vmCtx.window = vmCtx;
  vmCtx.globalThis = vmCtx;
  vm.runInContext(read(root, 'kreftjs.js'), vmCtx);
  vm.runInContext(read(kit, 'kreftjs-native.js'), vmCtx);
  vm.runInContext(read(kit, 'offline-auth.js'), vmCtx);

  const api = vmCtx.Kreftjs.api;
  const before = await api.get('/api/auth/status');
  assert.strictEqual(before.hasUser, false);
  assert.strictEqual(before.singleUser, true);

  const first = await api.post('/api/register', { name: 'Owner', email: 'owner@example.com', password: 'strongpassword', password_confirmation: 'strongpassword' });
  assert.strictEqual(first.user.email, 'owner@example.com');
  assert.strictEqual(first.user.is_admin, true);

  await assert.rejects(
    () => api.post('/api/register', { name: 'Second', email: 'second@example.com', password: 'strongpassword', password_confirmation: 'strongpassword' }),
    (e) => e.status === 403 && /already has its user/.test(e.message)
  );
  const after = await api.get('/api/auth/status');
  assert.strictEqual(after.hasUser, true);
  assert.strictEqual(after.singleUser, true);

  // Offline forgot-password returns a direct in-app redirect (no URL bar needed on mobile)
  await assert.rejects(() => api.post('/api/forgot-password', { email: 'missing@example.com' }), (e) => e.status === 422);
  const forgot = await api.post('/api/forgot-password', { email: 'owner@example.com' });
  assert.strictEqual(forgot.redirect, '/reset-password/offline?email=owner%40example.com');
  await api.post('/api/reset-password', { email: 'owner@example.com', password: 'newstrongpassword', token: 'offline' });
  const relogin = await api.post('/api/login', { email: 'owner@example.com', password: 'newstrongpassword' });
  assert.strictEqual(relogin.user.email, 'owner@example.com');
});

test('mobile:ui refuses outside an app', () => {
  const empty = tmp();
  const r = run(['mobile:ui'], empty);
  assert.notStrictEqual(r.status, 0);
  assert.match(r.stdout + r.stderr, /not a Kreft app/);
  assert.deepStrictEqual(fs.readdirSync(empty), []);
});

/* ---------------- Kreftjs.native, run in a sandbox with a browser-shaped stub ---------------- */

function sandbox() {
  const stores = {};
  const data = {};
  const ls = {};
  Object.defineProperties(ls, {
    getItem: { value: (k) => (k in data ? data[k] : null) }, setItem: { value: (k, v) => { data[k] = String(v); ls[k] = data[k]; } },
    removeItem: { value: (k) => { delete data[k]; delete ls[k]; } },
  });
  const node = () => {
    const attrs = {};
    return { setAttribute(k, v) { attrs[k] = String(v); }, getAttribute(k) { return k in attrs ? attrs[k] : null; }, remove() {}, className: '', style: { setProperty() {} }, classList: { add() {}, remove() {}, toggle() {} }, appendChild() {}, addEventListener() {}, click() {} };
  };
  const ctx = vm.createContext({
    console, setTimeout, clearTimeout, URL, Blob: class {}, Promise,
    Kreftjs: { store: (n, o) => (stores[n] = o), currentRouter: () => null },
    navigator: { userAgent: 'Mozilla/5.0 (Linux; Android 14)', onLine: true, language: 'so' }, screen: { width: 360, height: 800 }, devicePixelRatio: 2,
    localStorage: ls, addEventListener() {}, removeEventListener() {}, history: { length: 3, back() { ctx.wentBack = true; } },
    document: { readyState: 'complete', baseURI: 'http://localhost/app/', documentElement: node(), body: node(), head: node(), createElement: node, querySelector: () => null, getElementById: () => null, addEventListener() {}, removeEventListener() {} },
    getComputedStyle: () => ({ paddingTop: '0px', paddingRight: '0px', paddingBottom: '0px', paddingLeft: '0px' }),
    requestAnimationFrame: (f) => f(),
  });
  ctx.window = ctx;
  vm.runInContext(read(kit, 'kreftjs-native.js'), ctx);
  return { ctx, N: ctx.Kreftjs.native, K: ctx.Kreftjs, stores };
}

test('Kreftjs.native in a browser: platform, device, files, urls, assets and the back button', async () => {
  const { N, K, stores, ctx } = sandbox();
  const plain = (v) => JSON.parse(JSON.stringify(v)); // values made inside the sandbox have another Object, so compare them as plain data
  assert.strictEqual(N.platform(), 'web');
  assert.strictEqual(N.isNative(), false);
  const info = await N.device.info();
  assert.strictEqual(info.platform, 'web');
  assert.strictEqual(info.operatingSystem, 'android');
  assert.strictEqual(info.screen.width, 360);
  assert.strictEqual(await N.device.language(), 'so');
  assert.deepStrictEqual(plain(await N.system.network()), { connected: true, connectionType: 'unknown' });
  assert.strictEqual(await N.system.openUrl('javascript:alert(1)'), false);
  assert.strictEqual(await N.system.openUrl('file:///etc/passwd'), false);
  await N.file.write('notes/a.txt', 'hello');
  assert.strictEqual(await N.file.read('notes/a.txt'), 'hello');
  assert.deepStrictEqual(plain(await N.file.list('notes')), ['notes/a.txt']);
  await N.file.remove('notes/a.txt');
  assert.strictEqual(await N.file.read('notes/a.txt'), null);
  assert.strictEqual(N.asset('/img/a.png'), 'http://localhost/app/img/a.png');
  assert.deepStrictEqual(plain(N.safeArea()), { top: 0, right: 0, bottom: 0, left: 0 });
  // the back button: the newest handler first; false passes it on; with none left the page goes back
  const seen = [];
  const off1 = N.pushBack(() => { seen.push('sheet'); return true; });
  const off2 = N.pushBack(() => { seen.push('modal'); return false; });
  N.back();
  assert.deepStrictEqual(plain(seen), ['modal', 'sheet']);
  off1(); off2();
  N.back();
  assert.strictEqual(ctx.wentBack, true);
  // icons
  assert.ok(K.edgeIcons.has('home') && !K.edgeIcons.has('nope'));
  K.edgeIcons.add('nope', 'M0 0h24');
  assert.ok(K.edgeIcons.has('nope'));
  assert.ok(Object.keys(K.edgeIcons.paths).length >= 50);
  // the edge store
  const edge = stores.edge;
  assert.strictEqual(edge.top.title, '');
  edge.bottom.items = [{ label: 'Home', to: '/' }];
  edge.setTop({ title: 'Cart', bg: '#111' });
  edge.setBottom({ labels: 'never' });
  assert.strictEqual(edge.top.bg, '#111');
  assert.strictEqual(edge.bottom.labels, 'never');
  edge.reset();
  assert.strictEqual(edge.top.title, '');
  assert.strictEqual(edge.bottom.labels, 'always');
  assert.strictEqual(edge.bottom.items.length, 1, 'reset keeps the buttons');
  edge.hideBars();
  assert.strictEqual(edge.top.show, false);
  edge.showBars();
  assert.strictEqual(edge.bottom.show, true);
});

test('a bar colour a page sets turns the glass of that bar off, so the colour shows', () => {
  const edge = sandbox().stores.edge;
  // the layout starts both bars on glass, as a new app does
  edge.setTop({ glass: true, __fromLayout: true });
  edge.setBottom({ glass: true, __fromLayout: true });
  edge.setTop({ title: 'Orders', bg: '#0f172a', color: '#ffffff' });
  assert.strictEqual(edge.top.glass, false, 'top.bg turns the top glass off');
  assert.strictEqual(edge.bottom.glass, true, 'the bottom bar keeps its glass');
  edge.setBottom({ bg: '#111827' });
  assert.strictEqual(edge.bottom.glass, false, 'bottom.bg turns the bottom glass off');
  // asking for glass in the same call keeps it
  edge.setTop({ bg: '#0f172a', glass: 'thin' });
  assert.strictEqual(edge.top.glass, 'thin');
  // a call without a colour leaves the glass as it is
  edge.setTop({ glass: true });
  edge.setTop({ title: 'Cart' });
  assert.strictEqual(edge.top.glass, true);
  // edge.setup({ glass }) asks for glass on every bar, so it also keeps the glass under a colour
  edge.setup({ glass: true, top: { bg: '#0f172a' } });
  assert.strictEqual(edge.top.glass, true);
  edge.setup({ top: { bg: '#0f172a' }, bottom: { bg: '#0f172a' } });
  assert.strictEqual(edge.top.glass, false);
  assert.strictEqual(edge.bottom.glass, false);
});

test('menu: true on a page shows the menu button in place of the automatic back arrow', () => {
  const edge = sandbox().stores.edge;
  assert.strictEqual(edge.top.back, 'auto');
  edge.setTop({ title: 'Orders', menu: true });
  assert.strictEqual(edge.top.back, false, 'the layout shows one button on the left: the menu now');
  assert.strictEqual(edge.top.left[0].id, 'menu');
  // a page that asks for both keeps its back arrow
  edge.setTop({ menu: true, back: true });
  assert.strictEqual(edge.top.back, true);
  // setup goes through setTop
  edge.reset();
  edge.setup({ top: { menu: true } });
  assert.strictEqual(edge.top.back, false);
});

/* ---------------- icons and splash ---------------- */

function png(file, w, h) {
  const crc = (buf) => { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } let x = 0xffffffff; for (const b of buf) x = t[(x ^ b) & 0xff] ^ (x >>> 8); return (x ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 0;
  const raw = Buffer.concat(Array.from({ length: h }, () => Buffer.concat([Buffer.from([0]), Buffer.alloc(w)])));
  fs.writeFileSync(file, Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}

test('mobile:icons and mobile:splash check the picture and colours before running the tool', () => {
  const m = require('../bin/mobile.js');
  const dir = tmp();
  fs.mkdirSync(path.join(dir, 'android'));
  const big = path.join(dir, 'icon.png'); png(big, 1024, 1024);
  const small = path.join(dir, 'small.png'); png(small, 64, 32);
  const notPng = path.join(dir, 'x.png'); fs.writeFileSync(notPng, 'hello');
  assert.deepStrictEqual(m.pngSize(big), { width: 1024, height: 1024 });
  assert.strictEqual(m.pngSize(notPng), null);
  const ok = m.assetPlan('icons', [big, '--bg', '#ffffff'], dir);
  assert.deepStrictEqual(ok.names, ['icon-only.png', 'icon-foreground.png']);
  assert.deepStrictEqual(ok.warnings, []);
  assert.ok(ok.cli.includes('--android') && !ok.cli.includes('--ios'), 'only the platforms that exist');
  assert.deepStrictEqual(ok.cli.slice(ok.cli.indexOf('--iconBackgroundColor')), ['--iconBackgroundColor', '#ffffff']);
  const warn = m.assetPlan('icons', [small], dir);
  assert.strictEqual(warn.warnings.length, 2);
  const sp = m.assetPlan('splash', [big, '--bg', '#111827', '--dark-bg', '#000'], dir);
  assert.deepStrictEqual(sp.names, ['splash.png', 'splash-dark.png']);
  assert.ok(sp.cli.includes('--splashBackgroundColorDark'));
  assert.throws(() => m.assetPlan('icons', [notPng], dir), /must be a PNG/);
  assert.throws(() => m.assetPlan('icons', [path.join(dir, 'none.png')], dir), /does not exist/);
  assert.throws(() => m.assetPlan('icons', [big, '--bg', 'red'], dir), /Colours look like/);
  assert.throws(() => m.assetPlan('icons', [], dir), /Give the picture/);
});

/* ---------------- the animated splash screen ---------------- */

test('the animated splash: an element in index.html, styles in edge.css, a native API, and Capacitor waits for it', async () => {
  const dir = app(['--mobile', '--no-auth']);
  const f = path.join(dir, 'frontend');
  const html = read(f, 'index.html');
  assert.strictEqual((html.match(/id="edge-splash"/g) || []).length, 1);
  assert.match(html, /data-anim="pulse" data-web="false"/);
  assert.match(html, /<img class="edge-splash-logo" src="logo-mark\.svg"/);
  assert.ok(html.indexOf('id="edge-splash"') > html.indexOf('<div id="app"></div>'), 'a sibling of #app, so mounting the app does not remove it');
  const cfg = JSON.parse(read(dir, 'capacitor.config.json'));
  assert.strictEqual(cfg.plugins.SplashScreen.launchAutoHide, false, 'the native splash waits until the page says go');
  const css = read(f, 'edge.css');
  for (const a of ['pulse', 'zoom', 'rise']) assert.match(css, new RegExp('data-anim="' + a + '"'));
  assert.match(css, /prefers-reduced-motion[\s\S]*edge-splash/, 'less motion for people who ask for it');
  assert.match(css, /html\.platform-android \.edge-splash/, 'shown in the phone app only (a browser skips it)');
  // running the installer again changes nothing; a splash setting the person wrote stays
  assert.strictEqual(run(['mobile:ui'], dir).status, 0);
  assert.strictEqual((read(f, 'index.html').match(/id="edge-splash"/g) || []).length, 1);
  fs.writeFileSync(path.join(dir, 'capacitor.config.json'), JSON.stringify({ appId: 'a.b', appName: 'x', webDir: 'dist', plugins: { SplashScreen: { launchAutoHide: true } } }));
  run(['mobile:ui'], dir);
  assert.strictEqual(JSON.parse(read(dir, 'capacitor.config.json')).plugins.SplashScreen.launchAutoHide, true, 'never over the person\'s own setting');
  // the API, in a sandbox
  const { N } = sandbox();
  assert.strictEqual(N.splash.config.minTime, 350);
  N.splash.set({ minTime: 1500, anim: 'zoom' });
  assert.strictEqual(N.splash.config.minTime, 1500);
  await N.splash.hide();
  assert.strictEqual(await N.splash.hide(), undefined, 'hiding twice is fine');
});

test('the phone layout has a dark side menu opened from the top bar', () => {
  const fs = require('fs'), path = require('path');
  const s = fs.readFileSync(path.join(__dirname, '..', 'templates', 'mobile', 'layouts', 'mobile.kreft'), 'utf8');
  assert.match(s, /<edge-side-nav k-model="menuOpen"/);
  assert.match(s, /icon: 'menu'/);
  assert.match(s, /derive menuTitle = appName/);
});

test('mobile:ui locks zoom in viewport, supports GIF splash screens, Browse any file, Share, and day/night Android safe areas', async () => {
  const m = require('../bin/mobile.js');
  const dir = app(['--mobile', '--no-auth']);
  const f = path.join(dir, 'frontend');
  const html = read(f, 'index.html');
  assert.match(html, /maximum-scale=1/);
  assert.match(html, /user-scalable=no/);
  assert.match(html, /viewport-fit=cover/);

  // GIF splash detection and wiring (checks 1080x1920 minimum size/ratio and auto full-screen)
  const gifPath = path.join(dir, 'intro.gif');
  const gifHdr = Buffer.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x38, 0x04, 0x80, 0x07, 0x00, 0x00, 0x00, 0x3b]); // 1080 (0x0438) x 1920 (0x0780)
  fs.writeFileSync(gifPath, gifHdr);
  assert.strictEqual(m.isGif(gifPath), true);
  assert.deepStrictEqual(m.gifSize(gifPath), { width: 1080, height: 1920 });
  const plan = m.assetPlan('splash', [gifPath, '--bg', '#0047cc', '--duration', '1800'], dir);
  assert.strictEqual(plan.gif, true);
  assert.strictEqual(plan.full, true);
  assert.deepStrictEqual(plan.warnings, []);
  assert.strictEqual(plan.bg, '#0047cc');
  assert.strictEqual(plan.duration, 1800);
  m.applyGifSplash(dir, gifPath, { bg: '#0047cc', duration: 1800, full: true });
  assert.ok(fs.existsSync(path.join(f, 'splash.gif')));
  assert.match(read(f, 'index.html'), /data-anim="gif"/);
  assert.match(read(f, 'index.html'), /data-full="true"/);
  assert.match(read(f, 'index.html'), /src="splash\.gif"/);
  assert.match(read(f, 'index.html'), /data-min-time="1800"/);

  // Day/night Android safe-area windowBackground
  const res = path.join(dir, 'android', 'app', 'src', 'main', 'res', 'values');
  fs.mkdirSync(res, { recursive: true });
  fs.writeFileSync(path.join(res, 'styles.xml'), '<resources><style name="AppTheme.NoActionBar" parent="Theme.AppCompat.DayNight.NoActionBar"></style></resources>');
  assert.strictEqual(m.syncAndroidWindowBackground(dir), true);
  assert.match(read(res, 'styles.xml'), /#f8fafc/);
  assert.match(read(dir, 'android', 'app', 'src', 'main', 'res', 'values-night', 'styles.xml'), /#09090b/);

  // Kreftjs.native rgb/hex detection, file.browse, system.canShare, splash.show
  const { N, ctx } = sandbox();
  assert.strictEqual(N.isDarkColor('rgb(248, 250, 252)'), false);
  assert.strictEqual(N.isDarkColor('rgb(9, 9, 11)'), true);
  assert.strictEqual(typeof N.file.browse, 'function');
  assert.strictEqual(typeof N.system.canShare, 'function');
  assert.strictEqual(typeof N.splash.show, 'function');

  // NativePHP-style mobile plugins: camera, biometrics, scanner, notifications, secure storage
  assert.strictEqual(typeof N.camera.takePhoto, 'function');
  assert.strictEqual(typeof N.camera.pickPhoto, 'function');
  const bio = await N.biometrics.isAvailable();
  assert.strictEqual(typeof bio.available, 'boolean');
  assert.strictEqual(typeof N.scanner.scan, 'function');
  assert.strictEqual(typeof N.scanner.isSupported, 'function');
  const notif = await N.notifications.schedule({ id: 42, title: 'Hi', body: 'Test', delayMs: 60000 });
  assert.strictEqual(notif.id, 42);
  assert.strictEqual((await N.notifications.list()).length, 1);
  assert.strictEqual(await N.notifications.cancel(42), true);
  assert.strictEqual((await N.notifications.list()).length, 0);
  await N.secure.set('api_token', 'secret-123');
  assert.strictEqual(await N.secure.get('api_token'), 'secret-123');
  assert.ok((await N.secure.keys()).includes('api_token'));
  await N.secure.remove('api_token');
  assert.strictEqual(await N.secure.get('api_token'), null);

  // kreft mobile:plugin CLI
  const listOut = run(['mobile:plugin', 'list'], dir);
  assert.strictEqual(listOut.status, 0);
  assert.match(listOut.stdout, /biometrics/);
  assert.match(listOut.stdout, /scanner/);
  assert.match(listOut.stdout, /secure/);
  const addSec = run(['mobile:plugin', 'secure', '--no-install'], dir);
  assert.strictEqual(addSec.status, 0, addSec.stdout + addSec.stderr);
  assert.ok(JSON.parse(read(dir, 'package.json')).dependencies['capacitor-secure-storage-plugin']);

  // Full RTL / LTR direction API
  const events = [];
  const offDir = N.on('dirchange', (d) => events.push(d));
  assert.strictEqual(N.dir(), 'ltr');
  assert.strictEqual(N.isRtl(), false);
  assert.strictEqual(N.setDir('rtl'), 'rtl');
  assert.strictEqual(N.dir(), 'rtl');
  assert.strictEqual(N.isRtl(), true);
  assert.strictEqual(N.setDir('ltr'), 'ltr');
  assert.strictEqual(N.isRtl(), false);
  assert.strictEqual(N.setDir('auto'), 'ltr');
  offDir();
  assert.deepStrictEqual(events, ['rtl', 'ltr', 'ltr']);

  // In-App Browser
  const badUrl = await N.browser.open('javascript:alert(1)');
  assert.strictEqual(badUrl.opened, false);
  const okUrl = await N.browser.open('https://kreftjs.com', { embed: true, title: 'Kreft' });
  assert.strictEqual(okUrl.opened, true);
  assert.strictEqual(okUrl.mode, 'embed');
  assert.strictEqual(await N.browser.close(), true);

  // Mobile API client (configure, auth token, GET/POST via fetch fallback)
  let captured = null;
  ctx.fetch = async (url, opts) => {
    captured = { url, opts };
    return {
      ok: true, status: 200,
      headers: { get: () => 'application/json', forEach: (fn) => fn('application/json', 'content-type') },
      json: async () => ({ ok: true, id: 7 }),
      text: async () => '{"ok":true,"id":7}',
    };
  };
  N.api.configure({ baseUrl: 'https://api.example.com' });
  await N.api.setToken('tok-999');
  const apiRes = await N.api.post('/items', { title: 'Hello' });
  assert.strictEqual(apiRes.ok, true);
  assert.strictEqual(apiRes.data.id, 7);
  assert.strictEqual(captured.url, 'https://api.example.com/items');
  assert.strictEqual(captured.opts.headers.Authorization, 'Bearer tok-999');
  await N.api.clearToken();

  // Local SQLite + first-time auto-migrations
  await N.db.reset();
  const migs = [
    { id: '001_create_notes', up: 'CREATE TABLE IF NOT EXISTS notes (id INTEGER PRIMARY KEY, title TEXT, done INTEGER)' },
    { id: '002_seed_note', up: async (d) => { await d.execute('INSERT INTO notes (title, done) VALUES (?, ?)', ['First note', 0]); } },
  ];
  const firstRun = await N.db.migrate(migs);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(firstRun.ran)), ['001_create_notes', '002_seed_note']);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(firstRun.skipped)), []);
  // Second run skips already-applied migrations (first-time guarantee)
  const secondRun = await N.db.migrate(migs);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(secondRun.ran)), []);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(secondRun.skipped)), ['001_create_notes', '002_seed_note']);
  await N.db.execute('INSERT INTO notes (title, done) VALUES (?, ?)', ['Second note', 1]);
  const allNotes = await N.db.query('SELECT * FROM notes ORDER BY id ASC');
  assert.strictEqual(allNotes.length, 2);
  assert.strictEqual(allNotes[0].title, 'First note');
  const doneNotes = await N.db.query('SELECT * FROM notes WHERE done = ?', [1]);
  assert.strictEqual(doneNotes.length, 1);
  assert.strictEqual(doneNotes[0].title, 'Second note');
  await N.db.execute('UPDATE notes SET done = ? WHERE id = ?', [1, allNotes[0].id]);
  assert.strictEqual((await N.db.query('SELECT COUNT(*) AS total FROM notes WHERE done = ?', [1]))[0].total, 2);
  await N.db.execute('DELETE FROM notes WHERE id = ?', [allNotes[0].id]);
  assert.strictEqual((await N.db.query('SELECT * FROM notes')).length, 1);

  // kreft mobile:plugin sqlite
  const addSqlite = run(['mobile:plugin', 'sqlite', '--no-install'], dir);
  assert.strictEqual(addSqlite.status, 0, addSqlite.stdout + addSqlite.stderr);
  assert.ok(JSON.parse(read(dir, 'package.json')).dependencies['@capacitor-community/sqlite']);

  // Maps: embedUrl (OSM & Google), distance, open, directions, and mobile:plugin maps
  assert.match(N.map.embedUrl({ lat: 2.0469, lng: 45.3182, zoom: 14 }), /openstreetmap\.org\/export\/embed\.html/);
  assert.match(N.map.embedUrl({ lat: 2.0469, lng: 45.3182, provider: 'google' }), /maps\.google\.com\/maps/);
  const dist = N.map.distance({ lat: 2.0469, lng: 45.3182 }, { lat: 2.0371, lng: 45.3438 });
  assert.ok(dist.km > 2 && dist.km < 5);
  assert.strictEqual(await N.map.open({ lat: 2.0469, lng: 45.3182, embed: true }), true);
  await N.browser.close();
  const addMaps = run(['mobile:plugin', 'maps', '--no-install'], dir);
  assert.strictEqual(addMaps.status, 0, addMaps.stdout + addMaps.stderr);
  assert.ok(JSON.parse(read(dir, 'package.json')).dependencies['@capacitor/google-maps']);

  // Native manifest/Info.plist permission syncing + runtime Kreftjs.native.permissions API
  const manifestDir = path.join(dir, 'android', 'app', 'src', 'main');
  const manifestPath = path.join(manifestDir, 'AndroidManifest.xml');
  fs.mkdirSync(manifestDir, { recursive: true });
  fs.writeFileSync(manifestPath, '<manifest xmlns:android="http://schemas.android.com/apk/res/android">\n    <application></application>\n</manifest>\n');
  const plistDir = path.join(dir, 'ios', 'App', 'App');
  const plistPath = path.join(plistDir, 'Info.plist');
  fs.mkdirSync(plistDir, { recursive: true });
  fs.writeFileSync(plistPath, '<?xml version="1.0" encoding="UTF-8"?>\n<plist version="1.0">\n<dict>\n</dict>\n</plist>\n');

  const permRes = m.syncPermissions(dir, ['camera', 'biometrics', 'notifications', 'maps']);
  assert.ok(permRes.android.includes('android.permission.CAMERA'));
  assert.ok(permRes.android.includes('android.permission.USE_BIOMETRIC'));
  assert.ok(permRes.android.includes('android.permission.POST_NOTIFICATIONS'));
  assert.ok(permRes.android.includes('android.permission.ACCESS_FINE_LOCATION'));
  assert.ok(permRes.ios.includes('NSCameraUsageDescription'));
  assert.ok(permRes.ios.includes('NSFaceIDUsageDescription'));
  assert.ok(permRes.ios.includes('NSLocationWhenInUseUsageDescription'));
  // Running again adds zero duplicates
  const permAgain = m.syncPermissions(dir, ['camera', 'biometrics']);
  assert.deepStrictEqual(permAgain, { android: [], ios: [] });

  assert.strictEqual(typeof N.permissions.check, 'function');
  assert.strictEqual(typeof N.permissions.request, 'function');
  assert.strictEqual(typeof N.permissions.ensure, 'function');
  assert.strictEqual(await N.permissions.check('camera'), 'prompt');
  assert.strictEqual(await N.permissions.check('notifications'), 'prompt');
});

test('mobile apps create ui.css, edge.css, and theme.css by default and allow easy Edge color/background theming', () => {
  const dir = app(['--mobile', '--no-auth']);
  const f = path.join(dir, 'frontend');
  assert.ok(fs.existsSync(path.join(f, 'ui.css')), 'ui.css exists by default');
  assert.ok(fs.existsSync(path.join(f, 'edge.css')), 'edge.css exists by default');
  assert.ok(fs.existsSync(path.join(f, 'theme.css')), 'theme.css exists by default');

  const html = read(f, 'index.html');
  const uiAt = html.indexOf('href="ui.css"');
  const edgeAt = html.indexOf('href="edge.css"');
  const themeAt = html.indexOf('href="theme.css"');
  assert.ok(uiAt > 0 && edgeAt > uiAt && themeAt > edgeAt, 'index.html loads ui.css -> edge.css -> theme.css in order');

  const theme = read(f, 'theme.css');
  assert.match(theme, /:root\[data-theme="light"\]/, 'theme.css matches ui.css light-mode specificity so background overrides always win');
  for (const token of ['--background', '--edge-bg', '--edge-top-bg', '--edge-bottom-bg', '--edge-bottom-active']) {
    assert.ok(theme.includes(token), `theme.css exposes ${token}`);
  }

  const edgeCss = read(f, 'edge.css');
  assert.match(edgeCss, /--edge-bg:\s*var\(--background,\s*#09090b\)/, 'dark mode edge-bg inherits --background');

  const layout = read(f, 'layouts', 'mobile.kreft');
  assert.match(layout, /<edge-shell bg=\{edge\.bg\}>/, 'mobile layout binds edge.bg to edge-shell');
  assert.doesNotMatch(layout, /activeColor:\s*'#fb5f02'/, 'mobile layout does not hardcode inline accent over CSS tokens');

  const nativeJs = read(f, 'kreftjs-native.js');
  assert.match(nativeJs, /title\(t, sub\)/);
  assert.match(nativeJs, /toast\(message, toneOrOpts\)/);
  assert.match(nativeJs, /buzz\(kind\)/);
  assert.match(nativeJs, /global\.toast =/);
  assert.match(nativeJs, /global\.buzz =/);
  assert.match(nativeJs, /setBg\(color\)/);
  assert.match(nativeJs, /setTheme\(vars\)/);
  assert.match(nativeJs, /clearTheme\(\)/);

  const bottomNav = read(f, 'components', 'edge', 'EdgeBottomNav.kreft');
  for (const v of ['v-minimal', 'v-glass', 'v-floating', 'v-center-action', 'v-pill', 'v-dark', 'v-gradient', 'v-line']) {
    assert.ok(bottomNav.includes('.' + v), `EdgeBottomNav supports variant ${v}`);
  }
  assert.match(layout, /variant=\{edge\.bottom\.variant\}/, 'mobile layout forwards edge.bottom.variant');
});

/* ---------------- one material, and a class on every element ---------------- */

test('every edge component has one root element, so class, style and data attributes reach it', () => {
  const { JSDOM } = require('jsdom');
  const multi = [];
  for (const c of comps) {
    const src = read(kit, 'edge', c);
    const view = /<view>([\s\S]*?)<\/view>/.exec(src);
    assert.ok(view, c + ' has a <view>');
    const body = new JSDOM('<body>' + view[1] + '</body>').window.document.body;
    const roots = [...body.children];
    // a portal is one root in the template; it is moved to <body> when the component mounts
    if (roots.length !== 1) multi.push(c + ': ' + roots.length + ' roots (' + roots.map((e) => e.tagName.toLowerCase()).join(',') + ')');
  }
  assert.deepStrictEqual(multi, [], 'components with more than one root lose the caller\'s class and style');
});

test('the overlays that draw in a portal merge the class and style they are given onto the panel', () => {
  for (const c of ['EdgeModal.kreft', 'EdgeBottomSheet.kreft', 'EdgeSideNav.kreft']) {
    const src = read(kit, 'edge', c);
    assert.match(src, /derive panelCls = cls \+ \(\$attrs\.class/, c + ' merges the caller\'s class onto the panel');
    assert.match(src, /class=\{panelCls\}/, c + ' uses it on the panel');
  }
  for (const c of ['EdgeBottomSheet.kreft', 'EdgeSideNav.kreft']) {
    assert.match(read(kit, 'edge', c), /:style="\[st, \$attrs\.style\]"/, c + ' merges the caller\'s style onto the panel');
  }
  assert.match(read(kit, 'edge', 'EdgeModal.kreft'), /:style="\$attrs\.style"/, 'the modal takes the style it is given');
});

test('Apple glass: one material in edge.css, and a glass prop on every surface component', () => {
  const css = read(kit, 'edge.css');
  for (const needle of ['.edge-glass.edge-glass.edge-glass', 'backdrop-filter:', '-webkit-backdrop-filter:',
    '--edge-glass-bg:', '--edge-glass-bg-thin:', '--edge-glass-bg-thick:', '--edge-glass-border:', '--edge-glass-tint:',
    'prefers-reduced-transparency', '@supports not', 'prefers-contrast: more', '.edge-glass-pane', '.edge-glass-thin', '.edge-glass-thick']) {
    assert.ok(css.includes(needle), 'edge.css has ' + needle);
  }
  // dark glass has its own tokens, in both the media query and data-theme="dark"
  assert.strictEqual((css.match(/--edge-glass-bg: rgba\(30, 30, 36/g) || []).length, 2, 'light and dark glass tokens');
  // the class repeats so it outranks a component's scoped styles, even a two-class rule such as `.list.inset[data-s-…]`
  const rule = /\.edge-glass(?:\.edge-glass){3}\s*\{([\s\S]*?)\}/.exec(css);
  assert.ok(rule, 'the material rule exists');
  for (const prop of ['background-color', 'backdrop-filter', 'border-color', 'box-shadow']) assert.ok(rule[1].includes(prop), 'the material sets ' + prop);

  for (const name of ['EdgeTopBar', 'EdgeBottomNav', 'EdgeSideNav', 'EdgeTabRow', 'EdgeCard', 'EdgeList', 'EdgeAccordion',
    'EdgeChip', 'EdgeMenu', 'EdgeFab', 'EdgeModal', 'EdgeBottomSheet']) {
    const src = read(kit, 'edge', name + '.kreft');
    assert.match(src, /^prop glass = false$/m, name + ' has a glass prop');
    assert.match(src, /edge-glass/, name + ' wears the material');
    assert.match(src, /Apple glass/, name + ' documents the prop');
  }
  assert.match(read(kit, 'edge', 'EdgeButton.kreft'), /variant === 'glass' \? ' edge-glass'/, 'the button takes variant="glass"');

  // the whole shell in one line
  const nativeJs = read(kit, 'kreftjs-native.js');
  assert.match(nativeJs, /setGlass\(mode = true\)/, 'edge.setGlass exists');
  assert.match(nativeJs, /top: \{ show: true, title: '', subtitle: '', back: 'auto', glass: false,/, 'the top bar has glass in the store');
  const layout = read(kit, 'layouts', 'mobile.kreft');
  assert.match(layout, /glass=\{edge\.top\.glass\}/, 'the layout passes glass to the top bar');
  assert.match(layout, /glass=\{edge\.bottom\.glass\}/, 'the layout passes it to the bottom bar');
  assert.match(layout, /glass=\{menuLook\.glass\}/, 'the layout passes it to the drawer');
});

test('the gallery shows the glass material, so it can be tried on a phone', () => {
  const gallery = read(kit, 'pages', 'EdgeGallery.kreft');
  assert.match(gallery, /Apple Liquid Glass/, 'the gallery has a glass section');
  assert.match(gallery, /edge\.setGlass\(glassOn\)/, 'the switch turns it on');
  assert.match(gallery, /<edge-card glass=/, 'a glass card is shown');
  assert.match(gallery, /variant="glass"/, 'a glass button is shown');
});

/* ---------------- plain English, for people and for AI agents ---------------- */

test('kreft mobile:components describes the kit, and its plain words are the runtime\'s own', () => {
  const r = spawnSync(process.execPath, [cli, 'mobile:components', '--json'], { cwd: root, encoding: 'utf8' });
  assert.strictEqual(r.status, 0, r.stderr);
  const manifest = JSON.parse(r.stdout);
  assert.strictEqual(manifest.count, 44, 'every component is listed');
  for (const c of manifest.components) {
    assert.match(c.tag, /^edge-[a-z-]+$/, c.tag + ' is a tag');
    assert.ok(c.summary.length >= 8, c.tag + ' says what it is for');
    assert.ok(Array.isArray(c.props), c.tag + ' lists its props (none is a real answer)');
    assert.ok(Array.isArray(c.events), c.tag + ' lists its events');
    assert.ok(Array.isArray(c.slots), c.tag + ' lists its slots');
  }
  const card = manifest.components.find((c) => c.tag === 'edge-card');
  assert.strictEqual(card.glass, true, 'the card wears glass');
  assert.ok(card.props.some((p) => p.name === 'title'), 'the card lists title');
  const modal = manifest.components.find((c) => c.tag === 'edge-modal');
  assert.ok(modal.plain.includes('open'), 'a dialog answers to open');
  const input = manifest.components.find((c) => c.tag === 'edge-text-input');
  assert.ok(input.plain.includes('value'), 'a field answers to value');

  // the words the command prints are the words the runtime actually accepts
  const runtime = fs.readFileSync(path.join(root, 'kreftjs.js'), 'utf8');
  const props = /const PLAIN_PROP_ALIASES = \{([^}]*)\}/.exec(runtime);
  assert.ok(props, 'the runtime has the alias table');
  const pairs = Object.fromEntries([...props[1].matchAll(/(\w+):\s*'(\w+)'/g)].map((m) => [m[1], m[2]]));
  assert.deepStrictEqual(pairs, manifest.aliases, 'the manifest and the runtime agree');
  assert.match(runtime, /const PLAIN_EVENT_ALIASES = \{ 'update:value': 'update:modelValue', 'update:open': 'update:modelValue' \}/, 'the events follow the words');
  // the everyday helpers live on the edge store
  const native = fs.readFileSync(path.join(kit, 'kreftjs-native.js'), 'utf8');
  for (const helper of ['say(message, toneOrOpts)', 'ask(question, opts)', 'go(to)', 'back()']) {
    assert.ok(native.includes(helper), 'edge.' + helper + ' exists');
  }
});

test('plain words work at runtime: value, open, look and mixed on a real build', async (t) => {
  const http = require('http');
  const dir = app(['--mobile', '--no-auth']);
  fs.writeFileSync(path.join(dir, 'frontend', 'pages', 'Home.kreft'), `use edge

state open = true
state on = false

<view>
  <div class="edge-page">
    <edge-text-input value="Hello" label="Name" placeholder="Plain"></edge-text-input>
    <edge-button look="glass" label="Continue"></edge-button>
    <edge-checkbox mixed label="Select all"></edge-checkbox>
    <edge-modal open title="Open alias"><p>x</p></edge-modal>
    <edge-toggle :value="on" @update:value="on = $event" label="Event alias"></edge-toggle>
  </div>
</view>
`);
  const built = run(['build'], dir);
  assert.strictEqual(built.status, 0, built.stdout + built.stderr);

  const dist = path.join(dir, 'dist');
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json' };
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]);
    let file = path.join(dist, url);
    if (!file.startsWith(dist) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(dist, 'index.html');
    res.writeHead(200, { 'content-type': types[path.extname(file)] || 'text/plain' });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const { port } = server.address();

  const { JSDOM } = require('jsdom');
  const dom = await JSDOM.fromURL(`http://127.0.0.1:${port}/`, {
    runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true,
    beforeParse(w) {
      w.matchMedia = (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} });
      w.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
      w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
      w.fetch = () => Promise.reject(new Error('offline'));
      w.console = { ...console, log() {}, warn() {}, error() {}, info() {} };
    },
  });
  const d = dom.window.document;
  // the suite runs in parallel: wait for the app to mount rather than trusting one fixed pause
  const waitFor = async (find, ms = 15000) => {
    const started = Date.now();
    let found = find();
    while (!found && Date.now() - started < ms) {
      await new Promise((resolve) => setTimeout(resolve, 50));
      found = find();
    }
    return found;
  };
  try {
    const field = await waitFor(() => d.querySelector('input[placeholder="Plain"]'));
    assert.ok(field, 'the page mounted');
    assert.strictEqual(field.value, 'Hello', 'value is modelValue');
    assert.ok([...d.querySelectorAll('.eb')].some((b) => b.className.includes('v-glass') && b.className.includes('edge-glass')), 'look is variant');
    assert.strictEqual(d.querySelector('[role="checkbox"]').getAttribute('aria-checked'), 'mixed', 'mixed is indeterminate');
    assert.ok(d.querySelector('.modal'), 'open is modelValue');
    const toggle = d.querySelector('[role="switch"]');
    assert.strictEqual(toggle.getAttribute('aria-checked'), 'false');
    toggle.click();
    await new Promise((resolve) => setTimeout(resolve, 150));
    assert.strictEqual(toggle.getAttribute('aria-checked'), 'true', '@update:value hears update:modelValue');
  } finally {
    dom.window.close();
  }
});

test('a phone app explains its kit in its own AGENTS.md, once', () => {
  const dir = app(['--mobile']);
  const file = path.join(dir, 'AGENTS.md');
  const text = fs.readFileSync(file, 'utf8');
  for (const must of ['## Phone app', 'mobile:components --json', 'edge.say(', 'edge.setGlass(true)',
    'Never wrap a', 'value` = `modelValue', 'Apple glass is on by default']) {
    assert.ok(text.includes(must), 'AGENTS.md mentions ' + must);
  }
  run(['mobile:ui'], dir);
  const again = fs.readFileSync(file, 'utf8');
  assert.strictEqual((again.match(/^## Phone app$/gm) || []).length, 1, 'the note is added once');
});

test('the kit keeps its look in the components layer, and the page declares the order first, so a utility class wins', () => {
  // every component's own look lives in the components layer (a utility class, in the last layer, can override it)
  for (const c of comps) {
    const src = read(kit, 'edge', c);
    const style = /<style scoped>([\s\S]*?)<\/style>/.exec(src);
    assert.ok(style, c + ' has a scoped style');
    assert.ok(style[1].trim().startsWith('@layer components'), c + ' wraps its look in @layer components');
  }
  const css = read(kit, 'edge.css');
  assert.match(css, /@layer theme, base, components, utilities;/, 'edge.css declares the order');
  assert.match(css, /@layer utilities \{\s*\.border \{ border-color: var\(--edge-border\); \}/, 'a bare border utility gets a visible line colour');
  const resetAt = css.indexOf('@layer base {');
  const resetRule = css.indexOf('html button[data-edge]');
  assert.ok(resetAt !== -1 && resetRule > resetAt, 'the data-edge reset is inside the base layer (so it cannot beat a component)');
  assert.equal(css.indexOf('html button[data-edge]', 0), css.indexOf('html button[data-edge]', resetRule), 'only one such reset');

  // a new page declares the order before any stylesheet, including the DaisyUI CDN link
  const dir = app(['--mobile', '--ui', 'daisyui']);
  const html = read(dir, 'frontend', 'index.html');
  const order = html.indexOf('@layer theme, base, components, utilities');
  assert.ok(order !== -1, 'index.html declares the cascade order');
  assert.ok(order < html.indexOf('daisyui@5'), 'it comes before the DaisyUI stylesheet');
  assert.match(read(dir, 'frontend', 'ui.css'), /@layer theme, base, components, utilities;/, 'ui.css agrees');
});

test('mobile:ui modernises an app made before the cascade layers, without touching its values', () => {
  const dir = app(['--mobile']);
  const { modernizeCascade } = require(path.join(root, 'bin', 'mobile-ui.js'));
  const card = path.join(dir, 'frontend', 'components', 'edge', 'EdgeCard.kreft');
  const cssFile = path.join(dir, 'frontend', 'edge.css');
  // put the app back in the old shape: an unlayered component style, an unlayered data-edge reset
  fs.writeFileSync(card, fs.readFileSync(card, 'utf8')
    .replace(/<style scoped>\s*@layer components \{([\s\S]*?)\n\}\s*<\/style>/, '<style scoped>$1</style>'));
  fs.writeFileSync(cssFile, fs.readFileSync(cssFile, 'utf8')
    .replace('@layer base {\nhtml button[data-edge]', 'html button[data-edge]'));
  assert.ok(!/@layer components/.test(fs.readFileSync(card, 'utf8')), 'old style');
  assert.strictEqual(modernizeCascade(path.join(dir, 'frontend')), 1, 'one component was wrapped');
  assert.match(fs.readFileSync(card, 'utf8'), /<style scoped>\s*@layer components/, 'the component look is in the components layer again');
  const css = fs.readFileSync(cssFile, 'utf8');
  assert.match(css, /@layer base \{\s*html button\[data-edge\]/, 'the reset is in the base layer');
  assert.match(css, /@layer theme, base, components, utilities;/, 'the order is declared');
  assert.strictEqual(modernizeCascade(path.join(dir, 'frontend')), 0, 'running it again changes nothing');
});

test('everyday utility classes work with no Tailwind at all, and an older app gets them too', () => {
  const css = read(kit, 'edge.css');
  const utilitiesAt = css.indexOf('/* ---- everyday utilities');
  assert.ok(utilitiesAt !== -1, 'the built-in utility subset exists');
  const tail = css.slice(utilitiesAt);
  for (const rule of ['.bg-red-900{background-color:#7f1d1d}', '.text-sm{font-size:14px}', '.p-4{padding:16px}', '.gap-2{gap:8px}', '.rounded-lg{border-radius:var(--edge-radius)}', '.flex{display:flex}']) {
    assert.ok(tail.includes(rule), 'the kit ships ' + rule);
  }
  // an app made before the subset: mobile:ui adds it without touching the rest of edge.css
  const dir = app(['--mobile']);
  const { modernizeCascade } = require(path.join(root, 'bin', 'mobile-ui.js'));
  const cssFile = path.join(dir, 'frontend', 'edge.css');
  const before = fs.readFileSync(cssFile, 'utf8');
  const cut = before.indexOf('/* ---- everyday utilities');
  fs.writeFileSync(cssFile, before.slice(0, cut).trimEnd() + '\n');
  modernizeCascade(path.join(dir, 'frontend'));
  const after = fs.readFileSync(cssFile, 'utf8');
  assert.match(after, /\.bg-red-900\{background-color:#7f1d1d\}/, 'the subset was added');
  assert.match(after, /@layer theme, base, components, utilities;/, 'and the order is still declared');
});

test('scrolling stays light: the glass drops its blur while the page moves, and a long list re-slices once per row', async () => {
  const { JSDOM } = require('jsdom');
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.matchMedia = w.matchMedia || (() => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  w.eval(read(root, 'kreftjs.js'));
  w.eval(read(kit, 'kreftjs-native.js'));
  const html = w.document.documentElement;
  assert.ok(!html.classList.contains('edge-scrolling'), 'no class before a scroll');
  w.document.dispatchEvent(new w.Event('scroll'));
  assert.ok(html.classList.contains('edge-scrolling'), 'a scroll marks the page');
  await new Promise((resolve) => setTimeout(resolve, 260));
  assert.ok(!html.classList.contains('edge-scrolling'), 'and the class goes when the scroll stops');

  const css = read(kit, 'edge.css');
  assert.match(css, /html\.edge-scrolling \.edge-glass/, 'the blur is dropped while scrolling');
  assert.match(css, /html\.edge-scrolling \.bar\.frosted/, 'and on a frosted bar');
  const list = read(kit, 'edge', 'EdgeVirtualList.kreft');
  assert.match(list, /requestAnimationFrame/, 'the list works once a frame');
  assert.match(list, /nextFirst !== first/, 'and only re-slices when the first row changes');
  assert.match(list, /contain: layout/, 'rows are isolated for layout');
});

test('the web <edge-fab> takes bottom, as on Expo: a number is pixels, a length stays, nothing keeps it above the bar', () => {
  const src = read(kit, 'edge', 'EdgeFab.kreft');
  assert.match(src, /^prop bottom = ''$/m);
  assert.match(src, /<div class=\{dock\} :style="st"/, 'the style goes on the floating dock');
  // runs the component's own `derive st` line with each value
  const expr = /^derive st = (.+)$/m.exec(src)[1];
  const st = (bottom) => new Function('bg', 'color', 'bottom', `return ${expr}`)('', '', bottom);
  assert.strictEqual(st(100).bottom, '100px');
  assert.strictEqual(st('90').bottom, '90px');
  assert.strictEqual(st('6rem').bottom, '6rem');
  assert.strictEqual(st('').bottom, null, 'nothing given: the stylesheet keeps it above the bottom bar');
});
