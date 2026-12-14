'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const esbuild = require('esbuild');
const { compileKreftToExpo } = require('../bin/expo/index.js');
const { rewriteScopeIdentifiers } = require('../bin/expo/compile-script.js');
const { EDGE_COMPONENT_MAP } = require('../bin/expo/compile-view.js');
const { edgeNativeSource } = require('../bin/expo/edge-native-template.js');

const ROOT = path.join(__dirname, '..');
const CLI = path.join(ROOT, 'bin', 'kreftjs.js');

function assertValidJsx(code, label) {
  const res = esbuild.transformSync(code, { loader: 'jsx', format: 'esm', sourcefile: label });
  assert.ok(res.code.length > 0, `${label} transforms cleanly with esbuild JSX loader`);
}

test('the Expo script compiler rewrites state references without using with($scope)', () => {
  const src = `
prop step = 1
state count = 0
derive doubled = count * 2
action add() {
  const payload = { count: 99 };
  count = count + step;
  return payload.count;
}

<view>
  <button @click={add}>{count} x 2 = {doubled}</button>
</view>
`;
  const result = compileKreftToExpo(src, 'Counter.kreft');
  assert.doesNotMatch(result.code, /\bwith\s*\(/, 'Hermes forbids with()');
  assert.match(result.code, /\$\.count = \$\.count \+ \$\.step;/);
  assert.match(result.code, /const payload = \{ count: 99 \};/, 'object keys are not rewritten');
  assert.match(result.code, /return payload\.count;/, 'property accesses are not rewritten');
  assert.match(result.code, /<Pressable onPress=\{\$\.\$wrap\(\$\.add\)\}>/, 'a handler draws again after it runs');
  assert.match(result.code, /<Text>\{__text\(\$\.count\)\} x 2 = \{__text\(\$\.doubled\)\}<\/Text>/);
  assert.match(result.code, /\}, props, "Counter"\);/, 'useKreft gets the component name for saved keys');
  assertValidJsx(result.code, 'Counter.js');
});

test('the Expo view compiler supports k-if, k-each, k-model, pipes, and native Edge components', () => {
  const src = `
state draft = ''
state price = 100
state items = [{ id: 1, title: 'Build Kreft Cloud' }]

action addItem() {
  if (!draft.trim()) return;
  items = [...items, { id: Date.now(), title: draft }];
  draft = '';
}

<view>
  <edge-header title="Tasks" />
  <edge-card title="New Task">
    <edge-input placeholder="Task name" k-model="draft" />
    <edge-button @click={addItem}>Add</edge-button>
  </edge-card>
  <p k-if="items.length === 0">Empty list</p>
  <div k-else>
    <edge-card k-each="item in items" k-key="item.id">
      <p>{item.title}</p>
      <edge-badge>{price | currency:'USD'}</edge-badge>
    </edge-card>
  </div>
</view>

<style>
.card-box {
  padding: 12px 16px;
  border: 1px solid #e2e8f0;
  border-radius: 1rem;
  background-color: #ffffff;
}
</style>
`;
  const result = compileKreftToExpo(src, 'Todos.kreft');
  assert.equal(result.warnings.length, 0, 'clean mobile component produces no warnings');
  // Text comes from edge.js too, so it draws in the app's font (bin/expo/fonts.js)
  assert.deepEqual(result.edgeImports, ['EdgeBadge', 'EdgeButton', 'EdgeCard', 'EdgeHeader', 'EdgeInput', 'Text']);
  assert.match(result.code, /\[\.\.\.\$\.items,/);
  assert.match(result.code, /value=\{String\(\$\.draft \?\? ''\)\}/);
  assert.match(result.code, /onChangeText=\{\(__val\) => \{ \$\.draft = __val; \$\.\$touch\(\); \}\}/);
  assert.match(result.code, /\(\$\.items \|\| \[\]\)\.map\(\(item, __idx\) =>/);
  assert.match(result.code, /key=\{item\.id\}/, 'loop variable is not prefixed with $.');
  assert.match(result.code, /__pipes\["currency"\]\(\$\.price, 'USD'\)/);
  // padding: 12px 16px is written side by side, as CSS sets all four (a side beats a shorthand in React Native)
  assert.match(result.code, /"paddingTop": 12,\s*"paddingRight": 16,\s*"paddingBottom": 12,\s*"paddingLeft": 16/);
  assert.match(result.code, /"borderRadius": 16/);
  assertValidJsx(result.code, 'Todos.js');
});

test('the Expo style compiler parses leading-dot units and drops non-numeric strings on numeric RN props', () => {
  const src = `
<view><p class="hero">Hi</p></view>
<style>
.hero {
  letter-spacing: -.03em;
  font-size: clamp(1rem, 2vw, 2rem);
  line-height: 1.5;
}
</style>
`;
  const result = compileKreftToExpo(src, 'NumericProps.kreft');
  assert.doesNotMatch(result.code, /"-.03em"/);
  assert.doesNotMatch(result.code, /clamp\(/);
  assert.match(result.code, /"lineHeight": 23/);
  assertValidJsx(result.code, 'NumericProps.js');
});

test('the Expo compiler warns on web-only DOM APIs and unsupported CSS features', () => {
  const src = `
state x = 1
action bad() {
  document.querySelector('#app');
  window.localStorage.setItem('a', '1');
}

<view>
  <div class="grid">Hello</div>
</view>

<style>
.grid {
  display: grid;
  position: fixed;
  width: calc(100% - 20px);
}
.grid:hover { color: red; }
</style>
`;
  const result = compileKreftToExpo(src, 'WebOnly.kreft');
  const joined = result.warnings.join('\n');
  assert.match(joined, /document\.\*/);
  assert.match(joined, /window\.localStorage/);
  assert.match(joined, /display: grid/);
  assert.match(joined, /position: fixed/);
  assert.match(joined, /calc\(100% - 20px\)/);
  assert.match(joined, /:hover/);
  assertValidJsx(result.code, 'WebOnly.js');
});

test('rewriteScopeIdentifiers handles template literals without rewriting plain strings or comments', () => {
  const scope = new Set(['name', 'count', 'size']);
  const out = rewriteScopeIdentifiers('const s = `Hi ${name} (${count})`; const lit = "name"; // count', scope);
  assert.equal(out, 'const s = `Hi ${$.name} (${$.count})`; const lit = "name"; // count');
  assert.equal(rewriteScopeIdentifiers('cart.push({ id: 1, size, count })', scope), 'cart.push({ id: 1, size: $.size, count: $.count })');
});

test('the Expo view compiler expands {if}/{for} blocks and turns k-animate into EdgeAnimate', () => {
  const src = `
state show = true
state rows = ['a', 'b']
<view>
  <div k-animate.after="fade">
    {if show}
      <p>Visible</p>
    {/if}
    {for row, idx in rows}
      <p>{idx}: {row}</p>
    {/for}
  </div>
</view>
`;
  const result = compileKreftToExpo(src, 'Blocks.kreft');
  assert.doesNotMatch(result.code, /k-animate/);
  assert.match(result.code, /<EdgeAnimate preset="fade">/);
  assert.ok(result.edgeImports.includes('EdgeAnimate'));
  assertValidJsx(result.code, 'Blocks.js');
});

test('k-animate wraps the element in EdgeAnimate, keeps list keys on the wrapper, and accepts a dynamic preset', () => {
  const src = `
state open = true
state kind = 'slide-up'
<view>
  <div k-if="open" k-animate="fade">A</div>
  <edge-card k-animate.after="slide-left">B</edge-card>
  <p k-each="i in [1, 2]" k-animate={kind} k-key="i">row</p>
</view>
`;
  const result = compileKreftToExpo(src, 'Animated.kreft');
  assert.match(result.code, /<EdgeAnimate preset="fade">/);
  assert.match(result.code, /<EdgeAnimate preset="slide-left">/, 'modifiers like .after are accepted');
  assert.match(result.code, /<EdgeAnimate preset=\{\$\.kind\} key=\{i\}>/, 'the React key moves to the wrapper');
  assert.ok(result.edgeImports.includes('EdgeAnimate'));
  assert.doesNotMatch(result.code, /k-animate/);
  assertValidJsx(result.code, 'Animated.js');

  const plain = compileKreftToExpo('<view>\n  <div>plain</div>\n</view>', 'Plain.kreft');
  assert.doesNotMatch(plain.code, /EdgeAnimate/);
  assert.ok(!plain.edgeImports.includes('EdgeAnimate'));
});

test('EdgeAnimate plays the Kreft presets with the native driver', () => {
  const vm = require('node:vm');
  const cjs = esbuild.transformSync(edgeNativeSource({ used: new Set(['EdgeAnimate']) }), {
    loader: 'jsx',
    format: 'cjs',
    sourcefile: '_kreft/edge.js',
  }).code;

  const timing = [];
  const spring = [];
  const ranges = [];
  let reduceChecked = false;
  class AnimatedValue {
    constructor(v) { this.v = v; }
    setValue(v) { this.v = v; }
    stopAnimation() {}
    interpolate(cfg) { ranges.push([...cfg.outputRange]); return 0; }
  }
  const h = (type, props, ...children) => ({ type, props: props || {}, children });
  const react = {
    createElement: h,
    Fragment: 'Fragment',
    isValidElement: (el) => Boolean(el && typeof el === 'object' && el.type),
    useState: (init) => [typeof init === 'function' ? init() : init, () => {}],
    useEffect: (fn) => { fn(); },
    useRef: (init) => ({ current: init }),
    Children: { toArray: (c) => (Array.isArray(c) ? c : c ? [c] : []) },
    forwardRef: (render) => render,
  };
  const rn = {
    AccessibilityInfo: {
      isReduceMotionEnabled: () => { reduceChecked = true; return Promise.resolve(false); },
    },
    Animated: {
      Value: AnimatedValue,
      View: 'Animated.View',
      timing: (value, cfg) => { timing.push(cfg); return { start: () => {}, stop: () => {} }; },
      spring: (value, cfg) => { spring.push(cfg); return { start: () => {}, stop: () => {} }; },
    },
    Easing: { out: (fn) => fn, cubic: () => {} },
    StyleSheet: { create: (obj) => obj },
    ActivityIndicator: 'ActivityIndicator',
    FlatList: 'FlatList',
    Image: 'Image',
    Linking: { openURL: () => {} },
    Modal: 'Modal',
    Pressable: 'Pressable',
    RefreshControl: 'RefreshControl',
    ScrollView: 'ScrollView',
    Switch: 'Switch',
    Text: 'Text',
    TextInput: 'TextInput',
    View: 'View',
  };
  const stubs = {
    react: { __esModule: true, default: react, ...react },
    'react-native': rn,
    '@expo/vector-icons/Ionicons': 'Ionicons',
    './assets.js': { LOCAL_ASSETS: {} },
    './fonts.js': { fontFor: () => null },
    './runtime.js': {
      __modals: { current: {}, subscribe: () => () => {} },
      __resolveClass: () => null,
      __scaffold: { theme: {} },
    },
    './theme-styles.js': { themeStyles: {} },
  };
  const exportsObj = {};
  const moduleObj = { exports: exportsObj };
  const context = vm.createContext({
    module: moduleObj,
    exports: exportsObj,
    require: (id) => stubs[id] || {},
    console,
    Promise,
    Object,
    Array,
    String,
    Number,
    Boolean,
    Math,
    JSON,
    RegExp,
    setTimeout,
    clearTimeout,
  });
  vm.runInContext(cjs, context, { filename: '_kreft/edge.js' });

  const EdgeAnimate = moduleObj.exports.EdgeAnimate;
  assert.equal(typeof EdgeAnimate, 'function', 'EdgeAnimate is exported');

  const el = EdgeAnimate({ preset: 'slide-up', children: 'x' });
  assert.equal(el.type, 'Animated.View');
  assert.equal(timing.length, 1);
  assert.equal(timing[0].useNativeDriver, true, 'opacity/transform run on the native driver');
  assert.equal(timing[0].duration, 250);
  assert.deepEqual(ranges[ranges.length - 1], [18, 0], 'slide-up moves up from 18px');
  assert.ok(reduceChecked, 'asks the platform about reduced motion');

  ranges.length = 0;
  EdgeAnimate({ preset: 'pulse', children: 'x' });
  assert.deepEqual(ranges[ranges.length - 1], [1, 1.06, 1]);

  spring.length = 0;
  EdgeAnimate({ preset: 'pop', children: 'x' });
  assert.equal(spring.length, 1);
  assert.equal(spring[0].useNativeDriver, true);

  timing.length = 0;
  EdgeAnimate({ preset: 'not-a-preset', children: 'x' });
  assert.equal(timing.length, 1, 'an unknown preset falls back to fade');
});

test('kreft build --target expo generates a complete, valid React Native Expo project', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-expo-'));
  try {
    fs.mkdirSync(path.join(dir, 'pages'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'routes'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'routes', 'web.kreft'), [
      "Route.view('/', 'pages/Home.kreft')",
      "Route.view('/profile', 'pages/Profile.kreft')",
    ].join('\n'));
    fs.writeFileSync(path.join(dir, 'pages', 'Home.kreft'), `
state count = 0
action inc() { count++ }
<view>
  <edge-header title="Home" />
  <edge-card title="Counter">
    <p>Count: {count}</p>
    <edge-button @click={inc}>Increment</edge-button>
  </edge-card>
</view>
`);
    fs.writeFileSync(path.join(dir, 'pages', 'Profile.kreft'), `
state user = 'Mohamoud'
<view>
  <edge-header title="Profile" />
  <edge-avatar name="Mohamoud" />
  <p>{user}</p>
</view>
`);

    const outDir = path.join(dir, 'dist-expo');
    const buildRes = spawnSync(
      process.execPath,
      [CLI, 'build', dir, '--target', 'expo', '--out', outDir, '--name', 'KreftDemo'],
      { encoding: 'utf8' }
    );
    assert.equal(buildRes.status, 0, buildRes.stdout + buildRes.stderr);

    for (const rel of ['package.json', 'app.json', 'App.js', '_kreft/runtime.js', '_kreft/edge.js', 'src/pages/Home.js', 'src/pages/Profile.js']) {
      const full = path.join(outDir, rel);
      assert.ok(fs.existsSync(full), `generated ${rel}`);
      if (rel.endsWith('.js')) assertValidJsx(fs.readFileSync(full, 'utf8'), rel);
    }

    const pkg = JSON.parse(fs.readFileSync(path.join(outDir, 'package.json'), 'utf8'));
    assert.equal(pkg.name, 'kreftdemo');
    assert.ok(pkg.dependencies.expo);
    assert.ok(pkg.dependencies['expo-asset']);
    assert.ok(pkg.dependencies['react-native']);

    const checkRes = spawnSync(process.execPath, [CLI, 'expo:check', dir], { encoding: 'utf8' });
    assert.equal(checkRes.status, 0, checkRes.stdout + checkRes.stderr);
    assert.match(checkRes.stdout, /2 file\(s\), 0 error\(s\), 0 warning\(s\)/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('all 44 official Edge components have Native React Native implementations and tag mappings', () => {
  const edgeDir = path.join(ROOT, 'templates', 'mobile', 'edge');
  const official = fs.readdirSync(edgeDir)
    .filter((f) => /^Edge\w+\.kreft$/.test(f))
    .map((f) => f.replace(/\.kreft$/, ''))
    .sort();
  assert.equal(official.length, 44, 'templates/mobile/edge contains 44 official Edge components');

  const nativeSrc = edgeNativeSource();
  assertValidJsx(nativeSrc, '_kreft/edge.js');

  const mappedValues = new Set(Object.values(EDGE_COMPONENT_MAP));
  for (const comp of official) {
    assert.ok(mappedValues.has(comp), `${comp} is mapped in EDGE_COMPONENT_MAP`);
    assert.match(nativeSrc, new RegExp(`export (?:function|const) ${comp}\\b`), `${comp} is exported by _kreft/edge.js`);
  }
});

test('the Expo compiler resolves Tailwind utility classes natively with zero dependencies', () => {
  const src = `
state active = true
<view>
  <div class="flex-row items-center justify-between p-4 bg-[#FFF6EB] rounded-2xl border border-slate-200 gap-3">
    <p class="text-lg font-bold text-orange-600">Shaafi</p>
    <button class={active ? 'bg-orange-600 px-4 py-2 rounded-full' : 'bg-white px-4 py-2 rounded-full'}>Go</button>
  </div>
</view>
`;
  const result = compileKreftToExpo(src, 'TailwindScreen.kreft');
  assert.match(result.code, /React\.memo\(/, 'compiled screen is automatically memoized');
  assert.match(result.code, /style=\{styles\.__s0\}/, 'static Tailwind styles are hoisted into StyleSheet.create');
  assert.match(result.code, /"flexDirection": "row"/);
  assert.match(result.code, /"paddingTop": 16,\s*"paddingRight": 16,\s*"paddingBottom": 16,\s*"paddingLeft": 16/, 'p-4 on each side');
  assert.match(result.code, /"backgroundColor": "#FFF6EB"/);
  assert.match(result.code, /"borderRadius": 16/);
  assert.match(result.code, /"color": "#EA580C"/);
  assert.match(result.code, /__resolveClass\(styles,/);
  assertValidJsx(result.code, 'TailwindScreen.js');
});

test('kreft new --expo scaffolds a clean 100% Native project with zero errors and zero warnings', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-new-expo-'));
  const appDir = path.join(base, 'native-starter');
  try {
    const createRes = spawnSync(process.execPath, [CLI, 'new', appDir, '--expo'], { encoding: 'utf8' });
    assert.equal(createRes.status, 0, createRes.stdout + createRes.stderr);

    // Must not ship web-only files like ui.css or ErrorMonitor.kreft.
    assert.equal(fs.existsSync(path.join(appDir, 'frontend', 'ui.css')), false);
    assert.equal(fs.existsSync(path.join(appDir, 'frontend', 'pages', 'ErrorMonitor.kreft')), false);
    assert.ok(fs.existsSync(path.join(appDir, 'AGENTS.md')));

    // Strict JSON check must report ok: true with 0 errors and 0 warnings.
    const checkRes = spawnSync(process.execPath, [CLI, 'expo:check', appDir, '--strict', '--json'], { encoding: 'utf8' });
    assert.equal(checkRes.status, 0, checkRes.stdout + checkRes.stderr);
    const report = JSON.parse(checkRes.stdout.trim());
    assert.equal(report.ok, true);
    assert.equal(report.files, 3);
    assert.equal(report.errors.length, 0);
    assert.equal(report.warnings.length, 0);

    // Every generated file in dist-expo/ must be valid JSX.
    for (const rel of [
      'App.js', '_kreft/runtime.js', '_kreft/edge.js', '_kreft/theme-styles.js', '_kreft/assets.js',
      'src/pages/Home.js', 'src/pages/Explore.js', 'src/pages/Profile.js',
    ]) {
      const full = path.join(appDir, 'dist-expo', rel);
      assert.ok(fs.existsSync(full), `generated ${rel}`);
      assertValidJsx(fs.readFileSync(full, 'utf8'), rel);
    }

    // Verify fixed-slot runtime (no Proxy) and Edge tree-shaking removed unused components.
    const runtimeJs = fs.readFileSync(path.join(appDir, 'dist-expo', '_kreft', 'runtime.js'), 'utf8');
    assert.doesNotMatch(runtimeJs, /\bnew Proxy\b/, 'runtime uses fixed-slot array instead of Proxy');
    assert.match(runtimeJs, /async open\(/, 'nativeDb exposes open() for Kreftjs.native.db.open()');
    assert.match(runtimeJs, /async migrations\(/, 'nativeDb exposes migrations()');
    assert.match(runtimeJs, /async reset\(/, 'nativeDb exposes reset()');
    const edgeJs = fs.readFileSync(path.join(appDir, 'dist-expo', '_kreft', 'edge.js'), 'utf8');
    assert.match(edgeJs, /tree-shook \d+ unused/, 'Edge kit reports tree-shaken components');
    assert.doesNotMatch(edgeJs, /export function EdgeMap\b/, 'unused EdgeMap is stripped');
    assert.doesNotMatch(edgeJs, /export function EdgeWebView\b/, 'unused EdgeWebView is stripped');
    assert.match(edgeJs, /export function EdgeCard\b/, 'used EdgeCard is kept');
    const expoPkg = JSON.parse(fs.readFileSync(path.join(appDir, 'dist-expo', 'package.json'), 'utf8'));
    assert.equal(expoPkg.overrides && expoPkg.overrides.minimatch, '>=11.0.8', 'pins minimatch to patched version');
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('expo:dev --android lists all running devices and AVDs via promptAvdChoice', async () => {
  const { promptAvdChoice } = require('../bin/expo/index.js');
  const picked1 = await promptAvdChoice(['emulator-5554'], ['Pixel_10_Pro', 'Pixel_8']);
  assert.deepEqual(picked1, { kind: 'running', id: 'emulator-5554', label: 'emulator-5554 (already running)' });
  const pickedObj = await promptAvdChoice(
    [{ serial: 'emulator-5554', state: 'device', avd: 'Pixel_10_Pro' }],
    ['Pixel_10_Pro', 'Pixel_8']
  );
  assert.deepEqual(pickedObj, {
    kind: 'running',
    id: 'emulator-5554',
    avd: 'Pixel_10_Pro',
    label: 'Pixel_10_Pro (emulator-5554) (already running)',
  });
  const picked2 = await promptAvdChoice([], ['Pixel_10_Pro', 'Pixel_8']);
  assert.deepEqual(picked2, { kind: 'avd', id: 'Pixel_10_Pro', label: 'Pixel_10_Pro' });
  const pickedNone = await promptAvdChoice([], []);
  assert.equal(pickedNone, null);
});

test('parseAdbDevices parses ready and offline devices while skipping daemon messages', () => {
  const { parseAdbDevices } = require('../bin/expo/index.js');
  const output = [
    '* daemon not running; starting now at tcp:5037',
    '* daemon started successfully',
    'List of devices attached',
    'emulator-5554\tdevice',
    'emulator-5556\toffline',
    'R5CT12345\tunauthorized',
    '',
  ].join('\n');
  assert.deepEqual(parseAdbDevices(output), [
    { serial: 'emulator-5554', state: 'device' },
    { serial: 'emulator-5556', state: 'offline' },
  ]);
});

test('ensureExpoAndroidAvd checks active devices first and skips AVD list when one is already running', async () => {
  const { ensureExpoAndroidAvd } = require('../bin/expo/index.js');
  let listedAvds = false;
  let prompted = false;
  let booted = false;

  const serial = await ensureExpoAndroidAvd(['--android'], {
    listActive: () => [{ serial: 'emulator-5554', state: 'device', avd: 'Pixel_10_Pro' }],
    listAvds: () => { listedAvds = true; return ['Pixel_10_Pro', 'Pixel_9_Pro']; },
    isBooted: () => true,
    promptChoice: async () => { prompted = true; return null; },
    bootAvd: async () => { booted = true; return null; },
  });

  assert.equal(serial, 'emulator-5554');
  assert.equal(listedAvds, false, 'should not list AVDs when an active device is already running');
  assert.equal(prompted, false, 'should not prompt when a single active device is running');
  assert.equal(booted, false, 'should not boot a new emulator when one is already running');
});

test('ensureExpoAndroidAvd waits for an active offline emulator instead of launching a second one', async () => {
  const { ensureExpoAndroidAvd } = require('../bin/expo/index.js');
  let waitedFor = null;
  let booted = false;

  const serial = await ensureExpoAndroidAvd(['--android'], {
    listActive: () => [{ serial: 'emulator-5554', state: 'offline', avd: null }],
    listAvds: () => ['Pixel_10_Pro'],
    isBooted: () => false,
    waitBoot: async (label, opts) => {
      waitedFor = { label, targetSerial: opts.targetSerial };
      return opts.targetSerial;
    },
    bootAvd: async () => { booted = true; return null; },
  });

  assert.equal(serial, 'emulator-5554');
  assert.deepEqual(waitedFor, { label: 'emulator-5554', targetSerial: 'emulator-5554' });
  assert.equal(booted, false);
});

test('ensureExpoAndroidAvd matches --avd against an already active emulator by AVD name', async () => {
  const { ensureExpoAndroidAvd } = require('../bin/expo/index.js');
  let booted = false;

  const serial = await ensureExpoAndroidAvd(['--android', '--avd', 'Pixel_10_Pro'], {
    listActive: () => [{ serial: 'emulator-5554', state: 'device', avd: 'Pixel_10_Pro' }],
    listAvds: () => ['Pixel_10_Pro', 'Pixel_9_Pro'],
    isBooted: () => true,
    bootAvd: async () => { booted = true; return null; },
  });

  assert.equal(serial, 'emulator-5554');
  assert.equal(booted, false);
});

test('ensureExpoAndroidAvd prompts from AVD list only when no Android device is active', async () => {
  const { ensureExpoAndroidAvd } = require('../bin/expo/index.js');
  let promptArgs = null;
  let bootedAvd = null;

  const serial = await ensureExpoAndroidAvd(['--android'], {
    listActive: () => [],
    listAvds: () => ['Pixel_10_Pro', 'Pixel_9_Pro'],
    promptChoice: async (running, avds) => {
      promptArgs = { running, avds };
      return { kind: 'avd', id: 'Pixel_9_Pro', label: 'Pixel_9_Pro' };
    },
    bootAvd: async (avd) => {
      bootedAvd = avd;
      return 'emulator-5554';
    },
  });

  assert.equal(serial, 'emulator-5554');
  assert.deepEqual(promptArgs, { running: [], avds: ['Pixel_10_Pro', 'Pixel_9_Pro'] });
  assert.equal(bootedAvd, 'Pixel_9_Pro');
});

test('kreft new --mobile --expo --offline without --empty scaffolds the full native Expo template', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-mobile-expo-offline-'));
  const appDir = path.join(base, 'iibso-app');
  try {
    const createRes = spawnSync(process.execPath, [CLI, 'new', appDir, '--mobile', '--expo', '--offline'], { encoding: 'utf8' });
    assert.equal(createRes.status, 0, createRes.stdout + createRes.stderr);

    assert.equal(fs.existsSync(path.join(appDir, 'backend')), false, 'no backend/ folder in offline Expo app');
    assert.equal(fs.existsSync(path.join(appDir, 'server.js')), false, 'no server.js in offline Expo app');
    assert.ok(fs.existsSync(path.join(appDir, 'frontend', 'pages', 'Home.kreft')), 'Home.kreft installed');
    assert.ok(fs.existsSync(path.join(appDir, 'frontend', 'pages', 'Explore.kreft')), 'Explore.kreft template page installed');
    assert.ok(fs.existsSync(path.join(appDir, 'frontend', 'pages', 'Profile.kreft')), 'Profile.kreft template page installed');

    const pkg = JSON.parse(fs.readFileSync(path.join(appDir, 'package.json'), 'utf8'));
    assert.equal(pkg.scripts['expo:dev'], 'kreft expo:dev');

    const checkRes = spawnSync(process.execPath, [CLI, 'expo:check', appDir, '--strict', '--json'], { encoding: 'utf8' });
    assert.equal(checkRes.status, 0, checkRes.stdout + checkRes.stderr);
    const report = JSON.parse(checkRes.stdout.trim());
    assert.equal(report.ok, true);
    assert.equal(report.files, 3);
    assert.equal(report.errors.length, 0);
    assert.equal(report.warnings.length, 0);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('kreft new --mobile --expo --offline --empty scaffolds a clean minimal native Expo starter', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-mobile-expo-empty-'));
  const appDir = path.join(base, 'blank-app');
  try {
    const createRes = spawnSync(process.execPath, [CLI, 'new', appDir, '--mobile', '--expo', '--offline', '--empty'], { encoding: 'utf8' });
    assert.equal(createRes.status, 0, createRes.stdout + createRes.stderr);

    assert.ok(fs.existsSync(path.join(appDir, 'frontend', 'pages', 'Home.kreft')));
    assert.equal(fs.existsSync(path.join(appDir, 'frontend', 'pages', 'Explore.kreft')), false);
    assert.equal(fs.existsSync(path.join(appDir, 'frontend', 'pages', 'Profile.kreft')), false);

    // The offline starter must describe what Expo really provides: no server, on-device `saved` state.
    // Kreftjs.native.db is an in-memory store in the Expo runtime, so "SQLite" here would be a false promise.
    const homeKreft = fs.readFileSync(path.join(appDir, 'frontend', 'pages', 'Home.kreft'), 'utf8');
    assert.doesNotMatch(homeKreft, /SQLite/i, 'offline Expo starter must not promise SQLite');
    assert.match(homeKreft, /on-device/i, 'offline Expo starter says data stays on the device');
    assert.doesNotMatch(homeKreft, /Kreftjs\.native\.db/, 'offline Expo starter does not open the in-memory db stub');

    const checkRes = spawnSync(process.execPath, [CLI, 'expo:check', appDir, '--strict', '--json'], { encoding: 'utf8' });
    assert.equal(checkRes.status, 0, checkRes.stdout + checkRes.stderr);
    const report = JSON.parse(checkRes.stdout.trim());
    assert.equal(report.ok, true);
    assert.equal(report.files, 1);
    assert.equal(report.errors.length, 0);
    assert.equal(report.warnings.length, 0);

    // Single-route Expo apps still generate the scaffold shell so edge.setup() renders top/bottom bars.
    const appJs = fs.readFileSync(path.join(appDir, 'dist-expo', 'App.js'), 'utf8');
    assertValidJsx(appJs, 'App.js');
    assert.match(appJs, /__scaffold\.subscribe/, 'single-route App.js subscribes to __scaffold');
    assert.match(appJs, /<EdgeHeader\b/, 'single-route App.js renders EdgeHeader');
    assert.match(appJs, /<EdgeTabBar\b/, 'single-route App.js renders EdgeTabBar');
    assert.match(appJs, /topBar\.bg/, 'App.js respects topBar.bg');
    assert.match(appJs, /bottomBar\.variant === 'floating'/, 'App.js supports bottom.variant = floating');
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('kreft expo:build warns when the app shell sits in routes/web.kreft, which Expo never compiles', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-expo-route-shell-'));
  const appDir = path.join(base, 'shell-in-routes');
  try {
    const createRes = spawnSync(process.execPath, [CLI, 'new', appDir, '--expo', '--empty'], { encoding: 'utf8' });
    assert.equal(createRes.status, 0, createRes.stdout + createRes.stderr);

    // routes/*.kreft is read for Route.* calls only; a <view>/<edge-tabs> there silently never renders.
    fs.writeFileSync(
      path.join(appDir, 'frontend', 'routes', 'web.kreft'),
      "use edge\n\n<view>\n  <edge-tabs tabs={[{ to: 'home', label: 'Home' }]}>\n    <slot />\n  </edge-tabs>\n</view>\n"
    );

    const buildRes = spawnSync(process.execPath, [CLI, 'expo:build', appDir], { encoding: 'utf8' });
    assert.equal(buildRes.status, 0, buildRes.stdout + buildRes.stderr);
    assert.match(buildRes.stdout, /routes\/web\.kreft uses <edge-tabs>/, 'the build names the ignored file and tag');
    assert.match(buildRes.stdout, /layouts\/expo\.kreft/, 'the warning says where the shell belongs');
    assert.ok(fs.existsSync(path.join(appDir, 'dist-expo', 'App.js')), 'a route-file mistake is a warning, not a failed build');

    const checkRes = spawnSync(process.execPath, [CLI, 'expo:check', appDir, '--json'], { encoding: 'utf8' });
    const report = JSON.parse(checkRes.stdout.trim());
    assert.ok(report.warnings.some((w) => /routes\/web\.kreft uses <edge-tabs>/.test(w)), 'expo:check reports it too');
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('an app whose only screens are nested pages is still recognised and built', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-expo-nested-pages-'));
  const appDir = path.join(base, 'nested-app');
  try {
    fs.mkdirSync(path.join(appDir, 'frontend', 'pages', 'auth'), { recursive: true });
    fs.writeFileSync(path.join(appDir, 'package.json'), '{"name":"nested-app","private":true}\n');
    fs.writeFileSync(path.join(appDir, 'frontend', 'pages', 'auth', 'Login.kreft'),
      '<view><div class="p-4"><edge-card title="Login"><p>Sign in</p></edge-card></div></view>\n');

    const res = spawnSync(process.execPath, [CLI, 'expo:build', appDir], { encoding: 'utf8' });
    assert.equal(res.status, 0, res.stdout + res.stderr);
    const appJs = fs.readFileSync(path.join(appDir, 'dist-expo', 'App.js'), 'utf8');
    assert.match(appJs, /Screen0 from "\.\/src\/pages\/auth\/Login\.js"/);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('kreft expo:build refuses a folder that is not a Kreft app instead of scanning all of it', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-expo-not-app-'));
  try {
    // The framework repo looks like this: a package.json, but no frontend/routes/pages of an app.
    fs.writeFileSync(path.join(base, 'package.json'), '{"name":"not-an-app"}\n');
    fs.mkdirSync(path.join(base, 'some-folder'));
    fs.writeFileSync(path.join(base, 'some-folder', 'photo.jpg'), 'not really a jpg');

    const res = spawnSync(process.execPath, [CLI, 'expo:build', base], { encoding: 'utf8' });
    assert.equal(res.status, 1, 'a non-app folder fails instead of building');
    assert.match(res.stderr, /no Kreft app found/);
    assert.match(res.stderr, /cd my-app/, 'the error says to run inside an app');
    assert.equal(fs.existsSync(path.join(base, 'dist-expo')), false, 'nothing is generated for a non-app folder');
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('kreft expo:build rebuilds when an app asset is read-only (mode 400)', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-expo-readonly-asset-'));
  const appDir = path.join(base, 'readonly-app');
  try {
    const createRes = spawnSync(process.execPath, [CLI, 'new', appDir, '--expo', '--empty'], { encoding: 'utf8' });
    assert.equal(createRes.status, 0, createRes.stdout + createRes.stderr);

    const assetDir = path.join(appDir, 'frontend', 'assets');
    fs.mkdirSync(assetDir, { recursive: true });
    const asset = path.join(assetDir, 'photo.png');
    fs.writeFileSync(asset, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    fs.chmodSync(asset, 0o400); // a read-only asset used to make its copied output read-only too

    const first = spawnSync(process.execPath, [CLI, 'expo:build', appDir], { encoding: 'utf8' });
    assert.equal(first.status, 0, first.stdout + first.stderr);
    const copied = path.join(appDir, 'dist-expo', 'src', 'assets', 'photo.png');
    assert.ok(fs.existsSync(copied), 'the asset is copied into dist-expo/src');
    assert.ok((fs.statSync(copied).mode & 0o200) !== 0, 'the copied asset stays writable');

    const second = spawnSync(process.execPath, [CLI, 'expo:build', appDir], { encoding: 'utf8' });
    assert.equal(second.status, 0, second.stdout + second.stderr);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('theme.css --edge-* tokens including var() chains seed Expo BASE_THEME for toast, sidebar, and bottom bar', () => {
  const { compileExternalCss } = require('../bin/expo/compile-style.js');
  const css = `
:root {
  --edge-danger: #E11D48;
  --edge-success: #10B981;
  --edge-toast: #ff0e0e;
  --edge-sidebar: var(--edge-danger);
  --edge-bottom: var(--edge-success);
}
`;
  const compiled = compileExternalCss(css, 'theme.css');
  const edgeSrc = edgeNativeSource({ cssVars: compiled.vars });
  assertValidJsx(edgeSrc, '_kreft/edge.js');
  assert.match(edgeSrc, /"toastBg": "#ff0e0e"/);
  assert.match(edgeSrc, /"sideBg": "#E11D48"/);
  assert.match(edgeSrc, /"bottomBg": "#10B981"/);
  assert.match(edgeSrc, /__resolveClass\(null, name, themeStyles\)/, 'edge.js resolves Tailwind + theme.css classes');
});

test('a page can declare its own layout, Livewire-style', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-expo-page-layout-'));
  const appDir = path.join(base, 'page-layout-app');
  try {
    const createRes = spawnSync(process.execPath, [CLI, 'new', appDir, '--expo', '--empty'], { encoding: 'utf8' });
    assert.equal(createRes.status, 0, createRes.stdout + createRes.stderr);
    const front = path.join(appDir, 'frontend');
    fs.mkdirSync(path.join(front, 'layouts'), { recursive: true });
    fs.writeFileSync(path.join(front, 'layouts', 'app.kreft'), '<view><edge-scroll-view class="flex-1"><slot /></edge-scroll-view></view>\n');
    fs.writeFileSync(path.join(front, 'layouts', 'auth.kreft'), '<view><div class="p-6"><slot /></div></view>\n');
    fs.writeFileSync(path.join(front, 'pages', 'Home.kreft'), "layout 'app'\n<view><p>Home</p></view>\n");
    fs.writeFileSync(path.join(front, 'pages', 'Login.kreft'), "layout 'auth'\n<view><p>Login</p></view>\n");
    fs.writeFileSync(path.join(front, 'routes', 'web.kreft'),
      "Route.view('/', 'pages/Home.kreft').name('home')\nRoute.view('/login', 'pages/Login.kreft').name('login')\n");

    const buildRes = spawnSync(process.execPath, [CLI, 'expo:build', appDir], { encoding: 'utf8' });
    assert.equal(buildRes.status, 0, buildRes.stdout + buildRes.stderr);
    const appJs = fs.readFileSync(path.join(appDir, 'dist-expo', 'App.js'), 'utf8');
    assertValidJsx(appJs, 'App.js (page layouts)');
    assert.match(appJs, /import Layout0 from "\.\/src\/layouts\/app\.js"/);
    assert.match(appJs, /import Layout1 from "\.\/src\/layouts\/auth\.js"/);
    assert.match(appJs, /path: "\/", name: "home", Screen: Screen0, Layout: Layout0/);
    assert.match(appJs, /path: "\/login", name: "login", Screen: Screen1, Layout: Layout1/);
    assert.doesNotMatch(appJs, /CustomLayout/, 'different layouts use the per-route entry');

    const checkRes = spawnSync(process.execPath, [CLI, 'expo:check', appDir, '--strict', '--json'], { encoding: 'utf8' });
    assert.equal(checkRes.status, 0, checkRes.stdout + checkRes.stderr);
    assert.equal(JSON.parse(checkRes.stdout.trim()).ok, true);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('pages with the same layout keep the single-layout keep-alive entry', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-expo-same-layout-'));
  const appDir = path.join(base, 'same-layout-app');
  try {
    const createRes = spawnSync(process.execPath, [CLI, 'new', appDir, '--expo', '--empty'], { encoding: 'utf8' });
    assert.equal(createRes.status, 0, createRes.stdout + createRes.stderr);
    const front = path.join(appDir, 'frontend');
    fs.mkdirSync(path.join(front, 'layouts'), { recursive: true });
    fs.writeFileSync(path.join(front, 'layouts', 'app.kreft'), '<view><edge-scroll-view class="flex-1"><slot /></edge-scroll-view></view>\n');
    fs.writeFileSync(path.join(front, 'pages', 'Home.kreft'), "layout 'app'\n<view><p>Home</p></view>\n");
    fs.writeFileSync(path.join(front, 'pages', 'Login.kreft'), "layout 'app'\n<view><p>Login</p></view>\n");
    fs.writeFileSync(path.join(front, 'routes', 'web.kreft'),
      "Route.view('/', 'pages/Home.kreft').name('home')\nRoute.view('/login', 'pages/Login.kreft').name('login')\n");

    const buildRes = spawnSync(process.execPath, [CLI, 'expo:build', appDir], { encoding: 'utf8' });
    assert.equal(buildRes.status, 0, buildRes.stdout + buildRes.stderr);
    const appJs = fs.readFileSync(path.join(appDir, 'dist-expo', 'App.js'), 'utf8');
    assert.match(appJs, /import CustomLayout from "\.\/src\/layouts\/app\.js"/);
    assert.match(appJs, /visited/, 'the visited-tab keep-alive entry is still used');
    assert.doesNotMatch(appJs, /Layout: Layout/);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('layout none renders a page bare, and a missing layout fails with the page name', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-expo-none-layout-'));
  const appDir = path.join(base, 'none-layout-app');
  try {
    const createRes = spawnSync(process.execPath, [CLI, 'new', appDir, '--expo', '--empty'], { encoding: 'utf8' });
    assert.equal(createRes.status, 0, createRes.stdout + createRes.stderr);
    const front = path.join(appDir, 'frontend');
    fs.mkdirSync(path.join(front, 'layouts'), { recursive: true });
    fs.writeFileSync(path.join(front, 'layouts', 'app.kreft'), '<view><edge-scroll-view class="flex-1"><slot /></edge-scroll-view></view>\n');
    fs.writeFileSync(path.join(front, 'pages', 'Home.kreft'), "layout 'app'\n<view><p>Home</p></view>\n");
    fs.writeFileSync(path.join(front, 'pages', 'Login.kreft'), "layout none\n<view><p>Login</p></view>\n");
    fs.writeFileSync(path.join(front, 'routes', 'web.kreft'),
      "Route.view('/', 'pages/Home.kreft').name('home')\nRoute.view('/login', 'pages/Login.kreft').name('login')\n");

    const buildRes = spawnSync(process.execPath, [CLI, 'expo:build', appDir], { encoding: 'utf8' });
    assert.equal(buildRes.status, 0, buildRes.stdout + buildRes.stderr);
    const appJs = fs.readFileSync(path.join(appDir, 'dist-expo', 'App.js'), 'utf8');
    assert.match(appJs, /path: "\/login", name: "login", Screen: Screen1, Layout: null/);

    fs.writeFileSync(path.join(front, 'pages', 'Login.kreft'), "layout 'nope/missing'\n<view><p>Login</p></view>\n");
    const badRes = spawnSync(process.execPath, [CLI, 'expo:build', appDir], { encoding: 'utf8' });
    assert.equal(badRes.status, 1);
    assert.match(badRes.stderr, /pages\/Login\.kreft declares layout 'nope\/missing'/);
    assert.match(badRes.stderr, /layouts\/app\.kreft/, 'the error lists available layouts');
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('kreft new --expo --auth scaffolds device-local auth pages and routes', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-expo-auth-'));
  const appDir = path.join(base, 'amina-app');
  try {
    const createRes = spawnSync(process.execPath, [CLI, 'new', appDir, '--mobile', '--expo', '--offline', '--empty', '--auth'], { encoding: 'utf8' });
    assert.equal(createRes.status, 0, createRes.stdout + createRes.stderr);
    assert.match(createRes.stdout, /Offline auth:/, 'the CLI says auth was added');

    const auth = path.join(appDir, 'frontend', 'auth', 'auth.js');
    assert.ok(fs.existsSync(auth), 'frontend/auth/auth.js exists');
    assert.ok(fs.existsSync(path.join(appDir, 'frontend', 'pages', 'auth', 'Login.kreft')));
    assert.ok(fs.existsSync(path.join(appDir, 'frontend', 'pages', 'auth', 'Register.kreft')));

    const routes = fs.readFileSync(path.join(appDir, 'frontend', 'routes', 'web.kreft'), 'utf8');
    assert.match(routes, /Route\.view\('\/login', 'pages\/auth\/Login\.kreft'\)/);
    assert.match(routes, /Route\.view\('\/register', 'pages\/auth\/Register\.kreft'\)/);

    const home = fs.readFileSync(path.join(appDir, 'frontend', 'pages', 'Home.kreft'), 'utf8');
    assert.match(home, /currentUser\(\)/, 'Home checks the session');
    assert.match(home, /\$router\.go\('\/login'\)/, 'Home sends a signed-out visitor to /login');

    const store = fs.readFileSync(auth, 'utf8');
    assert.match(store, /AsyncStorage/, 'accounts are stored on the device');
    assert.match(store, /hashPassword/, 'passwords are hashed, not stored raw');

    const checkRes = spawnSync(process.execPath, [CLI, 'expo:check', appDir, '--strict', '--json'], { encoding: 'utf8' });
    assert.equal(checkRes.status, 0, checkRes.stdout + checkRes.stderr);
    assert.equal(JSON.parse(checkRes.stdout.trim()).ok, true);
    assert.equal(fs.existsSync(path.join(appDir, 'dist-expo', 'src', 'pages', 'auth', 'Login.js')), true, 'auth pages compile');
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('kreft new --expo without --auth does not add auth files', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-expo-no-auth-'));
  const appDir = path.join(base, 'plain-app');
  try {
    const res = spawnSync(process.execPath, [CLI, 'new', appDir, '--expo', '--empty'], { encoding: 'utf8' });
    assert.equal(res.status, 0, res.stdout + res.stderr);
    assert.equal(fs.existsSync(path.join(appDir, 'frontend', 'auth')), false);
    assert.equal(fs.existsSync(path.join(appDir, 'frontend', 'pages', 'auth')), false);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('the generated offline auth store hashes passwords and keeps a session', async () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-expo-auth-logic-'));
  const appDir = path.join(base, 'auth-logic-app');
  try {
    const createRes = spawnSync(process.execPath, [CLI, 'new', appDir, '--expo', '--empty', '--auth'], { encoding: 'utf8' });
    assert.equal(createRes.status, 0, createRes.stdout + createRes.stderr);

    const source = fs.readFileSync(path.join(appDir, 'frontend', 'auth', 'auth.js'), 'utf8');
    const cjs = esbuild.transformSync(source, { loader: 'js', format: 'cjs', sourcefile: 'auth.js' }).code;

    const data = new Map();
    const AsyncStorage = {
      async getItem(k) { return data.has(k) ? data.get(k) : null; },
      async setItem(k, v) { data.set(k, String(v)); },
      async removeItem(k) { data.delete(k); },
    };
    const moduleObj = { exports: {} };
    const context = require('node:vm').createContext({
      module: moduleObj,
      exports: moduleObj.exports,
      require: (id) => {
        if (id === '@react-native-async-storage/async-storage') return { __esModule: true, default: AsyncStorage };
        throw new Error('unexpected import ' + id);
      },
      console, Date, JSON, Math, Array, Object, String, Number, Uint8Array, parseInt, encodeURIComponent,
    });
    require('node:vm').runInContext(cjs, context, { filename: 'auth.js' });
    const auth = moduleObj.exports;

    assert.equal(await auth.currentUser(), null);
    assert.equal((await auth.register({ name: '', email: 'a@b.com', password: '12345678' })).ok, false, 'name is required');
    assert.equal((await auth.register({ name: 'Amina', email: 'nope', password: '12345678' })).ok, false, 'email is validated');
    assert.equal((await auth.register({ name: 'Amina', email: 'a@b.com', password: 'short' })).ok, false, '8+ characters');

    const first = await auth.register({ name: 'Amina', email: 'A@B.com', password: 'correct horse' });
    assert.equal(first.ok, true);
    assert.equal(first.user.email, 'a@b.com', 'email is normalised');
    assert.equal((await auth.currentUser()).name, 'Amina', 'the session is saved');
    assert.equal((await auth.register({ name: 'Other', email: 'a@b.com', password: 'another pass' })).ok, false, 'duplicate email rejected');

    assert.equal((await auth.login('a@b.com', 'wrong pass')).ok, false, 'wrong password rejected');
    assert.equal((await auth.login('a@b.com', 'correct horse')).ok, true, 'right password signs in');

    const usersKey = [...data.keys()].find((k) => k.endsWith('.users'));
    const users = JSON.parse(data.get(usersKey));
    assert.equal(users.length, 1);
    assert.ok(users[0].hash && users[0].salt, 'salt + hash are stored');
    assert.equal(JSON.stringify(users[0]).includes('correct horse'), false, 'the raw password is not stored');

    await auth.logout();
    assert.equal(await auth.currentUser(), null, 'logout clears the session');
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('an explicit Route.layout never falls back to layouts/expo.kreft', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-expo-layout-typo-'));
  const appDir = path.join(base, 'typo-app');
  try {
    const createRes = spawnSync(process.execPath, [CLI, 'new', appDir, '--expo', '--empty'], { encoding: 'utf8' });
    assert.equal(createRes.status, 0, createRes.stdout + createRes.stderr);
    fs.mkdirSync(path.join(appDir, 'frontend', 'layouts'), { recursive: true });
    fs.writeFileSync(path.join(appDir, 'frontend', 'layouts', 'expo.kreft'),
      'use edge\n<view><edge-scroll-view class="flex-1"><slot /></edge-scroll-view></view>\n');
    fs.writeFileSync(path.join(appDir, 'frontend', 'routes', 'web.kreft'),
      "Route.layout('does-not-exist')\nRoute.view('/', 'pages/Home.kreft')\n");

    const res = spawnSync(process.execPath, [CLI, 'expo:build', appDir], { encoding: 'utf8' });
    assert.equal(res.status, 1, 'a wrong explicit layout fails instead of using layouts/expo.kreft');
    assert.match(res.stderr, /did not match a compiled \.kreft file/);
    assert.match(res.stderr, /layouts\/does-not-exist\.kreft/);
    const appJs = fs.readFileSync(path.join(appDir, 'dist-expo', 'App.js'), 'utf8');
    assert.doesNotMatch(appJs, /CustomLayout/, 'the automatic layouts/expo.kreft is not used behind the typo');
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('kreft publish expo-bars creates ordinary bar files that are not auto-imported', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-expo-custom-shell-'));
  const appDir = path.join(base, 'shell-app');
  try {
    const createRes = spawnSync(process.execPath, [CLI, 'new', appDir, '--mobile', '--expo', '--offline', '--empty'], { encoding: 'utf8' });
    assert.equal(createRes.status, 0, createRes.stdout + createRes.stderr);

    const pubBars = spawnSync(process.execPath, [CLI, 'publish', 'expo-bars'], { cwd: appDir, encoding: 'utf8' });
    assert.equal(pubBars.status, 0, pubBars.stdout + pubBars.stderr);
    assert.ok(fs.existsSync(path.join(appDir, 'frontend', 'components', 'TopBar.kreft')));
    assert.match(pubBars.stdout, /import them in frontend\/layouts\/expo\.kreft/, 'publish says bars are imported, not wired');

    const checkBars = spawnSync(process.execPath, [CLI, 'expo:check', appDir, '--strict', '--json'], { encoding: 'utf8' });
    assert.equal(checkBars.status, 0, checkBars.stdout + checkBars.stderr);
    assert.equal(JSON.parse(checkBars.stdout.trim()).ok, true);

    const buildBars = spawnSync(process.execPath, [CLI, 'expo:build', appDir], { encoding: 'utf8' });
    assert.equal(buildBars.status, 0, buildBars.stdout + buildBars.stderr);
    assert.match(buildBars.stdout, /no longer auto-imports bars/, 'the build warns instead of wiring fixed filenames');
    const appWithBars = fs.readFileSync(path.join(appDir, 'dist-expo', 'App.js'), 'utf8');
    assertValidJsx(appWithBars, 'App.js (bars published, not imported)');
    assert.doesNotMatch(appWithBars, /CustomTopBar|CustomBottomBar|CustomSideBar/, 'no bar is imported by filename');

    // A layout is still picked up (and owns the shell); bars become unused files until it imports them.
    const pubLayout = spawnSync(process.execPath, [CLI, 'publish', 'expo-layout'], { cwd: appDir, encoding: 'utf8' });
    assert.equal(pubLayout.status, 0, pubLayout.stdout + pubLayout.stderr);

    const checkLayout = spawnSync(process.execPath, [CLI, 'expo:check', appDir, '--strict', '--json'], { encoding: 'utf8' });
    assert.equal(checkLayout.status, 0, checkLayout.stdout + checkLayout.stderr);
    assert.equal(JSON.parse(checkLayout.stdout.trim()).ok, true);

    const buildLayout = spawnSync(process.execPath, [CLI, 'expo:build', appDir], { encoding: 'utf8' });
    assert.equal(buildLayout.status, 0, buildLayout.stdout + buildLayout.stderr);
    const appWithLayout = fs.readFileSync(path.join(appDir, 'dist-expo', 'App.js'), 'utf8');
    assertValidJsx(appWithLayout, 'App.js (custom layout)');
    assert.match(appWithLayout, /import CustomLayout from "\.\/src\/layouts\/expo\.js"/);
    assert.match(appWithLayout, /<CustomLayout[\s\S]*<ActiveScreen/);
    const compiledLayout = fs.readFileSync(path.join(appDir, 'dist-expo', 'src', 'layouts', 'expo.js'), 'utf8');
    assertValidJsx(compiledLayout, 'layouts/expo.js');
    assert.match(compiledLayout, /\{props\.children\}/, '<slot /> compiles to {props.children}');
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('a shell split into top/sidebar/bottom files with any names is imported by its layout', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-expo-split-shell-'));
  const appDir = path.join(base, 'split-app');
  try {
    const createRes = spawnSync(process.execPath, [CLI, 'new', appDir, '--expo', '--empty'], { encoding: 'utf8' });
    assert.equal(createRes.status, 0, createRes.stdout + createRes.stderr);

    const ui = path.join(appDir, 'frontend', 'ui');
    fs.mkdirSync(ui, { recursive: true });
    fs.mkdirSync(path.join(appDir, 'frontend', 'layouts'), { recursive: true });
    // Deliberately unusual names and folders: nothing here is a framework convention.
    fs.writeFileSync(path.join(ui, 'head.kreft'), `
prop title = 'App'
prop onMenu = null

<view>
  <edge-top-bar title={title} menu={true} onMenu={onMenu} bg="#fff" fg="#111" border={false} />
</view>
`);
    fs.writeFileSync(path.join(ui, 'drawer.kreft'), `
prop open = false
prop items = []
prop onClose = null

<view>
  <edge-side-nav open={open} title="Menu" items={items} onClose={onClose} />
</view>
`);
    fs.writeFileSync(path.join(ui, 'dock.kreft'), `
prop items = []
prop active = '/'

<view>
  <edge-bottom-nav items={items} active={active} onSelect={(path) => $router.go(path)} />
</view>
`);
    fs.writeFileSync(path.join(appDir, 'frontend', 'layouts', 'app.kreft'), `
use edge

import Head from '../ui/head.kreft'
import Drawer from '../ui/drawer.kreft'
import Dock from '../ui/dock.kreft'

prop active = '/'
prop top = {}
prop bottom = {}
prop side = {}

state menuOpen = false

<view>
  <Head title={top.title || 'My App'} onMenu={() => { menuOpen = true }} />
  <Drawer open={menuOpen} items={side.items || []} onClose={() => { menuOpen = false }} />
  <edge-scroll-view class="flex-1"><slot /></edge-scroll-view>
  <Dock items={bottom.items || []} active={active} />
</view>
`);
    fs.writeFileSync(path.join(appDir, 'frontend', 'routes', 'web.kreft'), "Route.layout('app')\nRoute.view('/', 'pages/Home.kreft')\n");

    const buildRes = spawnSync(process.execPath, [CLI, 'expo:build', appDir], { encoding: 'utf8' });
    assert.equal(buildRes.status, 0, buildRes.stdout + buildRes.stderr);
    assert.doesNotMatch(buildRes.stdout, /no longer auto-imports bars/, 'a layout that imports the bars is clean');

    const appJs = fs.readFileSync(path.join(appDir, 'dist-expo', 'App.js'), 'utf8');
    assertValidJsx(appJs, 'App.js (split shell)');
    assert.match(appJs, /import CustomLayout from "\.\/src\/layouts\/app\.js"/);
    assert.doesNotMatch(appJs, /CustomTopBar|CustomBottomBar|CustomSideBar/, 'App.js imports only the layout');

    const layoutJs = fs.readFileSync(path.join(appDir, 'dist-expo', 'src', 'layouts', 'app.js'), 'utf8');
    assertValidJsx(layoutJs, 'layouts/app.js');
    assert.match(layoutJs, /import Head from '\.\.\/ui\/head\.js'/, 'the layout imports the top bar by its own name');
    assert.match(layoutJs, /import Drawer from '\.\.\/ui\/drawer\.js'/);
    assert.match(layoutJs, /import Dock from '\.\.\/ui\/dock\.js'/);
    assert.match(layoutJs, /<Head[\s\S]*onMenu=/);
    assert.match(layoutJs, /<Dock[\s\S]*active=/);
    assert.match(layoutJs, /\{props\.children\}/);

    const checkRes = spawnSync(process.execPath, [CLI, 'expo:check', appDir, '--strict', '--json'], { encoding: 'utf8' });
    assert.equal(checkRes.status, 0, checkRes.stdout + checkRes.stderr);
    assert.equal(JSON.parse(checkRes.stdout.trim()).ok, true);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('bars in any subfolder of layouts/ are imported relatively, from layouts/… or @/…, and a wrong path fails the build', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-expo-bar-folders-'));
  const appDir = path.join(base, 'bars-app');
  const layouts = path.join(appDir, 'frontend', 'layouts');
  const build = () => spawnSync(process.execPath, [CLI, 'expo:build', appDir], { encoding: 'utf8' });
  const writeLayout = (imports) => fs.writeFileSync(path.join(layouts, 'expo.kreft'), `${imports}
prop active = '/'
prop top = {}
prop side = {}
state menuOpen = false

<view>
  <Top title={top.title || 'App'} onMenu={() => { menuOpen = true }} />
  <Side open={menuOpen} items={side.items || []} onClose={() => { menuOpen = false }} />
  <slot />
  <Bottom active={active} />
</view>
`);
  try {
    const createRes = spawnSync(process.execPath, [CLI, 'new', appDir, '--expo', '--empty'], { encoding: 'utf8' });
    assert.equal(createRes.status, 0, createRes.stdout + createRes.stderr);
    fs.mkdirSync(path.join(layouts, 'bars', 'nav', 'deep'), { recursive: true });
    fs.writeFileSync(path.join(layouts, 'bars', 'top.kreft'), "prop title = 'App'\nprop onMenu = null\n\n<view><edge-top-bar title={title} menu={true} onMenu={onMenu} /></view>\n");
    fs.writeFileSync(path.join(layouts, 'bars', 'nav', 'side.kreft'), 'prop open = false\nprop items = []\nprop onClose = null\n\n<view><edge-side-nav open={open} items={items} onClose={onClose} /></view>\n');
    fs.writeFileSync(path.join(layouts, 'bars', 'nav', 'deep', 'bottom.kreft'), "prop active = '/'\n\n<view><edge-bottom-nav items={[{ id: '/', label: 'Home', icon: 'home' }]} active={active} /></view>\n");

    // The three spellings: relative to the layout, from frontend/ (layouts/…), and @/…
    writeLayout([
      "import Top from './bars/top.kreft'",
      "import Side from 'layouts/bars/nav/side.kreft'",
      "import Bottom from '@/layouts/bars/nav/deep/bottom.kreft'",
    ].join('\n'));
    const ok = build();
    assert.equal(ok.status, 0, ok.stdout + ok.stderr);
    const layoutJs = fs.readFileSync(path.join(appDir, 'dist-expo', 'src', 'layouts', 'expo.js'), 'utf8');
    assertValidJsx(layoutJs, 'layouts/expo.js');
    assert.match(layoutJs, /import Top from '\.\/bars\/top\.js'/);
    assert.match(layoutJs, /import Side from '\.\/bars\/nav\/side\.js'/, 'layouts/… becomes a path Metro can resolve');
    assert.match(layoutJs, /import Bottom from '\.\/bars\/nav\/deep\/bottom\.js'/, '@/… becomes a path Metro can resolve');
    for (const rel of ['bars/top.js', 'bars/nav/side.js', 'bars/nav/deep/bottom.js']) {
      assert.ok(fs.existsSync(path.join(appDir, 'dist-expo', 'src', 'layouts', rel)), `${rel} is compiled next to the layout`);
    }
    // A bar that imports another file from deeper inside layouts/ resolves from its own folder.
    fs.writeFileSync(path.join(layouts, 'bars', 'nav', 'deep', 'bottom.kreft'), "import Top from '../../top.kreft'\nprop active = '/'\n\n<view><Top title=\"x\" /><edge-bottom-nav items={[]} active={active} /></view>\n");
    assert.equal(build().status, 0);
    assert.match(fs.readFileSync(path.join(appDir, 'dist-expo', 'src', 'layouts', 'bars', 'nav', 'deep', 'bottom.js'), 'utf8'), /import Top from '\.\.\/\.\.\/top\.js'/);

    // A missing file fails the build (it used to pass and break later in Metro), naming the line and a fix.
    writeLayout("import Top from './bars/top.kreft'\nimport Side from './side.kreft'\nimport Bottom from 'layouts/bars/nav/deep/bottom.kreft'");
    let res = build();
    assert.equal(res.status, 1);
    assert.match(res.stderr, /layouts\/expo\.kreft:2: import '\.\/side\.kreft' not found \(looked for frontend\/layouts\/side\.kreft\)\. Did you mean '\.\/bars\/nav\/side\.kreft'\?/);

    // A wrong case works on macOS but not on a case-sensitive build server: caught here.
    writeLayout("import Top from './Bars/top.kreft'\nimport Side from 'layouts/bars/nav/side.kreft'\nimport Bottom from 'layouts/bars/nav/deep/bottom.kreft'");
    res = build();
    assert.equal(res.status, 1);
    assert.match(res.stderr, /names layouts\/Bars\/top\.kreft, but the file is layouts\/bars\/top\.kreft/);

    // Outside frontend/ is refused, and expo:check reports the same errors as JSON.
    writeLayout("import Top from '../../outside.kreft'\nimport Side from 'layouts/bars/nav/side.kreft'\nimport Bottom from 'layouts/bars/nav/deep/bottom.kreft'");
    assert.match(build().stderr, /points outside frontend\//);
    const check = spawnSync(process.execPath, [CLI, 'expo:check', appDir, '--json'], { encoding: 'utf8' });
    assert.equal(check.status, 1);
    const report = JSON.parse(check.stdout.trim());
    assert.equal(report.ok, false);
    assert.match(report.errors.join('\n'), /layouts\/expo\.kreft:1: import '\.\.\/\.\.\/outside\.kreft' points outside frontend\//);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('multiline derive/state expressions, named routes, kept tabs, and <edge-tabs> compile cleanly', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-expo-tabs-'));
  try {
    fs.mkdirSync(path.join(dir, 'pages'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'layouts'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'routes'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'routes', 'web.kreft'), [
      "Route.view('/', 'Home').name('home')",
      "Route.view('/schedule', 'Schedule').name('schedule')",
    ].join('\n'));
    fs.writeFileSync(path.join(dir, 'layouts', 'expo.kreft'), `
<view>
  <edge-tabs
    variant="capsule"
    user="Maxamuud"
    tabs={[
      { to: 'home', label: 'Home', icon: 'home-outline' },
      { to: 'schedule', label: 'Schedule', icon: 'calendar-outline' },
    ]}
  >
    <slot />
  </edge-tabs>
</view>
`);
    fs.writeFileSync(path.join(dir, 'pages', 'Home.kreft'), `
prop active = '/'
derive label = active === '/schedule'
  ? 'Lesson schedule'
  : 'Start Your Journey'
<view>
  <p>{label}</p>
  <a k-link="schedule">Open Schedule</a>
</view>
`);
    fs.writeFileSync(path.join(dir, 'pages', 'Schedule.kreft'), `<view><p>Schedule</p></view>`);

    const outDir = path.join(dir, 'dist-expo');
    const buildRes = spawnSync(process.execPath, [CLI, 'expo:build', dir, '--out', outDir], { encoding: 'utf8' });
    assert.equal(buildRes.status, 0, buildRes.stdout + buildRes.stderr);

    const checkRes = spawnSync(process.execPath, [CLI, 'expo:check', dir, '--strict', '--json'], { encoding: 'utf8' });
    assert.equal(checkRes.status, 0, checkRes.stdout + checkRes.stderr);
    assert.equal(JSON.parse(checkRes.stdout.trim()).ok, true);

    const appJs = fs.readFileSync(path.join(outDir, 'App.js'), 'utf8');
    assertValidJsx(appJs, 'App.js');
    assert.match(appJs, /\$router\.registerRoutes\(ROUTES\)/, 'registers named routes');
    assert.match(appJs, /name: "schedule"/, 'preserves .name("schedule")');
    assert.match(appJs, /display: route === r \? 'flex' : 'none'/, 'preserves visited tab screen state');
    assert.match(appJs, /<ScreenShownContext\.Provider value=\{route === r\}>/, 'tells a kept tab when it is shown, so on ready runs again');
    assert.match(appJs, /<SafeAreaView edges=\{\['left', 'right'\]\}/, 'the root leaves the top and bottom insets to the bars, TopInset and BottomInset');
    assert.match(appJs, /<BottomInset \/>/, 'BottomInset keeps pages without a flush bar clear of the home indicator');
    assert.match(appJs, /<TopInset \/>/, 'TopInset keeps pages without a top bar clear of the status bar');
    assert.match(appJs, /<StatusBarStyle setting=\{t\.statusBar\}/, 'the status-bar icons follow edge.setup({ statusBar })');

    // The icons are light on a dark strip and dark on a light one.
    const darkSrc = appJs.slice(appJs.indexOf('function isDarkColor'), appJs.indexOf('\n}\n', appJs.indexOf('function isDarkColor')) + 2);
    const isDarkColor = new Function(`${darkSrc}; return isDarkColor;`)();
    assert.equal(isDarkColor('#6C4FD6'), true, 'the purple top bar is dark');
    assert.equal(isDarkColor('#1e1b4b'), true);
    assert.equal(isDarkColor('#000'), true, '#rgb is read');
    assert.equal(isDarkColor('#FFFFFF'), false);
    assert.equal(isDarkColor('#F5F3FFcc'), false, '#rrggbbaa is read');
    assert.equal(isDarkColor('rgba(15, 23, 42, 0.9)'), true, 'rgba() is read');
    assert.equal(isDarkColor('rgb(250, 250, 250)'), false);
    assert.equal(isDarkColor('white'), false, 'a colour name counts as light');
    assert.equal(isDarkColor(undefined), false);

    const homeJs = fs.readFileSync(path.join(outDir, 'src', 'pages', 'Home.js'), 'utf8');
    assertValidJsx(homeJs, 'Home.js');
    assert.match(homeJs, /<KreftLink to="schedule">/, '<a k-link="schedule"> compiles to KreftLink');

    const edgeJs = fs.readFileSync(path.join(outDir, '_kreft', 'edge.js'), 'utf8');
    assertValidJsx(edgeJs, '_kreft/edge.js');
    assert.match(edgeJs, /export function EdgeTabs\b/, 'EdgeTabs is included when <edge-tabs> is used');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('bare true/false attributes compile to booleans, while quoted "false" stays a string', () => {
  const { code } = compileKreftToExpo(`
<view>
  <edge-tabs
    floating=false
    menu=true
    topBack="false"
    labels="always"
    tabs={[]}
  />
</view>
`, 'pages/Flags.kreft');

  assert.match(code, /<EdgeTabs[^>]*floating=\{false\}/, 'floating=false is the boolean false, not the truthy string "false"');
  assert.match(code, /menu=\{true\}/);
  assert.match(code, /topBack="false"/, 'a quoted "false" is still a string prop');
  assert.match(code, /labels="always"/);
});

// Loads _kreft/edge.js in a strict VM with React Native stand-ins: a phone with a home indicator, in a
// left-to-right language, or right to left with rtl: true. ionicons replaces the Ionicons stand-in (a component
// with a glyphMap, like the real one). Returns the module and the React Native stand-in.
function loadEdgeModule({ rtl = false, react = {}, runtime = {}, ionicons = 'Ionicons' } = {}) {
  const vm = require('node:vm');
  const cjs = esbuild.transformSync(edgeNativeSource(), {
    loader: 'jsx',
    format: 'cjs',
    sourcefile: '_kreft/edge.js',
  }).code;

  const h = (type, props, ...children) => ({ type, props: props || {}, children });
  const stubReact = {
    createElement: h,
    Fragment: 'Fragment',
    isValidElement: (el) => Boolean(el && typeof el === 'object' && el.type),
    useState: (init) => [typeof init === 'function' ? init() : init, () => {}],
    useEffect: () => {},
    useRef: (init) => ({ current: init }),
    Children: { toArray: (c) => (Array.isArray(c) ? c : c ? [c] : []) },
    forwardRef: (render) => render,
    useContext: (ctx) => ctx.defaultValue,
    ...react,
  };
  class AnimatedValue {
    constructor(v) { this.v = v; }
    setValue(v) { this.v = v; }
    interpolate() { return 0; }
  }
  const stubRn = {
    ActivityIndicator: 'ActivityIndicator',
    Animated: {
      Value: AnimatedValue,
      View: 'Animated.View',
      spring: () => ({ start: () => {} }),
    },
    FlatList: 'FlatList',
    I18nManager: { isRTL: rtl, doLeftAndRightSwapInRTL: true },
    Image: 'Image',
    Linking: { openURL: () => {} },
    Modal: 'Modal',
    Pressable: 'Pressable',
    RefreshControl: 'RefreshControl',
    ScrollView: 'ScrollView',
    StyleSheet: {
      create: (obj) => obj,
      // Same merge as React Native: an array of styles (nested or not) becomes one object, later keys win.
      flatten: (st) => (Array.isArray(st) ? st.reduce((acc, x) => Object.assign(acc, stubRn.StyleSheet.flatten(x)), {}) : Object.assign({}, st)),
    },
    Switch: 'Switch',
    Text: 'Text',
    TextInput: 'TextInput',
    View: 'View',
  };
  const stubs = {
    react: { __esModule: true, default: stubReact, ...stubReact },
    'react-native': stubRn,
    '@expo/vector-icons/Ionicons': { __esModule: true, default: ionicons },
    // A phone with a home indicator: 34pt under the screen content.
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }) },
    './assets.js': { LOCAL_ASSETS: {} },
    './fonts.js': { fontFor: () => null },
    './runtime.js': {
      __bottomBars: { claimed: () => false, claim: () => () => {}, subscribe: () => () => {}, height: () => 0, setHeight: () => {} },
      __modals: { current: {}, subscribe: () => () => {} },
      __resolveClass: () => null,
      __scaffold: { theme: {} },
      __topBars: { claimed: () => false, claim: () => () => {}, color: () => null, subscribe: () => () => {} },
      __fabs: { list: () => [], set: () => {}, remove: () => {}, subscribe: () => () => {} },
      ScreenShownContext: { defaultValue: true },
      ...runtime,
    },
    './theme-styles.js': { themeStyles: {} },
  };

  const exportsObj = {};
  const moduleObj = { exports: exportsObj };
  const context = vm.createContext({
    module: moduleObj,
    exports: exportsObj,
    require: (id) => {
      if (!(id in stubs)) throw new Error(`Unexpected import in _kreft/edge.js: ${id}`);
      return stubs[id];
    },
    Object, Array, String, Number, Boolean, Math, RegExp, JSON,
  });
  vm.runInContext(cjs, context, { filename: '_kreft/edge.js' });

  return { edgeMod: moduleObj.exports, stubRn };
}

test('Expo: the layout from kreft publish expo-layout passes every edge.setup option on to its bars', () => {
  const { EXPO_LAYOUT } = require('../bin/cli/publish.js');
  const { code } = compileKreftToExpo(EXPO_LAYOUT, 'expo.kreft');
  const topBar = code.split('\n').find((line) => line.includes('<EdgeTopBar'));
  const bottomBar = code.split('\n').find((line) => line.includes('<EdgeBottomNav'));
  // a page's edge.setup({ top: { … } }): each option reaches the bar, or the page's setting is silently lost
  for (const option of ['title', 'subtitle', 'bg', 'color', 'menu', 'back', 'actions', 'show']) {
    assert.match(topBar + code, new RegExp('\\$\\.top\\.' + option + '\\b'), 'top.' + option + ' reaches the top bar');
  }
  assert.match(topBar, /onMenu=/, 'the menu button opens the drawer');
  assert.match(code, /\(\$\.top\.show !== false\) \? \(<EdgeTopBar/, 'edge.hideBars() hides the top bar');
  for (const option of ['variant', 'labels', 'indicator', 'floating', 'bg', 'color', 'activeColor', 'items', 'show']) {
    assert.match(bottomBar + code, new RegExp('\\$\\.bottom\\.' + option + '\\b'), 'bottom.' + option + ' reaches the bottom bar');
  }
  assert.match(code, /\(\$\.bottom\.show !== false\) \? \(<EdgeBottomNav/, 'edge.hideBars() hides the bottom bar');
});

test('Expo: Arabic and Hebrew text gets no letter spacing, so Android does not cut a title to one letter', () => {
  const { edgeMod, stubRn } = loadEdgeModule();
  const spacingOf = (children) => {
    const el = edgeMod.Text({ children, style: { fontSize: 18, letterSpacing: -0.3 } }, null);
    return stubRn.StyleSheet.flatten(el.props.style).letterSpacing;
  };
  assert.equal(spacingOf('صلة'), 0, 'Arabic: no letter spacing (Android showed "ص…")');
  assert.equal(spacingOf(['خالة ', 'فاطمة']), 0, 'Arabic in several pieces');
  assert.equal(spacingOf('שלום'), 0, 'Hebrew');
  assert.equal(spacingOf('Orders'), -0.3, 'Latin text keeps its letter spacing');
  assert.equal(spacingOf(42), -0.3, 'a number keeps it');
});

test('Expo: an Ionicons name Kreft does not map is drawn as its outline, like home and user, and solid when selected', () => {
  // The real Ionicons has a glyphMap: "book" is the solid book and "book-outline" the line one.
  const Ionicons = Object.assign(() => null, { glyphMap: { book: 1, 'book-outline': 2, car: 3, 'car-outline': 4, rocket: 5 } });
  const { edgeMod } = loadEdgeModule({ ionicons: Ionicons });
  const drawn = (props) => edgeMod.EdgeIcon(props).props.name;

  assert.equal(drawn({ name: 'book' }), 'book-outline', 'book is a line icon, like home and user beside it in a bar');
  assert.equal(drawn({ name: 'car' }), 'car-outline');
  assert.equal(drawn({ name: 'car', filled: true }), 'car', 'a selected tab draws the solid icon, as home does');
  assert.equal(drawn({ name: 'rocket' }), 'rocket', 'a name with no outline version is drawn as written');
  assert.equal(drawn({ name: 'car-sharp' }), 'car-sharp', 'a name that already picks a style keeps it');
  assert.equal(drawn({ name: 'home' }), 'home-outline', "Kreft's own names keep their pair");
  assert.equal(drawn({ name: 'home', filled: true }), 'home');

  // Without a glyphMap (an older Ionicons), the name is drawn as written: never a name that may not exist.
  const { edgeMod: noMap } = loadEdgeModule();
  assert.equal(noMap.EdgeIcon({ name: 'book' }).props.name, 'book');
});

test('Expo: a top-bar button on a bar a page coloured itself is a tint of the text colour, not a white circle', () => {
  const { edgeMod } = loadEdgeModule();
  const menuButtonFill = (props) => {
    const found = [];
    const walk = (node) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { node.forEach(walk); return; }
      if (node.props && node.props.accessibilityLabel === 'Menu') found.push(node.props.style.backgroundColor);
      walk(node.children);
      if (node.props) walk(node.props.children);
    };
    walk(edgeMod.EdgeTopBar({ title: 'Orders', menu: true, onMenu() {}, ...props }));
    assert.equal(found.length, 1, 'one menu button');
    return found[0];
  };
  assert.equal(menuButtonFill({ bg: '#0f172a', fg: '#ffffff' }), 'rgba(255,255,255,0.16)', 'a light tint on a dark bar');
  assert.equal(menuButtonFill({ bg: '#fef3c7', fg: '#1b1f24' }), 'rgba(0,0,0,0.06)', 'a dark tint on a light bar');
  assert.doesNotMatch(String(menuButtonFill({})), /^rgba\(255,255,255/, 'the theme bar keeps its card colour');
});

test('Expo: menu: true on a page shows the menu button in place of the automatic back arrow, as on the web', () => {
  const { topBarShowsBack } = loadEdgeModule().edgeMod;
  const onSubpage = { tab: null, layoutBack: 'auto', isHome: false };
  assert.equal(topBarShowsBack({ ...onSubpage, pageTop: {} }), true, 'a subpage shows the back arrow by itself');
  assert.equal(topBarShowsBack({ ...onSubpage, pageTop: { menu: true } }), false, 'the menu takes its place');
  assert.equal(topBarShowsBack({ ...onSubpage, pageTop: { menu: true, back: true } }), true, 'a page that asks for both keeps its back arrow');
  assert.equal(topBarShowsBack({ ...onSubpage, pageTop: { menu: false } }), true, 'menu: false changes nothing');
  assert.equal(topBarShowsBack({ ...onSubpage, isHome: true, pageTop: {} }), false, 'the home page has no back arrow');
  assert.equal(topBarShowsBack({ ...onSubpage, tab: { back: false }, pageTop: {} }), false, 'a tab can still turn it off');
});

test('every Native Edge component executes cleanly in a strict VM without undeclared identifiers', () => {
  const { edgeMod, stubRn } = loadEdgeModule();
  const sampleItems = [
    { label: 'Home', icon: 'home', to: '/', badge: 2 },
    { section: 'Account' },
    { divider: true },
    { label: 'Sign out', icon: 'close', danger: true },
  ];

  // Exercise all exported components with default props and populated/non-array list props
  for (const [name, fn] of Object.entries(edgeMod)) {
    assert.equal(typeof fn, 'function', `${name} is a callable component`);
    assert.doesNotThrow(() => fn({}), `${name}({}) renders without ReferenceError or TypeError`);
  }

  // A class on <edge-text-input> styles the box the user types in, not the margin around it.
  const findAll = (node, type, found = []) => {
    if (Array.isArray(node)) { node.forEach((child) => findAll(child, type, found)); return found; }
    if (!node || typeof node !== 'object') return found;
    // Text and TextInput are edge.js components (the app's font) named after the React Native ones they draw
    if (node.type === type || (node.type && node.type.displayName === type)) found.push(node);
    for (const child of node.children || []) findAll(child, type, found);
    return found;
  };
  const field = edgeMod.EdgeTextInput({ placeholder: 'you@example.com', style: { backgroundColor: 'red', marginBottom: 4, color: 'blue', borderRadius: 9 } });
  const flatStyle = (st) => stubRn.StyleSheet.flatten(st);
  const inputBox = findAll(field, 'View').find((v) => flatStyle(v.props.style).backgroundColor === 'red');
  assert.ok(inputBox, 'the background reaches a View inside the field');
  assert.equal(flatStyle(inputBox.props.style).borderRadius, 9, 'the corners go to that box too');
  assert.equal(flatStyle(field.props.style).backgroundColor, undefined, 'the outer view keeps no background');
  assert.equal(flatStyle(field.props.style).marginBottom, 4, 'margins stay on the outer view');
  const [input] = findAll(field, 'TextInput');
  assert.equal(flatStyle(input.props.style).color, 'blue', 'the text colour goes to the TextInput');

  // A class or style on an edge-* tag reaches the element it names: the button's box and its label, a spacer,
  // a list's scroll view, and a modal's panel. Margins and box colours never land on the inner content instead.
  const styleOf = (node) => { const st = node.props.style; return stubRn.StyleSheet.flatten(typeof st === 'function' ? st({ pressed: false }) : st); };
  const btn = edgeMod.EdgeButton({ label: 'Save', style: { backgroundColor: 'red', color: 'blue', marginTop: 7 } });
  assert.equal(styleOf(btn).backgroundColor, 'red', 'edge-button: the background is on the button');
  assert.equal(styleOf(btn).marginTop, 7, 'edge-button: the margin is on the button');
  assert.equal(styleOf(btn).color, undefined, 'edge-button: text colour is not on the button box');
  const [btnLabel] = findAll(btn, 'Text');
  assert.equal(stubRn.StyleSheet.flatten(btnLabel.props.style).color, 'blue', 'edge-button: text colour is on the label');
  assert.equal(styleOf(edgeMod.EdgeSpacer({ size: 4, style: { marginTop: 7 } })).marginTop, 7, 'edge-spacer takes a style');
  const list = edgeMod.EdgeList({ style: { backgroundColor: 'red' }, children: [] });
  assert.equal(list.props.style.backgroundColor, 'red', 'edge-list: the background is on the scroll view');
  assert.equal(list.props.contentContainerStyle.backgroundColor, undefined, 'and not on its content');
  const modal = edgeMod.EdgeModal({ open: true, style: { backgroundColor: 'red' }, children: [] });
  assert.ok(findAll(modal, 'Pressable').some((p) => styleOf(p).backgroundColor === 'red'), 'edge-modal: the class styles the panel');

  // An edge-to-edge bottom bar reaches under the home indicator in its own colour; a floating one does not.
  const barOf = (node) => findAll(node, 'View').find((v) => findAll(v.children, 'Pressable').length > 0 && styleOf(v).flexDirection === 'row');
  const navItems = [{ label: 'Home', icon: 'home', to: '/' }, { label: 'Courses', icon: 'book', to: '/courses' }];
  assert.equal(styleOf(barOf(edgeMod.EdgeBottomNav({ items: navItems }))).paddingBottom, 42, 'a flush bar pads itself by the 34pt inset');
  assert.equal(styleOf(barOf(edgeMod.EdgeBottomNav({ items: navItems, variant: 'center-action' }))).paddingBottom, 42, 'center-action runs edge to edge too');
  assert.notEqual(styleOf(barOf(edgeMod.EdgeBottomNav({ items: navItems, floating: true }))).paddingBottom, 42, 'a floating bar leaves the inset to the page');

  // A top bar reaches up under the status bar (47pt here) in its own colour; safeArea={false} keeps it in place.
  assert.equal(styleOf(edgeMod.EdgeTopBar({ title: 'Home' })).paddingTop, 59, 'the top bar pads itself by 12 + the 47pt inset');
  assert.equal(styleOf(edgeMod.EdgeTopBar({ title: 'Home', height: 56 })).minHeight, 103, 'a set height grows by the inset');
  assert.equal(styleOf(edgeMod.EdgeTopBar({ title: 'Home', safeArea: false })).paddingTop, undefined, 'safeArea={false} adds no inset');
  const fullModal = edgeMod.EdgeFullscreenModal({ open: true, title: 'Details', children: [] });
  const [modalBar] = findAll(fullModal, edgeMod.EdgeTopBar);
  assert.equal(modalBar.props.safeArea, false, 'the full-screen modal keeps its bar out of the app\'s status-bar strip');

  // icon before or after the text; a password field hides its text and shows an eye button unless told not to.
  const typeName = (t) => (typeof t === 'string' ? t : t && (t.displayName || t.name));
  const inputWrapOf = (node) => findAll(node, 'View').find((v) => v.children.some((c) => c && typeName(c.type) === 'TextInput'));
  const kinds = (node) => inputWrapOf(node).children.filter(Boolean).map((c) => typeName(c.type));
  const right = edgeMod.EdgeTextInput({ icon: 'search', iconPosition: 'right' });
  assert.deepEqual(kinds(right), ['TextInput', 'EdgeIcon'], `iconPosition="right" puts the icon after the text, got ${JSON.stringify(kinds(right))}`);
  const left = edgeMod.EdgeTextInput({ icon: 'search' });
  assert.deepEqual(kinds(left), ['EdgeIcon', 'TextInput'], 'the icon is before the text by default');
  const pass = edgeMod.EdgeTextInput({ secureTextEntry: true });
  assert.equal(findAll(pass, 'TextInput')[0].props.secureTextEntry, true, 'a password hides its text at first');
  const [eyeButton] = findAll(pass, 'Pressable');
  assert.ok(eyeButton, 'a password field has a show/hide button');
  assert.equal(eyeButton.props.accessibilityLabel, 'Show password');
  const typed = edgeMod.EdgeTextInput({ type: 'password' });
  assert.equal(findAll(typed, 'TextInput')[0].props.secureTextEntry, true, 'type="password" is a password too');
  assert.ok(findAll(typed, 'Pressable')[0], 'and gets the show/hide button');
  const noToggle = edgeMod.EdgeTextInput({ secureTextEntry: true, passwordToggle: false });
  assert.equal(findAll(noToggle, 'Pressable').length, 0, 'passwordToggle={false} removes the button');
  assert.equal(findAll(noToggle, 'TextInput')[0].props.secureTextEntry, true, 'and the text stays hidden');
  const plain = edgeMod.EdgeTextInput({});
  assert.equal(findAll(plain, 'Pressable').length, 0, 'a plain input has no eye button');
  assert.equal(findAll(plain, 'TextInput')[0].props.secureTextEntry, false, 'and its text is shown');

  // A developer's own top bar can show the drawer button itself (menu/onMenu) or a back button.
  const pressables = (node, found = []) => {
    if (Array.isArray(node)) { node.forEach((child) => pressables(child, found)); return found; }
    if (!node || typeof node !== 'object') return found;
    if (node.type === 'Pressable') found.push(node);
    for (const child of node.children || []) pressables(child, found);
    return found;
  };
  const menuCalls = [];
  const menuButtons = pressables(edgeMod.EdgeTopBar({ title: 'Hi', menu: true, onMenu: () => menuCalls.push('menu') }));
  assert.equal(menuButtons.length, 1, '<edge-top-bar menu> renders one button');
  menuButtons[0].props.onPress();
  assert.deepEqual(menuCalls, ['menu'], 'the menu button calls onMenu');

  const backCalls = [];
  const backButtons = pressables(edgeMod.EdgeTopBar({ title: 'Hi', back: true, onBack: () => backCalls.push('back') }));
  assert.equal(backButtons.length, 1, '<edge-top-bar back> renders one button');
  backButtons[0].props.onPress();
  assert.deepEqual(backCalls, ['back'], 'the back button calls onBack');

  assert.equal(pressables(edgeMod.EdgeTopBar({ title: 'Hi' })).length, 0, 'no button unless menu/back is asked for');

  const actionCalls = [];
  const actionButtons = pressables(edgeMod.EdgeTopBar({ title: 'Hi', actions: [{ icon: 'bell', onTap: () => actionCalls.push('bell') }] }));
  assert.equal(actionButtons.length, 1, '<edge-top-bar actions> renders one button per action');
  actionButtons[0].props.onPress();
  assert.deepEqual(actionCalls, ['bell'], 'the action button calls onTap');
  assert.doesNotThrow(() => edgeMod.EdgeTopBar({ title: 'Hi', actions: [null, { icon: 'bell' }] }), 'a null action is ignored, not a crash');

  assert.doesNotThrow(() => edgeMod.EdgeSideNav({ open: true, user: 'Maxamuud', userSubtitle: 'Tukaan Pro', items: sampleItems }), 'the sidebar renders a user header');

  assert.doesNotThrow(() => edgeMod.EdgeSideNav({ open: true, title: 'Menu', subtitle: 'Sub', items: sampleItems, active: '/' }));
  assert.doesNotThrow(() => edgeMod.EdgeSideNav({ open: true, items: null }));
  for (const variant of ['', 'capsule', 'curved', 'wave', 'expand', 'center-action', 'center-cutout']) {
    assert.doesNotThrow(() => edgeMod.EdgeBottomNav({ items: sampleItems, active: '/', variant, back: true }));
    assert.doesNotThrow(() => edgeMod.EdgeBottomNav({ items: null, variant, back: true }));
  }
  for (const indicator of ['pill', 'none', 'line', 'bottom-line', 'dot', 'box']) {
    assert.doesNotThrow(() => edgeMod.EdgeBottomNav({ items: sampleItems, active: '/', indicator }));
  }
  for (const iconStyle of ['auto', 'outline', 'filled', 'duotone']) {
    assert.doesNotThrow(() => edgeMod.EdgeBottomNav({ items: sampleItems, active: '/', iconStyle }));
  }
  for (const animation of ['spring', 'scale', 'lift', 'fade', 'none']) {
    assert.doesNotThrow(() => edgeMod.EdgeBottomNav({ items: sampleItems, active: '/', animation }));
  }
  const avatarItems = [
    { id: 'home', label: 'Home', icon: 'home', to: '/' },
    { id: 'expense', label: 'Expense', icon: 'card', center: true },
    { id: 'profile', label: 'Profile', avatar: 'https://example.com/a.png', to: '/profile' },
  ];
  assert.doesNotThrow(() => edgeMod.EdgeBottomNav({ items: avatarItems, active: '/', variant: 'center-cutout', scrollable: true, layout: 'horizontal' }));
  assert.doesNotThrow(() => edgeMod.EdgeTabRow({ tabs: null, items: sampleItems, active: 'Home' }));
  assert.doesNotThrow(() => edgeMod.EdgeActionSheet({ open: true, actions: null }));
  assert.doesNotThrow(() => edgeMod.EdgeMenu({ open: true, items: null }));
  assert.doesNotThrow(() => edgeMod.EdgeRadioGroup({ options: null }));
  assert.doesNotThrow(() => edgeMod.EdgeSelect({ options: null }));
});

test('tree-shaking keeps EdgeAvatar for the EdgeSideNav user header', () => {
  const source = edgeNativeSource({ used: new Set(['EdgeSideNav']) });
  assert.match(source, /function EdgeSideNav\b/);
  assert.match(source, /function EdgeAvatar\b/, 'EdgeSideNav\'s user header needs EdgeAvatar even when <edge-tabs> is absent');
});

test('loadExpoCompiler refreshes cached bin/expo modules when file mtimes change', () => {
  const { loadExpoCompiler } = require('../bin/expo/index.js');
  const layoutPath = path.join(ROOT, 'bin', 'expo', 'edge-native-layout.js');
  const templatePath = path.join(ROOT, 'bin', 'expo', 'edge-native-template.js');

  const first = loadExpoCompiler();
  const second = loadExpoCompiler();
  assert.equal(first, second, 'returns cached compiler object when mtimes are unchanged');

  const origStat = fs.statSync(layoutPath);
  try {
    const bumped = new Date(origStat.mtimeMs + 2000);
    fs.utimesSync(layoutPath, origStat.atime, bumped);
    assert.ok(require.cache[templatePath], 'template module is in require.cache before reload');
    const reloaded = loadExpoCompiler();
    assert.notEqual(reloaded, first, 'reloads compiler modules when a bin/expo file mtime changes');
    assert.equal(typeof reloaded.edgeNativeSource, 'function');
  } finally {
    fs.utimesSync(layoutPath, origStat.atime, origStat.mtime);
    loadExpoCompiler();
  }
});

/* ------------------------------------------------------------------------------------------------
 * 0.1.13: the Expo runtime behaves like the browser one. The generated _kreft/runtime.js runs here
 * with React's hooks stubbed (one component instance per mount()), a fake device store and fetch.
 * ---------------------------------------------------------------------------------------------- */
function loadExpoRuntime({ stored = {}, fetchImpl = null, apiUrl = '', document = false, secureKeys = [], secureStore = null, rtl = false, i18n = { forceRTL() {}, allowRTL() {} } } = {}) {
  const { runtimeSource } = require('../bin/expo/runtime-template.js');
  const cjs = esbuild.transformSync(runtimeSource({ apiUrl, secureKeys, rtl }), { format: 'cjs', loader: 'jsx' }).code;
  const store = { ...stored };
  let current = null;
  const react = {
    createContext: (defaultValue) => ({ defaultValue }),
    // A screen's `shown` is set by the test; without it the default (true) is read, as outside a kept tab.
    useContext: (ctx) => (current.shown === undefined ? ctx.defaultValue : current.shown),
    useReducer: () => [0, () => { current.renders++; }],
    useRef: (v) => { current.ref = current.ref || { current: v }; return current.ref; },
    // An effect runs on its first render and whenever its deps change, as React does.
    useEffect: (fn, deps) => {
      const slot = current.effectSlot++;
      const prev = current.deps[slot];
      if (!deps || !prev || deps.some((d, k) => d !== prev[k])) current.pending.push({ slot, fn });
      current.deps[slot] = deps;
    },
  };
  const asyncStorage = {
    setItem: async (k, v) => { store[k] = v; },
    getItem: async (k) => (k in store ? store[k] : null),
    getAllKeys: async () => Object.keys(store),
    multiGet: async (keys) => keys.map((k) => [k, store[k]]),
  };
  const mods = {
    react,
    'react-native': { Alert: {}, Linking: { openURL() {} }, Share: {}, I18nManager: i18n },
    '@react-native-async-storage/async-storage': { default: asyncStorage },
    './fonts.js': { loadFonts: async () => {} },
  };
  // Without a fake Keychain, require('expo-secure-store') fails, as when the package is not installed.
  if (secureStore) mods['expo-secure-store'] = secureStore;
  const m = { exports: {} };
  const saved = { fetch: globalThis.fetch, document: globalThis.document };
  if (fetchImpl) globalThis.fetch = fetchImpl;
  if (document) globalThis.document = {};
  try {
    const requireMod = (n) => {
      if (!(n in mods)) throw new Error(`Cannot find module '${n}'`);
      return mods[n];
    };
    new Function('require', 'module', 'exports', cjs)(requireMod, m, m.exports);
  } finally {
    globalThis.fetch = saved.fetch;
    if (document) globalThis.document = saved.document;
  }
  const rt = m.exports;
  // Mounts one component: setup runs once, `render(props)` draws again, `setShown(bool)` draws it as a kept
  // tab that is shown or hidden, and `unmount()` runs the teardown of every effect.
  rt.mount = (setup, props = {}, name = 'Screen', options = {}) => {
    const inst = { renders: 0, ref: null, shown: options.shown, pending: [], deps: [], teardowns: [], effectSlot: 0 };
    const draw = (nextProps) => {
      current = inst;
      inst.effectSlot = 0;
      const out = rt.useKreft(setup, nextProps, name);
      for (const { slot, fn } of inst.pending.splice(0)) {
        if (inst.teardowns[slot]) inst.teardowns[slot]();
        const t = fn();
        inst.teardowns[slot] = typeof t === 'function' ? t : null;
      }
      return out;
    };
    const $ = draw(props);
    return {
      $,
      inst,
      render: (nextProps) => draw(nextProps),
      setShown: (shown) => { inst.shown = shown; draw(props); },
      unmount: () => inst.teardowns.forEach((t) => t && t()),
    };
  };
  rt.store = store;
  rt.withFetch = (fn) => async (...args) => {
    const prev = globalThis.fetch;
    globalThis.fetch = fn;
    try { return await args[0](); } finally { globalThis.fetch = prev; }
  };
  return rt;
}
test('Tailwind shadow-none clears the shadow and its Android elevation, and border-0 clears the border', () => {
  const { resolveTailwindToken } = require('../bin/expo/tailwind-rn.js');
  const shadow = resolveTailwindToken('shadow-none');
  assert.equal(shadow.shadowOpacity, 0);
  assert.equal(shadow.elevation, 0, 'Android draws a shadow from elevation, so it must be 0 too');
  assert.deepEqual(resolveTailwindToken('border-0'), { borderWidth: 0 });
});

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));

test('Expo runtime: on ready runs again when a kept tab is shown again, and its teardown runs when it is hidden', () => {
  // The bug: a tab stays mounted after the first visit, so `on ready` ran once. An auth check in `on ready`
  // then never ran after login, and the screen stayed on "Checking your session…".
  const rt = loadExpoRuntime();
  let readyRuns = 0;
  let leftRuns = 0;
  const c = rt.mount(($, $h) => {
    $h.on('ready', () => { readyRuns++; return () => { leftRuns++; }; });
  }, {}, 'Home', { shown: true });
  assert.equal(readyRuns, 1, 'runs on the first show');
  c.setShown(false);
  assert.equal(leftRuns, 1, 'hiding the tab tears down what ready started');
  assert.equal(readyRuns, 1);
  c.setShown(true);
  assert.equal(readyRuns, 2, 'showing it again runs on ready again');
  c.setShown(true);
  assert.equal(readyRuns, 2, 'a re-draw while still shown does not run it again');
  c.unmount();
  assert.equal(leftRuns, 2, 'unmount tears it down');
});

test('Expo runtime: a flush bottom bar claims the home-indicator strip while it is on screen', () => {
  // The bug: the strip under the home indicator was painted in the page colour under a white bottom bar.
  const rt = loadExpoRuntime();
  const seen = [];
  const stop = rt.__bottomBars.subscribe((claimed) => seen.push(claimed));
  assert.equal(rt.__bottomBars.claimed(), false, 'no bar: the app keeps its own strip');
  const releaseA = rt.__bottomBars.claim();
  const releaseB = rt.__bottomBars.claim();
  assert.equal(rt.__bottomBars.claimed(), true);
  releaseA();
  releaseA();
  assert.equal(rt.__bottomBars.claimed(), true, 'releasing twice counts once; the other bar still holds it');
  releaseB();
  assert.equal(rt.__bottomBars.claimed(), false, 'the last bar leaving gives the strip back');
  assert.deepEqual(seen, [true, true, true, false]);
  stop();
});

// Runs a function component from the app entry (bin/expo/index.js) with stand-in hooks, in React's order:
// render() draws it; runEffects() runs its effects, as React does after the whole tree has drawn.
function mountAppPart(name, rt) {
  const source = fs.readFileSync(path.join(__dirname, '..', 'bin', 'expo', 'index.js'), 'utf8');
  const fnSource = source.match(new RegExp(`function ${name}\\(\\) \\{[\\s\\S]*?\\n\\}`))[0];
  const code = esbuild.transformSync(fnSource, { loader: 'jsx', jsx: 'transform' }).code;
  const state = [];
  const effects = [];
  let slot = 0;
  const useState = (init) => { const i = slot++; if (!(i in state)) state[i] = init; return [state[i], (v) => { state[i] = v; }]; };
  const useEffect = (fn) => { effects.push(fn); };
  const React = { createElement: (type, props) => ({ type, props }) };
  const Comp = new Function('React', 'useState', 'useEffect', 'useSafeAreaInsets', 'View', '__bottomBars', '__topBars', `${code}\nreturn ${name};`)(
    React, useState, useEffect, () => ({ top: 47, bottom: 34 }), 'View', rt.__bottomBars, rt.__topBars);
  return { render: () => { slot = 0; return Comp(); }, runEffects: () => effects.splice(0).forEach((fn) => fn()) };
}

test('Expo app: a bottom bar that claimed the home-indicator strip before the strip listened still gets it', () => {
  // The bug: on a fresh start the bar (inside the layout) claimed the strip in its effect, which React runs
  // before the effect of <BottomInset /> drawn after the layout. BottomInset had read "not claimed" while
  // drawing and missed the claim, so a page-coloured strip showed under the bar, and the bar looked too tall.
  for (const [name, bars] of [['BottomInset', '__bottomBars'], ['TopInset', '__topBars']]) {
    const rt = loadExpoRuntime();
    const strip = mountAppPart(name, rt);
    assert.notEqual(strip.render(), null, `${name}: no bar yet, so the strip is drawn`);
    const release = rt[bars].claim('#ffffff');
    strip.runEffects();
    assert.equal(strip.render(), null, `${name}: the bar claimed it first, so the app draws no strip of its own`);
    release();
    assert.notEqual(strip.render(), null, `${name}: the bar left, so the strip comes back`);
  }
});

test('Expo runtime: a top bar claims the status-bar strip with its colour, and edge.setup picks the icons', () => {
  const rt = loadExpoRuntime();
  assert.equal(rt.__topBars.color(), null, 'no top bar: no colour, the page colour is used');
  const release = rt.__topBars.claim('#6C4FD6');
  assert.equal(rt.__topBars.claimed(), true);
  assert.equal(rt.__topBars.color(), '#6C4FD6', 'the icons are chosen from the bar colour');
  release();
  assert.equal(rt.__topBars.color(), null);
  assert.equal(rt.__bottomBars.claimed(), false, 'the two strips are claimed apart');
  rt.edge.setup({ statusBar: 'light' });
  assert.equal(rt.__scaffold.theme.statusBar, 'light', 'edge.setup({ statusBar }) reaches the app entry');
});

test('Expo runtime: a screen outside a kept tab still runs on ready once, on mount', () => {
  const rt = loadExpoRuntime();
  let readyRuns = 0;
  rt.mount(($, $h) => { $h.on('ready', () => { readyRuns++; }); }, {}, 'Detail');
  assert.equal(readyRuns, 1);
});

test('Expo runtime: a list changed in place draws again and is saved, under the browser key Component.name', async () => {
  const rt = loadExpoRuntime();
  await rt.__hydrateStore();
  const c = rt.mount(($, $h) => {
    $h.saved('items', () => []);
    $h.action('add', function () { $.items.push({ name: 'milk', picked: false }); });
  }, {}, 'List');
  await tick();
  c.inst.renders = 0;
  c.$.add();
  await tick(5);
  assert.ok(c.inst.renders > 0, 'items.push in an action draws again');
  assert.equal(rt.store['kreft:List.items'], JSON.stringify([{ name: 'milk', picked: false }]), 'and is written to the device');
  // A checkbox's k-model handler changes a row in place, then calls $touch.
  c.$.items[0].picked = true;
  c.$.$touch();
  await tick(5);
  assert.match(rt.store['kreft:List.items'], /"picked":true/, 'a change inside a row is saved too');
  // A handler written in the view ($wrap) also counts.
  rt.store['kreft:List.items'] = '';
  c.$.$wrap(() => { c.$.items.push({ name: 'eggs' }); })();
  await tick(5);
  assert.match(rt.store['kreft:List.items'], /eggs/);
});

test('Expo runtime: saved values are read before the first screen, two pages keep two lists, and the old key carries over', async () => {
  const rt = loadExpoRuntime({ stored: { 'kreft:List.items': '["a"]', 'kreft:notes': '"old"' } });
  assert.equal(rt.__storeReady(), false);
  await rt.__hydrateStore();
  assert.equal(rt.__storeReady(), true);
  const list = rt.mount(($, $h) => { $h.saved('items', () => []); }, {}, 'List');
  assert.deepEqual(list.$.items, ['a'], 'the stored value is there on the first render, not after it');
  const other = rt.mount(($, $h) => { $h.saved('items', () => ['default']); }, {}, 'Other');
  assert.deepEqual(other.$.items, ['default'], 'another page with `saved items` has its own list');
  const legacy = rt.mount(($, $h) => { $h.saved('notes', () => ''); }, {}, 'Notes');
  assert.equal(legacy.$.notes, 'old', 'a value saved by 0.1.12 under the bare name is kept');
  await tick(5);
  assert.equal(rt.store['kreft:Notes.notes'], '"old"', 'and moved to the new key');
});

test('Expo runtime: a derive that reads a prop follows new props', () => {
  const rt = loadExpoRuntime();
  const setup = ($, $h) => { $h.state('items', () => [1, 2, 3, 4]); $h.derive('shown', () => $.items.slice(0, $.limit)); };
  const c = rt.mount(setup, { limit: 1 });
  assert.equal(c.$.shown.length, 1);
  c.render({ limit: 3 });
  assert.equal(c.$.shown.length, 3);
});

test('Expo runtime: watch … after waits until changes stop, at most caps it, and a waiting run runs on unmount', async () => {
  const rt = loadExpoRuntime();
  const runs = [];
  const c = rt.mount(($, $h) => {
    $h.state('query', () => '');
    $h.watch(() => $.query, function (value) { runs.push(value); }, () => 40);
  });
  for (const q of ['a', 'ab', 'abc']) { c.$.query = q; await tick(10); }
  assert.deepEqual(runs, [], 'nothing runs while the typing goes on');
  await tick(60);
  assert.deepEqual(runs, ['abc'], 'one run, with the last value');

  const capped = [];
  const d = rt.mount(($, $h) => {
    $h.state('draft', () => '');
    $h.watch(() => $.draft, function (value) { capped.push(value); }, () => 50, () => 70);
  });
  for (let i = 1; i <= 8; i++) { d.$.draft = 'x'.repeat(i); await tick(15); }
  assert.ok(capped.length >= 1, `at most 70 ms: ran ${capped.length} time(s) during 120 ms of typing`);
  d.$.draft = 'last';
  await tick(5);
  d.unmount();
  assert.equal(capped[capped.length - 1], 'last', 'the waiting run is not lost when the screen goes');
});

test('Expo runtime: load asks again when what it reads changes, drops a stale answer, and gives an Error', async () => {
  const calls = [];
  const rt = loadExpoRuntime();
  const c = rt.mount(($, $h) => {
    $h.state('search', () => '');
    $h.load('posts', () => {
      const q = $.search;
      calls.push(q);
      return new Promise((resolve, reject) => setTimeout(() => (q === 'bad' ? reject(new Error('HTTP 500')) : resolve([q])), q === 'slow' ? 40 : 5));
    });
  });
  await tick(15);
  assert.deepEqual(c.$.posts.data, ['']);
  c.$.search = 'slow';
  await tick(1);
  c.$.search = 'fast';
  await tick(60);
  assert.deepEqual(calls, ['', 'slow', 'fast'], 'a new search asks again');
  assert.deepEqual(c.$.posts.data, ['fast'], 'the slow, older answer does not overwrite the newer one');
  c.$.search = 'bad';
  await tick(15);
  assert.ok(c.$.posts.error instanceof Error, 'posts.error is an Error, as in the browser');
  assert.equal(c.$.posts.error.message, 'HTTP 500');
  assert.equal(rt.__text(c.$.posts.error), 'HTTP 500', 'and {posts.error} in a view shows its message');
  c.$.posts.reload();
  await tick(15);
  assert.deepEqual(calls.slice(-1), ['bad'], 'reload asks again with the same values');
});

test('Expo runtime: api takes query, headers and a token, throws ApiError, and says when a phone has no server address', async () => {
  const seen = [];
  const fakeFetch = async (url, init) => {
    seen.push({ url, init });
    if (url.includes('/missing')) return { ok: false, status: 404, statusText: 'Not Found', text: async () => '{"message":"No such post"}' };
    return { ok: true, status: 200, text: async () => '[1]' };
  };
  const rt = loadExpoRuntime({ apiUrl: 'https://api.example.test/' });
  const prev = globalThis.fetch;
  globalThis.fetch = fakeFetch;
  try {
    rt.api.setup({ token: () => 'abc' });
    assert.deepEqual(await rt.api.get('/api/posts', { query: { q: 'a b', tag: ['x', 'y'], none: null }, headers: { 'X-App': '1' } }), [1]);
    assert.equal(seen[0].url, 'https://api.example.test/api/posts?q=a%20b&tag=x&tag=y');
    assert.equal(seen[0].init.headers.Authorization, 'Bearer abc');
    assert.equal(seen[0].init.headers['X-App'], '1');
    await rt.api.get('https://elsewhere.test/data');
    assert.equal(seen[1].init.headers.Authorization, undefined, 'the token never goes to another address');
    await assert.rejects(rt.api.get('/api/missing'), (err) => err instanceof rt.ApiError && err.status === 404 && err.message === 'No such post');
  } finally {
    globalThis.fetch = prev;
  }
  const noBase = loadExpoRuntime();
  await assert.rejects(noBase.api.get('/api/posts'), /No API address for \/api\/posts: build with --api-url/);
});

test('Expo runtime: the router knows when there is a screen to go back to', () => {
  const rt = loadExpoRuntime();
  assert.equal(rt.$router.canGoBack(), false);
  rt.$router.go('/posts');
  assert.equal(rt.$router.canGoBack(), true);
  rt.$router.back();
  assert.equal(rt.$router.canGoBack(), false);
});

test('a parameter or local with a state name stays local, and invalid compiled code fails expo:build', () => {
  const result = compileKreftToExpo(`
state title = 'x'
state items = []
action rename(title) { items = items.map((i) => ({ ...i, title })) }
action label() { const title = 'local'; return title + items.length }
derive count = items.filter((i) => /done"/.test(i.title)).length

<view><p>{title} {count}</p></view>
`, 'pages/Shadow.kreft');
  assertValidJsx(result.code, 'Shadow.js');
  assert.match(result.code, /function rename\(title\) \{ \$\.items = \$\.items\.map\(\(i\) => \(\{ \.\.\.i, title \}\)\)/);
  assert.match(result.code, /const title = 'local'; return title \+ \$\.items\.length/);
  assert.match(result.code, /\/done"\/\.test\(i\.title\)/, 'a regex literal is left as written');

  const { findSyntaxChecker, syntaxError } = require('../bin/expo/index.js');
  const checker = findSyntaxChecker([ROOT]);
  assert.ok(checker, 'esbuild is found in the repo');
  assert.equal(syntaxError(checker, result.code, 'pages/Shadow.kreft'), null);
  assert.match(syntaxError(checker, 'const a = (\n  <View>\n  </Vie>);', 'pages/A.kreft'),
    /^pages\/A\.kreft: compiles to invalid JavaScript \(dist-expo\/src\/pages\/A\.js:3:\d+: .*Vie/);
  // A mistake in the page's own script is the author's, not Kreft's: the message shows the line.
  const broken = compileKreftToExpo('use edge\nedge.setup {\n  title: "x"\n}\n<view></view>\n', 'pages/Nav.kreft');
  assert.match(syntaxError(checker, broken.code, 'pages/Nav.kreft', broken.scriptSource),
    /^pages\/Nav\.kreft: its script is not valid JavaScript: .*, at: \$\.edge\.setup \{$/);
});

test('HTML in a native view: {if}/{for} add no box, {empty}, forms, input types, select, links, images, br and hr', () => {
  const result = compileKreftToExpo(`
saved items = []
state name = ''
state age = 0
state show = 'all'
state color = 'red'
state agree = false
state photo = 'https://example.test/p.png'
action add() { items.push({ id: Date.now(), name }) }

<view>
  <form @submit.prevent={add}>
    <input k-model="name" type="email" placeholder="Email" maxlength="40">
    <input k-model="age" type="number">
    <input type="hidden" value="x">
    <button>Add</button>
    <button type="button" @click="name = ''">Clear</button>
  </form>
  <div class="flex-row">
    {for item in items key item.id}<span>{item.name}</span>{empty}<p>Nothing yet</p>{/for}
    {if agree}<span>yes</span>{/if}
  </div>
  <input type="checkbox" k-model="agree">
  <input type="radio" k-model="color" value="red">
  <textarea k-model="name" rows="3"></textarea>
  <select k-model="show"><option value="all">All</option>{for i in items key i.id}<option value={i.id}>{i.name}</option>{/for}</select>
  <a href="/about">About</a> <a href="https://kreftjs.com">Site</a>
  <img src="logo.png" alt="Logo"> <img :src="photo">
  <p>One<br>two</p>
  <hr>
  <table><tr><td>x</td></tr></table>
</view>
`, 'pages/Form.kreft');
  const code = result.code;
  assertValidJsx(code, 'Form.js');
  assert.doesNotMatch(code, /<View>\s*<Text>\{__text\(item\.name\)\}/, '{for} adds no View around a row');
  assert.match(code, /<React\.Fragment key=\{item\.id\}>/);
  assert.match(code, /\(\$\.items \|\| \[\]\)\.length \? \(\$\.items \|\| \[\]\)\.map\(/, '{empty} shows only for an empty list');
  assert.match(code, /<Pressable onPress=\{\$\.\$wrap\(\$\.add\)\}>\s*<Text>Add<\/Text>/, 'a form button submits the form');
  assert.match(code, /<Pressable onPress=\{\(\$event\) => \{ try \{ \$\.name = ''; \} finally \{ \$\.\$touch\(\); \} \}\}>\s*<Text>Clear/, 'a type="button" keeps its own handler');
  assert.match(code, /keyboardType="email-address"[^\n]*maxLength=\{40\}[^\n]*onSubmitEditing=\{\$\.\$wrap\(\$\.add\)\}/, 'return on the keyboard submits too');
  assert.match(code, /keyboardType="numeric"[^\n]*\? Number\(__val\) : __val/, 'a number input gives a number');
  assert.doesNotMatch(code, /value="x"/, 'a hidden input renders nothing');
  assert.match(code, /<EdgeCheckbox value=\{Boolean\(\$\.agree\)\} onValueChange=/);
  assert.match(code, /<EdgeCheckbox value=\{\$\.color === "red"\} onValueChange=\{\(\) => \{ \$\.color = "red";/);
  assert.match(code, /<TextInput multiline textAlignVertical="top"/);
  assert.match(code, /<EdgeSelect options=\{\[\{ value: "all", label: \("All"\)\.trim\(\) \}, \.\.\.\(\$\.items \|\| \[\]\)\.map\(\(i, __idx\) => \(\{ value: i\.id, label:/);
  assert.match(code, /<KreftLink to="\/about">About<\/KreftLink>/);
  assert.match(code, /<KreftLink to="https:\/\/kreftjs\.com">Site<\/KreftLink>/);
  assert.match(code, /<Image source=\{kreftAsset\("logo\.png"\)\} accessibilityLabel="Logo" \/>/);
  assert.match(code, /<Image source=\{kreftAsset\(\$\.photo\)\} \/>/);
  assert.match(code, /One\{"\\n"\}two/, '<br> in text is a line break');
  assert.match(code, /<EdgeDivider \/>/);
  assert.ok(result.edgeImports.includes('kreftAsset'));
  assert.deepEqual(result.warnings, [
    'pages/Form.kreft: <table> has no native equivalent on Expo; it renders as a plain View',
    'pages/Form.kreft: <tr> has no native equivalent on Expo; it renders as a plain View',
    'pages/Form.kreft: <td> has no native equivalent on Expo; it renders as a plain View',
  ]);
  const edge = edgeNativeSource({ used: new Set(result.edgeImports) });
  assert.match(edge, /else if \(\/\^\[a-z\]\[a-z0-9\+\.-\]\*:\/i\.test\(String\(to\)\)\) Linking\.openURL/, 'KreftLink opens a web address outside the app');
  assert.match(edge, /if \(onValueChange\) onValueChange\(!on\)/, 'EdgeCheckbox answers k-model');
});

test('navigation: Android back, a keyed details screen, a scroll per screen, Page not found, and saved values first', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-expo-nav-'));
  const appDir = path.join(base, 'nav-app');
  try {
    assert.equal(spawnSync(process.execPath, [CLI, 'new', appDir, '--expo', '--empty'], { encoding: 'utf8' }).status, 0);
    const pages = path.join(appDir, 'frontend', 'pages');
    fs.writeFileSync(path.join(pages, 'Feed.kreft'), '<view><edge-refreshable><p>Feed</p></edge-refreshable></view>\n');
    fs.writeFileSync(path.join(pages, 'Post.kreft'), "prop id = ''\n<view><p>{id}</p></view>\n");
    fs.writeFileSync(path.join(appDir, 'frontend', 'routes', 'web.kreft'),
      "Route.view('/', 'pages/Home.kreft')\nRoute.view('/feed', 'pages/Feed.kreft')\nRoute.view('/posts/:id', 'pages/Post.kreft')\n");
    let res = spawnSync(process.execPath, [CLI, 'expo:build', appDir], { encoding: 'utf8' });
    assert.equal(res.status, 0, res.stdout + res.stderr);
    const app = fs.readFileSync(path.join(appDir, 'dist-expo', 'App.js'), 'utf8');
    assertValidJsx(app, 'App.js');
    assert.match(app, /BackHandler\.addEventListener\('hardwareBackPress'/);
    assert.match(app, /if \(\$router\.canGoBack\(\)\) \{ \$router\.back\(\); return true; \}/);
    assert.match(app, /if \(!menuOpen\) return false; setMenuOpen\(false\); return true;/, 'back closes the side menu first');
    assert.match(app, /<ScreenBox key=\{active\} Screen=\{ActiveScreen\}>/, '/posts/1 -> /posts/2 remounts the details screen');
    assert.match(app, /keyboardShouldPersistTaps="handled"/);
    assert.doesNotMatch(app, /<ScrollView style=\{s\.body\}/, 'no single ScrollView around every tab');
    assert.match(app, /<NotFound path=\{active\} \/>/);
    assert.match(app, /if \(!ready\) return null;/);
    assert.match(fs.readFileSync(path.join(appDir, 'dist-expo', 'src', 'pages', 'Feed.js'), 'utf8'), /Feed\.kreftScrolls = true;/);
    assert.doesNotMatch(fs.readFileSync(path.join(appDir, 'dist-expo', 'src', 'pages', 'Post.js'), 'utf8'), /kreftScrolls/);

    // The layout entry and the per-page-layout entry have the same back button, keys and Page not found.
    fs.mkdirSync(path.join(appDir, 'frontend', 'layouts'), { recursive: true });
    fs.writeFileSync(path.join(appDir, 'frontend', 'layouts', 'expo.kreft'), '<view><slot /></view>\n');
    assert.equal(spawnSync(process.execPath, [CLI, 'expo:build', appDir], { encoding: 'utf8' }).status, 0);
    const layoutApp = fs.readFileSync(path.join(appDir, 'dist-expo', 'App.js'), 'utf8');
    assertValidJsx(layoutApp, 'App.js (layout)');
    for (const re of [/hardwareBackPress/, /<ActiveScreen key=\{active\} \{\.\.\.params\} \/>/, /<NotFound path=\{active\} \/>/, /useStoreReady\(\)/]) assert.match(layoutApp, re);
    fs.writeFileSync(path.join(pages, 'Post.kreft'), "layout none\nprop id = ''\n<view><p>{id}</p></view>\n");
    res = spawnSync(process.execPath, [CLI, 'expo:build', appDir], { encoding: 'utf8' });
    assert.equal(res.status, 0, res.stdout + res.stderr);
    const perPage = fs.readFileSync(path.join(appDir, 'dist-expo', 'App.js'), 'utf8');
    assertValidJsx(perPage, 'App.js (per-page layouts)');
    for (const re of [/hardwareBackPress/, /<ActiveScreen key=\{active\} \{\.\.\.params\} \/>/, /<NotFound path=\{active\} \/>/]) assert.match(perPage, re);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('an app that calls /api/... with no server address is warned at build time', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-expo-api-'));
  const appDir = path.join(base, 'api-app');
  try {
    assert.equal(spawnSync(process.execPath, [CLI, 'new', appDir, '--expo', '--empty'], { encoding: 'utf8' }).status, 0);
    fs.writeFileSync(path.join(appDir, 'frontend', 'pages', 'Home.kreft'), "load posts = api.get('/api/posts')\n<view><p>{posts.data}</p></view>\n");
    let res = spawnSync(process.execPath, [CLI, 'expo:build', appDir], { encoding: 'utf8' });
    assert.match(res.stdout, /pages\/Home\.kreft calls api with a path like \/api\/\.\.\., but the app has no server address/);
    res = spawnSync(process.execPath, [CLI, 'expo:build', appDir, '--api-url', 'https://api.example.test'], { encoding: 'utf8' });
    assert.doesNotMatch(res.stdout, /no server address/);
    assert.match(fs.readFileSync(path.join(appDir, 'dist-expo', '_kreft', 'runtime.js'), 'utf8'), /const API_BASE = "https:\/\/api\.example\.test";/);
    fs.appendFileSync(path.join(appDir, '.env'), 'PUBLIC_API_URL=https://env.example.test\n');
    res = spawnSync(process.execPath, [CLI, 'expo:build', appDir], { encoding: 'utf8' });
    assert.doesNotMatch(res.stdout, /no server address/, 'PUBLIC_API_URL in .env is the address');
    assert.match(fs.readFileSync(path.join(appDir, 'dist-expo', '_kreft', 'runtime.js'), 'utf8'), /const API_BASE = "https:\/\/env\.example\.test";/);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('routes: :params, a ?query, the * catch-all, and no route at all', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-expo-routes-'));
  const appDir = path.join(base, 'routes-app');
  try {
    assert.equal(spawnSync(process.execPath, [CLI, 'new', appDir, '--expo', '--empty'], { encoding: 'utf8' }).status, 0);
    const pages = path.join(appDir, 'frontend', 'pages');
    fs.writeFileSync(path.join(pages, 'Post.kreft'), "prop id = ''\n<view><p>{id}</p></view>\n");
    fs.writeFileSync(path.join(pages, 'Missing.kreft'), '<view><p>Missing</p></view>\n');
    const routes = path.join(appDir, 'frontend', 'routes', 'web.kreft');
    const matcher = () => {
      assert.equal(spawnSync(process.execPath, [CLI, 'expo:build', appDir], { encoding: 'utf8' }).status, 0);
      const app = fs.readFileSync(path.join(appDir, 'dist-expo', 'App.js'), 'utf8');
      const src = app.slice(app.indexOf('const ROUTES = ['), app.indexOf('// A screen that is not a tab'));
      const screens = [...src.matchAll(/Screen: (Screen\d+)/g)].map((m) => m[1]);
      return new Function('$router', ...screens, `${src}; return matchRoute;`)({ registerRoutes() {} }, ...screens.map((n) => n));
    };
    fs.writeFileSync(routes, "Route.view('/', 'pages/Home.kreft')\nRoute.view('/posts/:id', 'pages/Post.kreft')\n");
    let match = matcher();
    assert.deepEqual(match('/posts/7?from=list').params, { id: '7' }, 'a ?query does not break matching');
    assert.equal(match('/?tab=1').route.path, '/');
    assert.equal(match('/nope').route, null, 'no route: Page not found, not the first page');
    fs.writeFileSync(routes, "Route.view('/', 'pages/Home.kreft')\nRoute.view('/posts/:id', 'pages/Post.kreft')\nRoute.view('*', 'pages/Missing.kreft')\n");
    match = matcher();
    assert.equal(match('/nope').route.path, '*', 'Route.view("*", …) catches the rest');
    assert.equal(match('/posts/1').route.path, '/posts/:id');
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

/* ------------------------------------------------------------------------------------------------
 * Secure storage: `secure token = ''` and `secure.get / set / delete / has` keep secrets in the
 * iOS Keychain / Android Keystore through expo-secure-store, never in AsyncStorage.
 * ---------------------------------------------------------------------------------------------- */
function fakeKeychain(items = {}) {
  const calls = [];
  return {
    items,
    calls,
    WHEN_UNLOCKED: 'when-unlocked',
    AFTER_FIRST_UNLOCK: 'after-first-unlock',
    WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'when-unlocked-this-device',
    AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 'after-first-unlock-this-device',
    WHEN_PASSCODE_SET_THIS_DEVICE_ONLY: 'passcode-this-device',
    isAvailableAsync: async () => true,
    getItemAsync: async (key, options) => { calls.push(['get', key, options]); return key in items ? items[key] : null; },
    setItemAsync: async (key, value, options) => { calls.push(['set', key, value, options]); items[key] = value; },
    deleteItemAsync: async (key) => { calls.push(['delete', key]); delete items[key]; },
    canUseBiometricAuthentication: () => true,
  };
}

// Collects console.warn / console.error while `fn` runs.
async function captureConsole(fn) {
  const lines = [];
  const saved = { warn: console.warn, error: console.error };
  console.warn = (...args) => lines.push(args.join(' '));
  console.error = (...args) => lines.push(args.join(' '));
  try { await fn(); } finally { Object.assign(console, saved); }
  return lines;
}

test('Expo runtime: a secure value is read from the Keychain before the first screen, and changes are written there, not to AsyncStorage', async () => {
  const keychain = fakeKeychain({ 'kreft.auth.token': '"abc"' });
  const rt = loadExpoRuntime({ secureStore: keychain, secureKeys: ['auth.token', 'Lock.pin'] });
  await rt.__hydrateStore();
  const c = rt.mount(($, $h) => {
    $h.secure('token', () => '', 'auth.token');
    $h.secure('pin', () => '');
  }, {}, 'Lock');
  assert.equal(c.$.token, 'abc', 'the stored token is there on the first render');
  assert.equal(c.$.pin, '');
  c.$.pin = '1234';
  await tick(5);
  assert.equal(keychain.items['kreft.Lock.pin'], '"1234"', 'saved under <Component>.<name>, as `saved` is');
  assert.equal(Object.keys(rt.store).length, 0, 'nothing reaches AsyncStorage');
  c.$.token = null;
  await tick(5);
  assert.equal('kreft.auth.token' in keychain.items, false, 'null removes the item');
  assert.equal(c.$.token, '', 'and the value goes back to its default');
});

test('Expo runtime: secure.set on one screen redraws another screen with the same key', async () => {
  const rt = loadExpoRuntime({ secureStore: fakeKeychain() });
  await rt.__hydrateStore();
  const profile = rt.mount(($, $h) => { $h.secure('token', () => '', 'auth.token'); }, {}, 'Profile');
  await tick(5);
  profile.inst.renders = 0;
  await rt.secure.set('auth.token', 'xyz');
  await tick(5);
  assert.equal(profile.$.token, 'xyz');
  assert.ok(profile.inst.renders > 0, 'the screen draws again');
  await rt.secure.delete('auth.token');
  await tick(5);
  assert.equal(profile.$.token, '', 'signing out elsewhere clears it here too');
});

test('Expo runtime: secure.get / set / has / delete keep any JSON value and map the plain-word options', async () => {
  const keychain = fakeKeychain({ 'kreft.legacy': 'plain text' });
  const rt = loadExpoRuntime({ secureStore: keychain });
  assert.equal(await rt.secure.available(), true);
  assert.equal(await rt.secure.get('missing', 'none'), 'none', 'the fallback when nothing is saved');
  assert.equal(await rt.secure.get('legacy'), 'plain text', 'a value written without JSON is read as text');
  await rt.secure.set('session', { access: 'a', refresh: 'r' }, { when: 'after-first-unlock' });
  const set = keychain.calls.find((call) => call[0] === 'set');
  assert.deepEqual(set, ['set', 'kreft.session', '{"access":"a","refresh":"r"}', { keychainAccessible: 'after-first-unlock' }]);
  assert.deepEqual(await rt.secure.get('session'), { access: 'a', refresh: 'r' });
  assert.equal(await rt.secure.has('session'), true);
  await rt.secure.remove('session');
  assert.equal(await rt.secure.has('session'), false);
  assert.equal(rt.secure.canUseBiometrics(), true);
  assert.equal(rt.Kreftjs.secure, rt.secure, 'helper modules reach it through Kreftjs.secure');
});

test('Expo runtime: secure keeps a copy, so changing the object afterwards does not change the stored one', async () => {
  const rt = loadExpoRuntime({ secureStore: fakeKeychain() });
  const session = { access: 'a' };
  await rt.secure.set('session', session);
  session.access = 'changed';
  assert.deepEqual(await rt.secure.get('session'), { access: 'a' });
  const read = await rt.secure.get('session');
  read.access = 'changed too';
  assert.deepEqual(await rt.secure.get('session'), { access: 'a' }, 'a value read is a copy as well');
});

test('Expo runtime: a biometrics item asks each time it is read and is not kept in memory', async () => {
  const keychain = fakeKeychain();
  const rt = loadExpoRuntime({ secureStore: keychain });
  await rt.secure.set('vault.key', 'k1', { biometrics: true, prompt: 'Unlock the vault' });
  assert.deepEqual(keychain.calls.at(-1)[3], { requireAuthentication: true, authenticationPrompt: 'Unlock the vault' });
  await rt.secure.get('vault.key', null, { biometrics: true, prompt: 'Unlock the vault' });
  await rt.secure.get('vault.key', null, { biometrics: true, prompt: 'Unlock the vault' });
  const reads = keychain.calls.filter((call) => call[0] === 'get');
  assert.equal(reads.length, 2, 'two reads ask the Keychain (and so Face ID) twice');
  assert.equal(reads[0][2].requireAuthentication, true);
});

test('Expo runtime: secure refuses a key the Keychain refuses, a value over 2048 bytes and an unknown "when", with a fix', async () => {
  const rt = loadExpoRuntime({ secureStore: fakeKeychain() });
  await assert.rejects(rt.secure.set('auth token', 'x'), /may use only letters, digits, "\.", "-" and "_".*Try "auth-token"/);
  await assert.rejects(rt.secure.get(''), /secure needs a key/);
  await assert.rejects(rt.secure.set('big', 'é'.repeat(1100)), /"big" is 2202 bytes, but .* at most 2048 bytes .* the rest in `saved`/);
  await assert.rejects(rt.secure.set('k', 'v', { when: 'soon' }), /"when" is "soon", but it must be one of: unlocked, /);
});

test('Expo runtime: a secure state that grows past 2048 bytes says which value and screen was not saved', async () => {
  const keychain = fakeKeychain();
  const rt = loadExpoRuntime({ secureStore: keychain });
  await rt.__hydrateStore();
  const c = rt.mount(($, $h) => { $h.secure('notes', () => ''); }, {}, 'Diary');
  const lines = await captureConsole(async () => {
    c.$.notes = 'x'.repeat(3000);
    await tick(5);
  });
  assert.match(lines.join('\n'), /secure "notes" in Diary was not saved: secure "Diary\.notes" is 3002 bytes/);
  assert.equal('kreft.Diary.notes' in keychain.items, false);
});

test('Expo runtime: without expo-secure-store, secure values stay in memory with one warning and never reach AsyncStorage', async () => {
  const rt = loadExpoRuntime();
  let token;
  const lines = await captureConsole(async () => {
    await rt.__hydrateStore();
    await rt.secure.set('auth.token', 'abc');
    await rt.secure.set('auth.refresh', 'def');
    token = await rt.secure.get('auth.token');
  });
  assert.equal(token, 'abc', 'the app keeps working while it runs');
  assert.equal(await rt.secure.available(), false);
  assert.equal(lines.length, 1, 'one warning, not one per value');
  assert.match(lines[0], /kept in memory only .* never written to AsyncStorage or localStorage/);
  assert.match(lines[0], /npx expo install expo-secure-store/);
  assert.equal(Object.keys(rt.store).length, 0);
});

test('Expo runtime: an item that cannot be read is kept, warns, and its secure value starts from its default', async () => {
  const keychain = fakeKeychain({ 'kreft.auth.token': '"old"' });
  // Android throws for an item whose key the lock screen or a backup restore replaced; iOS throws for an
  // item that may be read only while the phone is unlocked.
  keychain.getItemAsync = async (key) => {
    keychain.calls.push(['get', key]);
    if (key in keychain.items) throw new Error('Could not decrypt the value');
    return null;
  };
  const rt = loadExpoRuntime({ secureStore: keychain, secureKeys: ['auth.token'] });
  const lines = await captureConsole(() => rt.__hydrateStore());
  assert.match(lines.join('\n'), /could not be read \(Could not decrypt the value\).*It is kept; to start over, call secure\.delete\('auth\.token'\)/);
  assert.equal(keychain.items['kreft.auth.token'], '"old"', 'the item is kept');
  assert.equal(keychain.calls.some((call) => call[0] === 'delete'), false, 'nothing is deleted');
  let c;
  await captureConsole(async () => {
    c = rt.mount(($, $h) => { $h.secure('token', () => 'none', 'auth.token'); }, {}, 'Home');
    await tick(5);
  });
  assert.equal(c.$.token, 'none');
  await assert.rejects(rt.secure.get('auth.token'), /secure "auth\.token" could not be read/);
  assert.equal(keychain.items['kreft.auth.token'], '"old"');
});

test('Expo runtime: a mistyped "when" on get rejects and never deletes the secret', async () => {
  const keychain = fakeKeychain({ 'kreft.auth.refresh': '"r"' });
  const rt = loadExpoRuntime({ secureStore: keychain });
  const mistyped = { when: 'after-first-unlok' };
  await assert.rejects(rt.secure.get('auth.refresh', null, mistyped), /"when" is "after-first-unlok", but it must be one of/);
  assert.equal(keychain.items['kreft.auth.refresh'], '"r"', 'the item is still there');
  assert.equal(keychain.calls.some((call) => call[0] === 'delete'), false, 'nothing is deleted');
  await rt.secure.set('auth.token', 't');
  await assert.rejects(rt.secure.get('auth.token', null, mistyped), /"when" is "after-first-unlok"/, 'a value in memory is checked too');
  await assert.rejects(rt.secure.has('auth.token', mistyped), /"when" is "after-first-unlok"/);
});

test('Expo runtime: secure.has passes its options, so a biometrics item asks for Face ID', async () => {
  const keychain = fakeKeychain({ 'kreft.vault.key': '"k1"' });
  const rt = loadExpoRuntime({ secureStore: keychain });
  assert.equal(await rt.secure.has('vault.key', { biometrics: true, prompt: 'p' }), true);
  const read = keychain.calls.find((call) => call[0] === 'get');
  assert.deepEqual(read[2], { requireAuthentication: true, authenticationPrompt: 'p' });
});

test('Expo runtime: api sends the token kept in secure storage, and an async token function works too', async () => {
  const seen = [];
  const fetchImpl = async (url, init) => { seen.push(init.headers.Authorization); return { ok: true, status: 200, text: async () => '{}' }; };
  const rt = loadExpoRuntime({ secureStore: fakeKeychain({ 'kreft.auth.token': '"t1"' }), apiUrl: 'https://api.example.test' });
  rt.api.setup({ secureToken: 'auth.token' });
  await rt.withFetch(fetchImpl)(() => rt.api.get('/api/me'));
  await rt.secure.set('auth.token', 't2');
  await rt.withFetch(fetchImpl)(() => rt.api.get('/api/me'));
  await rt.secure.delete('auth.token');
  await rt.withFetch(fetchImpl)(() => rt.api.get('/api/me'));
  assert.deepEqual(seen, ['Bearer t1', 'Bearer t2', undefined], 'read before each request; no header once signed out');
  await rt.withFetch(fetchImpl)(() => rt.api.get('https://other.example.test/x'));
  assert.equal(seen.at(-1), undefined, 'never sent to another address');

  rt.api.setup({ secureToken: null, token: async () => 'from-a-promise' });
  await rt.withFetch(fetchImpl)(() => rt.api.get('/api/me'));
  assert.equal(seen.at(-1), 'Bearer from-a-promise');

  await rt.secure.set('auth.session', { token: 'abc' });
  rt.api.setup({ secureToken: 'auth.session' });
  await assert.rejects(rt.withFetch(fetchImpl)(() => rt.api.get('/api/me')),
    /secure "auth\.session" holds an object, not the token text\. Save the token itself/);
});

test('Expo runtime: api never sends the token to an address that only starts like the server', async () => {
  const seen = {};
  const fetchImpl = async (url, init) => { seen[url] = init.headers.Authorization; return { ok: true, status: 200, text: async () => '{}' }; };
  const rt = loadExpoRuntime({ secureStore: fakeKeychain({ 'kreft.auth.token': '"t1"' }), apiUrl: 'https://api.example.test' });
  rt.api.setup({ secureToken: 'auth.token' });
  const send = (url) => rt.withFetch(fetchImpl)(() => rt.api.get(url));
  await send('https://api.example.test.evil.net/x');
  await send('https://api.example.test@evil.net/x');
  await send('https://api.example.test/x');
  await send('https://API.example.test:443/x');
  await send('/api/me');
  assert.equal(seen['https://api.example.test.evil.net/x'], undefined, 'another host that starts with the same text');
  assert.equal(seen['https://api.example.test@evil.net/x'], undefined, 'a user name before the real host');
  assert.equal(seen['https://api.example.test/x'], 'Bearer t1');
  assert.equal(seen['https://API.example.test:443/x'], 'Bearer t1', 'the same server, written another way');
  assert.equal(seen['https://api.example.test/api/me'], 'Bearer t1', 'a path on the server');
});

test('Expo runtime: api joins a relative path to the server with "/" and sends the token only to that server', async () => {
  const seen = {};
  const fetchImpl = async (url, init) => { seen[url] = init.headers.Authorization; return { ok: true, status: 200, text: async () => '{}' }; };
  const rt = loadExpoRuntime({ secureStore: fakeKeychain({ 'kreft.auth.token': '"t1"' }), apiUrl: 'https://api.example.test' });
  rt.api.setup({ secureToken: 'auth.token' });
  const send = (url) => rt.withFetch(fetchImpl)(() => rt.api.get(url));
  // Joined without a "/", these paths would make another host or port: "https://api.example.test@evil.net/x".
  for (const path of ['@evil.net/x', '.evil.net/x', ':8443/x']) {
    await send(path);
    assert.ok(('https://api.example.test/' + path) in seen, path + ' is a path on the server');
    assert.equal(seen['https://api.example.test/' + path], 'Bearer t1', path + ' stays on the server, so it gets the token');
  }
  for (const url of Object.keys(seen)) assert.equal(new URL(url).origin, 'https://api.example.test', url);
  await send('api/me');
  assert.equal(seen['https://api.example.test/api/me'], 'Bearer t1', 'a path without a leading "/"');
});

test('Expo runtime: on Expo web with no --api-url, api sends the token only to the page\'s own origin', async () => {
  const seen = {};
  const fetchImpl = async (url, init) => { seen[url] = init.headers.Authorization; return { ok: true, status: 200, text: async () => '{}' }; };
  const rt = loadExpoRuntime({ secureStore: fakeKeychain({ 'kreft.auth.token': '"t1"' }) });
  rt.api.setup({ secureToken: 'auth.token' });
  const saved = { document: globalThis.document, location: globalThis.location };
  globalThis.document = {};
  globalThis.location = { href: 'https://app.example.test/home', origin: 'https://app.example.test' };
  try {
    await rt.withFetch(fetchImpl)(() => rt.api.get('//evil.net/x'));
    await rt.withFetch(fetchImpl)(() => rt.api.get('/api/me'));
  } finally {
    globalThis.document = saved.document;
    globalThis.location = saved.location;
    if (saved.location === undefined) delete globalThis.location;
    if (saved.document === undefined) delete globalThis.document;
  }
  assert.ok('//evil.net/x' in seen, 'the request was made');
  assert.equal(seen['//evil.net/x'], undefined, '"//evil.net" is another server, though it has no scheme');
  assert.equal(seen['/api/me'], 'Bearer t1', 'a path on the page\'s own server');
});

test('Expo runtime: a token assigned to a secure state is sent by the very next api call', async () => {
  const seen = [];
  const fetchImpl = async (url, init) => { seen.push(init.headers.Authorization); return { ok: true, status: 200, text: async () => '{}' }; };
  const rt = loadExpoRuntime({ secureStore: fakeKeychain(), secureKeys: ['auth.token'], apiUrl: 'https://api.example.test' });
  await rt.__hydrateStore();
  const c = rt.mount(($, $h) => { $h.secure('token', () => '', 'auth.token'); }, {}, 'Login');
  rt.api.setup({ secureToken: 'auth.token' });
  // No tick in between: an action does `token = data.token` and calls the api on the next line.
  c.$.token = 't9';
  await rt.withFetch(fetchImpl)(() => rt.api.get('/api/me'));
  assert.deepEqual(seen, ['Bearer t9']);
});

test('the Expo compiler collects secure keys, imports secure, and stops on a key the Keychain refuses', () => {
  const { compileScript } = require('../bin/expo/compile-script.js');
  const script = compileScript("secure token = '' as 'auth.token'\nsecure pin = ''\n<view></view>", 'pages/Lock.kreft');
  assert.deepEqual(script.secureKeys, ['auth.token', 'Lock.pin']);
  assert.ok(script.scopeNames.has('token') && script.scopeNames.has('pin'));

  const out = compileKreftToExpo("secure pin = ''\naction forget() { secure.delete('Lock.pin') }\n<view><p>{pin}</p></view>", 'pages/Lock.kreft');
  assert.match(out.code, /import \{[^}]*\bsecure\b[^}]*\} from/);
  assert.match(out.code, /\$h\.secure\("pin", \(\) => \(''\), null\)/);
  assertValidJsx(out.code, 'Lock.js');

  assert.throws(() => compileScript("secure pin = '' as 'vault pin'\n<view></view>", 'pages/Lock.kreft'),
    /secure pin is kept under the key "vault pin", but the Keychain accepts only .* as 'vault-pin'/);
});

test('the Expo compiler warns when a secret is kept with saved, which AsyncStorage writes unencrypted', () => {
  const out = compileKreftToExpo("saved refreshToken = ''\nsaved items = []\n<view></view>", 'pages/Home.kreft');
  assert.equal(out.warnings.length, 1);
  assert.match(out.warnings[0], /pages\/Home\.kreft: saved refreshToken is written to AsyncStorage, which is not encrypted\. .*secure refreshToken = …/);
});

test('kreft expo:build adds expo-secure-store, its config plugin, and the Face ID sentence only for biometrics', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-expo-secure-'));
  try {
    fs.mkdirSync(path.join(dir, 'pages'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'routes'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'routes', 'web.kreft'), "Route.view('/', 'pages/Home.kreft')\n");
    fs.writeFileSync(path.join(dir, 'pages', 'Home.kreft'), "secure token = '' as 'auth.token'\n<view><p k-if=\"token\">In</p></view>\n");
    const outDir = path.join(dir, 'dist-expo');
    const build = () => spawnSync(process.execPath, [CLI, 'build', dir, '--target', 'expo', '--out', outDir], { encoding: 'utf8' });

    let res = build();
    assert.equal(res.status, 0, res.stdout + res.stderr);
    const pkg = JSON.parse(fs.readFileSync(path.join(outDir, 'package.json'), 'utf8'));
    assert.ok(pkg.dependencies['expo-secure-store']);
    let appJson = JSON.parse(fs.readFileSync(path.join(outDir, 'app.json'), 'utf8'));
    assert.deepEqual(appJson.expo.plugins, [['expo-secure-store', { configureAndroidBackup: true }]], 'no Face ID sentence without biometrics');
    const runtime = fs.readFileSync(path.join(outDir, '_kreft', 'runtime.js'), 'utf8');
    assert.match(runtime, /const SECURE_KEYS = \["auth\.token"\];/, 'the key is read before the first screen');
    assertValidJsx(runtime, '_kreft/runtime.js');

    fs.writeFileSync(path.join(dir, 'vault.js'), "export const unlock = () => Kreftjs.secure.get('vault.key', null, { biometrics: true });\n");
    res = build();
    assert.equal(res.status, 0, res.stdout + res.stderr);
    appJson = JSON.parse(fs.readFileSync(path.join(outDir, 'app.json'), 'utf8'));
    assert.match(appJson.expo.plugins[0][1].faceIDPermission, /Face ID/);

    const check = spawnSync(process.execPath, [CLI, 'expo:check', dir, '--strict'], { encoding: 'utf8' });
    assert.equal(check.status, 0, check.stdout + check.stderr);

    fs.writeFileSync(path.join(dir, 'pages', 'Home.kreft'), "secure token = '' as 'auth:token'\n<view></view>\n");
    res = build();
    assert.equal(res.status, 1);
    assert.match(res.stderr, /pages\/Home\.kreft: secure token is kept under the key "auth:token".*as 'auth-token'/);
    assert.doesNotMatch(res.stderr, /\n\s+at /, 'a message, not a stack trace');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Expo runtime: APP_DIRECTION=rtl lays the app out right to left on start; without it, left to right', () => {
  for (const rtl of [true, false]) {
    const calls = [];
    loadExpoRuntime({ rtl, i18n: { allowRTL: (v) => calls.push(['allowRTL', v]), forceRTL: (v) => calls.push(['forceRTL', v]) } });
    // forceRTL(false) also undoes an earlier rtl start, which the phone keeps; a phone set to Arabic still lays out RTL
    assert.deepEqual(calls, [['allowRTL', true], ['forceRTL', rtl]], `rtl: ${rtl}`);
  }
});

test('kreft expo:build with APP_DIRECTION=rtl in .env adds the expo-localization plugin with forcesRTL; without it, nothing', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-expo-rtl-'));
  const env = { ...process.env };
  delete env.APP_DIRECTION;
  try {
    for (const [name, line] of [['rtl-app', 'APP_DIRECTION=rtl\n'], ['ltr-app', '']]) {
      const appDir = path.join(base, name);
      const created = spawnSync(process.execPath, [CLI, 'new', appDir, '--expo', '--empty'], { encoding: 'utf8', env });
      assert.equal(created.status, 0, created.stdout + created.stderr);
      if (line) fs.appendFileSync(path.join(appDir, '.env'), line);
      const built = spawnSync(process.execPath, [CLI, 'expo:build', appDir], { encoding: 'utf8', env });
      assert.equal(built.status, 0, built.stdout + built.stderr);
      const out = path.join(appDir, 'dist-expo');
      const plugins = JSON.parse(fs.readFileSync(path.join(out, 'app.json'), 'utf8')).expo.plugins;
      const localization = plugins.find((p) => Array.isArray(p) && p[0] === 'expo-localization');
      const deps = JSON.parse(fs.readFileSync(path.join(out, 'package.json'), 'utf8')).dependencies;
      const runtime = fs.readFileSync(path.join(out, '_kreft', 'runtime.js'), 'utf8');
      if (line) {
        assert.deepEqual(localization, ['expo-localization', { supportsRTL: true, forcesRTL: true }]);
        assert.ok(deps['expo-localization'], 'the plugin\'s package is installed with the app');
        assert.match(runtime, /I18nManager\.forceRTL\(RTL\)/);
        assert.match(runtime, /^const RTL = true;$/m);
      } else {
        assert.equal(localization, undefined, 'no plugin without APP_DIRECTION=rtl');
        assert.equal(deps['expo-localization'], undefined);
        assert.match(runtime, /^const RTL = false;$/m);
      }
    }
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('kreft expo:build: an APP_DIRECTION that is neither rtl nor ltr stops the build with the line to fix', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-expo-dir-'));
  const env = { ...process.env };
  delete env.APP_DIRECTION;
  try {
    const appDir = path.join(base, 'app');
    assert.equal(spawnSync(process.execPath, [CLI, 'new', appDir, '--expo', '--empty'], { encoding: 'utf8', env }).status, 0);
    fs.appendFileSync(path.join(appDir, '.env'), 'APP_DIRECTION=right\n');
    const built = spawnSync(process.execPath, [CLI, 'expo:build', appDir], { encoding: 'utf8', env });
    assert.equal(built.status, 1, built.stdout + built.stderr);
    assert.match(built.stdout + built.stderr, /APP_DIRECTION=right in \.env: use rtl \(right to left: Arabic, Hebrew, Persian, Urdu\) or ltr\./);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('<edge-fab position bottom> on Expo: end, start, center, right, left, and how far from the bottom (the button the host draws)', () => {
  // The bug: the Expo button had no position, and sat 20 from the right; React Native swaps left and right in a
  // right-to-left app, so in Arabic it was on the left and could not be moved without style={{ … }}.
  const placeOf = (edgeMod, stubRn, props) => {
    const fab = edgeMod.EdgeFabButton(props);
    const st = stubRn.StyleSheet.flatten(fab.props.style({ pressed: false }));
    const keep = (k) => st[k] !== undefined;
    return Object.fromEntries(['right', 'left', 'start', 'end', 'alignSelf', 'bottom'].filter(keep).map((k) => [k, st[k]]));
  };
  const ltr = loadEdgeModule();
  const place = (props) => placeOf(ltr.edgeMod, ltr.stubRn, props);
  assert.deepEqual(place({}), { end: 20, bottom: 24 }, 'end by default: the right in English');
  assert.deepEqual(place({ position: 'start' }), { start: 20, bottom: 24 });
  assert.deepEqual(place({ position: 'center', bottom: 100 }), { alignSelf: 'center', bottom: 100 }, 'center, above a bottom bar');
  assert.deepEqual(place({ position: 'right' }), { right: 20, bottom: 24 });
  assert.deepEqual(place({ position: 'left', bottom: '90' }), { left: 20, bottom: 90 }, 'bottom="90" is a number of points');
  assert.deepEqual(place({ position: 'left', style: { left: 8 } }), { left: 8, bottom: 24 }, 'a style of its own still wins');

  const rtl = loadEdgeModule({ rtl: true });
  const placeRtl = (props) => placeOf(rtl.edgeMod, rtl.stubRn, props);
  // React Native swaps left and right in RTL, so the physical sides are written the other way round
  assert.deepEqual(placeRtl({ position: 'right' }), { left: 20, bottom: 24 }, 'right stays on the right of the screen in Arabic');
  assert.deepEqual(placeRtl({ position: 'left' }), { right: 20, bottom: 24 });
  assert.deepEqual(placeRtl({}), { end: 20, bottom: 24 }, 'end follows the language: the left in Arabic');
});

test('Expo runtime: the <edge-fab> store, and the height of the bottom bar for the button to sit above', () => {
  const rt = loadExpoRuntime();
  const seen = [];
  const stop = rt.__fabs.subscribe((list) => seen.push(list.map((f) => f.icon)));
  const a = {};
  rt.__fabs.set(a, { icon: 'plus' });
  rt.__fabs.set(a, { icon: 'edit' });
  assert.deepEqual(rt.__fabs.list().map((f) => f.icon), ['edit'], 'one page, one button: a new render replaces it');
  rt.__fabs.remove(a);
  rt.__fabs.remove(a);
  assert.deepEqual(seen, [['plus'], ['edit'], []], 'removing twice tells once');
  stop();
  assert.equal(rt.__bottomBars.height(), 0, 'no bar yet');
  rt.__bottomBars.setHeight(84);
  assert.equal(rt.__bottomBars.height(), 84);
});

test('<edge-fab> on Expo floats over the screen from any page: the page registers it while shown, the host draws it', () => {
  // The bug: a page's <edge-fab> floated over the box it was in, so in a list it landed in the middle of the cards.
  const store = new Map();
  const fabs = { list: () => [...store.values()], set: (k, p) => store.set(k, p), remove: (k) => store.delete(k), subscribe: () => () => {} };
  const cleanups = [];
  for (const shown of [true, false]) {
    store.clear();
    const { edgeMod } = loadEdgeModule({
      react: { useContext: () => shown, useEffect: (fn) => { const undo = fn(); if (typeof undo === 'function') cleanups.push(undo); } },
      runtime: { __fabs: fabs },
    });
    const onPress = () => {};
    assert.equal(edgeMod.EdgeFab({ icon: 'plus', position: 'start', onPress }), null, 'it draws nothing where it is written');
    if (shown) {
      assert.deepEqual(fabs.list().map((f) => [f.icon, f.position, f.onPress === onPress]), [['plus', 'start', true]], 'a shown page puts its button in the store');
      cleanups.splice(0).forEach((undo) => undo());
      assert.deepEqual(fabs.list(), [], 'the page leaving takes it away');
    } else {
      assert.deepEqual(fabs.list(), [], 'a kept tab that is hidden shows no button');
    }
  }

  // the host: above the bottom bar by itself, above the home indicator without one, and bottom={…} when given
  const hostWith = (barHeight, list) => {
    const { edgeMod, stubRn } = loadEdgeModule({ runtime: { __fabs: { ...fabs, list: () => list }, __bottomBars: { claimed: () => true, claim: () => () => {}, subscribe: () => () => {}, height: () => barHeight, setHeight: () => {} } } });
    const host = edgeMod.EdgeFabHost();
    const buttons = host ? host.children.flat().filter(Boolean) : [];
    return buttons.map((b) => stubRn.StyleSheet.flatten(edgeMod.EdgeFabButton(b.props).props.style({ pressed: false })).bottom);
  };
  assert.deepEqual(hostWith(84, []), [], 'no button, nothing drawn');
  assert.deepEqual(hostWith(84, [{ icon: 'plus' }]), [108], '24 above an 84-point bottom bar');
  assert.deepEqual(hostWith(0, [{ icon: 'plus' }]), [58], 'no bar: 24 above the 34-point home indicator');
  assert.deepEqual(hostWith(84, [{ icon: 'plus', bottom: 140 }]), [140], 'bottom={140} is kept');
});

test('kreft expo:build: every App.js draws the <edge-fab> host at the top of the app', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-expo-fabhost-'));
  try {
    const appDir = path.join(base, 'app');
    assert.equal(spawnSync(process.execPath, [CLI, 'new', appDir, '--expo', '--empty'], { encoding: 'utf8' }).status, 0);
    const built = spawnSync(process.execPath, [CLI, 'expo:build', appDir], { encoding: 'utf8' });
    assert.equal(built.status, 0, built.stdout + built.stderr);
    const appJs = fs.readFileSync(path.join(appDir, 'dist-expo', 'App.js'), 'utf8');
    assert.match(appJs, /import \{ EdgeFabHost,[^}]*\bEdgeModalHost\b[^}]*\} from '\.\/_kreft\/edge\.js';/);
    assert.match(appJs, /<EdgeFabHost \/>\n\s*<EdgeModalHost \/>/);
    assert.match(fs.readFileSync(path.join(appDir, 'dist-expo', '_kreft', 'edge.js'), 'utf8'), /export function EdgeFabHost\(\)/);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('my-1 on an <edge-card> replaces its default margin, as in CSS: margins and paddings are written side by side', () => {
  // The bug: <edge-card> has marginBottom 14. my-1 became marginVertical 4, and in React Native a side always beats
  // the shorthand, whatever comes later, so my-1 (and my-[6px], m-0, margin: 4px 0) could not bring the cards closer.
  const { resolveTailwindToken } = require('../bin/expo/tailwind-rn.js');
  assert.deepEqual(resolveTailwindToken('my-1'), { marginTop: 4, marginBottom: 4 });
  assert.deepEqual(resolveTailwindToken('my-[6px]'), { marginTop: 6, marginBottom: 6 });
  assert.deepEqual(resolveTailwindToken('m-0'), { marginTop: 0, marginRight: 0, marginBottom: 0, marginLeft: 0 });
  assert.deepEqual(resolveTailwindToken('px-[10px]'), { paddingLeft: 10, paddingRight: 10 });
  assert.deepEqual(resolveTailwindToken('mt-3'), { marginTop: 12 });

  // the card's own default loses to it
  const { edgeMod, stubRn } = loadEdgeModule();
  const card = stubRn.StyleSheet.flatten(edgeMod.EdgeCard({ style: resolveTailwindToken('my-1') }).props.style);
  assert.equal(card.marginBottom, 4, 'the card\'s marginBottom 14 is replaced');

  // Tailwind's order, whatever the order in class="": m-, then mx-/my-, then one side
  const { code } = compileKreftToExpo('<view>\n  <edge-card class="mt-4 my-1 m-2"></edge-card>\n</view>\n', 'pages/Cards.kreft');
  const style = JSON.parse(code.match(/"__s0": (\{[\s\S]*?\})/)[1]);
  assert.deepEqual(style, { marginTop: 16, marginRight: 8, marginBottom: 4, marginLeft: 8 });

  // the same in the running app, for :class
  const rt = loadExpoRuntime();
  const flat = Object.assign({}, ...rt.__resolveClass(null, 'mt-4 my-1 m-2', {}));
  assert.deepEqual(flat, { marginTop: 16, marginRight: 8, marginBottom: 4, marginLeft: 8 });

  // and a CSS shorthand in a <style> block
  const { compileStyles } = require('../bin/expo/compile-style.js');
  const { styles } = compileStyles([{ css: '.c { margin: 4px 0; padding: 12px 16px 8px; }', scoped: false }], 'Cards.kreft');
  assert.deepEqual(styles.c, { marginTop: 4, marginRight: 0, marginBottom: 4, marginLeft: 0, paddingTop: 12, paddingRight: 16, paddingBottom: 8, paddingLeft: 16 });
});

/* ---- ownership: what a screen's script starts stops when the screen goes away (as in the browser) ---- */

test('Expo build: a script\'s timers, requests and sockets are taken from the screen, not the globals', () => {
  const { compileKreftToExpo } = require('../bin/expo/index.js');
  const result = compileKreftToExpo(`state ticks = 0
const load = () => fetch('/api/posts')
on ready { setInterval(() => { ticks++ }, 1000); window.setTimeout(() => {}, 1) }
<view><Text>{ticks}</Text></view>`, 'Clock.kreft');
  assert.match(result.code, /useKreft\(\(\$, \$h\) => \{\n\s+const \{ setInterval, fetch \} = \$h\.own;/);
  const { ownedNamesLine } = require('../bin/expo/compile-script.js');
  assert.equal(ownedNamesLine("const fetch = (u) => u; fetch('/api/x')"), '', 'a name the script declares is its own');
  assert.equal(ownedNamesLine("// setTimeout later\nconst url = '/api/users'"), '', 'comments and quoted text do not count');
  assert.equal(ownedNamesLine('api.get(path); new WebSocket(address)'), 'const { api, WebSocket } = $h.own;');
});

test('Expo runtime: a screen\'s setInterval and setTimeout stop when it is removed; one asked for after does not start', async () => {
  const rt = loadExpoRuntime();
  let ticks = 0;
  let late = false;
  let own = null;
  const warnings = [];
  const c = rt.mount(($, $h) => {
    own = $h.own;
    own.setInterval(() => { ticks++; }, 5);
    own.setTimeout(() => { late = true; }, 40);
  }, {}, 'Clock');
  await tick(25);
  assert.ok(ticks >= 2, 'the interval ran while the screen was shown');
  c.unmount();
  const ticksAtRemoval = ticks;
  await tick(40);
  assert.equal(ticks, ticksAtRemoval, 'the interval stopped with the screen');
  assert.equal(late, false, 'the waiting timeout was cancelled');
  const warn = console.warn;
  console.warn = (...a) => warnings.push(a.join(' '));
  try { assert.equal(own.setTimeout(() => { late = true; }, 0), 0); } finally { console.warn = warn; }
  await tick(5);
  assert.equal(late, false);
  assert.match(warnings.join('\n'), /Clock: setTimeout was called after the screen was removed/);
});

test('Expo runtime: a screen\'s fetch and api requests are aborted when it is removed', async () => {
  const rt = loadExpoRuntime({ apiUrl: 'https://example.test' });
  const ended = [];
  // Like a real fetch: an aborted signal stops it, also one aborted before it was called.
  const slowFetch = (url, init) => new Promise((resolve, reject) => {
    const abort = () => {
      clearTimeout(answer);
      ended.push(url + ' aborted');
      const error = new Error('aborted');
      error.name = 'AbortError';
      reject(error);
    };
    const answer = setTimeout(() => { ended.push(url + ' answered'); resolve({ ok: true, status: 200, text: async () => '{}' }); }, 40);
    if (init.signal.aborted) abort();
    else init.signal.addEventListener('abort', abort);
  });
  const prev = globalThis.fetch;
  globalThis.fetch = slowFetch;
  try {
    let own = null;
    const c = rt.mount(($, $h) => { own = $h.own; }, {}, 'Feed');
    const fromFetch = own.fetch('https://example.test/raw').catch((error) => error.name);
    const fromApi = own.api.get('/api/posts').catch((error) => error.cancelled);
    c.unmount();
    assert.equal(await fromFetch, 'AbortError');
    assert.equal(await fromApi, true, 'a cancelled api request is an ApiError with cancelled: true');
    assert.deepEqual(ended.sort(), ['https://example.test/api/posts aborted', 'https://example.test/raw aborted']);
  } finally {
    globalThis.fetch = prev;
  }
});
