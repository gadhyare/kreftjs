/*
 * The phone UI kit: edge components (top bar, bottom bar, sheets …), the native API and edge.css, copied into a project.
 *
 *   kreft mobile:ui              add the kit to this project (also done by kreft new --mobile and kreft mobile:init)
 *   kreft mobile:ui --layout     also use layouts/mobile.kreft for every page (a top bar and a bottom bar that never move)
 *   kreft mobile:ui --gallery    also add the /edge page that shows every component
 *
 * The files are copied, not linked: they are yours to change. Running it again only adds what is missing.
 */
const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, '..', 'templates', 'mobile');
const APP_UI_CSS = path.join(__dirname, '..', 'templates', 'app', 'frontend', 'ui.css');

function copy(from, to, overwrite) {
  if (fs.existsSync(to) && !overwrite) return false;
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
  return true;
}

function components() {
  return fs.readdirSync(path.join(SRC, 'edge')).filter((f) => /^Edge\w+\.kreft$/.test(f)).map((f) => f.replace(/\.kreft$/, '')).sort();
}

function patchIndex(front, { layout, offlineAuth, empty }) {
  const file = path.join(front, 'index.html');
  if (!fs.existsSync(file)) return false;
  let html = fs.readFileSync(file, 'utf8');
  const before = html;
  // the same layer order in an older app, so Tailwind/DaisyUI utility classes win over the kit's own look
  if (!html.includes('@layer theme, base, components, utilities')) {
    html = html.replace(/<head>\s*/i, '<head>\n  <style>@layer theme, base, components, utilities;</style>\n');
  }
  if (!html.includes('ui.css')) html = html.replace(/<\/head>/i, '  <link rel="stylesheet" href="ui.css">\n</head>');
  if (!html.includes('edge.css')) html = html.replace(/<\/head>/i, '  <link rel="stylesheet" href="edge.css">\n</head>');
  if (!html.includes('theme.css')) html = html.replace(/<\/head>/i, '  <link rel="stylesheet" href="theme.css">\n</head>');
  // External font stylesheets must never block first paint or offline startup in a mobile WebView
  html = html.replace(
    /<link\b([^>]*)\brel=["']stylesheet["']([^>]*\bhref=["']https?:\/\/fonts\.googleapis\.com\/[^"']*["'][^>]*)>/gi,
    (m, a, b) => (/media=/i.test(m) ? m : `<link${a}rel="stylesheet" media="print" onload="this.media='all'"${b}>`)
  );
  // lock pinch/double-tap zoom and enable edge-to-edge safe-area insets for mobile apps
  html = html.replace(/(<meta\b[^>]*name=["']viewport["'][^>]*content=["'])([^"']*)(["'])/i, (m, a, c, z) => {
    let next = c;
    if (!/maximum-scale=/i.test(next)) next += ', maximum-scale=1';
    if (!/user-scalable=/i.test(next)) next += ', user-scalable=no';
    if (!/viewport-fit=/i.test(next)) next += ', viewport-fit=cover';
    return a + next + z;
  });
  if (!html.includes('kreftjs-native.js')) html = html.replace(/(<script\b[^>]*\bsrc=["'][^"']*kreftjs\.js["'][^>]*><\/script>)/i, '$1\n  <script src="kreftjs-native.js"></script>');
  if (offlineAuth && !html.includes('offline-auth.js')) {
    html = html.replace(/(<script\b[^>]*\bsrc=["'][^"']*kreftjs-native\.js["'][^>]*><\/script>)/i, '$1\n  <script src="offline-auth.js"></script>');
  }
  // an empty app is made for one person: offline auth skips its demo user and takes one registration
  if (offlineAuth && empty && !html.includes('__KREFT_EMPTY_APP__')) {
    // before offline-auth.js runs: it seeds its demo user as soon as it loads
    html = html.replace(/(<script\b[^>]*\bsrc=["'][^"']*offline-auth\.js["'][^>]*><\/script>)/i, '<script>window.__KREFT_EMPTY_APP__ = true;</script>\n  $1');
  }
  if (!html.includes(".components('edge-', 'components/edge/')")) {
    // Ensure the project's frontend/kreftjs.js supports app.components() when upgrading an older app
    const runtimeDst = path.join(front, 'kreftjs.js');
    const runtimeSrc = path.join(__dirname, '..', 'kreftjs.js');
    if (fs.existsSync(runtimeDst) && fs.existsSync(runtimeSrc) && !fs.readFileSync(runtimeDst, 'utf8').includes('componentDirs')) {
      fs.copyFileSync(runtimeSrc, runtimeDst);
    }
    // Clean up any legacy 43-line Edge component registrations if present
    html = html.replace(/^[ \t]*\.component\('Edge\w+',\s*'components\/edge\/Edge\w+\.kreft'\)\r?\n/gm, '');
    const m = html.match(/^([ \t]*)\.component\(/m) || html.match(/^([ \t]*)\.use\(router\)/m);
    if (m) html = html.replace(m[0], `${m[1]}.components('edge-', 'components/edge/')\n` + m[0]);
    else console.warn('  Could not find where components are listed in index.html. Add .components(\'edge-\', \'components/edge/\') yourself.');
  }
  if (layout) html = html.replace(/(layout:\s*)'(?!mobile')[^']*'(,\s*\/\/ every page goes inside )layouts\/app\.kreft/, "$1'mobile'$2layouts/mobile.kreft").replace(/(layout:\s*)'(?!mobile')[^']*'/, "$1'mobile'");
  if (html !== before) fs.writeFileSync(file, html);
  return html !== before;
}

// the animated splash: an element in index.html that the native API fades out when the app is on the screen
function patchSplash(front) {
  const file = path.join(front, 'index.html');
  if (!fs.existsSync(file)) return false;
  let html = fs.readFileSync(file, 'utf8');
  if (html.includes('id="edge-splash"')) return true;
  const hasGif = fs.existsSync(path.join(front, 'splash.gif'));
  const logo = hasGif
    ? '<img class="edge-splash-logo edge-splash-gif" src="splash.gif" alt="">'
    : (fs.existsSync(path.join(front, 'logo-mark.svg')) ? '<img class="edge-splash-logo" src="logo-mark.svg" alt="">' : '');
  const anim = hasGif ? 'gif' : 'pulse';
  const el = `<div id="edge-splash" class="edge-splash" data-anim="${anim}" data-web="false" aria-hidden="true">${logo}<p class="edge-splash-name"></p></div>`;
  const next = /<div id="app"><\/div>/.test(html) ? html.replace(/(<div id="app"><\/div>)/, `$1\n  ${el}`) : html.replace(/<\/body>/i, `  ${el}\n</body>`);
  if (next === html) return false;
  fs.writeFileSync(file, next);
  return true;
}
// only when the page can hide it again: with launchAutoHide off, the native splash waits for kreftjs-native.js to say go
function patchCapacitorSplash(root) {
  const file = path.join(root, 'capacitor.config.json');
  if (!fs.existsSync(file)) return;
  let cfg;
  try { cfg = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (_) { return; }
  cfg.plugins = cfg.plugins || {};
  if (cfg.plugins.SplashScreen) return; // the person's own settings stay
  cfg.plugins.SplashScreen = { launchAutoHide: false, launchFadeOutDuration: 200, backgroundColor: '#f4f1ea', showSpinner: false };
  fs.writeFileSync(file, JSON.stringify(cfg, null, 2) + '\n');
}

function patchRoutes(front, { layout, gallery, empty }) {
  const file = path.join(front, 'routes', 'web.kreft');
  if (!fs.existsSync(file)) return;
  let txt = fs.readFileSync(file, 'utf8');
  const before = txt;
  if (layout) {
    txt = txt.replace(/(Route\.view\('\/(?:welcome)?', 'pages\/Home\.kreft'\))\.layout\('none'\)/g, "$1.layout('mobile')");
    txt = txt.replace(/Route\.layout\('guest'\)\.group\(/g, "Route.layout('mobile').group(");
  }
  if (gallery && !txt.includes('EdgeGallery')) txt = txt.replace(/\n(\/\/ Documentation)/, "\n// Every edge component, live (kreft mobile:ui --gallery)\nRoute.view('/edge', 'pages/EdgeGallery.kreft').name('edge').title('Components').layout('mobile')\n\n$1");
  if (gallery && !txt.includes('EdgeGallery')) txt += "\nRoute.view('/edge', 'pages/EdgeGallery.kreft').name('edge').title('Components')\n";
  if (layout && !empty && !txt.includes('pages/Todos.kreft')) txt += "\nRoute.view('/todos', 'pages/Todos.kreft').name('todos').title('Tasks').layout('mobile')\n";
  if (txt !== before) fs.writeFileSync(file, txt);
}

// the bottom buttons of layouts/mobile.kreft: Home, auth-gated app pages, Sign in for guests, and Back (at most 5 visible)
function bottomItems(front, { empty } = {}) {
  const has = (f) => fs.existsSync(path.join(front, f));
  const items = [{ label: 'Home', icon: 'home', to: '/' }];
  if (empty) {
    // One-person app: Dashboard and Profile are merged into a single Account tab.
    if (has('pages/Dashboard.kreft')) items.push({ label: 'Account', icon: 'user', to: '/dashboard', auth: true });
  } else {
    if (has('pages/Dashboard.kreft')) items.push({ label: 'Dashboard', icon: 'grid', to: '/dashboard', auth: true });
    if (has('pages/Users.kreft')) items.push({ label: 'Users', icon: 'users', to: '/users', auth: true });
    if (has('pages/Profile.kreft')) items.push({ label: 'Profile', icon: 'user', to: '/profile', auth: true });
    if (items.length < 4) items.push({ label: 'Tasks', icon: 'check-circle', to: '/todos' });
  }
  if (has('pages/auth/Login.kreft')) items.push({ label: 'Sign in', icon: 'lock', to: '/login', guest: true });
  const lines = items.map((i) => `      { label: '${i.label}', icon: '${i.icon}', to: '${i.to}'${i.auth ? ', auth: true' : ''}${i.guest ? ', guest: true' : ''} },`);
  lines.push(`      { id: 'back', label: 'Back', icon: 'back', onTap: goBackTap },`);
  return lines.join('\n');
}

const EMPTY_HOME = `<!-- Your app's home screen. Edit this page to start building. -->
use edge

state appName = Kreftjs.env.PUBLIC_APP_NAME || 'My App'

on ready { edge.setTop({ title: appName }) }

<view>
  <div class="edge-page blank">
    <div class="edge-card blank-card">
      <h2>{appName}</h2>
      <p>Edit <code>frontend/pages/Home.kreft</code> to build your first screen.</p>
    </div>
  </div>
</view>

<style scoped>
.blank { min-height: 60vh; display: flex; align-items: center; justify-content: center; }
.blank-card { width: 100%; max-width: 420px; text-align: center; display: flex; flex-direction: column; gap: 8px; padding: 28px 20px; }
.blank-card h2 { margin: 0; font-size: 22px; font-weight: 800; letter-spacing: -0.02em; }
.blank-card p { margin: 0; font-size: 14px; color: var(--edge-muted); line-height: 1.5; }
.blank-card code { font-size: 13px; padding: 2px 6px; border-radius: 6px; background: var(--edge-surface); color: var(--edge-fg); }
</style>
`;

const OFFLINE_EMPTY_HOME = `<!-- Your offline-first home screen. Local SQLite is ready via Kreftjs.native.db. -->
use edge

state appName = Kreftjs.env.PUBLIC_APP_NAME || 'My App'
state engine = 'sqlite'

on ready {
  edge.setTop({ title: appName })
  Kreftjs.native.db.open().then((res) => { engine = (res && res.engine) || 'sqlite' })
}

<view>
  <div class="edge-page blank">
    <div class="edge-card blank-card">
      <div><span class="edge-pill">Offline SQLite · {engine}</span></div>
      <h2>{appName}</h2>
      <p>Edit <code>frontend/pages/Home.kreft</code> to build your first screen. Query local SQLite anytime with <code>Kreftjs.native.db</code>.</p>
    </div>
  </div>
</view>

<style scoped>
.blank { min-height: 60vh; display: flex; align-items: center; justify-content: center; }
.blank-card { width: 100%; max-width: 420px; text-align: center; display: flex; flex-direction: column; gap: 10px; padding: 28px 20px; }
.blank-card h2 { margin: 0; font-size: 22px; font-weight: 800; letter-spacing: -0.02em; }
.blank-card p { margin: 0; font-size: 14px; color: var(--edge-muted); line-height: 1.5; }
.blank-card code { font-size: 13px; padding: 2px 6px; border-radius: 6px; background: var(--edge-surface); color: var(--edge-fg); }
</style>
`;

const OFFLINE_SQLITE_HOME = `<!-- Offline-first mobile home screen powered by on-device SQLite (no server needed). -->
use edge

state appName = Kreftjs.env.PUBLIC_APP_NAME || 'My App'
state items = []
state text = ''
state engine = 'sqlite'

const MIGRATIONS = [
  { id: '001_create_items', up: 'CREATE TABLE IF NOT EXISTS items (id INTEGER PRIMARY KEY, title TEXT, created_at TEXT)' },
]

action refresh() {
  Kreftjs.native.db.query('SELECT * FROM items ORDER BY id DESC').then((rows) => { items = rows || [] })
}

action addItem() {
  const title = text.trim()
  if (!title) return
  text = ''
  Kreftjs.native.db.execute('INSERT INTO items (title, created_at) VALUES (?, ?)', [title, new Date().toISOString()]).then(() => {
    Kreftjs.native.haptics.notification('success')
    refresh()
  })
}

action removeItem(item) {
  Kreftjs.native.db.execute('DELETE FROM items WHERE id = ?', [item.id]).then(() => refresh())
}

on ready {
  edge.setTop({ title: appName })
  Kreftjs.native.db.migrate(MIGRATIONS).then((res) => {
    engine = res.engine || 'sqlite'
    refresh()
  })
}

<view>
  <div class="edge-page">
    <div class="edge-card off-card">
      <div class="off-head">
        <h2>{appName}</h2>
        <span class="edge-pill">Offline · {engine}</span>
      </div>
      <p class="off-sub">100% on-device SQLite. No backend server required.</p>
      <edge-row gap={8}>
        <edge-text-input k-model="text" placeholder="Add a local note…" @enter="addItem()"></edge-text-input>
        <edge-button label="Add" icon="plus" @click="addItem()"></edge-button>
      </edge-row>
    </div>
    <edge-list k-if="items.length" inset margin={0} items={items.map((it) => ({ id: it.id, title: it.title, subtitle: 'Tap to delete', icon: 'check-circle' }))} @select="removeItem($event)"></edge-list>
    <p k-else class="off-empty">No items yet. Add one above — it saves directly in SQLite on this device.</p>
  </div>
</view>

<style scoped>
.off-card { display: flex; flex-direction: column; gap: 10px; }
.off-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.off-head h2 { margin: 0; font-size: 20px; font-weight: 800; letter-spacing: -0.02em; }
.off-sub { margin: 0; font-size: 13.5px; color: var(--edge-muted); }
.off-empty { margin: 8px 4px; font-size: 14px; color: var(--edge-muted); text-align: center; }
</style>
`;

// the first account of an empty app is the only account: a second registration is refused with a clear message
function singleUserRegister(project) {
  const f = path.join(project, 'backend', 'app', 'Http', 'Controllers', 'Auth', 'RegisteredUserController.js');
  if (!fs.existsSync(f)) return;
  let code = fs.readFileSync(f, 'utf8');
  if (code.includes('already has its user')) return;
  code = code.replace("const { Hash } = require('kreftjs/server')", "const { Hash, abort } = require('kreftjs/server')");
  code = code.replace(/(\n\s*async store\(req\) \{\n)/, "$1    // this app is made for one person: the first account is the only account\n    if ((await User.count()) > 0) abort(403, 'This app already has its user. Log in instead.')\n");
  fs.writeFileSync(f, code);
}

// what a phone app tells the next person and the next AI agent, in the app's own AGENTS.md (added once)
const PHONE_AGENTS = `
## Phone app

This is also a phone app: pages use \`frontend/layouts/mobile.kreft\` (a top bar and a bottom bar that never move, and a
middle that scrolls), and the phone UI kit is 44 \`<edge-*>\` components in \`frontend/components/edge/\` — written in a
page with no import. Apple glass is on by default; \`edge.setGlass(false)\` turns it off.

- Do not guess the kit: \`npx kreft mobile:components --json\` prints every element with its props, defaults, events and
  slots, and \`npx kreft mobile:components card\` finds a few. \`--json\` is the whole manifest, made for AI agents.
- Plain words work wherever a prop has a formal name: \`value\` = \`modelValue\`, \`open\` = \`modelValue\`, \`look\` = \`variant\`,
  \`mixed\` = \`indeterminate\`; \`@update:value\` and \`@update:open\` hear \`update:modelValue\`.
- Everyday helpers on \`edge\`: \`edge.say('Saved')\`, \`edge.ask('Delete?')\`, \`edge.go('/path')\`, \`edge.back()\`,
  \`edge.setGlass(true)\`, \`edge.setTop({ title })\`, \`edge.hideBars()\`.
- A bar colour a page sets (\`edge.setTop({ bg })\`, \`edge.setBottom({ bg })\`) turns that bar's glass off so it shows.
  \`edge.setTop({ menu: true })\` puts the menu button in place of the automatic back arrow (\`back: true\` keeps the arrow).
- A page is \`use edge\`, then a \`<view>\` whose content sits in \`.edge-page\`, then an optional \`<style scoped>\`. Never wrap a
  page in \`<edge-shell>\`: the layout already does. Put data in \`Kreftjs.native.db\` when it must survive a restart.
`;

function addPhoneAgents(root) {
  const file = path.join(root, 'AGENTS.md');
  if (!fs.existsSync(file)) return false;
  const text = fs.readFileSync(file, 'utf8');
  if (text.includes('## Phone app')) return false;
  fs.writeFileSync(file, text.replace(/\s*$/, '\n') + PHONE_AGENTS);
  return true;
}

// One-time cascade migration for an app made before the layers: wrap a component's look in @layer components and the
// data-edge reset in @layer base. Values are never touched; only which rule wins when a page adds a utility class changes.
function modernizeCascade(front) {
  const dir = path.join(front, 'components', 'edge');
  let changed = 0;
  if (fs.existsSync(dir)) {
    for (const name of fs.readdirSync(dir).filter((n) => /^Edge\w+\.kreft$/.test(n))) {
      const file = path.join(dir, name);
      const src = fs.readFileSync(file, 'utf8');
      const m = /<style scoped>([\s\S]*?)<\/style>/.exec(src);
      if (!m || m[1].trim().startsWith('@layer components')) continue;
      const wrapped = '<style scoped>\n@layer components {' + m[1].replace(/\s+$/, '') + '\n}\n</style>';
      fs.writeFileSync(file, src.slice(0, m.index) + wrapped + src.slice(m.index + m[0].length));
      changed++;
    }
  }
  const cssFile = path.join(front, 'edge.css');
  if (fs.existsSync(cssFile)) {
    let css = fs.readFileSync(cssFile, 'utf8');
    if (!css.includes('@layer theme, base, components, utilities')) {
      css = css.replace(/^(\/\*[\s\S]*?\*\/\s*)/, '$1\n@layer theme, base, components, utilities;\n');
    }
    // an app made before the scroll fix: add the rule that drops the blur while the page moves
    if (!css.includes('html.edge-scrolling')) {
      const tpl = fs.readFileSync(path.join(SRC, 'edge.css'), 'utf8');
      const at = tpl.indexOf('/* while a finger');
      if (at !== -1) {
        const end = tpl.indexOf('backdrop-filter: none;', at);
        const close = tpl.indexOf('}', end);
        if (end !== -1 && close !== -1) css = css.replace(/\s*$/, '\n\n') + tpl.slice(at, close + 1) + '\n';
      }
    }
    // an app made before the built-in utilities: add the same subset the new kit ships
    if (!css.includes('.bg-red-900')) {
      const tpl = fs.readFileSync(path.join(SRC, 'edge.css'), 'utf8');
      const at = tpl.indexOf('/* ---- everyday utilities');
      if (at !== -1) css = css.replace(/\s*$/, '\n\n') + tpl.slice(at);
    }
    if (!/@layer base \{[\s\S]{0,200}html button\[data-edge\]/.test(css)) {
      const start = css.indexOf('html button[data-edge] {');
      const endMark = 'button[data-edge]:focus-visible { outline: 2px solid var(--edge-ring); outline-offset: 2px; }';
      const end = css.indexOf(endMark);
      if (start !== -1 && end > start) {
        const block = css.slice(start, end + endMark.length);
        css = css.slice(0, start) + '@layer base {\n' + block + '\n}\n' + css.slice(end + endMark.length);
      }
    }
    fs.writeFileSync(cssFile, css);
  }
  return changed;
}

// An older app has two left icons: the menu is always in edge.top.left, and the bar also draws Back on a subpage.
// Patch the copy in place (idempotent, with a backup): one icon, and the rail is the menu on a wide/unfolded screen.
function fixLayoutTopBar(front) {
  const file = path.join(front, 'layouts', 'mobile.kreft');
  if (!fs.existsSync(file)) return false;
  const src = fs.readFileSync(file, 'utf8');
  if (src.includes('leftButtons') || !/left=\{\s*edge\.top\.left\s*\}/.test(src)) return false;
  let out = src;

  if (!out.includes('state wide =')) {
    const at = out.indexOf('state menuOpen = false');
    if (at === -1) return false;
    const end = out.indexOf('\n', at);
    out = out.slice(0, end + 1)
      + "// the rail replaces the bottom bar from 840px up (tablet, unfolded phone); the top bar must not keep a menu button\n"
      + "state wide = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(min-width: 840px)').matches : false\n"
      + "let wideQuery = null\nlet onWide = null\nlet onResize = null\n"
      + out.slice(end + 1);
  }

  if (!out.includes('wideQuery = window.matchMedia')) {
    const m = /on ready \{\n/.exec(out);
    if (!m) return false;
    const at = m.index + m[0].length;
    out = out.slice(0, at)
      + "  if (typeof window !== 'undefined' && window.matchMedia) {\n"
      + "    wideQuery = window.matchMedia('(min-width: 840px)')\n"
      + "    onWide = (event) => { wide = event.matches; if (wide) menuOpen = false }\n"
      + "    wide = wideQuery.matches\n"
      + "    wideQuery.addEventListener('change', onWide)\n"
      + "  }\n"
      + out.slice(at);
  }
  if (!out.includes('onResize = () =>')) {
    const m = /on ready \{\n/.exec(out);
    if (!m) return false;
    const at = m.index + m[0].length;
    out = out.slice(0, at)
      + "  // some Android WebViews do not fire the media-query change on a fold: the resize event always does\n"
      + "  onResize = () => { wide = window.innerWidth >= 840; if (wide) menuOpen = false }\n"
      + "  window.addEventListener('resize', onResize, { passive: true })\n"
      + out.slice(at);
  }

  if (!out.includes('wideQuery.removeEventListener')) {
    const m = /on destroy \{([^\n}]*)\}/.exec(out);
    if (m) {
      const body = m[1].trim();
      const sep = body && !body.endsWith(';') ? ';' : '';
      out = out.slice(0, m.index) + 'on destroy {' + m[1] + sep
        + " if (wideQuery && onWide) wideQuery.removeEventListener('change', onWide); if (onResize) window.removeEventListener('resize', onResize) }"
        + out.slice(m.index + m[0].length);
    } else {
      out += "\non destroy { if (wideQuery && onWide) wideQuery.removeEventListener('change', onWide); if (onResize) window.removeEventListener('resize', onResize) }\n";
    }
  }

  if (!out.includes('let onResize')) out = out.replace(/(state wide = [^\n]*\n)/, '$1let onResize = null\n');
  if (!out.includes('derive leftButtons')) {
    const m = /derive showBack = [^\n]*\n/.exec(out);
    if (!m) return false;
    const at = m.index + m[0].length;
    out = out.slice(0, at)
      + "// one icon on the left: the rail is the menu on a wide screen, and Back replaces it on a subpage\nderive leftButtons = (wide || showBack) ? edge.top.left.filter((b) => !(b && b.id === 'menu')) : edge.top.left\n"
      + out.slice(at);
  }

  out = out.replace(/left=\{\s*edge\.top\.left\s*\}/, 'left={leftButtons}');
  if (out === src) return false;
  const backup = path.join(path.dirname(front), '.kreft', 'backup', 'frontend', 'layouts', 'mobile.kreft');
  fs.mkdirSync(path.dirname(backup), { recursive: true });
  fs.copyFileSync(file, backup);
  fs.writeFileSync(file, out);
  return true;
}

function install(target, opts = {}) {
  const front = require('./layout.js').layout(target).frontend;
  const added = [];
  for (const n of components()) if (copy(path.join(SRC, 'edge', n + '.kreft'), path.join(front, 'components', 'edge', n + '.kreft'))) added.push(n);
  copy(path.join(SRC, 'kreftjs-native.js'), path.join(front, 'kreftjs-native.js'));
  const offlineAuth = Boolean(opts.offline && fs.existsSync(path.join(front, 'pages', 'auth', 'Login.kreft')));
  if (offlineAuth) {
    copy(path.join(SRC, 'offline-auth.js'), path.join(front, 'offline-auth.js'));
    const regFile = path.join(front, 'pages', 'auth', 'Register.kreft');
    if (fs.existsSync(regFile)) {
      fs.writeFileSync(regFile, fs.readFileSync(regFile, 'utf8').replace("$router.replace('/verify-email')", "$router.replace('/')"));
    }
  }
  if (!opts.empty && !opts.offline) copy(path.join(SRC, 'web-demo.html'), path.join(front, 'web-demo.html'));   // the page the gallery shows in its web view
  if (fs.existsSync(APP_UI_CSS)) copy(APP_UI_CSS, path.join(front, 'ui.css'));
  copy(path.join(SRC, 'edge.css'), path.join(front, 'edge.css'));
  const themeFile = path.join(front, 'theme.css');
  if (!fs.existsSync(themeFile)) {
    const { THEME_CSS } = require('./cli/publish.js');
    fs.mkdirSync(path.dirname(themeFile), { recursive: true });
    fs.writeFileSync(themeFile, THEME_CSS('theme.css'));
  }
  if (opts.layout) {
    if (!opts.empty && !opts.offline) copy(path.join(SRC, 'pages', 'Todos.kreft'), path.join(front, 'pages', 'Todos.kreft'));
    const to = path.join(front, 'layouts', 'mobile.kreft');
    if (copy(path.join(SRC, 'layouts', 'mobile.kreft'), to)) {
      let txt = fs.readFileSync(to, 'utf8');
      txt = txt.replace(/( *\{ label: 'Home', icon: 'home', to: '\/' \},\n)( *\{ label: 'Tasks', icon: 'check-circle', to: '\/todos' \},\n)( *\{ id: 'back', label: 'Back', icon: 'back', onTap: goBackTap \},)/, () => bottomItems(front, { empty: opts.empty || opts.offline }));
      if (opts.empty || opts.offline) txt = txt.replace(/^[ \t]*\{ label: 'Components', icon: 'grid', to: '\/edge', badge: \d+ \},\r?\n/m, '');
      // --empty is a blank starter: the bars, and nothing to open — no drawer, no menu button
      if (opts.empty) {
        txt = txt.replace(/\r?\n[ \t]*<edge-side-nav\b[\s\S]*?<\/edge-side-nav>/, '');
        txt = txt.replace(/left: \[\{ icon: 'menu', id: 'menu', label: 'Menu', onTap: \(\) => \{ menuOpen = true \} \}\],/, 'left: [],');
        // a floating pill bar for the one-person app
        txt = txt.replace('floating: false, blur: true, border: true,', 'floating: true, blur: true, border: true,');
        txt = txt.replace('floating: false, blur: false, border: true,', 'floating: true, blur: true, border: true,');
      }
      fs.writeFileSync(to, txt);
    }
    if (opts.empty || opts.offline) {
      const home = path.join(front, 'pages', 'Home.kreft');
      fs.mkdirSync(path.dirname(home), { recursive: true });
      const homeTemplate = opts.empty ? (opts.offline ? OFFLINE_EMPTY_HOME : EMPTY_HOME) : OFFLINE_SQLITE_HOME;
      fs.writeFileSync(home, homeTemplate);
    }
  }
  if (opts.gallery && !opts.empty && !opts.offline) copy(path.join(SRC, 'pages', 'EdgeGallery.kreft'), path.join(front, 'pages', 'EdgeGallery.kreft'));
  // --empty --auth: one account (yours) — a personal dashboard and a users page that is only you
  const singleUser = Boolean(opts.empty && opts.auth && fs.existsSync(path.join(front, 'pages', 'auth', 'Login.kreft')));
  if (singleUser) {
    for (const page of ['Dashboard', 'Users']) {
      copy(path.join(SRC, 'pages', 'empty', page + '.kreft'), path.join(front, 'pages', page + '.kreft'), true);
    }
    singleUserRegister(require('./layout.js').layout(target).project);
  }
  const layoutFixed = fixLayoutTopBar(front);
  modernizeCascade(front);
  patchIndex(front, { ...opts, offlineAuth });
  if (patchSplash(front)) patchCapacitorSplash(require('./layout.js').layout(target).project);
  patchRoutes(front, { ...opts, empty: opts.empty || opts.offline });
  addPhoneAgents(require('./layout.js').layout(target).project);
  return { front, added, layoutFixed };
}

function run(args = []) {
  const dir = args.find((a) => !a.startsWith('-'));
  const root = dir ? path.resolve(dir) : process.cwd();
  const lay = require('./layout.js').layout(root);
  if (!fs.existsSync(path.join(lay.frontend, 'index.html'))) {
    console.error(`\n  This folder is not a Kreft app (no index.html here):\n      ${root}\n`);
    process.exit(1);
  }
  const r = install(root, { layout: args.includes('--layout'), gallery: args.includes('--gallery') });
  if (r.layoutFixed) console.log('  Layout: one left icon per screen (Menu on a phone, Back on a subpage, none under the rail).');
  console.log(`  Phone UI kit: ${r.added.length ? 'added ' + r.added.length + ' components to components/edge/' : 'already there'} (kreftjs-native.js, edge.css${args.includes('--layout') ? ', layouts/mobile.kreft' : ''}${args.includes('--gallery') ? ', pages/EdgeGallery.kreft' : ''}).`);
}

module.exports = { install, run, components, modernizeCascade, fixLayoutTopBar };
