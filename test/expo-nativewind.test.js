'use strict';
// NativeWind in Expo apps: classes on React Native's own boxes go to className, the rest stays as before.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const esbuild = require('esbuild');
const { compileKreftToExpo } = require('../bin/expo/index.js');
const nativewind = require('../bin/expo/nativewind.js');

const CLI = path.join(__dirname, '..', 'bin', 'kreftjs.js');

function assertValidJsx(code, label) {
  const res = esbuild.transformSync(code, { loader: 'jsx', format: 'esm', sourcefile: label });
  assert.ok(res.code.length > 0, `${label} transforms cleanly with esbuild JSX loader`);
}

// The runtime's exports, with the few modules it requires at load time faked.
function loadRuntime() {
  const { runtimeSource } = require('../bin/expo/runtime-template.js');
  const cjs = esbuild.transformSync(runtimeSource({}), { format: 'cjs', loader: 'jsx' }).code;
  const mods = {
    react: { createContext: (v) => ({ defaultValue: v }) },
    'react-native': { Alert: {}, Linking: { openURL() {} }, Share: {}, I18nManager: { forceRTL() {}, allowRTL() {} } },
    '@react-native-async-storage/async-storage': { default: {} },
    './fonts.js': { loadFonts: async () => {} },
  };
  const m = { exports: {} };
  const requireMod = (n) => {
    if (!(n in mods)) throw new Error(`Cannot find module '${n}'`);
    return mods[n];
  };
  new Function('require', 'module', 'exports', cjs)(requireMod, m, m.exports);
  return m.exports;
}

// A Kreft app with one page, in a temporary folder that is removed after `fn`.
function withApp(page, fn) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-expo-nativewind-'));
  const appDir = path.join(base, 'app');
  try {
    fs.mkdirSync(path.join(appDir, 'frontend', 'pages'), { recursive: true });
    fs.writeFileSync(path.join(appDir, 'package.json'), '{"name":"app","private":true}\n');
    fs.writeFileSync(path.join(appDir, 'frontend', 'pages', 'Home.kreft'), page);
    fn(appDir);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
}

const build = (appDir, ...flags) => spawnSync(process.execPath, [CLI, 'expo:build', appDir, ...flags], { encoding: 'utf8' });

test('with NativeWind, Tailwind classes on React Native boxes become className', () => {
  const src = `
<view>
  <div class="flex-row p-4 dark:bg-slate-900">
    <p class="text-lg font-bold text-orange-600">Hi</p>
    <img src="https://example.test/a.png" class="w-12 h-12 rounded-full" />
  </div>
</view>
`;
  const { code } = compileKreftToExpo(src, 'pages/Home.kreft', { nativewind: true });
  assert.match(code, /<View className="flex-row p-4 dark:bg-slate-900">/, 'every class goes to NativeWind, dark: included');
  assert.match(code, /<Text className="text-lg font-bold text-orange-600">Hi<\/Text>/);
  assert.match(code, /<Image className="w-12 h-12 rounded-full"/);
  assert.doesNotMatch(code, /"flexDirection"/, 'no built-in Tailwind style is hoisted');
  assertValidJsx(code, 'Home.js');
});

test('with NativeWind, <style> and theme.css classes stay styles, and Edge components keep the built-in Tailwind', () => {
  const src = `
<view>
  <div class="card p-4 brand">Box</div>
  <edge-card class="shadow-none my-1" title="T"></edge-card>
</view>
<style>
.card { border-width: 1px; }
</style>
`;
  const { code } = compileKreftToExpo(src, 'pages/Home.kreft', { nativewind: true, themeKeys: ['brand'] });
  assert.match(code, /<View style=\{\[styles\["card"\], themeStyles\["brand"\]\]\} className="p-4">/);
  // An Edge component sets its own styles inline, which would beat a className: it keeps tailwind-rn.js.
  assert.match(code, /<EdgeCard style=\{styles\.__s\d+\}/);
  assert.match(code, /"elevation": 0/, 'shadow-none still clears the Android elevation');
  assert.doesNotMatch(code, /<EdgeCard[^>]*className/);
  assertValidJsx(code, 'Home.js');
});

test('with NativeWind, a heading keeps its default size unless a class sets one', () => {
  const plain = compileKreftToExpo('<view><h1>Title</h1></view>\n', 'pages/A.kreft', { nativewind: true }).code;
  assert.match(plain, /"fontSize": 32,\s*"fontWeight": "700"/);

  // The default is an inline style and would beat text-sm: only its weight is left.
  const sized = compileKreftToExpo('<view><h1 class="text-sm">Title</h1></view>\n', 'pages/B.kreft', { nativewind: true }).code;
  assert.doesNotMatch(sized, /"fontSize": 32/);
  assert.match(sized, /<Text style=\{styles\.__s0\} className="text-sm">/);
  assert.match(sized, /"fontWeight": "700"/);

  // The classes a dynamic class may give count too.
  const dynamic = compileKreftToExpo("state big = true\n<view><h1 :class=\"big ? 'text-4xl font-black' : 'text-sm'\">T</h1></view>\n", 'pages/C.kreft', { nativewind: true }).code;
  assert.doesNotMatch(dynamic, /"fontSize": 32/);
  assert.doesNotMatch(dynamic, /"fontWeight": "700"/);
});

test('with NativeWind, a dynamic class is split at run time between styles and className', () => {
  const src = `
state active = true
<view>
  <button class="px-4" :class="active ? 'bg-orange-600 on' : 'bg-white'">Go</button>
</view>
<style>
.on { border-width: 2px; }
</style>
`;
  const { code } = compileKreftToExpo(src, 'pages/Home.kreft', { nativewind: true });
  assert.match(code, /__resolveClass\(styles, \$\.active \? 'bg-orange-600 on' : 'bg-white', themeStyles, false\)/);
  assert.match(code, /className=\{__twClasses\(styles, themeStyles, "px-4", \$\.active \? 'bg-orange-600 on' : 'bg-white'\)\}/);
  assert.match(code, /import \{[^}]*__twClasses[^}]*\} from/);
  assertValidJsx(code, 'Home.js');

  const rt = loadRuntime();
  const styles = { on: { borderWidth: 2 } };
  assert.equal(rt.__twClasses(styles, null, 'px-4', 'bg-orange-600 on'), 'px-4 bg-orange-600', 'a <style> class is not a className');
  assert.equal(rt.__twClasses(styles, null, { 'p-2': true, 'm-2': false }, ['gap-1']), 'p-2 gap-1');
  assert.equal(rt.__twClasses(styles, null, 'on', ''), undefined);
  assert.deepEqual(rt.__resolveClass(styles, 'p-4 on', null, false), [{ borderWidth: 2 }], 'no built-in Tailwind with NativeWind');
  assert.equal(rt.__resolveClass(styles, 'p-4 on', null).length, 2, 'the built-in Tailwind is still the default');
});

test('without NativeWind, the compiler output is the built-in Tailwind as before', () => {
  const { code } = compileKreftToExpo('<view><div class="p-4">x</div></view>\n', 'pages/Home.kreft');
  assert.doesNotMatch(code, /className/);
  assert.match(code, /"paddingTop": 16/);
});

test('NativeWind is on unless --no-nativewind or EXPO_NATIVEWIND=false says otherwise', () => {
  assert.equal(nativewind.nativewindEnabled([], undefined), true);
  assert.equal(nativewind.nativewindEnabled([], ''), true);
  assert.equal(nativewind.nativewindEnabled([], 'false'), false);
  assert.equal(nativewind.nativewindEnabled([], 'Off'), false);
  assert.equal(nativewind.nativewindEnabled([], 'true'), true);
  assert.equal(nativewind.nativewindEnabled(['--no-nativewind'], 'true'), false, 'the flag wins over .env');
  assert.equal(nativewind.nativewindEnabled(['--nativewind'], 'false'), true);
  assert.throws(() => nativewind.nativewindEnabled([], 'maybe'), /EXPO_NATIVEWIND=maybe in \.env: use true .* or false/);
});

test('kreft expo:build writes NativeWind\'s files and packages, and --no-nativewind removes them', () => {
  withApp('<view><div class="p-4"><p class="text-lg">Hi</p></div></view>\n', (appDir) => {
    const out = path.join(appDir, 'dist-expo');
    const res = build(appDir);
    assert.equal(res.status, 0, res.stdout + res.stderr);

    const appJs = fs.readFileSync(path.join(out, 'App.js'), 'utf8');
    assert.equal(appJs.split('\n')[1], "import './global.css';", 'global.css is imported by the top component');
    const css = fs.readFileSync(path.join(out, 'global.css'), 'utf8');
    assert.match(css, /@import "nativewind\/theme";/);
    assert.match(css, /@source "\.\/src";/, 'dist-expo/ is often git-ignored, so the compiled screens are named');
    assert.match(fs.readFileSync(path.join(out, 'metro.config.js'), 'utf8'), /module\.exports = withNativewind\(config\);/);
    assert.match(fs.readFileSync(path.join(out, 'postcss.config.mjs'), 'utf8'), /'@tailwindcss\/postcss': \{\}/);
    const pkg = JSON.parse(fs.readFileSync(path.join(out, 'package.json'), 'utf8'));
    assert.equal(pkg.dependencies.nativewind, nativewind.NATIVEWIND_PACKAGES.dependencies.nativewind);
    assert.equal(pkg.dependencies['react-native-css'], nativewind.NATIVEWIND_PACKAGES.dependencies['react-native-css']);
    assert.equal(pkg.devDependencies.tailwindcss, nativewind.NATIVEWIND_PACKAGES.devDependencies.tailwindcss);
    assert.equal(pkg.overrides.lightningcss, nativewind.NATIVEWIND_PACKAGES.overrides.lightningcss);
    assert.equal(pkg.overrides.minimatch, '>=11.0.8', 'the existing override stays');
    assert.match(fs.readFileSync(path.join(out, 'src', 'pages', 'Home.js'), 'utf8'), /<View className="p-4">/);

    // A file the developer wrote is theirs: it stays when NativeWind is turned off.
    fs.writeFileSync(path.join(out, 'postcss.config.mjs'), 'export default { plugins: {} };\n');
    const off = build(appDir, '--no-nativewind');
    assert.equal(off.status, 0, off.stdout + off.stderr);
    assert.equal(fs.existsSync(path.join(out, 'global.css')), false);
    assert.equal(fs.existsSync(path.join(out, 'metro.config.js')), false, 'Metro must not look for nativewind/metro');
    assert.equal(fs.existsSync(path.join(out, 'postcss.config.mjs')), true);
    assert.doesNotMatch(fs.readFileSync(path.join(out, 'App.js'), 'utf8'), /global\.css/);
    const offPkg = JSON.parse(fs.readFileSync(path.join(out, 'package.json'), 'utf8'));
    assert.equal(offPkg.dependencies.nativewind, undefined);
    assert.equal(offPkg.overrides.lightningcss, undefined);
    assert.doesNotMatch(fs.readFileSync(path.join(out, 'src', 'pages', 'Home.js'), 'utf8'), /className/);
  });
});

test('EXPO_NATIVEWIND=false in .env keeps every build on the built-in Tailwind', () => {
  withApp('<view><div class="p-4">x</div></view>\n', (appDir) => {
    fs.writeFileSync(path.join(appDir, '.env'), 'EXPO_NATIVEWIND=false\n');
    const res = build(appDir);
    assert.equal(res.status, 0, res.stdout + res.stderr);
    assert.equal(fs.existsSync(path.join(appDir, 'dist-expo', 'global.css')), false);
  });
});

test('kreft new --expo --no-nativewind writes EXPO_NATIVEWIND=false to .env', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-expo-new-nw-'));
  try {
    const res = spawnSync(process.execPath, [CLI, 'new', 'plain-app', '--expo', '--no-nativewind'], { cwd: base, encoding: 'utf8' });
    assert.equal(res.status, 0, res.stdout + res.stderr);
    const appDir = path.join(base, 'plain-app');
    assert.match(fs.readFileSync(path.join(appDir, '.env'), 'utf8'), /^EXPO_NATIVEWIND=false$/m);
    assert.equal(fs.existsSync(path.join(appDir, 'dist-expo', 'metro.config.js')), false);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});
