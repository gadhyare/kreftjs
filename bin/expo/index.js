/*
 * kreft expo:build / kreft build --target expo
 *
 * Compiles a Kreft project's `.kreft` components into a standalone React Native (Expo) app.
 * No WebView or Capacitor wrapper is used: HTML tags and <edge-*> elements compile directly
 * to native React Native components and StyleSheet objects.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const { spawn, spawnSync } = require('child_process');
const os = require('os');
const readline = require('readline');

// Cache of loaded bin/expo/* compiler modules, refreshed by loadExpoCompiler() when mtimes change
// so a long-running `kreft expo:dev` watcher never overwrites dist-expo/ with stale templates.
let cachedCompiler = null;
let cachedCompilerStamp = '';

function readCompilerStamp() {
  return fs.readdirSync(__dirname)
    .filter((f) => f.endsWith('.js') && f !== 'index.js')
    .sort()
    .map((f) => `${f}:${fs.statSync(path.join(__dirname, f)).mtimeMs}`)
    .join('|');
}

function loadExpoCompiler() {
  const stamp = readCompilerStamp();
  if (cachedCompiler && stamp === cachedCompilerStamp) return cachedCompiler;
  if (cachedCompiler) {
    for (const file of fs.readdirSync(__dirname)) {
      if (!file.endsWith('.js') || file === 'index.js') continue;
      delete require.cache[path.join(__dirname, file)];
    }
  }
  cachedCompilerStamp = stamp;
  cachedCompiler = {
    ...require('./compile-script.js'),
    ...require('./compile-style.js'),
    ...require('./compile-view.js'),
    ...require('./runtime-template.js'),
    ...require('./edge-native-template.js'),
  };
  return cachedCompiler;
}

const SKIP_DIRS = new Set([
  'node_modules', 'dist', 'dist-expo', 'dist-electron', 'electron', 'src-tauri',
  'harmony', 'android', 'ios', 'release', 'tests', '.kreft', '.git', 'docs', 'errors', 'backend',
]);

function toPascalName(filePath) {
  const base = path.basename(filePath).replace(/\.(?:kreftjs|kreft)$/i, '');
  const clean = base.replace(/[^A-Za-z0-9]+/g, ' ').trim();
  const pascal = clean.split(/\s+/).map((w) => w[0].toUpperCase() + w.slice(1)).join('');
  return /^[A-Za-z]/.test(pascal) ? pascal : `Screen${pascal || 'Main'}`;
}

function rewriteKreftImport(importLine) {
  return importLine.replace(/from\s+(['"])([^'"]+)\.(?:kreftjs|kreft)\1/, 'from $1$2.js$1');
}

/**
 * Compiles a single `.kreft` file into a React Native JSX module.
 */
function compileKreftToExpo(source, fileLabel = 'Component.kreft', { runtimeImport = './_kreft/runtime.js', edgeImport = './_kreft/edge.js', themeImport = null, themeKeys = [], cssVars = {} } = {}) {
  const { compileScript, compileStyles, compileView } = loadExpoCompiler();
  const script = compileScript(source, fileLabel);
  const styled = compileStyles(script.styles, fileLabel, cssVars);
  const styleKeys = Object.keys(styled.styles);

  const view = compileView(script.template, {
    scopeNames: script.scopeNames,
    styleKeys,
    themeKeys,
    fileLabel,
  });

  const mergedLocalStyles = Object.assign({}, styled.styles, view.hoistedStyles || {});
  const usesThemeStyles = view.jsx.includes('themeStyles');
  const usesLocalStyles = Object.keys(mergedLocalStyles).length > 0 || view.jsx.includes('__resolveClass(styles');

  const rnSet = new Set(view.rnImports);
  if (usesLocalStyles) rnSet.add('StyleSheet');
  const rnImports = Array.from(rnSet).sort();

  const runtimeNames = ['useKreft'];
  if (view.jsx.includes('__pipes')) runtimeNames.push('__pipes');
  if (view.jsx.includes('__resolveClass')) runtimeNames.push('__resolveClass');
  if (view.jsx.includes('__resolveStyle')) runtimeNames.push('__resolveStyle');
  if (/\bapi\./.test(script.setupBody)) runtimeNames.push('api');
  if (/\bedge\./.test(script.setupBody)) runtimeNames.push('edge');
  if (/\b\$router\b/.test(view.jsx) || /\b\$router\b/.test(script.setupBody)) runtimeNames.push('$router');
  if (/\b\$route\b/.test(view.jsx) || /\b\$route\b/.test(script.setupBody)) runtimeNames.push('$route');
  if (/\btheme\b/.test(view.jsx) || /\btheme\b/.test(script.setupBody)) runtimeNames.push('theme');

  const lines = [
    `/* Compiled from ${fileLabel} by kreft build --target expo. */`,
    `import React from 'react';`,
    `import { ${rnImports.join(', ')} } from 'react-native';`,
    `import { ${runtimeNames.join(', ')} } from ${JSON.stringify(runtimeImport)};`,
  ];

  if (usesThemeStyles && themeImport) {
    lines.push(`import { themeStyles } from ${JSON.stringify(themeImport)};`);
  } else if (usesThemeStyles) {
    lines.push('const themeStyles = {};');
  }

  if (view.edgeImports.length > 0) {
    lines.push(`import { ${view.edgeImports.join(', ')} } from ${JSON.stringify(edgeImport)};`);
  }

  for (const imp of script.imports) {
    lines.push(rewriteKreftImport(imp) + ';');
  }

  const componentName = toPascalName(fileLabel);
  const propInitLines = Object.entries(script.props).map(
    ([k, def]) => `    if (props.${k} === undefined) props = { ...props, ${k}: ${def} };`
  );

  lines.push('');
  lines.push(`const ${componentName} = React.memo(function ${componentName}(rawProps = {}) {`);
  lines.push('  let props = rawProps;');
  for (const line of propInitLines) lines.push(line);
  lines.push('  const $ = useKreft(($, $h) => {');
  if (script.setupBody.trim()) {
    for (const stmt of script.setupBody.split('\n')) {
      if (stmt.trim()) lines.push(`    ${stmt}`);
    }
  }
  lines.push('  }, props);');
  lines.push('');
  lines.push('  return (');
  lines.push(view.jsx);
  lines.push('  );');
  lines.push('});');
  lines.push(`export default ${componentName};`);

  if (usesLocalStyles) {
    lines.push('');
    lines.push(`const styles = StyleSheet.create(${JSON.stringify(mergedLocalStyles, null, 2)});`);
  }

  return {
    name: componentName,
    code: lines.join('\n') + '\n',
    warnings: [...script.warnings, ...styled.warnings, ...view.warnings],
    rnImports,
    edgeImports: view.edgeImports,
    layout: script.layout,
  };
}

const SKIP_SUPPORT_FILES = new Set([
  'kreftjs.js', 'kreftjs.mjs', 'kreftjs-native.js', 'offline-auth.js', 'sw.js',
  'package.json', 'package-lock.json', 'capacitor.config.json', 'manifest.webmanifest',
]);

const SUPPORT_EXT_RE = /\.(?:js|mjs|json|png|jpe?g|webp|gif)$/i;
const IMAGE_EXT_RE = /\.(?:png|jpe?g|webp|gif)$/i;

function writeIfChanged(filePath, content) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  if (fs.existsSync(filePath) && fs.readFileSync(filePath, 'utf8') === content) return false;
  fs.writeFileSync(filePath, content);
  return true;
}

function copySupportFiles(dir, root, outDir, assets = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (outDir && path.resolve(full) === path.resolve(outDir)) continue;
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name) || entry.name === 'routes') continue;
      copySupportFiles(full, root, outDir, assets);
    } else if (SUPPORT_EXT_RE.test(entry.name) && !SKIP_SUPPORT_FILES.has(entry.name)) {
      const rel = path.relative(root, full).replace(/\\/g, '/');
      if (/^components\/edge\//i.test(rel)) continue;
      const dst = path.join(outDir, 'src', rel);
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      // copyFileSync copies the source mode too: a read-only asset (mode 400) made the output
      // read-only, so the next rebuild failed with EACCES on its own file. Keep outputs writable.
      try { fs.chmodSync(dst, 0o644); } catch (_) { /* first build: the file does not exist yet */ }
      fs.copyFileSync(full, dst);
      try { fs.chmodSync(dst, 0o644); } catch (_) { /* a file system without chmod */ }
      if (IMAGE_EXT_RE.test(entry.name)) assets.push(rel);
    }
  }
  return assets;
}

function assetsSource(assetRels) {
  const entries = assetRels.map((rel) => `  ${JSON.stringify(rel)}: require(${JSON.stringify('../src/' + rel)}),`).join('\n');
  return `/* Auto-generated static asset map for Metro bundler. */\nexport const LOCAL_ASSETS = {\n${entries}\n};\n`;
}

function walkKreftFiles(dir, outDir, results = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (outDir && path.resolve(full) === path.resolve(outDir)) continue;
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      walkKreftFiles(full, outDir, results);
    } else if (/\.(?:kreftjs|kreft)$/i.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

function relativeImportPath(fromFile, toFile) {
  let rel = path.relative(path.dirname(fromFile), toFile).replace(/\\/g, '/');
  if (!rel.startsWith('.')) rel = './' + rel;
  return rel;
}

function parseRouteConfig(routeFilePath) {
  if (!fs.existsSync(routeFilePath)) return { routes: [], layout: null };
  const src = fs.readFileSync(routeFilePath, 'utf8');
  const routes = [];
  const re = /Route\.view\(\s*(['"])([^'"]+)\1\s*,\s*(['"])([^'"]+)\3\s*\)(?:\s*\.name\(\s*(['"])([^'"]+)\5\s*\))?/g;
  let match;
  while ((match = re.exec(src)) !== null) {
    routes.push({ path: match[2], component: match[4], name: match[6] || null });
  }
  const layoutMatch = src.match(/Route\.layout\(\s*(['"])([^'"]+)\1/);
  const layout = layoutMatch ? layoutMatch[2] : null;
  return { routes, layout };
}

/**
 * Expo reads `routes/*.kreft` for `Route.*` calls only and never compiles them, so a shell written
 * there (a `<view>`, `<edge-tabs>`, `<slot>`, …) silently renders nothing. A warning that names the
 * right file saves the author from a long, confusing hunt; it stays a warning so old apps still build.
 */
function routesFileShellWarning(routeFilePath) {
  if (!fs.existsSync(routeFilePath)) return null;
  const code = fs.readFileSync(routeFilePath, 'utf8')
    .split(/\r?\n/)
    .filter((line) => !/^\s*(?:\/\/|\*|\/\*|<!--)/.test(line))
    .join('\n');
  const tags = [...code.matchAll(/<((?:view|slot|div|edge-[a-z0-9-]+))\b/gi)].map((match) => match[1]);
  if (!tags.length) return null;
  // Name the most telling tag: the <edge-*> shell, not the <view> that may wrap it.
  const tag = tags.find((name) => /^edge-/i.test(name)) || tags[0];
  return `routes/web.kreft uses <${tag}> markup, but Expo builds never compile routes/*.kreft, so that UI is ignored. `
    + 'Keep web.kreft to Route.view(...)/Route.layout(...) and put the shell in layouts/expo.kreft '
    + '(or layouts/<name>.kreft with Route.layout(\'<name>\')).';
}

function resolveRouteComponent(rawComp, compiledRels) {
  const clean = String(rawComp || '').replace(/^\/+/, '');
  if (compiledRels.includes(clean)) return clean;
  const candidates = [`${clean}.kreft`, `pages/${clean}`, `pages/${clean}.kreft`];
  return candidates.find((c) => compiledRels.includes(c)) || clean;
}

function toSrcImport(rel) {
  return './src/' + rel.replace(/\.(?:kreftjs|kreft)$/i, '.js');
}

/**
 * Resolves a page's own `layout '...'` directive: 'none' means no shell, a bare name looks in
 * layouts/<name>.kreft, and any other path is tried as written. Returns undefined on no match.
 */
function resolveLayoutRel(spec, compiledRels) {
  const raw = String(spec == null ? '' : spec).trim();
  if (raw === 'none' || raw === 'false') return 'none';
  if (!raw) return undefined;
  const clean = raw.replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\/+/, '').replace(/\.(?:kreftjs|kreft)$/i, '');
  const candidates = [`${clean}.kreft`, `layouts/${clean}.kreft`];
  return compiledRels.find((rel) => candidates.some((candidate) => rel.toLowerCase() === candidate.toLowerCase()));
}

function generateAppEntry(entryComponentRel, routes, themeBg = '#F8FAFC', customShell = {}) {
  const effectiveRoutes = routes.length > 0
    ? routes
    : [{ path: '/', component: entryComponentRel, name: 'home' }];
  const routeLines = effectiveRoutes
    .map((r, i) => `  { path: ${JSON.stringify(r.path)}, name: ${JSON.stringify(r.name || (r.path === '/' ? 'home' : r.path.replace(/^\/+/, '').replace(/\/+/g, '.')))}, Screen: Screen${i} },`)
    .join('\n');
  const imports = effectiveRoutes
    .map((r, i) => `import Screen${i} from ${JSON.stringify(toSrcImport(r.component))};`)
    .join('\n');

  // Only the layout is imported here. Bars are ordinary components: the layout imports the files
  // it wants (any name, any folder), so nothing is wired by a fixed filename.
  const customImports = customShell.layout
    ? [`import CustomLayout from ${JSON.stringify(toSrcImport(customShell.layout))};`]
    : [];
  const extraImportBlock = customImports.length ? '\n' + customImports.join('\n') : '';

  if (customShell.layout) {
    return `/* Auto-generated Expo entry by kreft build --target expo. */
import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { $route, $router, __scaffold } from './_kreft/runtime.js';
import { EdgeModalHost } from './_kreft/edge.js';
${imports}${extraImportBlock}

const ROUTES = [
${routeLines}
];
$router.registerRoutes(ROUTES);

function matchRoute(currentPath) {
  for (const r of ROUTES) {
    if (r.path === currentPath) return { route: r, params: {} };
    if (r.path.includes(':')) {
      const keys = [];
      const re = new RegExp('^' + r.path.replace(/:([A-Za-z0-9_]+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$');
      const m = String(currentPath).match(re);
      if (m) {
        const params = {};
        keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]); });
        return { route: r, params };
      }
    }
  }
  return { route: ROUTES[0], params: {} };
}

export default function App() {
  const [active, setActive] = useState(ROUTES[0].path);
  const [visited, setVisited] = useState([ROUTES[0].path]);
  const [scaffold, setScaffold] = useState({ top: __scaffold.top, bottom: __scaffold.bottom, side: __scaffold.side, theme: __scaffold.theme });
  useEffect(() => $router.subscribe((next) => {
    setActive(next);
    setVisited((prev) => (prev.includes(next) ? prev : [...prev, next]));
  }), []);
  useEffect(() => __scaffold.subscribe(setScaffold), []);

  const { route, params } = matchRoute(active);
  $router.params = params;
  $route.path = active;
  $route.params = params;
  const ActiveScreen = route.Screen;
  const isDynamic = route.path.includes(':');
  const t = scaffold.theme || {};

  return (
    <SafeAreaProvider>
      <SafeAreaView style={[s.root, t.bg && { backgroundColor: t.bg }]}>
        <CustomLayout active={active} routes={ROUTES} top={scaffold.top} bottom={scaffold.bottom} side={scaffold.side}>
          {ROUTES.filter((r) => !r.path.includes(':') && visited.includes(r.path)).map((r) => {
            const TabScreen = r.Screen;
            const visible = !isDynamic && r.path === route.path;
            return (
              <View key={r.path} style={{ flex: 1, display: visible ? 'flex' : 'none' }}>
                <TabScreen />
              </View>
            );
          })}
          {isDynamic ? <ActiveScreen {...params} /> : null}
        </CustomLayout>
        <EdgeModalHost />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: ${JSON.stringify(themeBg)} },
});
`;
  }

  return `/* Auto-generated Expo entry by kreft build --target expo. */
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { $route, $router, __scaffold } from './_kreft/runtime.js';
import { EdgeHeader, EdgeIcon, EdgeModalHost, EdgeSideNav, EdgeTabBar } from './_kreft/edge.js';
${imports}${extraImportBlock}

const ROUTES = [
${routeLines}
];
$router.registerRoutes(ROUTES);

function matchRoute(currentPath) {
  for (const r of ROUTES) {
    if (r.path === currentPath) return { route: r, params: {} };
    if (r.path.includes(':')) {
      const keys = [];
      const re = new RegExp('^' + r.path.replace(/:([A-Za-z0-9_]+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$');
      const m = String(currentPath).match(re);
      if (m) {
        const params = {};
        keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]); });
        return { route: r, params };
      }
    }
  }
  return { route: ROUTES[0], params: {} };
}

export default function App() {
  const [active, setActive] = useState(ROUTES[0].path);
  const [visited, setVisited] = useState([ROUTES[0].path]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [scaffold, setScaffold] = useState({ top: __scaffold.top, bottom: __scaffold.bottom, side: __scaffold.side, theme: __scaffold.theme });
  useEffect(() => $router.subscribe((next) => {
    setActive(next);
    setVisited((prev) => (prev.includes(next) ? prev : [...prev, next]));
  }), []);
  useEffect(() => __scaffold.subscribe(setScaffold), []);

  const { route, params } = matchRoute(active);
  $router.params = params;
  $route.path = active;
  $route.params = params;
  const ActiveScreen = route.Screen;
  const isDynamic = route.path.includes(':');
  const tabRoutes = ROUTES.filter((r) => !r.path.includes(':'));
  const topBar = scaffold.top || {};
  const bottomBar = scaffold.bottom || {};
  const sideBar = scaffold.side || {};
  const t = scaffold.theme || {};
  const topFg = topBar.color || topBar.fg || t.topFg || t.fg || '#0F172A';
  const topIconCol = topBar.iconColor || topFg;
  const topIconBg = topBar.iconBg !== undefined ? topBar.iconBg : (t.surface || 'rgba(0,0,0,0.06)');
  const rawBottomItems = (bottomBar.items && bottomBar.items.length)
    ? bottomBar.items
    : tabRoutes.map((r) => ({ id: r.path, to: r.path, label: r.path === '/' ? 'Home' : r.path.replace(/^\\//, '') }));
  const bottomItems = bottomBar.back && !rawBottomItems.some((item) => item.id === 'back' || item.isBack)
    ? [
        ...rawBottomItems,
        typeof bottomBar.back === 'object'
          ? Object.assign({ id: 'back', isBack: true, label: 'Back', icon: 'back', onTap: () => $router.back() }, bottomBar.back)
          : { id: 'back', isBack: true, label: bottomBar.backLabel || 'Back', icon: bottomBar.backIcon || 'back', onTap: () => $router.back() },
      ]
    : rawBottomItems;
  const showBottom = bottomBar.show === true
    || (bottomBar.show !== false && (ROUTES.length > 1 || (bottomItems && bottomItems.length > 0 && (bottomBar.items || bottomBar.back))));
  const showTop = Boolean(topBar.show);
  const sideItems = (sideBar.items && sideBar.items.length)
    ? sideBar.items
    : bottomItems.filter((item) => item.id !== 'back');

  const leftAction = topBar.back ? (
    <Pressable onPress={() => $router.back()} style={[s.backBtn, { backgroundColor: topIconBg }]}>
      <EdgeIcon name="back" size={20} color={topIconCol} />
    </Pressable>
  ) : topBar.menu ? (
    <Pressable onPress={() => setMenuOpen(true)} style={[s.backBtn, { backgroundColor: topIconBg }]}>
      <EdgeIcon name="menu" size={21} color={topIconCol} />
    </Pressable>
  ) : null;

  const rightActions = Array.isArray(topBar.actions) && topBar.actions.length > 0 ? (
    <>
      {topBar.actions.map((act, idx) => (
        <Pressable
          key={act.id || act.label || String(idx)}
          onPress={() => { if (typeof act.onTap === 'function') act.onTap(); else if (act.to) $router.go(act.to); }}
          style={[s.backBtn, { backgroundColor: act.bg !== undefined ? act.bg : topIconBg, marginLeft: idx ? 6 : 0 }]}
        >
          {act.icon ? <EdgeIcon name={act.icon} size={19} color={act.color || topIconCol} /> : <Text style={{ fontSize: 13, fontWeight: '600', color: act.color || topIconCol }}>{act.label}</Text>}
        </Pressable>
      ))}
    </>
  ) : null;

  return (
    <SafeAreaProvider>
      <SafeAreaView style={[s.root, t.bg && { backgroundColor: t.bg }]}>
        {showTop ? (
          <EdgeHeader
            {...topBar}
            title={topBar.title || ''}
            subtitle={topBar.subtitle || ''}
            bg={topBar.bg || t.topBg || t.bg}
            fg={topBar.color || topBar.fg || t.topFg || t.fg}
            border={topBar.border !== false}
            className={topBar.class || topBar.className}
            left={leftAction}
            right={rightActions}
            onMenu={() => setMenuOpen(true)}
            onBack={() => $router.back()}
          />
        ) : null}
        <EdgeSideNav
          {...sideBar}
          open={menuOpen}
          title={sideBar.title || topBar.title || 'Menu'}
          items={sideItems}
          active={active}
          bg={sideBar.bg || t.sideBg}
          fg={sideBar.color || sideBar.fg || t.sideFg}
          activeBg={sideBar.activeBg || t.sideActiveBg}
          activeColor={sideBar.activeColor || t.sideActive}
          className={sideBar.class || sideBar.className}
          onSelect={(id, item) => { if (item && typeof item.onTap === 'function') item.onTap(); else $router.go(id); }}
          onClose={() => setMenuOpen(false)}
        />
        <ScrollView style={s.body} contentContainerStyle={s.content}>
          {ROUTES.filter((r) => !r.path.includes(':') && visited.includes(r.path)).map((r) => {
            const TabScreen = r.Screen;
            const visible = !isDynamic && r.path === route.path;
            return (
              <View key={r.path} style={{ flex: 1, display: visible ? 'flex' : 'none' }}>
                <TabScreen />
              </View>
            );
          })}
          {isDynamic ? <ActiveScreen {...params} /> : null}
        </ScrollView>
        {showBottom ? (
          <EdgeTabBar
            {...bottomBar}
            active={active}
            items={bottomItems}
            floating={Boolean(bottomBar.floating || bottomBar.variant === 'floating')}
            indicator={bottomBar.indicator || 'none'}
            border={bottomBar.border !== false}
            bg={bottomBar.bg || t.bottomBg}
            fg={bottomBar.color || bottomBar.fg || t.bottomFg}
            activeColor={bottomBar.activeColor || t.bottomActive || t.accent}
            indicatorColor={bottomBar.indicatorColor || t.bottomIndicator || t.accentSoft}
            className={bottomBar.class || bottomBar.className}
            onSelect={(id) => $router.go(id)}
          />
        ) : null}
        <EdgeModalHost />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: ${JSON.stringify(themeBg)} },
  body: { flex: 1 },
  content: { flexGrow: 1 },
  backBtn: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
});
`;
}

function parseExpoArgs(args = []) {
  let folder = null;
  let out = null;
  let apiUrl = '';
  let name = null;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--out' || arg === '-o') out = args[++i];
    else if (arg === '--api-url') apiUrl = args[++i] || '';
    else if (arg === '--name') name = args[++i];
    else if (arg === '--target' || arg.startsWith('--target=') || arg === '--avd' || arg.startsWith('--avd=')) {
      if (!arg.includes('=')) i++;
    } else if (!arg.startsWith('-')) {
      folder = arg;
    }
  }

  return { folder, out, apiUrl, name };
}

/**
 * True when `root` looks like a Kreft app's frontend (Expo or web), not an arbitrary folder.
 * Without this check, running `kreft expo:build` in the framework repo treated every folder in it
 * as frontend files — it copied hangool-redesign/, demo/, bin/ … into dist-expo/ and then failed.
 */
function isKreftAppRoot(root) {
  if (!fs.existsSync(root)) return false;
  if (fs.existsSync(path.join(root, 'index.html'))) return true;
  if (fs.existsSync(path.join(root, 'routes', 'web.kreft'))) return true;
  if (fs.existsSync(path.join(root, 'App.kreft'))) return true;
  // `pages/` only: a stray `layouts/` or `components/` folder (as in the framework repo itself) is not an app.
  const pages = path.join(root, 'pages');
  // Nested pages (pages/auth/Login.kreft) are apps too, not only top-level ones.
  return fs.existsSync(pages) && walkKreftFiles(pages, null).length > 0;
}

function assertKreftAppRoot(root) {
  if (isKreftAppRoot(root)) return;
  const where = path.relative(process.cwd(), root) || '.';
  console.error(`  Kreft Expo: no Kreft app found in ${where}`);
  console.error('  Expected frontend/ with routes/web.kreft, index.html, or pages/*.kreft.');
  console.error('  Run this inside an app (cd my-app), not inside the kreftjs framework repo.');
  process.exit(1);
}

/**
 * Builds a complete Expo / React Native project from a Kreft app folder.
 */
function buildExpoProject(args = []) {
  const opts = parseExpoArgs(args);
  const lay = require('../layout.js').layout(opts.folder || '.');
  const root = lay.frontend;
  const outDir = opts.out ? path.resolve(opts.out) : path.join(lay.project, 'dist-expo');

  assertKreftAppRoot(root);

  const allFiles = walkKreftFiles(root, outDir);
  const compFiles = allFiles.filter((file) => {
    const rel = path.relative(root, file).replace(/\\/g, '/');
    if (/^routes\//.test(rel)) return false;
    if (/^components\/edge\/Edge\w+\.kreft$/i.test(rel)) return false;
    if (/^pages\/ErrorMonitor\.kreft$/i.test(rel)) return false;
    return true;
  });

  if (compFiles.length === 0) {
    console.error(`  Kreft Expo: no .kreft component files found in ${root}`);
    process.exit(1);
  }

  // Keep `_kreft/` and `src/` in place on incremental rebuilds so a running Metro bundler
  // never hits missing directories (prevents Android `JSBigFileString::fromPath` errors).
  fs.mkdirSync(path.join(outDir, '_kreft'), { recursive: true });
  fs.mkdirSync(path.join(outDir, 'src'), { recursive: true });

  const assetRels = copySupportFiles(root, root, outDir);
  writeIfChanged(path.join(outDir, '_kreft', 'assets.js'), assetsSource(assetRels));

  const envMod = require('../env.js');
  envMod.loadEnv(lay.project);
  const publicEnv = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (k.startsWith('PUBLIC_')) publicEnv[k] = v;
  }

  const { compileExternalCss, runtimeSource, edgeNativeSource } = loadExpoCompiler();

  // Compile external stylesheets in cascade order: ui.css -> edge.css -> theme.css.
  const mergedThemeStyles = {};
  const mergedCssVars = {};
  for (const cssName of ['ui.css', 'edge.css', 'theme.css']) {
    const cssPath = path.join(root, cssName);
    if (!fs.existsSync(cssPath)) continue;
    const part = compileExternalCss(fs.readFileSync(cssPath, 'utf8'), cssName);
    Object.assign(mergedCssVars, part.vars);
    for (const [k, v] of Object.entries(part.styles)) {
      mergedThemeStyles[k] = Object.assign(mergedThemeStyles[k] || {}, v);
    }
  }
  const themeCompiled = { styles: mergedThemeStyles, vars: mergedCssVars, warnings: [] };
  const themeKeys = Object.keys(themeCompiled.styles);
  const themeBg = themeCompiled.vars['--background'] || themeCompiled.vars['--edge-bg'] || '#F8FAFC';

  const runtimeFile = path.join(outDir, '_kreft', 'runtime.js');
  const edgeFile = path.join(outDir, '_kreft', 'edge.js');
  const themeFile = path.join(outDir, '_kreft', 'theme-styles.js');
  writeIfChanged(runtimeFile, runtimeSource({ apiUrl: opts.apiUrl, publicEnv }));
  writeIfChanged(themeFile, `/* Auto-generated from theme.css by kreft build --target expo. */\nimport { StyleSheet } from 'react-native';\nexport const themeStyles = StyleSheet.create(${JSON.stringify(themeCompiled.styles, null, 2)});\n`);

  const warnings = [];
  const compiledRels = [];
  const pageLayouts = new Map();
  const usedEdge = new Set(['EdgeModalHost']);

  for (const file of compFiles) {
    const rel = path.relative(root, file).replace(/\\/g, '/');
    const outFile = path.join(outDir, 'src', rel.replace(/\.(?:kreftjs|kreft)$/i, '.js'));

    const source = fs.readFileSync(file, 'utf8');
    const compiled = compileKreftToExpo(source, rel, {
      runtimeImport: relativeImportPath(outFile, runtimeFile),
      edgeImport: relativeImportPath(outFile, edgeFile),
      themeImport: relativeImportPath(outFile, themeFile),
      themeKeys,
      cssVars: themeCompiled.vars,
    });

    writeIfChanged(outFile, compiled.code);
    for (const comp of compiled.edgeImports) usedEdge.add(comp);
    warnings.push(...compiled.warnings);
    compiledRels.push(rel);
    if (compiled.layout !== undefined) pageLayouts.set(rel.toLowerCase(), compiled.layout);
  }

  const parsedRoutes = parseRouteConfig(path.join(root, 'routes', 'web.kreft'));
  const routeShellWarning = routesFileShellWarning(path.join(root, 'routes', 'web.kreft'));
  if (routeShellWarning) warnings.push(routeShellWarning);
  const routes = parsedRoutes.routes
    .map((r) => ({ path: r.path, name: r.name || null, component: resolveRouteComponent(r.component, compiledRels) }))
    .filter((r) => compiledRels.includes(r.component));

  const findCompiled = (candidates) => candidates.find((c) =>
    compiledRels.some((r) => r.toLowerCase() === c.toLowerCase())
  ) && compiledRels.find((r) => candidates.some((c) => r.toLowerCase() === c.toLowerCase()));

  const routeLayoutName = parsedRoutes.layout
    ? parsedRoutes.layout.replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\/+/, '').replace(/\.(?:kreftjs|kreft)$/i, '')
    : null;
  // An explicit Route.layout(...) is a promise: never fall back to layouts/expo.kreft when it is wrong.
  const customShell = {
    layout: routeLayoutName
      ? findCompiled([`layouts/${routeLayoutName}.kreft`, `${routeLayoutName}.kreft`])
      : findCompiled(['layouts/expo.kreft']),
  };

  if (routeLayoutName && !customShell.layout) {
    const layouts = compiledRels.filter((r) => /^layouts\//i.test(r));
    console.error(`  Kreft Expo: Route.layout('${parsedRoutes.layout}') did not match a compiled .kreft file.`);
    console.error(`  Tried layouts/${routeLayoutName}.kreft and ${routeLayoutName}.kreft.`);
    if (layouts.length) console.error(`  Available layouts: ${layouts.join(', ')}`);
    process.exit(1);
  }

  // Livewire-style per-page layouts: a page can say `layout 'layouts/auth.kreft'` (or `layout none`),
  // and that page is rendered inside the layout it names. When every page ends up with the same shell,
  // the single-layout entry below is kept (it preserves visited tab state); different shells use a
  // per-route entry where each page renders inside its own layout.
  let multiLayoutRoutes = null;
  let anyPageLayout = false;
  const pageLayoutRels = routes.map((route) => {
    const declared = pageLayouts.get(route.component.toLowerCase());
    if (declared === undefined) return null;
    anyPageLayout = true;
    const resolved = resolveLayoutRel(declared, compiledRels);
    if (resolved === undefined) {
      console.error(`  Kreft Expo: ${route.component} declares layout '${declared}', but no such .kreft file exists.`);
      const layouts = compiledRels.filter((rel) => /^layouts\//i.test(rel));
      if (layouts.length) console.error(`  Available layouts: ${layouts.join(', ')}`);
      process.exit(1);
    }
    return resolved;
  });

  if (anyPageLayout) {
    const effective = routes.map((route, idx) => {
      if (pageLayoutRels[idx]) return pageLayoutRels[idx];
      if (customShell.layout) return customShell.layout;
      console.error(`  Kreft Expo: ${route.component} has no layout while other pages declare one.`);
      console.error("  Add layout 'layouts/...' to that page, or one Route.layout('...') for the whole app.");
      process.exit(1);
    });
    const first = effective[0];
    if (effective.every((rel) => rel === first) && first !== 'none') {
      customShell.layout = first;
    } else {
      multiLayoutRoutes = routes.map((route, idx) => ({ ...route, layout: effective[idx] }));
    }
  }

  // Before this change, these exact filenames were imported into App.js automatically. Now a layout
  // imports its bars explicitly; say so instead of letting old apps lose their bars silently.
  if (!customShell.layout && !multiLayoutRoutes) {
    const hasCompiled = (rel) => compiledRels.some((r) => r.toLowerCase() === rel.toLowerCase());
    const strayBars = ['components/TopBar.kreft', 'components/SideBar.kreft', 'components/BottomBar.kreft',
      'layouts/TopBar.kreft', 'layouts/SideBar.kreft', 'layouts/BottomBar.kreft'].filter(hasCompiled);
    if (strayBars.length) {
      warnings.push(`Expo no longer auto-imports bars: ${strayBars.join(', ')}. `
        + "Import them inside a layout (frontend/layouts/expo.kreft) and pass their props, or configure bars with edge.setup().");
    }
  }

  if (!customShell.layout && !multiLayoutRoutes) {
    for (const navComp of ['EdgeHeader', 'EdgeIcon', 'EdgeSideNav', 'EdgeTabBar']) usedEdge.add(navComp);
  }
  writeIfChanged(edgeFile, edgeNativeSource({ used: usedEdge, cssVars: themeCompiled.vars }));
  const entryRel = (routes[0] && routes[0].component)
    || compiledRels.find((r) => /^App\.kreft$/i.test(r))
    || compiledRels.find((r) => /Home\.kreft$/i.test(r))
    || compiledRels.find((r) => !/^layouts\//i.test(r))
    || compiledRels[0];

  writeIfChanged(path.join(outDir, 'App.js'), multiLayoutRoutes
    ? generatePerRouteLayoutApp(multiLayoutRoutes, themeBg)
    : generateAppEntry(entryRel, routes, themeBg, customShell));

  const appName = opts.name || path.basename(lay.project) || 'KreftExpoApp';
  const slug = appName.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') || 'kreft-app';

  fs.writeFileSync(path.join(outDir, 'package.json'), JSON.stringify({
    name: slug,
    version: '1.0.0',
    main: 'node_modules/expo/AppEntry.js',
    private: true,
    scripts: {
      start: 'expo start',
      android: 'expo start --android',
      ios: 'expo start --ios',
      web: 'expo start --web',
    },
    dependencies: {
      '@expo/vector-icons': '*',
      '@react-native-async-storage/async-storage': '*',
      expo: '~58.1.0',
      'expo-asset': '*',
      'expo-status-bar': '*',
      react: '19.3.0',
      'react-dom': '19.3.0',
      'react-native': '0.88.1',
      'react-native-safe-area-context': '*',
      'react-native-web': '*',
    },
    devDependencies: {
      '@babel/core': '^7.25.2',
    },
    // Pin minimatch past GHSA-g3hv-75wg-m249 / GHSA-c859-jr93-m5j4 so `npm install` reports 0 vulnerabilities
    overrides: {
      minimatch: '>=11.0.8',
    },
  }, null, 2) + '\n');

  fs.writeFileSync(path.join(outDir, 'app.json'), JSON.stringify({
    expo: {
      name: appName,
      slug,
      version: '1.0.0',
      orientation: 'portrait',
      userInterfaceStyle: 'automatic',
      ios: { supportsTablet: true },
      android: { adaptiveIcon: { backgroundColor: '#F8FAFC' } },
    },
  }, null, 2) + '\n');

  console.log(`  Kreft Expo: compiled ${compiledRels.length} component(s) -> ${path.relative(process.cwd(), outDir) || outDir}`);
  if (warnings.length > 0) {
    console.log(`  Warnings (${warnings.length}):`);
    for (const w of warnings) console.log(`    - ${w}`);
  }
  return { outDir, compiledCount: compiledRels.length, warnings };
}

/**
 * Dry-run check of a Kreft project for React Native / Expo compatibility.
 * Supports `--json` (compact single-line JSON for AI agents) and `--strict` (exit 1 on warnings).
 */
function checkExpoProject(args = []) {
  const opts = parseExpoArgs(args);
  const asJson = args.includes('--json');
  const strict = args.includes('--strict');
  const lay = require('../layout.js').layout(opts.folder || '.');
  const root = lay.frontend;
  assertKreftAppRoot(root);

  const files = walkKreftFiles(root, null).filter((file) => {
    const rel = path.relative(root, file).replace(/\\/g, '/');
    return !/^routes\//.test(rel) && !/^components\/edge\/Edge\w+\.kreft$/i.test(rel) && !/^pages\/ErrorMonitor\.kreft$/i.test(rel);
  });

  const warnings = [];
  const errors = [];
  const routeShellWarning = routesFileShellWarning(path.join(root, 'routes', 'web.kreft'));
  if (routeShellWarning) warnings.push(routeShellWarning);

  let babel = null;
  try { babel = require('@babel/core'); } catch (_) { /* optional */ }

  for (const file of files) {
    const rel = path.relative(root, file).replace(/\\/g, '/');
    try {
      const result = compileKreftToExpo(fs.readFileSync(file, 'utf8'), rel);
      if (babel) {
        babel.parseSync(result.code, { filename: rel, sourceType: 'module', parserOpts: { plugins: ['jsx'] } });
      }
      warnings.push(...result.warnings);
    } catch (err) {
      errors.push(`${rel}: ${err.message}`);
    }
  }

  const ok = errors.length === 0 && (!strict || warnings.length === 0);
  if (asJson) {
    console.log(JSON.stringify({ ok, files: files.length, errors, warnings }));
  } else {
    console.log(`  Kreft Expo Check: ${files.length} file(s), ${errors.length} error(s), ${warnings.length} warning(s)`);
    for (const e of errors) console.error(`    [error] ${e}`);
    for (const w of warnings) console.log(`    [warn]  ${w}`);
  }
  if (!ok) process.exit(1);
  return { ok, files: files.length, errors, warnings };
}

function copyTemplateDir(srcDir, dstDir) {
  fs.mkdirSync(dstDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const src = path.join(srcDir, entry.name);
    const dst = path.join(dstDir, entry.name);
    if (entry.isDirectory()) copyTemplateDir(src, dst);
    else fs.copyFileSync(src, dst);
  }
}

function expoEmptyHomeTemplate(offline) {
  // Expo has no server, and its Kreftjs.native.db is an in-memory store, so an offline starter must not
  // promise SQLite. Say what the app really gets: data saved on the device through `saved` state.
  const subtitle = offline ? 'Offline · On-device' : '100% Native · Powered by KreftJS';
  const body = offline
    ? `      <edge-badge tone="info">No server · saved on this device</edge-badge>
      <p class="mt-2">Edit frontend/pages/Home.kreft to build your first screen. Data stays on this device: use saved values.</p>`
    : `      <p>Edit frontend/pages/Home.kreft to build your first screen.</p>`;
  return `use edge

state appName = Kreftjs.env.PUBLIC_APP_NAME || 'Kreft Native'

on ready {
  edge.setup({
    top: {
      show: true,
      title: appName,
      subtitle: '${subtitle}',
      border: false,
    },
    bottom: {
      show: true,
      floating: true,
      indicator: 'pill',
      items: [
        { label: 'Home', icon: 'home', to: '/' },
      ],
    },
  })
}

<view>
  <div class="p-4 gap-3">
    <edge-card title={appName} subtitle="${subtitle}">
${body}
    </edge-card>
  </div>
</view>
`;
}

/**
 * Scaffolds a clean, standalone 100% Native Expo Kreft project from `templates/expo/`
 * with zero web DOM/CSS baggage (called by `kreft new my-app --expo` and `--mobile --expo --offline`).
 */
/**
 * App entry for apps whose pages declare different `layout` directives. Each route renders inside
 * its own layout (the layout owns the bars); moving between pages remounts the screen, because a
 * different shell cannot keep the previous layout mounted. Pages with `layout none` render bare.
 */
function generatePerRouteLayoutApp(routes, themeBg = '#F8FAFC') {
  const layoutRels = [];
  for (const route of routes) {
    if (route.layout && route.layout !== 'none' && !layoutRels.includes(route.layout)) layoutRels.push(route.layout);
  }
  const layoutRef = (rel) => (!rel || rel === 'none' ? 'null' : `Layout${layoutRels.indexOf(rel)}`);
  const routeName = (route) => route.name || (route.path === '/' ? 'home' : route.path.replace(/^\/+/, '').replace(/\/+/g, '.'));
  const screenImports = routes.map((route, idx) => `import Screen${idx} from ${JSON.stringify(toSrcImport(route.component))};`).join('\n');
  const layoutImports = layoutRels.map((rel, idx) => `import Layout${idx} from ${JSON.stringify(toSrcImport(rel))};`).join('\n');
  const routeLines = routes.map((route, idx) => `  { path: ${JSON.stringify(route.path)}, name: ${JSON.stringify(routeName(route))}, Screen: Screen${idx}, Layout: ${layoutRef(route.layout)} },`).join('\n');

  return `/* Auto-generated Expo entry by kreft build --target expo (per-page layouts). */
import React, { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { $route, $router, __scaffold } from './_kreft/runtime.js';
import { EdgeModalHost } from './_kreft/edge.js';
${screenImports}
${layoutImports}

const ROUTES = [
${routeLines}
];
$router.registerRoutes(ROUTES);

function matchRoute(currentPath) {
  for (const r of ROUTES) {
    if (r.path === currentPath) return { route: r, params: {} };
    if (r.path.includes(':')) {
      const keys = [];
      const re = new RegExp('^' + r.path.replace(/:([A-Za-z0-9_]+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$');
      const m = String(currentPath).match(re);
      if (m) {
        const params = {};
        keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]); });
        return { route: r, params };
      }
    }
  }
  return { route: ROUTES[0], params: {} };
}

export default function App() {
  const [active, setActive] = useState(ROUTES[0].path);
  const [scaffold, setScaffold] = useState({ top: __scaffold.top, bottom: __scaffold.bottom, side: __scaffold.side, theme: __scaffold.theme });
  useEffect(() => $router.subscribe(setActive), []);
  useEffect(() => __scaffold.subscribe(setScaffold), []);

  const { route, params } = matchRoute(active);
  $router.params = params;
  $route.path = active;
  $route.params = params;
  const ActiveScreen = route.Screen;
  const ActiveLayout = route.Layout;
  const t = scaffold.theme || {};
  const screen = route.path.includes(':') ? <ActiveScreen {...params} /> : <ActiveScreen />;

  return (
    <SafeAreaProvider>
      <SafeAreaView style={[s.root, t.bg && { backgroundColor: t.bg }]}>
        {ActiveLayout ? (
          <ActiveLayout active={active} routes={ROUTES} top={scaffold.top} bottom={scaffold.bottom} side={scaffold.side}>
            {screen}
          </ActiveLayout>
        ) : screen}
        <EdgeModalHost />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: ${JSON.stringify(themeBg)} },
});
`;
}

function createExpoApp(targetDir, rawName, opts = {}) {
  const { installExpoAuth } = require('./auth-template.js');
  const dir = path.resolve(targetDir);
  if (fs.existsSync(dir) && fs.readdirSync(dir).length > 0) {
    console.error(`  ${dir} already exists and is not empty.`);
    process.exit(1);
  }

  const templateRoot = path.join(__dirname, '..', '..', 'templates', 'expo');
  if (opts.empty) {
    fs.mkdirSync(path.join(dir, 'frontend', 'pages'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'frontend', 'routes'), { recursive: true });
    fs.copyFileSync(path.join(templateRoot, 'AGENTS.md'), path.join(dir, 'AGENTS.md'));
    fs.copyFileSync(path.join(templateRoot, 'frontend', 'theme.css'), path.join(dir, 'frontend', 'theme.css'));
    fs.writeFileSync(path.join(dir, 'frontend', 'pages', 'Home.kreft'), expoEmptyHomeTemplate(Boolean(opts.offline)));
    fs.writeFileSync(path.join(dir, 'frontend', 'routes', 'web.kreft'), "Route.view('/', 'pages/Home.kreft')\n");
  } else {
    copyTemplateDir(templateRoot, dir);
  }

  const appName = rawName || path.basename(dir);
  const slug = appName.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') || 'kreft-native-app';

  // Expo has no backend: --auth creates device-local accounts (hashed passwords + a saved session)
  // and, for --empty, a Home that asks for sign-in. Without --auth nothing changes.
  let authFiles = [];
  if (opts.auth) authFiles = installExpoAuth(dir, { appName, slug, empty: Boolean(opts.empty) });

  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({
    name: slug,
    version: '1.0.0',
    private: true,
    scripts: {
      dev: 'kreft expo:dev',
      'expo:dev': 'kreft expo:dev',
      'expo:build': 'kreft build --target expo',
      'expo:check': 'kreft expo:check --strict',
    },
  }, null, 2) + '\n');

  fs.writeFileSync(path.join(dir, '.env'), `PUBLIC_APP_NAME=${appName}\n`);
  fs.writeFileSync(path.join(dir, 'CLAUDE.md'), '@AGENTS.md\n');

  buildExpoProject([dir, '--out', path.join(dir, 'dist-expo'), '--name', appName]);
  console.log(`\n  Created Kreft Native (Expo) app in ${path.relative(process.cwd(), dir) || dir}`);
  if (authFiles.length) {
    console.log('  Offline auth: frontend/pages/auth/Login.kreft, Register.kreft (device-local accounts)');
  }
  console.log('  Next steps:');
  console.log(`    cd ${path.relative(process.cwd(), dir) || dir}/dist-expo && npm install`);
  console.log('    cd .. && kreft expo:dev\n');
  return { dir, outDir: path.join(dir, 'dist-expo') };
}

/**
 * Initializes Expo Native build scripts and initial `dist-expo/` inside a Kreft project.
 * Called by `kreft new my-app --expo` and `kreft expo:init`.
 */
function initExpoProject(targetDir) {
  const dir = path.resolve(Array.isArray(targetDir) ? (targetDir.find((x) => !x.startsWith('-')) || '.') : (targetDir || '.'));
  const pkgPath = path.join(dir, 'package.json');

  if (fs.existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
      pkg.scripts = pkg.scripts || {};
      pkg.scripts['expo:dev'] = 'kreft expo:dev';
      pkg.scripts['expo:build'] = 'kreft build --target expo';
      pkg.scripts['expo:check'] = 'kreft expo:check';
      fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n');
    } catch (_) { /* keep existing package.json untouched if invalid */ }
  }

  buildExpoProject([dir, '--out', path.join(dir, 'dist-expo'), '--name', path.basename(dir)]);
  console.log('\n  Expo Native ready! Run with live reload:');
  console.log('    kreft expo:dev\n');
}

function androidSdkDirs() {
  const home = os.homedir();
  return [
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    path.join(home, 'Library', 'Android', 'sdk'),
    path.join(home, 'Android', 'Sdk'),
    path.join(home, 'AppData', 'Local', 'Android', 'Sdk'),
  ].filter(Boolean);
}

function adbBin() {
  const exe = process.platform === 'win32' ? 'adb.exe' : 'adb';
  return androidSdkDirs().map((d) => path.join(d, 'platform-tools', exe)).find((f) => fs.existsSync(f)) || 'adb';
}

function emulatorBin() {
  const exe = process.platform === 'win32' ? 'emulator.exe' : 'emulator';
  return androidSdkDirs().map((d) => path.join(d, 'emulator', exe)).find((f) => fs.existsSync(f)) || 'emulator';
}

function listAndroidAvds() {
  const r = spawnSync(emulatorBin(), ['-list-avds'], { encoding: 'utf8', timeout: 5000 });
  if (r.error || r.status !== 0) return [];
  return String(r.stdout).split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !/^INFO\s*\|/.test(l));
}

function parseAdbDevices(stdout) {
  return String(stdout || '')
    .split(/\r?\n/)
    .map((line) => /^(\S+)\s+(device|offline)\b/.exec(line.trim()))
    .filter(Boolean)
    .map((match) => ({ serial: match[1], state: match[2] }));
}

function listRunningAndroidDevices() {
  const r = spawnSync(adbBin(), ['devices'], { encoding: 'utf8', timeout: 5000 });
  if (r.error || r.status !== 0) return [];
  return parseAdbDevices(r.stdout).filter((d) => d.state === 'device').map((d) => d.serial);
}

function getRunningAvdName(serial) {
  if (!/^emulator-/.test(serial)) return null;
  const emu = spawnSync(adbBin(), ['-s', serial, 'emu', 'avd', 'name'], { encoding: 'utf8', timeout: 2500 });
  if (!emu.error && emu.status === 0) {
    const name = String(emu.stdout)
      .split(/\r?\n/)
      .map((l) => l.trim())
      .find((l) => l && l !== 'OK');
    if (name) return name;
  }
  const prop = spawnSync(adbBin(), ['-s', serial, 'shell', 'getprop', 'ro.boot.qemu.avd_name'], { encoding: 'utf8', timeout: 2500 });
  if (!prop.error && prop.status === 0) {
    const name = String(prop.stdout).trim();
    if (name) return name;
  }
  return null;
}

function listRunningEmulatorAvds() {
  if (process.platform === 'win32') {
    const r = spawnSync('tasklist', ['/FO', 'CSV', '/NH'], { encoding: 'utf8', timeout: 2000 });
    if (r.error || r.status !== 0) return [];
    return /qemu-system/i.test(String(r.stdout)) ? ['emulator'] : [];
  }
  const r = spawnSync('ps', ['-ax', '-o', 'command='], { encoding: 'utf8', timeout: 2000 });
  if (r.error || r.status !== 0) return [];
  const names = [];
  for (const line of String(r.stdout).split(/\r?\n/)) {
    if (!/qemu-system/.test(line)) continue;
    const match = /\s-avd\s+["']?([^\s"']+)["']?/.exec(line);
    names.push(match ? match[1] : 'emulator');
  }
  return names;
}

function restartAdbServer() {
  spawnSync(adbBin(), ['kill-server'], { encoding: 'utf8', timeout: 5000 });
  spawnSync(adbBin(), ['start-server'], { encoding: 'utf8', timeout: 5000 });
}

function listActiveAndroidDevices() {
  let r = spawnSync(adbBin(), ['devices'], { encoding: 'utf8', timeout: 5000 });
  let devices = (!r.error && r.status === 0) ? parseAdbDevices(r.stdout) : [];
  if (!devices.length) {
    // A stale adb daemon can miss an already-running emulator; restart adb once to reconnect it
    const runningEmus = listRunningEmulatorAvds();
    if (runningEmus.length) {
      console.log(`  Reconnecting ADB to running emulator (${runningEmus.join(', ')})…`);
      restartAdbServer();
      r = spawnSync(adbBin(), ['devices'], { encoding: 'utf8', timeout: 5000 });
      devices = (!r.error && r.status === 0) ? parseAdbDevices(r.stdout) : [];
    }
  }
  return devices.map((d) => ({
    serial: d.serial,
    state: d.state,
    avd: d.state === 'device' ? getRunningAvdName(d.serial) : null,
  }));
}

function isAndroidBooted(serial) {
  const r = spawnSync(adbBin(), ['-s', serial, 'shell', 'getprop', 'sys.boot_completed'], { encoding: 'utf8', timeout: 3000 });
  return !r.error && r.status === 0 && String(r.stdout).trim() === '1';
}

function formatActiveDevice(device) {
  return device.avd ? `${device.avd} (${device.serial})` : device.serial;
}

function promptAvdChoice(running, avds) {
  const activeAvdNames = new Set();
  const runningItems = running.map((entry) => {
    if (typeof entry === 'string') {
      return { kind: 'running', id: entry, label: `${entry} (already running)` };
    }
    if (entry.avd) activeAvdNames.add(entry.avd);
    return { kind: 'running', id: entry.serial, avd: entry.avd || null, label: `${formatActiveDevice(entry)} (already running)` };
  });
  const coldItems = avds
    .filter((name) => !activeAvdNames.has(name))
    .map((name) => ({ kind: 'avd', id: name, label: name }));
  const items = [...runningItems, ...coldItems];
  if (!items.length) return Promise.resolve(null);
  console.log('\n  Available Android Emulators (AVDs):');
  items.forEach((item, i) => console.log(`    ${i + 1}) ${item.label}`));
  if (!process.stdin.isTTY) return Promise.resolve(items[0]);
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question(`  Choose emulator [1-${items.length}] (default 1): `, (ans) => {
      rl.close();
      const idx = Math.max(0, Math.min(items.length - 1, (parseInt(String(ans).trim(), 10) || 1) - 1));
      resolve(items[idx]);
    });
  });
}

async function waitForAndroidBoot(label, { before = [], targetSerial = null, timeoutMs = 120000, hasExited = () => false } = {}) {
  const start = Date.now();
  let lastLogAt = start;
  let restartedAdb = false;
  while (Date.now() - start < timeoutMs) {
    const ready = listRunningAndroidDevices();
    const serial = targetSerial
      ? (ready.includes(targetSerial) ? targetSerial : null)
      : (ready.find((d) => !before.includes(d) && /^emulator-/.test(d)) || ready.find((d) => /^emulator-/.test(d)) || null);
    if (serial && isAndroidBooted(serial)) {
      console.log(`  ✔ Emulator "${label}" ready (${serial}) in ${((Date.now() - start) / 1000).toFixed(1)}s`);
      return serial;
    }
    if (!targetSerial && hasExited() && !ready.some((d) => /^emulator-/.test(d))) {
      console.error(`  Emulator "${label}" exited before booting. Check Android Studio → Virtual Device Manager.`);
      return null;
    }
    const now = Date.now();
    if (!serial && !restartedAdb && now - start >= 10000) {
      restartedAdb = true;
      restartAdbServer();
    }
    if (now - lastLogAt >= 5000) {
      const elapsed = Math.round((now - start) / 1000);
      console.log(`  … waiting for ${label} to finish booting (${elapsed}s)`);
      lastLogAt = now;
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  console.warn(`  Emulator "${label}" took longer than ${Math.round(timeoutMs / 1000)}s to boot.`);
  return null;
}

async function bootAndroidAvd(avd, before = []) {
  // Remove stale lock files left by previous emulator crashes (safe because active emulators are checked first)
  const avdDir = path.join(os.homedir(), '.android', 'avd', `${avd}.avd`);
  if (fs.existsSync(avdDir)) {
    for (const entry of fs.readdirSync(avdDir)) {
      if (entry.endsWith('.lock')) {
        try { fs.rmSync(path.join(avdDir, entry), { recursive: true, force: true }); } catch (_) { /* ignore busy lock */ }
      }
    }
  }
  console.log(`  Starting Android emulator "${avd}"…`);
  let failedEarly = false;
  try {
    // Allow Quick Boot snapshots (avoid -no-snapshot-load) so startup takes seconds instead of a full cold boot
    const emu = spawn(emulatorBin(), ['-avd', avd, '-no-boot-anim'], { detached: true, stdio: 'ignore' });
    emu.on('exit', (code) => {
      if (code && code !== 0) failedEarly = true;
    });
    emu.unref();
  } catch (err) {
    console.error(`  Could not start emulator "${avd}": ${err.message}`);
    return null;
  }
  return await waitForAndroidBoot(avd, { before, hasExited: () => failedEarly });
}

async function ensureExpoAndroidAvd(args = [], deps = {}) {
  const listActive = deps.listActive || listActiveAndroidDevices;
  const listAvds = deps.listAvds || listAndroidAvds;
  const isBooted = deps.isBooted || isAndroidBooted;
  const waitBoot = deps.waitBoot || waitForAndroidBoot;
  const bootAvd = deps.bootAvd || bootAndroidAvd;
  const promptChoice = deps.promptChoice || promptAvdChoice;

  const targetIdx = args.findIndex((a) => a === '--avd' || a === '--target');
  const wanted = targetIdx >= 0 && args[targetIdx + 1] ? args[targetIdx + 1] : null;

  // Check active devices first before listing or prompting for AVDs
  const active = listActive();
  const activeSerials = active.map((d) => d.serial);

  if (wanted) {
    const match = active.find((d) => d.serial === wanted || d.avd === wanted);
    if (match) {
      console.log(`  Using active Android device: ${formatActiveDevice(match)}`);
      if (match.state !== 'device' || !isBooted(match.serial)) {
        return await waitBoot(match.avd || match.serial, { targetSerial: match.serial });
      }
      return match.serial;
    }
    const avds = listAvds();
    if (avds.includes(wanted)) return await bootAvd(wanted, activeSerials);
    console.error(`  Android AVD "${wanted}" not found. Available AVDs: ${avds.join(', ') || 'none'}`);
    return null;
  }

  if (active.length === 1) {
    const current = active[0];
    console.log(`  Using active Android device: ${formatActiveDevice(current)}`);
    if (current.state !== 'device' || !isBooted(current.serial)) {
      return await waitBoot(current.avd || current.serial, { targetSerial: current.serial });
    }
    return current.serial;
  }

  if (active.length > 1) {
    const chosen = await promptChoice(active, []);
    if (!chosen) return null;
    const picked = active.find((d) => d.serial === chosen.id) || { serial: chosen.id, state: 'device', avd: chosen.avd || null };
    console.log(`  Using active Android device: ${formatActiveDevice(picked)}`);
    if (picked.state !== 'device' || !isBooted(picked.serial)) {
      return await waitBoot(picked.avd || picked.serial, { targetSerial: picked.serial });
    }
    return picked.serial;
  }

  const avds = listAvds();
  if (!avds.length) {
    console.log('  No Android AVDs found. Create one in Android Studio → Virtual Device Manager.');
    return null;
  }
  if (avds.length === 1) {
    return await bootAvd(avds[0], activeSerials);
  }

  const chosen = await promptChoice([], avds);
  if (!chosen) return null;
  return await bootAvd(chosen.id, activeSerials);
}

/**
 * Watches `.kreft` / `.css` / `.js` files, recompiles into `dist-expo/` on every save,
 * and starts Expo Metro (`npx expo start`) for instant hot reload on phone & browser.
 */
async function devExpoProject(args = []) {
  const opts = parseExpoArgs(args);
  const lay = require('../layout.js').layout(opts.folder || '.');
  const root = lay.frontend;
  const outDir = opts.out ? path.resolve(opts.out) : path.join(lay.project, 'dist-expo');
  const expoFlags = args.filter((a) => a === '--web' || a === '--android' || a === '--ios' || a === '--tunnel' || a === '-c');

  buildExpoProject(args);

  let androidSerial = null;
  if (args.includes('--android')) {
    androidSerial = await ensureExpoAndroidAvd(args);
  }

  let timer = null;
  const triggerRebuild = (filename) => {
    if (!filename || /node_modules|dist-expo|\.git/.test(filename)) return;
    if (!/\.(?:kreft|kreftjs|css|js|mjs|json|png|jpe?g|webp|gif)$/i.test(filename)) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      try {
        buildExpoProject(args);
      } catch (err) {
        console.error(`  Kreft Expo Watch error: ${err.message}`);
      }
    }, 80);
  };

  console.log(`  Watching ${path.relative(process.cwd(), root) || '.'} for live Expo reload...`);
  const watcher = fs.watch(root, { recursive: true }, (_, filename) => triggerRebuild(filename));
  const kitWatcher = fs.watch(__dirname, (_, filename) => triggerRebuild(filename));

  const childEnv = androidSerial ? { ...process.env, ANDROID_SERIAL: androidSerial } : process.env;
  const child = spawn(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['expo', 'start', ...expoFlags], {
    cwd: outDir,
    stdio: 'inherit',
    env: childEnv,
  });
  child.on('exit', (code) => {
    watcher.close();
    kitWatcher.close();
    process.exit(code ?? 0);
  });
}

module.exports = {
  compileKreftToExpo,
  buildExpoProject,
  checkExpoProject,
  initExpoProject,
  createExpoApp,
  devExpoProject,
  loadExpoCompiler,
  listAndroidAvds,
  listActiveAndroidDevices,
  parseAdbDevices,
  promptAvdChoice,
  ensureExpoAndroidAvd,
};
