const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const mobile = require(path.join(root, 'bin', 'mobile.js'));

function loadNativeBridge(env = {}) {
  const listeners = {};
  const attrs = {};
  const styleProps = {};
  const classes = new Set();
  const docEl = {
    classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c), toggle: (c, v) => (v ? classes.add(c) : classes.delete(c)) },
    setAttribute: (k, v) => { attrs[k] = String(v); },
    getAttribute: (k) => attrs[k] || null,
    style: { setProperty: (k, v) => { styleProps[k] = String(v); } },
  };
  const doc = {
    readyState: 'complete',
    documentElement: docEl,
    body: {
      setAttribute: () => {},
      appendChild: () => {},
    },
    addEventListener: () => {},
    createElement: () => ({ style: {}, className: '', setAttribute: () => {}, remove: () => {} }),
    getElementById: () => null,
    querySelector: () => null,
  };
  const win = {
    document: doc,
    innerWidth: env.width || 390,
    innerHeight: env.height || 844,
    screen: { width: env.width || 390, height: env.height || 844 },
    devicePixelRatio: 2,
    viewport: env.segments ? { segments: env.segments } : undefined,
    navigator: {
      userAgent: 'Mozilla/5.0',
      language: 'en-US',
      devicePosture: env.posture ? { type: env.posture, addEventListener: () => {} } : undefined,
    },
    addEventListener: (ev, fn) => { (listeners[ev] = listeners[ev] || []).push(fn); },
    getComputedStyle: () => ({ paddingTop: '0', paddingRight: '0', paddingBottom: '0', paddingLeft: '0' }),
    Kreftjs: { store: (_n, obj) => obj },
    setTimeout,
    clearTimeout,
  };
  win.window = win;
  win.globalThis = win;

  const src = fs.readFileSync(path.join(root, 'templates', 'mobile', 'kreftjs-native.js'), 'utf8');
  vm.runInNewContext(src, win, { filename: 'kreftjs-native.js' });
  return { win, native: win.Kreftjs.native, attrs, styleProps, listeners };
}

test('Kreftjs.native.display detects phone, tablet, and window size classes', () => {
  const phone = loadNativeBridge({ width: 390, height: 844 });
  assert.strictEqual(phone.native.display.isPhone(), true);
  assert.strictEqual(phone.native.display.isTablet(), false);
  assert.strictEqual(phone.native.display.sizeClass(), 'compact');
  assert.strictEqual(phone.attrs['data-edge-form'], 'phone');
  assert.strictEqual(phone.attrs['data-edge-dual'], 'none');

  const tablet = loadNativeBridge({ width: 1024, height: 768 });
  assert.strictEqual(tablet.native.display.isTablet(), true);
  assert.strictEqual(tablet.native.display.isPhone(), false);
  assert.strictEqual(tablet.native.display.sizeClass(), 'expanded');
  assert.strictEqual(tablet.attrs['data-edge-form'], 'tablet');
  assert.strictEqual(tablet.attrs['data-edge-size'], 'expanded');
});

test('Kreftjs.native.display computes vertical hinge for book-mode foldables and emits displaychange', () => {
  const ctx = loadNativeBridge({
    width: 884,
    height: 1104,
    posture: 'folded',
    segments: [
      { left: 0, top: 0, width: 430, height: 1104 },
      { left: 454, top: 0, width: 430, height: 1104 },
    ],
  });
  const info = ctx.native.display.info();
  assert.strictEqual(info.dualScreen, true);
  assert.strictEqual(info.folded, true);
  assert.strictEqual(info.formFactor, 'tablet');
  assert.strictEqual(info.hinge.orientation, 'vertical');
  assert.strictEqual(info.hinge.width, 24);
  assert.strictEqual(ctx.attrs['data-edge-dual'], 'vertical');
  assert.strictEqual(ctx.styleProps['--edge-hinge-width'], '24px');
  assert.strictEqual(ctx.styleProps['--edge-pane-1'], '430px');
  assert.strictEqual(ctx.styleProps['--edge-pane-2'], '430px');

  let changed = null;
  ctx.native.display.onChange((d) => { changed = d; });
  ctx.win.innerWidth = 390;
  ctx.win.innerHeight = 844;
  ctx.win.viewport = undefined;
  ctx.win.navigator.devicePosture.type = 'continuous';
  ctx.native.display.refresh();
  assert.ok(changed, 'displaychange event fires when folding to cover screen');
  assert.strictEqual(changed.formFactor, 'phone');
  assert.strictEqual(changed.dualScreen, false);
});

test('Kreftjs.native.display computes horizontal hinge for tabletop flip foldables', () => {
  const ctx = loadNativeBridge({
    width: 412,
    height: 915,
    posture: 'folded',
    segments: [
      { left: 0, top: 0, width: 412, height: 445 },
      { left: 0, top: 470, width: 412, height: 445 },
    ],
  });
  const hinge = ctx.native.display.hinge();
  assert.strictEqual(hinge.orientation, 'horizontal');
  assert.strictEqual(hinge.height, 25);
  assert.strictEqual(ctx.attrs['data-edge-dual'], 'horizontal');
  assert.strictEqual(ctx.styleProps['--edge-hinge-height'], '25px');
});

test('edge.css and EdgeShell include tablet, rail, and foldable viewport-segment styles', () => {
  const css = fs.readFileSync(path.join(root, 'templates', 'mobile', 'edge.css'), 'utf8');
  assert.match(css, /\.edge-container\b/);
  assert.match(css, /\.edge-split\b/);
  assert.match(css, /\.edge-grid-adaptive\b/);
  assert.match(css, /\.edge-rail\b/);
  assert.match(css, /horizontal-viewport-segments:\s*2/);
  assert.match(css, /vertical-viewport-segments:\s*2/);

  const shell = fs.readFileSync(path.join(root, 'templates', 'mobile', 'edge', 'EdgeShell.kreft'), 'utf8');
  assert.match(shell, /<slot name="rail"><\/slot>/);
});

test('syncLargeScreenSupport patches AndroidManifest.xml and iOS Info.plist idempotently', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-fold-'));
  const manifestDir = path.join(dir, 'android', 'app', 'src', 'main');
  const plistDir = path.join(dir, 'ios', 'App', 'App');
  fs.mkdirSync(manifestDir, { recursive: true });
  fs.mkdirSync(plistDir, { recursive: true });

  const manifestFile = path.join(manifestDir, 'AndroidManifest.xml');
  fs.writeFileSync(manifestFile, [
    '<manifest xmlns:android="http://schemas.android.com/apk/res/android">',
    '  <application>',
    '    <activity android:name=".MainActivity" android:configChanges="orientation|keyboardHidden">',
    '    </activity>',
    '  </application>',
    '</manifest>',
  ].join('\n'));

  const plistFile = path.join(plistDir, 'Info.plist');
  fs.writeFileSync(plistFile, [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<plist version="1.0"><dict>',
    '\t<key>CFBundleName</key>',
    '\t<string>Demo</string>',
    '</dict></plist>',
  ].join('\n'));

  const first = mobile.syncLargeScreenSupport(dir);
  assert.deepStrictEqual(first, { android: true, ios: true });

  const xml = fs.readFileSync(manifestFile, 'utf8');
  assert.match(xml, /android:resizeableActivity="true"/);
  assert.match(xml, /screenSize/);
  assert.match(xml, /smallestScreenSize/);
  assert.match(xml, /screenLayout/);
  assert.match(xml, /density/);

  const plist = fs.readFileSync(plistFile, 'utf8');
  assert.match(plist, /<key>UIRequiresFullScreen<\/key>\s*<false\/>/);
  assert.match(plist, /<key>UISupportedInterfaceOrientations<\/key>/);
  assert.match(plist, /<key>UISupportedInterfaceOrientations~ipad<\/key>/);
  assert.match(plist, /UIInterfaceOrientationLandscapeRight/);

  const second = mobile.syncLargeScreenSupport(dir);
  assert.deepStrictEqual(second, { android: false, ios: false });
  fs.rmSync(dir, { recursive: true, force: true });
});

test('Kreftjs.native.display detects unfolded iPhone Duo inner screen and sets data-edge-unfolded', () => {
  const ctx = loadNativeBridge({ width: 760, height: 840 });
  assert.strictEqual(ctx.native.display.isUnfolded(), true);
  assert.strictEqual(ctx.native.display.isTablet(), true);
  assert.strictEqual(ctx.attrs['data-edge-unfolded'], 'true');

  ctx.win.innerWidth = 390;
  ctx.win.innerHeight = 844;
  ctx.native.display.refresh();
  assert.strictEqual(ctx.native.display.isUnfolded(), false);
  assert.strictEqual(ctx.attrs['data-edge-unfolded'], 'false');
});
