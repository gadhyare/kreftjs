// `kreft publish`: clone or inherit Kreft theme, colors, mobile Edge components, layouts, and error pages.
// Supports both publishing built-in templates and inheriting/cloning any project CSS or .kreft file.
'use strict';

const fs = require('fs');
const path = require('path');

const TEMPLATES = path.join(__dirname, '..', '..', 'templates');

const THEME_CSS = (fileName) => `/*
 * ${fileName} — inherits every token from ui.css and edge.css.
 * Edit the colours below to customize your whole app (web + mobile, light + dark).
 * Note: :root[data-theme="light"] is included so your light-mode overrides beat ui.css when mobile.kreft sets data-theme="light".
 */
:root, :root[data-theme="light"], [data-theme="light"], html.light {
  /* Page & body background + text */
  --background: #f8fafc;
  --foreground: #09090b;
  --edge-bg: var(--background);
  --edge-fg: var(--foreground);
  --edge-card: #ffffff;
  --edge-surface: #f1f5f9;
  --edge-border: rgba(15, 23, 42, 0.09);

  /* Brand & primary accents */
  --primary: #fb5f02;
  --primary-hover: #e55300;
  --primary-foreground: #ffffff;
  --edge-accent: #fb5f02;
  --edge-brand: #fb5f02;
  --edge-accent-soft: rgba(251, 95, 2, 0.14);

  /* Mobile top bar & bottom bar (follow --edge-bg / --edge-accent by default) */
  --edge-top-bg: var(--edge-bg);
  --edge-top-fg: var(--edge-fg);
  --edge-top-border: var(--edge-border);
  --edge-bottom-bg: var(--edge-bg);
  --edge-bottom-fg: #64748b;
  --edge-bottom-active: var(--edge-accent);
  --edge-bottom-indicator: var(--edge-accent-soft);
  --edge-bottom-border: var(--edge-border);

  /* Radii (uncomment to customize) */
  /* --edge-radius: 16px; */
}

@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) {
    --background: #09090b;
    --foreground: #f8fafc;
    --edge-bg: var(--background);
    --edge-fg: var(--foreground);
    --edge-card: #121216;
    --edge-surface: #18181f;
    --edge-border: rgba(255, 255, 255, 0.09);
    --primary: #ff7a29;
    --edge-accent: #ff7a29;
    --edge-brand: #ff7a29;
    --edge-accent-soft: rgba(255, 122, 41, 0.2);
    --edge-top-bg: var(--edge-bg);
    --edge-top-fg: var(--edge-fg);
    --edge-bottom-bg: var(--edge-bg);
    --edge-bottom-fg: #94a3b8;
    --edge-bottom-active: var(--edge-accent);
    --edge-bottom-indicator: var(--edge-accent-soft);
  }
}

:root[data-theme="dark"], [data-theme="dark"], html.dark, .dark {
  --background: #09090b;
  --foreground: #f8fafc;
  --edge-bg: var(--background);
  --edge-fg: var(--foreground);
  --edge-card: #121216;
  --edge-surface: #18181f;
  --edge-border: rgba(255, 255, 255, 0.09);
  --primary: #ff7a29;
  --edge-accent: #ff7a29;
  --edge-brand: #ff7a29;
  --edge-accent-soft: rgba(255, 122, 41, 0.2);
  --edge-top-bg: var(--edge-bg);
  --edge-top-fg: var(--edge-fg);
  --edge-bottom-bg: var(--edge-bg);
  --edge-bottom-fg: #94a3b8;
  --edge-bottom-active: var(--edge-accent);
  --edge-bottom-indicator: var(--edge-accent-soft);
}
`;

const EXPO_LAYOUT = `<!-- Expo Native App Shell — edit freely with HTML/Tailwind or <edge-*> components.
     A page's edge.setup({ top, bottom, side }) (and edge.setTop, edge.hideBars …) arrives here as the top, bottom and
     side props. The bars below show only what they are given: keep passing an option on, or the page's setting is lost. -->
prop active = '/'
prop top = {}
prop bottom = {}
prop side = {}

state menuOpen = false
state defaultTabs = [
  { label: 'Home',    icon: 'home', to: '/' },
  { label: 'Orders',  icon: 'list', to: '/orders' },
  { label: 'Profile', icon: 'user', to: '/profile' },
]

action openMenu() { menuOpen = true }
action closeMenu() { menuOpen = false }
action selectTab(path) {
  menuOpen = false
  $router.go(path)
}

<view>
  <div class="flex-1 bg-slate-50">
    <edge-top-bar
      k-if="top.show !== false"
      title={top.title || 'My App'}
      subtitle={top.subtitle || ''}
      bg={top.bg || '#0f172a'}
      fg={top.color || top.fg || '#ffffff'}
      menu={Boolean(top.menu)}
      back={Boolean(top.back)}
      actions={top.actions || []}
      border={false}
      @menu={openMenu}
    />

    <edge-side-nav
      open={menuOpen}
      title={side.title || 'Menu'}
      items={side.items || bottom.items || defaultTabs}
      active={active}
      @select={selectTab}
      @close={closeMenu}
    />

    <edge-scroll-view class="flex-1">
      <slot />
    </edge-scroll-view>

    <edge-bottom-nav
      k-if="bottom.show !== false"
      variant={bottom.variant || 'curved'}
      labels={bottom.labels || 'always'}
      indicator={bottom.indicator || 'none'}
      floating={Boolean(bottom.floating)}
      bg={bottom.bg}
      fg={bottom.color || bottom.fg}
      border={false}
      active={active}
      items={bottom.items || defaultTabs}
      activeColor={bottom.activeColor || '#4f46e5'}
      notchColor={bottom.notchColor || '#4f46e5'}
      @select={selectTab}
    />
  </div>
</view>
`;

const EXPO_BARS = {
  top: {
    file: 'TopBar.kreft',
    content: `<!-- Custom Expo Top Bar — import it in frontend/layouts/expo.kreft (any filename works) -->
prop title = 'My App'
prop subtitle = ''
prop menu = false
prop back = false
prop onMenu = null
prop onBack = null

action tapLeft() {
  if (back && onBack) onBack()
  else if (onMenu) onMenu()
}

<view>
  <div class="flex-row items-center justify-between px-4 py-3 bg-slate-900">
    <button k-if="back || menu" class="w-9 h-9 rounded-full items-center justify-center bg-slate-800" @click={tapLeft}>
      <edge-icon name={back ? 'back' : 'menu'} size={20} color="#ffffff" />
    </button>
    <div k-else class="w-9" />

    <div class="flex-1 items-center">
      <p class="text-base font-bold text-white">{title}</p>
      <p k-if="subtitle" class="text-xs text-slate-400">{subtitle}</p>
    </div>

    <div class="w-9" />
  </div>
</view>
`,
  },
  bottom: {
    file: 'BottomBar.kreft',
    content: `<!-- Custom Expo Bottom Bar — import it in frontend/layouts/expo.kreft (any filename works) -->
prop active = '/'
prop items = []
prop onSelect = null

action pick(item) {
  if (item.onTap) item.onTap()
  else if (onSelect) onSelect(item.to || item.id || '/', item)
}

<view>
  <div class="px-4 pb-3 pt-1">
    <div class="flex-row items-center justify-around bg-white rounded-3xl py-2 px-3">
      <button
        k-each="item in items"
        k-key="item.id || item.to || item.label"
        class="flex-1 items-center justify-center py-1"
        @click={pick(item)}
      >
        <edge-icon
          k-if="item.icon"
          name={item.icon}
          filled={(item.to || item.id) === active}
          size={22}
          color={(item.to || item.id) === active ? '#4f46e5' : '#64748b'}
        />
        <p :class="(item.to || item.id) === active ? 'text-xs font-bold text-indigo-600' : 'text-xs text-slate-500'">
          {item.label}
        </p>
      </button>
    </div>
  </div>
</view>
`,
  },
  side: {
    file: 'SideBar.kreft',
    content: `<!-- Custom Expo Sidebar — import it in frontend/layouts/expo.kreft (any filename works) -->
prop open = false
prop title = 'Menu'
prop items = []
prop active = '/'
prop onSelect = null
prop onClose = null

<view>
  <edge-side-nav
    open={open}
    title={title}
    items={items}
    active={active}
    bg="#0f172a"
    fg="#e2e8f0"
    activeBg="#1e293b"
    activeColor="#ef8f08"
    @select={onSelect}
    @close={onClose}
  />
</view>
`,
  },
};

function projectPaths(start = process.cwd()) {
  const lay = require('../layout.js').layout(path.resolve(start));
  const root = lay.split ? lay.project : path.resolve(start);
  const front = lay.frontend || root;
  return { root, front };
}

function writeSafe(file, content, force) {
  const rel = path.relative(process.cwd(), file) || file;
  if (fs.existsSync(file) && !force) {
    console.log(`  KEPT     ${rel}  (already exists; pass --force to overwrite)`);
    return false;
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  console.log(`  CREATED  ${rel}`);
  return true;
}

function wireStylesheet(front, href) {
  const index = path.join(front, 'index.html');
  if (!fs.existsSync(index)) return;
  let html = fs.readFileSync(index, 'utf8');
  if (html.includes(`href="${href}"`) || html.includes(`href='${href}'`)) return;
  const tag = `<link rel="stylesheet" href="${href}">`;
  if (/<link[^>]+href=["']edge\.css["'][^>]*>/i.test(html)) {
    html = html.replace(/(<link[^>]+href=["']edge\.css["'][^>]*>)/i, `$1\n  ${tag}`);
  } else if (/<link[^>]+href=["']ui\.css["'][^>]*>/i.test(html)) {
    html = html.replace(/(<link[^>]+href=["']ui\.css["'][^>]*>)/i, `$1\n  ${tag}`);
  } else if (/<\/head>/i.test(html)) {
    html = html.replace(/<\/head>/i, `  ${tag}\n</head>`);
  } else {
    return;
  }
  fs.writeFileSync(index, html);
  console.log(`  UPDATED  ${path.relative(process.cwd(), index)}  (${tag})`);
}

function copyTree(srcDir, destDir, force) {
  let count = 0;
  for (const e of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const src = path.join(srcDir, e.name);
    const dest = path.join(destDir, e.name);
    if (e.isDirectory()) count += copyTree(src, dest, force);
    else if (writeSafe(dest, fs.readFileSync(src), force)) count++;
  }
  return count;
}

function printHelp() {
  console.log(`
  Publish, clone, or inherit Kreft theme, colours, mobile Edge UI, layouts, and error pages:

    kreft publish theme [--force]              Create frontend/theme.css inheriting ui.css & edge.css tokens
    kreft publish colors [--force]             Create frontend/colors.css inheriting ui.css & edge.css tokens
    kreft publish edge [Component] [--force]   Clone all 42 Edge mobile components (or one, e.g. EdgeButton)
    kreft publish errors [--force]             Clone error pages (401..503, minimal.kreft) into frontend/errors/
    kreft publish layout [mobile|expo|app|guest] Clone a layout into frontend/layouts/
    kreft publish expo-layout [--force]        Create editable Expo shell frontend/layouts/expo.kreft
    kreft publish expo-bars [top|bottom|side]  Create bar components to import in your Expo layout
    kreft publish extend <src> <dest>          Inherit a CSS file (@import + overrides) or clone a .kreft file
`);
}

function run(args = []) {
  const force = args.includes('--force');
  const pos = args.filter((a) => !a.startsWith('-'));
  const target = (pos[0] || '').toLowerCase();
  if (!target || target === 'help' || args.includes('--help') || args.includes('-h')) {
    printHelp();
    return;
  }
  const { front } = projectPaths();

  if (target === 'theme' || target === 'colors') {
    const fileName = target === 'colors' ? 'colors.css' : 'theme.css';
    writeSafe(path.join(front, fileName), THEME_CSS(fileName), force);
    wireStylesheet(front, fileName);
    return;
  }

  if (target === 'edge' || target === 'mobile-ui') {
    const comp = pos[1];
    const edgeSrc = path.join(TEMPLATES, 'mobile', 'edge');
    if (comp) {
      const file = comp.endsWith('.kreft') ? comp : `${comp}.kreft`;
      const src = path.join(edgeSrc, file);
      if (!fs.existsSync(src)) {
        console.error(`  Unknown Edge component "${comp}". Run: kreft publish edge (to publish all 42)`);
        process.exitCode = 1;
        return;
      }
      writeSafe(path.join(front, 'components', 'edge', file), fs.readFileSync(src), force);
      return;
    }
    writeSafe(path.join(front, 'edge.css'), fs.readFileSync(path.join(TEMPLATES, 'mobile', 'edge.css')), force);
    copyTree(edgeSrc, path.join(front, 'components', 'edge'), force);
    return;
  }

  if (target === 'errors') {
    copyTree(path.join(TEMPLATES, 'errors'), path.join(front, 'errors'), force);
    return;
  }

  if (target === 'expo-layout') {
    writeSafe(path.join(front, 'layouts', 'expo.kreft'), EXPO_LAYOUT, force);
    return;
  }

  if (target === 'expo-bars') {
    const which = (pos[1] || '').toLowerCase();
    const keys = which ? [which] : ['top', 'bottom', 'side'];
    for (const k of keys) {
      const spec = EXPO_BARS[k];
      if (!spec) {
        console.error(`  Unknown Expo bar "${which}". Choose: top, bottom, or side.`);
        process.exitCode = 1;
        return;
      }
      writeSafe(path.join(front, 'components', spec.file), spec.content, force);
    }
    console.log('\n  Expo bars are ordinary components now: import them in frontend/layouts/expo.kreft');
    console.log('  (any filename works) and pass their props, e.g.');
    console.log("    import TopBar from '../components/TopBar.kreft'");
    console.log('    <TopBar title={top.title} menu={true} onMenu={() => { menuOpen = true }} />\n');
    return;
  }

  if (target === 'layout') {
    const which = (pos[1] || 'mobile').replace(/\.kreft$/, '');
    if (which === 'expo') {
      writeSafe(path.join(front, 'layouts', 'expo.kreft'), EXPO_LAYOUT, force);
      return;
    }
    const src = which === 'mobile'
      ? path.join(TEMPLATES, 'mobile', 'layouts', 'mobile.kreft')
      : path.join(TEMPLATES, 'app', 'frontend', 'layouts', `${which}.kreft`);
    if (!fs.existsSync(src)) {
      console.error(`  Unknown layout "${which}". Choose: mobile, expo, app, or guest.`);
      process.exitCode = 1;
      return;
    }
    writeSafe(path.join(front, 'layouts', `${which}.kreft`), fs.readFileSync(src), force);
    return;
  }

  if (target === 'extend' || target === 'clone') {
    const srcArg = pos[1];
    const destArg = pos[2];
    if (!srcArg || !destArg) {
      console.error('  Usage: kreft publish extend <source-file> <dest-file> [--force]');
      process.exitCode = 1;
      return;
    }
    const src = path.resolve(srcArg);
    const dest = path.resolve(destArg);
    if (!fs.existsSync(src)) {
      console.error(`  Source file not found: ${srcArg}`);
      process.exitCode = 1;
      return;
    }
    if (src.endsWith('.css') && dest.endsWith('.css')) {
      let rel = path.relative(path.dirname(dest), src).split(path.sep).join('/');
      if (!rel.startsWith('.')) rel = './' + rel;
      const inherited = `/* Inherited from ${rel} — override only the tokens you want to change. */\n@import '${rel}';\n\n:root {\n  /* Override tokens here */\n}\n`;
      writeSafe(dest, inherited, force);
      if (dest.startsWith(front + path.sep)) {
        wireStylesheet(front, path.relative(front, dest).split(path.sep).join('/'));
      }
      return;
    }
    const raw = fs.readFileSync(src, 'utf8');
    const rel = path.relative(path.dirname(dest), src).split(path.sep).join('/');
    const header = dest.endsWith('.kreft') ? `<!-- Cloned from ${rel} — customize freely -->\n` : '';
    writeSafe(dest, header + raw, force);
    return;
  }

  console.error(`  Unknown publish target "${target}".`);
  printHelp();
  process.exitCode = 1;
}

module.exports = { run, THEME_CSS, EXPO_LAYOUT };
