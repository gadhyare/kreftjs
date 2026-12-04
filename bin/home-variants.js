/*
 * Home pages made for apps, not for the web:
 *
 *   kreft new my-app --mobile      the home page is a phone screen: top bar, cards, big touch targets, bottom tab bar
 *   kreft new my-app --electron    the home page is a desktop workspace: sidebar, toolbar, cards, shortcuts
 *   kreft make:home --mobile | --desktop     (re)write them in an existing project (replaces pages/Home.kreft)
 *
 * Both together: pages/Home.kreft shows the desktop one inside the Electron window and the phone one everywhere else.
 * Add ?platform=mobile or ?platform=desktop to the address to preview either in a normal browser.
 *
 * The generated files are plain .kreft files in the project: change them freely.
 */
const fs = require('fs');
const path = require('path');

// what the project has: no-auth projects have no dashboard, users or profile pages
function features(front) {
  const has = (f) => fs.existsSync(path.join(front, f));
  return { dashboard: has('pages/Dashboard.kreft'), users: has('pages/Users.kreft'), profile: has('pages/Profile.kreft'), docs: has('docs/Docs.kreft'), auth: has('pages/auth') };
}

const js = (v) => JSON.stringify(v).replace(/</g, '\\u003c');

function mobileSource(f, { standalone = false } = {}) {
  const tiles = [
    f.dashboard && { icon: 'grid', label: 'Dashboard', sub: 'Metrics & overview', to: '/dashboard', tint: 'rgba(37, 99, 235, .12)', color: '#2563eb' },
    f.users && { icon: 'users', label: 'Users', sub: 'Team directory', to: '/users', tint: 'rgba(124, 58, 237, .12)', color: '#7c3aed' },
    f.profile && { icon: 'user', label: 'Profile', sub: 'Account & security', to: '/profile', tint: 'rgba(5, 150, 105, .12)', color: '#059669' },
    { icon: 'code', label: 'Components', sub: '44 native UI parts', to: '/edge', tint: 'rgba(251, 95, 2, .12)', color: '#fb5f02' },
    { icon: 'check-circle', label: 'Tasks', sub: 'Todo list example', to: '/todos', tint: 'rgba(16, 185, 129, .12)', color: '#10b981' },
  ].filter(Boolean);
  const tabs = [{ icon: 'home', label: 'Home', to: '/' }, ...tiles.filter((t) => !['/edge'].includes(t.to)).slice(0, 3)];
  const bars = standalone ? {
    top: '\n    <template k-slot:top><edge-top-bar title={app} center></edge-top-bar></template>',
    bottom: '\n    <template k-slot:bottom><edge-bottom-nav items={tabs}></edge-bottom-nav></template>',
    open: '<edge-shell>', close: '</edge-shell>',
  } : { top: '', bottom: '', open: '<div>', close: '</div>' };
  return `<!-- The home page of the phone app, built from the edge components (components/edge/).
     ${standalone ? 'It draws its own top bar and bottom bar.' : 'The top bar and the bottom bar come from layouts/mobile.kreft and never move; only this page scrolls.'}
     @tap, @swipeleft and @longpress are Kreft's touch events. Add ?platform=mobile in a browser to preview it. -->

state app = Kreftjs.env.PUBLIC_APP_NAME || 'My app'
state tiles = ${js(tiles)}${standalone ? `\nstate tabs = ${js(tabs)}` : ''}
state taps = 0
state note = 'Tap to count · Swipe left to reset · Hold to double'
state status = ''
state hour = new Date().getHours()
derive greeting = hour < 5 ? 'Good night' : hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
derive platform = Kreftjs.native ? Kreftjs.native.platform() : 'web'

action hit() {
  taps++
  note = 'Tapped ' + taps + (taps === 1 ? ' time' : ' times')
  if (Kreftjs.native) Kreftjs.native.haptics.impact('light')
}
action reset() {
  taps = 0
  note = 'Reset by swipe'
  if (Kreftjs.native) Kreftjs.native.haptics.notification('warning')
}
action boost() {
  taps = taps ? taps * 2 : 2
  note = 'Doubled by long press'
  if (Kreftjs.native) Kreftjs.native.haptics.impact('heavy')
}
action shareApp() {
  if (!Kreftjs.native) return
  Kreftjs.native.system.share({ title: app, text: 'Built with Kreft', url: 'https://kreftjs.com' }).then((ok) => {
    status = ok ? 'Shared successfully' : 'Share cancelled'
  })
}
action browseAnyFile() {
  if (!Kreftjs.native) return
  Kreftjs.native.file.browse().then((list) => {
    if (!list.length) { status = 'No file selected'; return }
    const f = list[0]
    const kb = f.size >= 1048576 ? (f.size / 1048576).toFixed(1) + ' MB' : (f.size / 1024).toFixed(1) + ' KB'
    status = f.name + ' (' + kb + ', ' + (f.ext || f.type) + ')'
  })
}
action checkDevice() {
  if (!Kreftjs.native) return
  Kreftjs.native.device.info().then((i) => {
    status = (i.manufacturer ? i.manufacturer + ' ' : '') + (i.model || i.platform) + ' · ' + i.operatingSystem + ' ' + (i.osVersion || '')
  })
}

<view>
  ${bars.open}${bars.top}
    <section class="page">
      <div class="hero">
        <div class="hero-top">
          <span class="pill"><i class="dot"></i>{platform}</span>
          <span class="ver">Kreft Mobile</span>
        </div>
        <p class="hi">{greeting}<span k-if="$store.auth && $store.auth.user">, {$store.auth.user.name}</span></p>
        <h2>{app}</h2>
        <p class="sub">One codebase for web, Android, iOS, and desktop.</p>
        <div class="hero-actions">
          <button data-edge type="button" class="cta" @click="$router.go('/edge')">Explore UI <edge-icon name="chevron-right" size={16}></edge-icon></button>
          <button data-edge type="button" class="ghost" @click="shareApp()"><edge-icon name="share" size={16}></edge-icon> Share</button>
        </div>
      </div>

      <div class="sec-head"><span>Quick Actions</span></div>
      <div class="quick-strip">
        <button data-edge type="button" class="qbtn" @click="browseAnyFile()"><span class="qico"><edge-icon name="folder" size={18}></edge-icon></span><span>Browse file</span></button>
        <button data-edge type="button" class="qbtn" @click="shareApp()"><span class="qico"><edge-icon name="share" size={18}></edge-icon></span><span>Share</span></button>
        <button data-edge type="button" class="qbtn" @click="checkDevice()"><span class="qico"><edge-icon name="phone" size={18}></edge-icon></span><span>Device</span></button>
        <button data-edge type="button" class="qbtn" @click="$router.go('/edge')"><span class="qico"><edge-icon name="grid" size={18}></edge-icon></span><span>Components</span></button>
      </div>
      <div k-if="status" class="status-bar"><edge-icon name="check-circle" size={16}></edge-icon><span>{status}</span></div>

      <div class="sec-head"><span>Workspace</span></div>
      <div class="grid">
        <edge-pressable k-each="(t, i) in tiles" k-key="t.to" feedback="scale" haptics @press="$router.go(t.to)">
          <div class="tile" :style="{ animationDelay: (i * 50) + 'ms' }">
            <div class="tile-top">
              <span class="tico" :style="{ background: t.tint, color: t.color }"><edge-icon name={t.icon} size={20} stroke={2.2}></edge-icon></span>
              <edge-icon name="chevron-right" size={16} color="var(--edge-muted)"></edge-icon>
            </div>
            <div class="tile-copy">
              <span class="tlabel">{t.label}</span>
              <span class="tsub">{t.sub}</span>
            </div>
          </div>
        </edge-pressable>
      </div>

      <div class="sec-head"><span>Interactive Gestures</span></div>
      <edge-gesture-area @tap="hit()" @swipeleft="reset()" @longpress="boost()">
        <div class="card try">
          <div class="try-num">{taps}</div>
          <div class="try-copy">
            <span class="try-title">Touch &amp; Haptics</span>
            <span class="try-note">{note}</span>
          </div>
        </div>
      </edge-gesture-area>
    </section>${bars.bottom}
  ${bars.close}
</view>

<style scoped>
.page { display: flex; flex-direction: column; gap: 14px; padding: 14px 16px 32px; }
.hero { position: relative; overflow: hidden; padding: 20px; border-radius: var(--edge-radius-xl, 24px); color: #f8fafc; background: radial-gradient(circle at 88% 12%, rgba(251, 95, 2, .42), transparent 52%), linear-gradient(145deg, #0f172a 0%, #1e293b 100%); box-shadow: var(--edge-shadow-2, none); }
.hero-top { display: flex; align-items: center; justify-content: space-between; margin-bottom: 14px; }
.pill { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 999px; background: rgba(255, 255, 255, .12); font-size: 12px; font-weight: 600; text-transform: capitalize; color: #f8fafc; }
.dot { width: 7px; height: 7px; border-radius: 50%; background: #10b981; box-shadow: 0 0 0 3px rgba(16, 185, 129, .25); }
.ver { font-size: 11px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: rgba(248, 250, 252, .55); }
.hi { margin: 0 0 2px; font-size: 13px; color: rgba(248, 250, 252, .72); }
.hero h2 { margin: 0 0 6px; color: #fff; font-size: 26px; font-weight: 800; line-height: 1.15; letter-spacing: -0.03em; }
.sub { margin: 0 0 18px; font-size: 13px; line-height: 1.45; color: rgba(248, 250, 252, .72); }
.hero-actions { display: flex; gap: 8px; flex-wrap: wrap; }
.cta { display: inline-flex; align-items: center; gap: 6px; padding: 10px 16px; border-radius: 999px; background: #fb5f02; color: #fff; font-size: 14px; font-weight: 600; }
.cta:active { transform: scale(.96); opacity: .9; }
.ghost { display: inline-flex; align-items: center; gap: 6px; padding: 10px 14px; border-radius: 999px; background: rgba(255, 255, 255, .12); color: #fff; font-size: 14px; font-weight: 600; }
.ghost:active { transform: scale(.96); background: rgba(255, 255, 255, .2); }
.sec-head { display: flex; align-items: center; justify-content: space-between; padding: 4px 2px 0; font-size: 12px; font-weight: 700; letter-spacing: .05em; text-transform: uppercase; color: var(--edge-muted); }
.quick-strip { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; padding: 2px 0; }
.qbtn { display: inline-flex; align-items: center; gap: 8px; min-width: 0; padding: 10px 14px; border-radius: var(--edge-radius, 16px); background: var(--edge-card); border: 1px solid var(--edge-border); color: var(--edge-fg); font-size: 13px; font-weight: 600; box-shadow: var(--edge-shadow-1, none); }
.qbtn:active { transform: scale(.96); background: var(--edge-surface); }
.qico { display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px; border-radius: 8px; background: var(--edge-surface); color: var(--edge-fg); }
.status-bar { display: flex; align-items: center; gap: 8px; padding: 10px 14px; border-radius: var(--edge-radius, 14px); background: var(--edge-accent-soft); color: var(--edge-accent); font-size: 13px; font-weight: 600; word-break: break-word; }
.grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; }
.tile { animation: tile-in .4s ease both; display: flex; flex-direction: column; justify-content: space-between; gap: 16px; min-height: 112px; padding: 14px; background: var(--edge-card); border: 1px solid var(--edge-border); border-radius: var(--edge-radius-lg, 20px); box-shadow: var(--edge-shadow-1, none); }
.tile-top { display: flex; align-items: center; justify-content: space-between; }
.tico { display: inline-flex; align-items: center; justify-content: center; width: 38px; height: 38px; border-radius: 12px; }
.tile-copy { display: flex; flex-direction: column; gap: 2px; }
.tlabel { font-size: 15px; font-weight: 700; color: var(--edge-fg); letter-spacing: -0.01em; }
.tsub { font-size: 12px; color: var(--edge-muted); }
.card { display: flex; align-items: center; gap: 16px; padding: 16px; background: var(--edge-card); border: 1px solid var(--edge-border); border-radius: var(--edge-radius-lg, 20px); box-shadow: var(--edge-shadow-1, none); }
.try { user-select: none; -webkit-user-select: none; }
.try-num { flex: none; display: inline-flex; align-items: center; justify-content: center; min-width: 56px; height: 56px; padding: 0 12px; border-radius: 16px; background: var(--edge-surface); color: var(--edge-fg); font-size: 24px; font-weight: 800; font-variant-numeric: tabular-nums; }
.try-copy { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.try-title { font-size: 15px; font-weight: 700; color: var(--edge-fg); }
.try-note { font-size: 12px; color: var(--edge-muted); line-height: 1.4; }
@keyframes tile-in { from { opacity: 0; transform: translateY(10px) scale(.97); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { .tile { animation: none; } }
</style>
`;
}

function desktopSource(f) {
  const nav = [
    { label: 'Home', to: '/' },
    f.dashboard && { label: 'Dashboard', to: '/dashboard' },
    f.users && { label: 'Users', to: '/users' },
    f.profile && { label: 'Profile', to: '/profile' },
    f.docs && { label: 'Docs', to: '/docs' },
    { label: 'Error monitor', to: '/error-monitor' },
  ].filter(Boolean);
  return `<!-- The home page of the desktop app: a sidebar, a toolbar and a workspace, like a real desktop program.
     Inside the Electron window window.kreftDesktop gives the app name, version and system.
     Add ?platform=desktop in a browser to preview it. -->

state app = Kreftjs.env.PUBLIC_APP_NAME || 'My app'
state nav = ${js(nav)}
state query = ''
state info = { name: app, version: '', platform: 'browser' }
state shortcuts = [
  { keys: 'F12', does: 'Open or close the developer tools' },
  { keys: 'Ctrl / ⌘ + R', does: 'Reload the window' },
  { keys: 'Ctrl / ⌘ + +  /  −', does: 'Zoom in and out' },
  { keys: 'F11', does: 'Full screen' },
]
derive shown = nav.filter((n) => n.label.toLowerCase().includes(query.trim().toLowerCase()))

on ready {
  if (window.kreftDesktop && window.kreftDesktop.getInfo) {
    window.kreftDesktop.getInfo().then((i) => { info = { name: i.name, version: i.version, platform: i.platform + ' ' + i.arch } }).catch(() => {})
  }
}

<view>
  <div class="shell">
    <aside class="side">
      <div class="brand"><img src="logo-mark.svg" alt="" width="22" height="22"><span>{app}</span></div>
      <nav aria-label="Main">
        <kreft-link k-for="n in nav" to={n.to} class="item" active-class="on" exact-active-class="on">{n.label}</kreft-link>
      </nav>
      <p class="foot">{info.name} {info.version}<br>{info.platform}</p>
    </aside>

    <section class="work">
      <header class="toolbar">
        <h1>Home</h1>
        <input type="search" placeholder="Search pages…" k-model="query" aria-label="Search pages">
      </header>

      <div class="content">
        <div class="cards">
          <article class="card"><p class="small">Application</p><p class="big">{info.name}</p></article>
          <article class="card"><p class="small">Version</p><p class="big">{info.version || 'dev'}</p></article>
          <article class="card"><p class="small">System</p><p class="big">{info.platform}</p></article>
        </div>

        <h2>Open</h2>
        <div class="list">
          <kreft-link k-for="n in shown" to={n.to} class="row"><span>{n.label}</span><span class="arrow">→</span></kreft-link>
          <p k-if="shown.length === 0" class="empty">No page matches “{query}”.</p>
        </div>

        <h2>Shortcuts</h2>
        <table class="keys">
          <tr k-for="s in shortcuts"><td><kbd>{s.keys}</kbd></td><td>{s.does}</td></tr>
        </table>
      </div>
    </section>
  </div>
</view>

<style scoped>
.shell { display: grid; grid-template-columns: 232px 1fr; height: 100vh; background: var(--background); color: var(--foreground); }
.side { display: flex; flex-direction: column; gap: 8px; padding: 16px 12px; background: var(--accent); border-right: 1px solid var(--border); overflow: auto; }
.brand { display: flex; align-items: center; gap: 8px; padding: 4px 8px 12px; font-weight: 700; letter-spacing: -0.02em; }
.item { display: block; padding: 8px 10px; border-radius: 6px; color: var(--muted); text-decoration: none; font-size: 14px; }
.item:hover { background: var(--accent-strong); color: var(--foreground); }
.item.on { background: var(--accent-strong); color: var(--foreground); font-weight: 600; }
.foot { margin: auto 0 0; padding: 8px; font-size: 12px; color: var(--muted); }
.work { display: flex; flex-direction: column; min-width: 0; }
.toolbar { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 12px 24px; border-bottom: 1px solid var(--border); }
.toolbar h1 { margin: 0; font-size: 18px; }
.toolbar input { width: 260px; max-width: 50%; }
.content { padding: 24px; overflow: auto; }
.content h2 { margin: 28px 0 12px; font-size: 14px; text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted); }
.cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 16px; }
.card { padding: 16px; background: var(--card); border: 1px solid var(--card-border); border-radius: var(--radius-lg); }
.small { margin: 0 0 4px; font-size: 12px; color: var(--muted); }
.big { margin: 0; font-size: 22px; font-weight: 700; letter-spacing: -0.02em; overflow-wrap: anywhere; }
.list { border: 1px solid var(--card-border); border-radius: var(--radius-lg); overflow: hidden; }
.row { display: flex; justify-content: space-between; padding: 12px 16px; color: var(--foreground); text-decoration: none; border-bottom: 1px solid var(--border-subtle); }
.row:last-child { border-bottom: 0; }
.row:hover { background: var(--accent); }
.arrow { color: var(--muted); }
.empty { margin: 0; padding: 12px 16px; color: var(--muted); }
.keys { border-collapse: collapse; }
.keys td { padding: 6px 24px 6px 0; font-size: 14px; }
kbd { padding: 2px 6px; border: 1px solid var(--border); border-radius: 4px; background: var(--accent); font-size: 12px; }
@media (max-width: 720px) { .shell { grid-template-columns: 1fr; height: auto; } .side { border-right: 0; border-bottom: 1px solid var(--border); } }
</style>
`;
}

// pages/Home.kreft: the platform switch when both exist, otherwise the one that exists
function homeSource(mobile, desktop) {
  if (mobile && desktop) {
    return `<!-- The home page: the desktop workspace inside the Electron window, the phone screen everywhere else.
     Preview in a browser with ?platform=desktop or ?platform=mobile. -->
state desktop = (function () {
  const asked = new URLSearchParams(location.search).get('platform')
  if (asked) return asked === 'desktop'
  return Boolean(window.kreftDesktop || window.__KREFT_ELECTRON__)
})()

<view>
  <home-desktop k-if="desktop"></home-desktop>
  <home-mobile k-else></home-mobile>
</view>
`;
  }
  return `<!-- The home page of the ${mobile ? 'phone' : 'desktop'} app. Its design is in components/${mobile ? 'HomeMobile' : 'HomeDesktop'}.kreft -->
<view>
  <home-${mobile ? 'mobile' : 'desktop'}></home-${mobile ? 'mobile' : 'desktop'}>
</view>
`;
}

// index.html lists every component: .component('Field', 'components/Field.kreft')
function register(front, names) {
  const file = path.join(front, 'index.html');
  if (!fs.existsSync(file)) return;
  let html = fs.readFileSync(file, 'utf8');
  const add = names.filter((n) => !html.includes(`.component('${n}'`));
  if (!add.length) return;
  const lines = add.map((n) => `.component('${n}', 'components/${n}.kreft')`);
  const m = html.match(/^([ \t]*)\.component\(/m) || html.match(/^([ \t]*)\.use\(router\)/m);
  if (!m) { console.warn('  Could not find where components are listed in index.html. Add: ' + lines.join(' ')); return; }
  const indent = m[1];
  html = html.replace(m[0], lines.map((l) => indent + l + '\n').join('') + m[0]);
  fs.writeFileSync(file, html);
}

// existing: what a project that already had one of them keeps when the other is added
function apply(target, { mobile = false, desktop = false } = {}) {
  const lay = require('./layout.js').layout(target);
  const front = lay.frontend;
  if (mobile) require('./mobile-ui.js').install(target, {}); // the phone home page is made of edge components
  const f = features(front);
  fs.mkdirSync(path.join(front, 'components'), { recursive: true });
  fs.mkdirSync(path.join(front, 'pages'), { recursive: true });
  const has = (n) => fs.existsSync(path.join(front, 'components', n));
  const wantMobile = mobile || has('HomeMobile.kreft');
  const wantDesktop = desktop || has('HomeDesktop.kreft');
  if (mobile) fs.writeFileSync(path.join(front, 'components', 'HomeMobile.kreft'), mobileSource(f, { standalone: (wantMobile && wantDesktop) || !fs.existsSync(path.join(front, 'layouts', 'mobile.kreft')) }));
  if (desktop) fs.writeFileSync(path.join(front, 'components', 'HomeDesktop.kreft'), desktopSource(f));
  fs.writeFileSync(path.join(front, 'pages', 'Home.kreft'), homeSource(wantMobile, wantDesktop));
  register(front, [wantMobile && 'HomeMobile', wantDesktop && 'HomeDesktop'].filter(Boolean));
  return { mobile: wantMobile, desktop: wantDesktop };
}

function make(args = []) {
  const mobile = args.includes('--mobile'), desktop = args.includes('--desktop') || args.includes('--electron');
  if (!mobile && !desktop) { console.error('  Use kreft make:home --mobile or --desktop (or both).'); process.exit(1); }
  const r = apply(process.cwd(), { mobile, desktop });
  console.log(`  Wrote the ${[r.mobile && 'phone', r.desktop && 'desktop'].filter(Boolean).join(' and ')} home page (pages/Home.kreft and components/).`);
}

module.exports = { apply, make, mobileSource, desktopSource, homeSource, features };
