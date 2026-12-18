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
const { shellPath } = require('../shell-path.js');
const { start: startCmd } = require('../win-spawn.js');
const nativewindMod = require('./nativewind.js');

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

function rewriteKreftImport(importLine, resolveImport) {
  return importLine.replace(/from\s+(['"])([^'"]+\.(?:kreftjs|kreft))\1/, (whole, quote, spec) => {
    const target = resolveImport ? resolveImport(spec) : spec;
    return `from ${quote}${target.replace(/\.(?:kreftjs|kreft)$/i, '.js')}${quote}`;
  });
}

const KREFT_EXT_RE = /\.(?:kreftjs|kreft)$/i;

// Every `.kreft` file under `dir`, as frontend-relative paths with '/' separators.
function listKreftRels(root) {
  return walkKreftFiles(root, null).map((file) => path.relative(root, file).replace(/\\/g, '/'));
}

/**
 * Resolves a `.kreft` import written in `fromRel` (a frontend-relative path) to the frontend-relative
 * file it names. `./bars/top.kreft` and `../ui/x.kreft` are relative to the importing file;
 * `layouts/bars/top.kreft`, `/layouts/bars/top.kreft` and `@/layouts/bars/top.kreft` start at frontend/.
 * Returns { rel } or { error } with a message that names the file and line, and a likely fix.
 * The match is exact, case included: macOS finds `./Bars/Top.kreft` for bars/top.kreft, but
 * Metro on Linux (EAS builds, CI) does not, so a wrong case fails here instead of on a build server.
 */
function resolveKreftImport(spec, fromRel, allRels, source = '') {
  const clean = String(spec).replace(/\\/g, '/');
  const relative = /^\.{1,2}\//.test(clean);
  const target = relative
    ? path.posix.normalize(path.posix.join(path.posix.dirname(fromRel), clean))
    : path.posix.normalize(clean.replace(/^@\//, '').replace(/^\/+/, ''));
  if (allRels.includes(target)) return { rel: target };

  const lineIdx = source.split(/\r?\n/).findIndex((line) => /^\s*import\b/.test(line) && line.includes(spec));
  const where = `${fromRel}${lineIdx >= 0 ? `:${lineIdx + 1}` : ''}`;
  if (target.startsWith('../')) {
    return { error: `${where}: import '${spec}' points outside frontend/. Keep .kreft files inside frontend/.` };
  }
  const sameCase = allRels.find((r) => r.toLowerCase() === target.toLowerCase());
  if (sameCase) {
    return { error: `${where}: import '${spec}' names ${target}, but the file is ${sameCase}. Match the case exactly: device builds are case-sensitive.` };
  }
  const base = path.posix.basename(target).toLowerCase();
  const near = allRels.filter((r) => path.posix.basename(r).toLowerCase() === base);
  const dir = path.posix.dirname(target);
  const siblings = near.length ? [] : allRels.filter((r) => path.posix.dirname(r) === dir);
  const hint = near.length
    ? ` Did you mean ${near.map((r) => relative ? relativeKreftSpec(fromRel, r) : `'${r}'`).join(' or ')}?`
    : siblings.length ? ` Files in ${dir}/: ${siblings.map((r) => path.posix.basename(r)).join(', ')}.` : '';
  return { error: `${where}: import '${spec}' not found (looked for frontend/${target}).${hint}` };
}

function relativeKreftSpec(fromRel, toRel) {
  let rel = path.posix.relative(path.posix.dirname(fromRel), toRel);
  if (!rel.startsWith('.')) rel = './' + rel;
  return `'${rel}'`;
}

// The resolver compileKreftToExpo uses for one file: frontend-relative targets become paths
// relative to the compiled file (src/ mirrors frontend/), and failures are collected in `errors`.
function importResolverFor(fromRel, allRels, source, errors) {
  return (spec) => {
    const res = resolveKreftImport(spec, fromRel, allRels, source);
    if (res.error) { errors.push(res.error); return spec; }
    let rel = path.posix.relative(path.posix.dirname(fromRel), res.rel);
    if (!rel.startsWith('.')) rel = './' + rel;
    return rel;
  };
}

/**
 * Compiles a single `.kreft` file into a React Native JSX module.
 */
function compileKreftToExpo(source, fileLabel = 'Component.kreft', { runtimeImport = './_kreft/runtime.js', edgeImport = './_kreft/edge.js', themeImport = null, themeKeys = [], cssVars = {}, resolveImport = null, nativewind = false } = {}) {
  const { compileScript, compileStyles, compileView, ownedNamesLine } = loadExpoCompiler();
  const script = compileScript(source, fileLabel);
  const styled = compileStyles(script.styles, fileLabel, cssVars);
  const styleKeys = Object.keys(styled.styles);

  const view = compileView(script.template, {
    scopeNames: script.scopeNames,
    styleKeys,
    themeKeys,
    fileLabel,
    nativewind,
  });

  const mergedLocalStyles = Object.assign({}, styled.styles, view.hoistedStyles || {});
  const usesThemeStyles = view.jsx.includes('themeStyles');
  const usesLocalStyles = Object.keys(mergedLocalStyles).length > 0 || view.jsx.includes('__resolveClass(styles') || view.jsx.includes('__twClasses(styles');

  const rnSet = new Set(view.rnImports);
  if (usesLocalStyles) rnSet.add('StyleSheet');
  const rnImports = Array.from(rnSet).sort();

  const runtimeNames = ['useKreft'];
  if (view.jsx.includes('__pipes')) runtimeNames.push('__pipes');
  if (view.jsx.includes('__resolveClass')) runtimeNames.push('__resolveClass');
  if (view.jsx.includes('__twClasses')) runtimeNames.push('__twClasses');
  if (view.jsx.includes('__resolveStyle')) runtimeNames.push('__resolveStyle');
  if (view.jsx.includes('__text(')) runtimeNames.push('__text');
  if (/\bapi\./.test(script.setupBody)) runtimeNames.push('api');
  if (/\bedge\./.test(script.setupBody)) runtimeNames.push('edge');
  if (/(?<![.$\w])secure\./.test(script.setupBody) || /(?<![.$\w])secure\./.test(view.jsx)) runtimeNames.push('secure');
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
    lines.push(rewriteKreftImport(imp, resolveImport) + ';');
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
  // Timers, requests and sockets the script starts belong to the screen (see ownedNamesLine).
  const ownedLine = ownedNamesLine(script.setupBody);
  if (ownedLine) lines.push(`    ${ownedLine}`);
  if (script.setupBody.trim()) {
    for (const stmt of script.setupBody.split('\n')) {
      if (stmt.trim()) lines.push(`    ${stmt}`);
    }
  }
  lines.push(`  }, props, ${JSON.stringify(script.name || componentName)});`);
  lines.push('');
  lines.push('  return (');
  lines.push(view.jsx);
  lines.push('  );');
  lines.push('});');
  // A screen that is a scroll view itself is not put in another one by the default shell (see ScreenBox).
  if (/^\s*<(?:ScrollView|EdgeScrollView|EdgeRefreshable|EdgeList|EdgeVirtualList|EdgeShell|FlatList)\b/.test(view.jsx)) {
    lines.push(`${componentName}.kreftScrolls = true;`);
  }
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
    scriptSource: script.rawCode,
    secureKeys: script.secureKeys,
  };
}

/**
 * A parser for the compiled JSX, so invalid output stops the build instead of Metro. Kreft has no dependencies,
 * so it uses one already there: dist-expo's own Babel (installed with Expo), the app's, or esbuild.
 * Returns null when none is found (check() then reports the syntax check as skipped).
 */
function findSyntaxChecker(dirs) {
  const paths = dirs.filter(Boolean);
  const tryLoad = (name) => {
    try { return require(require.resolve(name, { paths })); } catch (_) { return null; }
  };
  const parser = tryLoad('@babel/parser');
  if (parser && parser.parse) {
    return { name: '@babel/parser', check: (code) => parser.parse(code, { sourceType: 'module', plugins: ['jsx'] }) };
  }
  const esbuild = tryLoad('esbuild');
  if (esbuild && esbuild.transformSync) {
    return { name: 'esbuild', check: (code, file) => esbuild.transformSync(code, { loader: 'jsx', format: 'esm', sourcefile: file, logLevel: 'silent' }) };
  }
  return null;
}

// One line per file. When the page's own script does not parse either, the mistake is the author's, and the
// message shows the line; otherwise the compiler made it: "pages/A.kreft: compiles to invalid JavaScript (…)".
function syntaxError(checker, code, rel, scriptSource = null) {
  if (!checker) return null;
  const outRel = 'src/' + rel.replace(KREFT_EXT_RE, '.js');
  const describe = (err) => {
    const first = err.errors && err.errors[0];
    const loc = err.loc ? { line: err.loc.line, column: err.loc.column + 1 } : (first && first.location) || {};
    const text = String((first && first.text) || err.message || err).split('\n')[0].replace(/\s*\(\d+:\d+\)$/, '');
    return { loc, text };
  };
  try {
    checker.check(code, outRel);
    return null;
  } catch (err) {
    const { loc, text } = describe(err);
    if (scriptSource != null) {
      try {
        checker.check(`(function () {\n${scriptSource}\n});`, rel);
      } catch (_) {
        const near = loc.line != null ? (code.split('\n')[loc.line - 1] || '').trim() : '';
        return `${rel}: its script is not valid JavaScript: ${text}${near ? `, at: ${near}` : ''}`;
      }
    }
    const where = loc.line != null ? `:${loc.line}:${loc.column}` : '';
    return `${rel}: compiles to invalid JavaScript (dist-expo/${outRel}${where}: ${text}). This is a Kreft bug: please report it with this file.`;
  }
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

function routeNameOf(route) {
  return route.name || (route.path === '/' ? 'home' : route.path.replace(/^\/+/, '').replace(/\/+/g, '.'));
}

/**
 * The part every App.js shares: the route table, matching (`:id` params, a `?query` ignored, `*` as the
 * catch-all), a "Page not found" screen instead of silently showing the first page, Android's back
 * button, and waiting for `saved` values so a screen never draws its defaults first.
 */
function routerPrelude(routeLines) {
  return `const ROUTES = [
${routeLines}
];
$router.registerRoutes(ROUTES);
const START = (ROUTES.find((r) => r.path !== '*') || ROUTES[0]).path;
const FALLBACK = ROUTES.find((r) => r.path === '*') || null;

function matchRoute(currentPath) {
  const clean = String(currentPath || '/').split('?')[0].split('#')[0] || '/';
  for (const r of ROUTES) {
    if (r.path === '*') continue;
    if (r.path === clean) return { route: r, params: {} };
    if (r.path.includes(':')) {
      const keys = [];
      const re = new RegExp('^' + r.path.replace(/:([A-Za-z0-9_]+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$');
      const m = clean.match(re);
      if (m) {
        const params = {};
        keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]); });
        return { route: r, params };
      }
    }
  }
  return { route: FALLBACK, params: {} };
}

// A screen that is not a tab: a path with :params, the catch-all, or no route at all.
const isTab = (r) => Boolean(r) && !r.path.includes(':') && r.path !== '*';

function NotFound({ path }) {
  return (
    <View style={s.notFound}>
      <Text style={s.notFoundTitle}>Page not found</Text>
      <Text style={s.notFoundPath}>{path}</Text>
      <Pressable onPress={() => $router.go('/')} style={s.notFoundButton}><Text style={s.notFoundLink}>Go home</Text></Pressable>
    </View>
  );
}

// Android's back button goes back one screen (or closes what onBack closes), and leaves the app from the first.
function useHardwareBack(onBack) {
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (onBack && onBack()) return true;
      if ($router.canGoBack()) { $router.back(); return true; }
      return false;
    });
    return () => sub.remove();
  }, [onBack]);
}

// saved values are read from the device before the first screen draws.
function useStoreReady() {
  const [ready, setReady] = useState(__storeReady());
  useEffect(() => { if (!ready) __hydrateStore().then(() => setReady(true)); }, []);
  return ready;
}

function useRoute() {
  const [active, setActive] = useState(START);
  const [visited, setVisited] = useState([START]);
  useEffect(() => $router.subscribe((next) => {
    setActive(next);
    const r = matchRoute(next).route;
    if (isTab(r)) setVisited((prev) => (prev.includes(r.path) ? prev : [...prev, r.path]));
  }), []);
  const { route, params } = matchRoute(active);
  $router.params = params;
  $route.path = active;
  $route.params = params;
  return { active, visited, route, params };
}

// The strip under the home indicator. A bottom bar that runs edge to edge paints it in its own colour (see
// __bottomBars); without one, this keeps the page clear of the home indicator, in the page colour.
// The bar is drawn before this strip, so React runs its effect (the claim) before this one: read the claim
// again when listening starts, or a page-coloured strip stays under the bar.
function BottomInset() {
  const insets = useSafeAreaInsets();
  const [claimed, setClaimed] = useState(__bottomBars.claimed());
  useEffect(() => {
    setClaimed(__bottomBars.claimed());
    return __bottomBars.subscribe(setClaimed);
  }, []);
  return claimed ? null : <View style={{ height: insets.bottom }} />;
}

// The strip under the status bar. A top bar paints it in its own colour (see __topBars); without one, this
// keeps the page clear of the status bar, in the page colour.
function TopInset() {
  const insets = useSafeAreaInsets();
  const [claimed, setClaimed] = useState(__topBars.claimed());
  useEffect(() => {
    setClaimed(__topBars.claimed()); // a top bar that claimed it before this listened (see BottomInset)
    return __topBars.subscribe(setClaimed);
  }, []);
  return claimed ? null : <View style={{ height: insets.top }} />;
}

// Status-bar icons: light on a dark strip, dark on a light one. edge.setup({ statusBar: 'light' | 'dark' })
// picks them instead. The status bar is see-through, so the strip is the top bar's colour, or the page's.
function StatusBarStyle({ setting, rootBg }) {
  const [, redraw] = useState(0);
  useEffect(() => {
    redraw((n) => n + 1); // a top bar that claimed the strip before this listened (see BottomInset)
    return __topBars.subscribe(() => redraw((n) => n + 1));
  }, []);
  const strip = __topBars.claimed() ? __topBars.color() : rootBg;
  const light = setting === 'light' || (setting !== 'dark' && isDarkColor(strip));
  return <StatusBar barStyle={light ? 'light-content' : 'dark-content'} translucent backgroundColor="transparent" />;
}

// True for a colour darker than mid-grey. Reads #rgb, #rrggbb, #rrggbbaa, rgb() and rgba(); anything else
// (a colour name) counts as light.
function isDarkColor(color) {
  const c = String(color || '').trim().toLowerCase();
  let rgb = null;
  if (c.startsWith('#') && [4, 7, 9].includes(c.length)) {
    const h = c.length === 4 ? c.slice(1).split('').map((x) => x + x).join('') : c.slice(1, 7);
    rgb = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  } else if (c.startsWith('rgb') && c.includes('(') && c.endsWith(')')) {
    rgb = c.slice(c.indexOf('(') + 1, -1).split(',').slice(0, 3).map((x) => parseFloat(x));
  }
  if (!rgb || rgb.length < 3 || rgb.some((x) => Number.isNaN(x))) return false;
  return (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255 < 0.5;
}`;
}

const PRELUDE_STYLES = `  notFound: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 8 },
  notFoundTitle: { fontSize: 20, fontWeight: '700', color: '#0F172A' },
  notFoundPath: { fontSize: 14, color: '#64748B' },
  notFoundButton: { marginTop: 8, paddingVertical: 10, paddingHorizontal: 18, borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.06)' },
  notFoundLink: { fontSize: 15, fontWeight: '600', color: '#2563EB' },`;

// The screen of a route that is not a tab: keyed by its path, so /posts/1 -> /posts/2 starts afresh.
const OTHER_SCREEN = `{!route ? <NotFound path={active} /> : !isTab(route) ? <ActiveScreen key={active} {...params} /> : null}`;

function generateAppEntry(entryComponentRel, routes, themeBg = '#F8FAFC', customShell = {}) {
  const effectiveRoutes = routes.length > 0
    ? routes
    : [{ path: '/', component: entryComponentRel, name: 'home' }];
  const routeLines = effectiveRoutes
    .map((r, i) => `  { path: ${JSON.stringify(r.path)}, name: ${JSON.stringify(routeNameOf(r))}, Screen: Screen${i} },`)
    .join('\n');
  const imports = effectiveRoutes
    .map((r, i) => `import Screen${i} from ${JSON.stringify(toSrcImport(r.component))};`)
    .join('\n');

  // Only the layout is imported here. Bars are ordinary components: the layout imports the files
  // it wants (any name, any folder), so nothing is wired by a fixed filename.
  const extraImportBlock = customShell.layout
    ? `\nimport CustomLayout from ${JSON.stringify(toSrcImport(customShell.layout))};`
    : '';

  if (customShell.layout) {
    return `/* Auto-generated Expo entry by kreft build --target expo. */
import React, { useEffect, useState } from 'react';
import { BackHandler, Pressable, StatusBar, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { $route, $router, ScreenShownContext, __bottomBars, __hydrateStore, __scaffold, __storeReady, __topBars } from './_kreft/runtime.js';
import { EdgeFabHost, EdgeModalHost } from './_kreft/edge.js';
${imports}${extraImportBlock}

${routerPrelude(routeLines)}

export default function App() {
  const ready = useStoreReady();
  const { active, visited, route, params } = useRoute();
  const [scaffold, setScaffold] = useState({ top: __scaffold.top, bottom: __scaffold.bottom, side: __scaffold.side, theme: __scaffold.theme });
  useEffect(() => __scaffold.subscribe(setScaffold), []);
  useHardwareBack();
  if (!ready) return null;

  const ActiveScreen = route && route.Screen;
  const t = scaffold.theme || {};

  return (
    <SafeAreaProvider>
      <SafeAreaView edges={['left', 'right']} style={[s.root, t.bg && { backgroundColor: t.bg }]}>
        <StatusBarStyle setting={t.statusBar} rootBg={t.bg || StyleSheet.flatten(s.root).backgroundColor} />
        <TopInset />
        <CustomLayout active={active} routes={ROUTES} top={scaffold.top} bottom={scaffold.bottom} side={scaffold.side}>
          {ROUTES.filter((r) => isTab(r) && visited.includes(r.path)).map((r) => {
            const TabScreen = r.Screen;
            return (
              <View key={r.path} style={{ flex: 1, display: route === r ? 'flex' : 'none' }}>
                <ScreenShownContext.Provider value={route === r}>
                  <TabScreen />
                </ScreenShownContext.Provider>
              </View>
            );
          })}
          ${OTHER_SCREEN}
        </CustomLayout>
        <BottomInset />
        <EdgeFabHost />
        <EdgeModalHost />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: ${JSON.stringify(themeBg)} },
${PRELUDE_STYLES}
});
`;
  }

  return `/* Auto-generated Expo entry by kreft build --target expo. */
import React, { useCallback, useEffect, useState } from 'react';
import { BackHandler, Pressable, ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { $route, $router, ScreenShownContext, __bottomBars, __hydrateStore, __scaffold, __storeReady, __topBars } from './_kreft/runtime.js';
import { EdgeFabHost, EdgeHeader, EdgeIcon, EdgeModalHost, EdgeSideNav, EdgeTabBar } from './_kreft/edge.js';
${imports}${extraImportBlock}

${routerPrelude(routeLines)}

// Each screen scrolls on its own (its own position per tab), unless it is a scroll view itself
// (a list, <edge-scroll-view>, <edge-refreshable>): nesting one in another breaks pull to refresh and lists.
function ScreenBox({ Screen, visible = true, children }) {
  const style = { flex: 1, display: visible ? 'flex' : 'none' };
  const body = <ScreenShownContext.Provider value={visible}>{children}</ScreenShownContext.Provider>;
  if (Screen && Screen.kreftScrolls) return <View style={style}>{body}</View>;
  return (
    <ScrollView style={style} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" pinchGestureEnabled={false} maximumZoomScale={1} minimumZoomScale={1} bouncesZoom={false}>
      {body}
    </ScrollView>
  );
}

export default function App() {
  const ready = useStoreReady();
  const { active, visited, route, params } = useRoute();
  const [menuOpen, setMenuOpen] = useState(false);
  const [scaffold, setScaffold] = useState({ top: __scaffold.top, bottom: __scaffold.bottom, side: __scaffold.side, theme: __scaffold.theme });
  useEffect(() => __scaffold.subscribe(setScaffold), []);
  // The back button closes the side menu first.
  useHardwareBack(useCallback(() => { if (!menuOpen) return false; setMenuOpen(false); return true; }, [menuOpen]));
  if (!ready) return null;

  const ActiveScreen = route && route.Screen;
  const tabRoutes = ROUTES.filter(isTab);
  const topBar = scaffold.top || {};
  const bottomBar = scaffold.bottom || {};
  const sideBar = scaffold.side || {};
  const t = scaffold.theme || {};
  const topFg = topBar.color || topBar.fg || t.topFg || t.fg || '#0F172A';
  const topIconCol = topBar.iconColor || topFg;
  const topIconBg = topBar.iconBg !== undefined ? topBar.iconBg : (t.surface || 'rgba(0,0,0,0.06)');
  const rawBottomItems = (bottomBar.items && bottomBar.items.length)
    ? bottomBar.items
    : tabRoutes.map((r) => ({ id: r.path, to: r.path, label: r.path === '/' ? 'Home' : r.path.replace(/^[/]/, '') }));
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
      <SafeAreaView edges={['left', 'right']} style={[s.root, t.bg && { backgroundColor: t.bg }]}>
        <StatusBarStyle setting={t.statusBar} rootBg={t.bg || StyleSheet.flatten(s.root).backgroundColor} />
        <TopInset />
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
        <View style={s.body}>
          {tabRoutes.filter((r) => visited.includes(r.path)).map((r) => {
            const TabScreen = r.Screen;
            return (
              <ScreenBox key={r.path} Screen={TabScreen} visible={route === r}>
                <TabScreen />
              </ScreenBox>
            );
          })}
          {!route ? <NotFound path={active} /> : !isTab(route) ? (
            <ScreenBox key={active} Screen={ActiveScreen}>
              <ActiveScreen {...params} />
            </ScreenBox>
          ) : null}
        </View>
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
        <BottomInset />
        <EdgeFabHost />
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
${PRELUDE_STYLES}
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
  const rtl = appDirection(process.env.APP_DIRECTION);
  // Tailwind classes styled by NativeWind, unless --no-nativewind or EXPO_NATIVEWIND=false (see nativewind.js)
  const nativewind = nativewindMod.nativewindEnabled(args);
  const publicEnv = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (k.startsWith('PUBLIC_')) publicEnv[k] = v;
  }

  const { compileExternalCss, runtimeSource, edgeNativeSource } = loadExpoCompiler();

  // Compile external stylesheets in cascade order: ui.css -> edge.css -> theme.css.
  const mergedThemeStyles = {};
  const mergedCssVars = {};
  const cssWarnings = [];
  for (const cssName of ['ui.css', 'edge.css', 'theme.css']) {
    const cssPath = path.join(root, cssName);
    if (!fs.existsSync(cssPath)) continue;
    const part = compileExternalCss(fs.readFileSync(cssPath, 'utf8'), cssName);
    cssWarnings.push(...part.themeWarnings);
    Object.assign(mergedCssVars, part.vars);
    for (const [k, v] of Object.entries(part.styles)) {
      mergedThemeStyles[k] = Object.assign(mergedThemeStyles[k] || {}, v);
    }
  }
  const themeCompiled = { styles: mergedThemeStyles, vars: mergedCssVars, warnings: [] };
  // The app's font: the files in frontend/fonts/ and --edge-font in theme.css (see fonts.js)
  const fontsMod = require('./fonts.js');
  const fontList = fontsMod.fontFiles(root);
  const fontFamily = fontsMod.familyName(themeCompiled.vars);
  const fontWarning = fontsMod.familyWarning(fontFamily, fontList, fontsMod.misplacedFonts(root, fontFamily));
  if (fontWarning) cssWarnings.push(fontWarning);
  const themeKeys = Object.keys(themeCompiled.styles);
  const themeBg = themeCompiled.vars['--background'] || themeCompiled.vars['--edge-bg'] || '#F8FAFC';

  const runtimeFile = path.join(outDir, '_kreft', 'runtime.js');
  const edgeFile = path.join(outDir, '_kreft', 'edge.js');
  const themeFile = path.join(outDir, '_kreft', 'theme-styles.js');
  // --api-url wins; PUBLIC_API_URL in .env is the address a phone uses without the flag.
  const apiUrl = opts.apiUrl || publicEnv.PUBLIC_API_URL || '';
  writeIfChanged(themeFile, `/* Auto-generated from theme.css by kreft build --target expo. */\nimport { StyleSheet } from 'react-native';\nexport const themeStyles = StyleSheet.create(${JSON.stringify(themeCompiled.styles, null, 2)});\n`);

  const warnings = [...cssWarnings];
  const compiledRels = [];
  const pageLayouts = new Map();
  const usedEdge = new Set(['EdgeModalHost', 'EdgeFabHost']); // every App.js draws both (see generateAppEntry)
  const allRels = allFiles.map((file) => path.relative(root, file).replace(/\\/g, '/'));
  const importErrors = [];
  const apiUsers = [];
  const secureKeys = new Set();
  let usesBiometrics = false;
  const checker = findSyntaxChecker([outDir, lay.project, process.cwd()]);

  for (const file of compFiles) {
    const rel = path.relative(root, file).replace(/\\/g, '/');
    const outFile = path.join(outDir, 'src', rel.replace(KREFT_EXT_RE, '.js'));

    const source = fs.readFileSync(file, 'utf8');
    let compiled;
    try {
      compiled = compileKreftToExpo(source, rel, {
        runtimeImport: relativeImportPath(outFile, runtimeFile),
        edgeImport: relativeImportPath(outFile, edgeFile),
        themeImport: relativeImportPath(outFile, themeFile),
        themeKeys,
        cssVars: themeCompiled.vars,
        resolveImport: importResolverFor(rel, allRels, source, importErrors),
        nativewind,
      });
    } catch (err) {
      // A mistake in the file (a bad `secure` key, a broken declaration): name the file, not a stack trace.
      importErrors.push(`${rel}: ${err.message}`);
      continue;
    }

    const invalid = syntaxError(checker, compiled.code, rel, compiled.scriptSource);
    if (invalid) importErrors.push(invalid);
    writeIfChanged(outFile, compiled.code);
    for (const comp of compiled.edgeImports) usedEdge.add(comp);
    warnings.push(...compiled.warnings);
    compiledRels.push(rel);
    if (compiled.layout !== undefined) pageLayouts.set(rel.toLowerCase(), compiled.layout);
    for (const key of compiled.secureKeys) secureKeys.add(key);
    if (/\bbiometrics\s*:\s*true\b/.test(source)) usesBiometrics = true;
    if (/\bapi\.(?:get|post|put|patch|delete|request)\(\s*(?:'[A-Z]+',\s*)?['"`]\//.test(source)) apiUsers.push(rel);
  }

  // In a browser /api/... reaches the page's own server; on a phone it reaches nothing.
  if (apiUsers.length && !apiUrl) {
    warnings.push(`${apiUsers.join(', ')} call${apiUsers.length === 1 ? 's' : ''} api with a path like /api/..., but the app has no server address, `
      + 'so every request fails on a phone. Build with --api-url https://your-server or set PUBLIC_API_URL in .env.');
  }

  // Written after the components, so it knows the keys of every `secure` value to read before the first screen.
  fontsMod.copyFonts(root, outDir, fontList);
  writeIfChanged(path.join(outDir, '_kreft', 'fonts.js'), fontsMod.fontsSource(fontList, fontFamily));
  writeIfChanged(runtimeFile, runtimeSource({ apiUrl, publicEnv, secureKeys: Array.from(secureKeys).sort(), rtl }));
  if (!usesBiometrics) usesBiometrics = supportFilesUseBiometrics(root, outDir);

  // A wrong import path used to build "fine" and fail later inside Metro with a bundler error.
  if (importErrors.length) {
    for (const err of importErrors) console.error(`  Kreft Expo: ${err}`);
    process.exit(1);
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

  const appSource = multiLayoutRoutes
    ? generatePerRouteLayoutApp(multiLayoutRoutes, themeBg)
    : generateAppEntry(entryRel, routes, themeBg, customShell);
  writeIfChanged(path.join(outDir, 'App.js'), nativewind ? nativewindMod.importGlobalCss(appSource) : appSource);
  nativewindMod.syncNativewindFiles(outDir, nativewind, writeIfChanged);

  const appName = opts.name || path.basename(lay.project) || 'KreftExpoApp';
  const slug = appName.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') || 'kreft-app';

  fs.writeFileSync(path.join(outDir, 'package.json'), JSON.stringify(nativewindMod.withNativewindPackages({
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
      ...(fontList.length ? { 'expo-font': '*' } : {}),
      ...(rtl ? { 'expo-localization': '*' } : {}),
      'expo-secure-store': '*',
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
  }, nativewind), null, 2) + '\n');

  fs.writeFileSync(path.join(outDir, 'app.json'), JSON.stringify({
    expo: {
      name: appName,
      slug,
      version: '1.0.0',
      orientation: 'portrait',
      userInterfaceStyle: 'automatic',
      ios: { supportsTablet: true },
      android: { adaptiveIcon: { backgroundColor: '#F8FAFC' } },
      plugins: [secureStorePlugin(usesBiometrics, process.env.FACE_ID_REASON), ...(rtl ? [RTL_PLUGIN] : [])],
    },
  }, null, 2) + '\n');

  console.log(`  Kreft Expo: compiled ${compiledRels.length} component(s) -> ${path.relative(process.cwd(), outDir) || outDir}`);
  if (warnings.length > 0) {
    console.log(`  Warnings (${warnings.length}):`);
    for (const w of warnings) console.log(`    - ${w}`);
  }
  return { outDir, compiledCount: compiledRels.length, warnings, nativewind };
}

/**
 * expo-secure-store's config plugin. Android's automatic backup skips its items, which could not be read on
 * another phone anyway. iOS asks before Face ID is used, so an app that reads or writes a secret with
 * { biometrics: true } gets the sentence the system shows (FACE_ID_REASON in .env, or the default below).
 */
// APP_DIRECTION in .env: rtl lays the app out right to left whatever the phone's language; ltr, or nothing, left to
// right (a phone set to Arabic, Hebrew, Persian or Urdu still lays it out right to left).
function appDirection(value) {
  const v = String(value || '').trim().toLowerCase();
  if (!v || v === 'ltr') return false;
  if (v === 'rtl') return true;
  throw new Error(`APP_DIRECTION=${value} in .env: use rtl (right to left: Arabic, Hebrew, Persian, Urdu) or ltr.`);
}
// An installed build (EAS, expo run) takes the direction from this plugin; Expo Go from the runtime (runtime-template.js).
const RTL_PLUGIN = ['expo-localization', { supportsRTL: true, forcesRTL: true }];

function secureStorePlugin(usesBiometrics, faceIdReason) {
  const options = { configureAndroidBackup: true };
  if (usesBiometrics) {
    options.faceIDPermission = faceIdReason || 'Allow $(PRODUCT_NAME) to use Face ID to unlock your saved secrets.';
  }
  return ['expo-secure-store', options];
}

// Helper .js files (copied as they are) may ask for Face ID too: `secure.get(key, null, { biometrics: true })`.
function supportFilesUseBiometrics(dir, outDir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (outDir && path.resolve(full) === path.resolve(outDir)) continue;
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name) || entry.name.startsWith('.')) continue;
      if (supportFilesUseBiometrics(full, outDir)) return true;
    } else if (/\.(?:js|mjs|ts)$/.test(entry.name) && !SKIP_SUPPORT_FILES.has(entry.name)) {
      if (/\bbiometrics\s*:\s*true\b/.test(fs.readFileSync(full, 'utf8'))) return true;
    }
  }
  return false;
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
  const { themeWarnings, extractCssVars } = require('./compile-style.js');
  const checkVars = {};
  for (const cssName of ['ui.css', 'edge.css', 'theme.css']) {
    const cssPath = path.join(root, cssName);
    if (!fs.existsSync(cssPath)) continue;
    const css = fs.readFileSync(cssPath, 'utf8');
    warnings.push(...themeWarnings(css, cssName));
    Object.assign(checkVars, extractCssVars(css));
  }
  const fontsMod = require('./fonts.js');
  const checkFamily = fontsMod.familyName(checkVars);
  const fontWarning = fontsMod.familyWarning(checkFamily, fontsMod.fontFiles(root), fontsMod.misplacedFonts(root, checkFamily));
  if (fontWarning) warnings.push(fontWarning);

  const checker = findSyntaxChecker([path.join(lay.project, 'dist-expo'), lay.project, process.cwd()]);

  const allRels = listKreftRels(root);
  for (const file of files) {
    const rel = path.relative(root, file).replace(/\\/g, '/');
    try {
      const source = fs.readFileSync(file, 'utf8');
      const result = compileKreftToExpo(source, rel, { resolveImport: importResolverFor(rel, allRels, source, errors) });
      const invalid = syntaxError(checker, result.code, rel, result.scriptSource);
      if (invalid) errors.push(invalid);
      warnings.push(...result.warnings);
    } catch (err) {
      errors.push(`${rel}: ${err.message}`);
    }
  }

  const ok = errors.length === 0 && (!strict || warnings.length === 0);
  if (asJson) {
    console.log(JSON.stringify({ ok, files: files.length, errors, warnings, syntax: checker ? checker.name : 'skipped' }));
  } else {
    console.log(`  Kreft Expo Check: ${files.length} file(s), ${errors.length} error(s), ${warnings.length} warning(s)`);
    if (!checker) console.log('    Syntax of the compiled code not checked: no parser found (run npm install in dist-expo).');
    for (const e of errors) console.error(`    [error] ${e}`);
    for (const w of warnings) console.log(`    [warn]  ${w}`);
  }
  if (!ok) process.exit(1);
  return { ok, files: files.length, errors, warnings, syntax: checker ? checker.name : 'skipped' };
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
  const screenImports = routes.map((route, idx) => `import Screen${idx} from ${JSON.stringify(toSrcImport(route.component))};`).join('\n');
  const layoutImports = layoutRels.map((rel, idx) => `import Layout${idx} from ${JSON.stringify(toSrcImport(rel))};`).join('\n');
  const routeLines = routes.map((route, idx) => `  { path: ${JSON.stringify(route.path)}, name: ${JSON.stringify(routeNameOf(route))}, Screen: Screen${idx}, Layout: ${layoutRef(route.layout)} },`).join('\n');

  return `/* Auto-generated Expo entry by kreft build --target expo (per-page layouts). */
import React, { useEffect, useState } from 'react';
import { BackHandler, Pressable, StatusBar, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { $route, $router, __bottomBars, __hydrateStore, __scaffold, __storeReady, __topBars } from './_kreft/runtime.js';
import { EdgeFabHost, EdgeModalHost } from './_kreft/edge.js';
${screenImports}
${layoutImports}

${routerPrelude(routeLines)}

export default function App() {
  const ready = useStoreReady();
  const { active, route, params } = useRoute();
  const [scaffold, setScaffold] = useState({ top: __scaffold.top, bottom: __scaffold.bottom, side: __scaffold.side, theme: __scaffold.theme });
  useEffect(() => __scaffold.subscribe(setScaffold), []);
  useHardwareBack();
  if (!ready) return null;

  const ActiveScreen = route && route.Screen;
  const ActiveLayout = route && route.Layout;
  const t = scaffold.theme || {};
  const screen = !route ? <NotFound path={active} /> : <ActiveScreen key={active} {...params} />;

  return (
    <SafeAreaProvider>
      <SafeAreaView edges={['left', 'right']} style={[s.root, t.bg && { backgroundColor: t.bg }]}>
        <StatusBarStyle setting={t.statusBar} rootBg={t.bg || StyleSheet.flatten(s.root).backgroundColor} />
        <TopInset />
        {ActiveLayout ? (
          <ActiveLayout active={active} routes={ROUTES} top={scaffold.top} bottom={scaffold.bottom} side={scaffold.side}>
            {screen}
          </ActiveLayout>
        ) : screen}
        <BottomInset />
        <EdgeFabHost />
        <EdgeModalHost />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: ${JSON.stringify(themeBg)} },
${PRELUDE_STYLES}
});
`;
}

/**
 * Scaffolds a clean, standalone 100% Native Expo Kreft project from `templates/expo/`
 * with zero web DOM/CSS baggage (called by `kreft new my-app --expo` and `--mobile --expo --offline`).
 */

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

  // --no-nativewind is kept in .env, so every later build (kreft expo:dev) keeps Kreft's built-in Tailwind.
  const nativewind = opts.nativewind !== false;
  fs.writeFileSync(path.join(dir, '.env'), `PUBLIC_APP_NAME=${appName}\n${nativewind ? '' : 'EXPO_NATIVEWIND=false\n'}`);
  fs.writeFileSync(path.join(dir, 'CLAUDE.md'), '@AGENTS.md\n');

  buildExpoProject([dir, '--out', path.join(dir, 'dist-expo'), '--name', appName, nativewind ? '--nativewind' : '--no-nativewind']);
  console.log(`\n  Created Kreft Native (Expo) app in ${path.relative(process.cwd(), dir) || dir}`);
  if (authFiles.length) {
    console.log('  Offline auth: frontend/pages/auth/Login.kreft, Register.kreft (device-local accounts)');
  }
  console.log('  Next steps:');
  // `expo install --fix` moves expo-secure-store and the other Expo packages to the versions of this Expo SDK.
  console.log(`    cd ${shellPath(path.join(path.relative(process.cwd(), dir) || dir, 'dist-expo'))} && npm install && npx expo install --fix`);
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
  const outDir = path.join(path.relative(process.cwd(), dir), 'dist-expo');
  console.log('\n  Expo Native ready! Install its packages, then run with live reload:');
  // `expo install --fix` moves expo-secure-store and the other Expo packages to the versions of this Expo SDK.
  console.log(`    cd ${shellPath(outDir)} && npm install && npx expo install --fix`);
  console.log('    cd .. && kreft expo:dev\n');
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
  const expo = expoStartCommand(expoFlags);
  const child = startCmd(expo.cmd, expo.args, {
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

// The command that starts the Expo dev server. On Windows npx is npx.cmd, which win-spawn starts through a shell:
// Node.js 20.12+ refuses to start a .cmd file directly ("spawn EINVAL").
function expoStartCommand(expoFlags = []) {
  return { cmd: process.platform === 'win32' ? 'npx.cmd' : 'npx', args: ['expo', 'start', ...expoFlags] };
}

module.exports = {
  secureStorePlugin,
  expoStartCommand,
  compileKreftToExpo,
  resolveKreftImport,
  findSyntaxChecker,
  syntaxError,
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
