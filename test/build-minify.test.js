// kreft build minifies kreftjs.js when esbuild is installed; --no-minify copies it as it is
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const CLI = path.join(__dirname, '..', 'bin', 'kreftjs.js');
const RUNTIME = path.join(__dirname, '..', 'kreftjs.js');
let hasEsbuild = true;
try { require.resolve('esbuild', { paths: [path.join(__dirname, '..'), process.cwd()] }); } catch (_) { hasEsbuild = false; }

function build(...flags) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-minify-'));
  fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html><html><head><base href="/"></head><body><div id="app"></div><script src="kreftjs.js"></script><script>Kreftjs.app("App.kreft").mount("#app")</script></body></html>');
  fs.writeFileSync(path.join(dir, 'App.kreft'), '<view><p>hi</p></view>\n');
  const out = path.join(dir, 'out');
  const r = spawnSync(process.execPath, [CLI, 'build', dir, '--out', out, ...flags], { encoding: 'utf8' });
  assert.strictEqual(r.status, 0, r.stdout + r.stderr);
  return { dir, file: path.join(out, 'kreftjs.js') };
}

test('build --no-minify copies kreftjs.js as it is, with only its target written in', () => {
  const { dir, file } = build('--no-minify');
  const stamped = fs.readFileSync(RUNTIME, 'utf8').replace(/const BUILD_TARGET = '';[^\n]*/, 'const BUILD_TARGET = "web"; // written by kreft build --target');
  try { assert.strictEqual(fs.readFileSync(file, 'utf8'), stamped); }
  finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('build minifies kreftjs.js when esbuild is installed (and it still defines Kreftjs)', { skip: !hasEsbuild && 'esbuild is not installed' }, () => {
  const { dir, file } = build();
  try {
    const min = fs.readFileSync(file, 'utf8');
    assert.ok(min.length < fs.statSync(RUNTIME).size * 0.6, 'at least 40% smaller');
    assert.match(min, /Kreftjs/);
    assert.doesNotThrow(() => new Function(min), 'the minified file is valid JavaScript');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('build minifies app.js, pages/*.js, CSS, excludes tests/, and --obfuscate encodes JS payloads', { skip: !hasEsbuild && 'esbuild is not installed' }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-hardening-'));
  try {
    fs.mkdirSync(path.join(dir, 'pages'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'tests', 'pages'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html><html><head><base href="/"><link rel="stylesheet" href="theme.css"></head><body><div id="app"></div><script src="kreftjs.js"></script><script>Kreftjs.app("App.kreft").mount("#app")</script></body></html>');
    fs.writeFileSync(path.join(dir, 'App.kreft'), '<view><p>hello</p></view>\n');
    fs.writeFileSync(path.join(dir, 'pages', 'Secret.kreft'), '/* secret page comment */\nstate label = "SUPER_READABLE_MARKER"\n<view><p>{label}</p></view>\n');
    fs.writeFileSync(path.join(dir, 'tests', 'pages', 'OnlyInDev.kreft'), '<view><p>dev-only-test-page</p></view>\n');
    fs.writeFileSync(path.join(dir, 'theme.css'), '/* big comment */\nbody {\n  color: #ffffff;\n}\n');

    const out1 = path.join(dir, 'dist1');
    const r1 = spawnSync(process.execPath, [CLI, 'build', dir, '--out', out1], { encoding: 'utf8' });
    assert.strictEqual(r1.status, 0, r1.stdout + r1.stderr);
    assert.ok(!fs.existsSync(path.join(out1, 'tests')), 'tests/ is excluded from production dist');
    assert.ok(!fs.readFileSync(path.join(out1, 'app.js'), 'utf8').includes('dev-only-test-page'), 'tests/ is not compiled into app.js');
    assert.ok(!fs.readFileSync(path.join(out1, 'pages', 'Secret.js'), 'utf8').includes('secret page comment'), 'comments stripped from minified page chunk');
    assert.ok(!fs.readFileSync(path.join(out1, 'theme.css'), 'utf8').includes('big comment'), 'CSS comments stripped and minified');

    const out2 = path.join(dir, 'dist2');
    const r2 = spawnSync(process.execPath, [CLI, 'build', dir, '--out', out2, '--obfuscate'], { encoding: 'utf8' });
    assert.strictEqual(r2.status, 0, r2.stdout + r2.stderr);
    const obfPage = fs.readFileSync(path.join(out2, 'pages', 'Secret.js'), 'utf8');
    assert.ok(!obfPage.includes('SUPER_READABLE_MARKER'), '--obfuscate encodes page strings');
    assert.doesNotThrow(() => new Function(obfPage), 'obfuscated page chunk is valid JavaScript');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('build --stealth hides runtime filename, window.Kreftjs, version, data-kreft-* attrs, and Kreft banners', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-stealth-'));
  try {
    fs.writeFileSync(path.join(dir, 'kreftjs.js'), fs.readFileSync(RUNTIME, 'utf8'));
    fs.writeFileSync(path.join(dir, 'kreftjs-native.js'), '/* Kreft native bridge */\n(function(g){ g.Kreftjs && (g.Kreftjs.native = { ok: true }); })(window);\n');
    fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html><html><head><base href="/"></head><body><div id="app"></div><script src="kreftjs.js"></script><script src="kreftjs-native.js"></script><script>Kreftjs.app("App.kreft").mount("#app")</script></body></html>');
    fs.writeFileSync(path.join(dir, 'App.kreft'), '<view><p>stealth</p></view>\n');
    const out = path.join(dir, 'out');
    const r = spawnSync(process.execPath, [CLI, 'build', dir, '--out', out, '--stealth', '--no-minify'], { encoding: 'utf8' });
    assert.strictEqual(r.status, 0, r.stdout + r.stderr);
    assert.ok(!fs.existsSync(path.join(out, 'kreftjs.js')), 'kreftjs.js must not exist in stealth output');
    assert.ok(!fs.existsSync(path.join(out, 'kreftjs-native.js')), 'kreftjs-native.js must not exist in stealth output');
    const vendor = fs.readdirSync(out).find((f) => /^vendor\.[0-9a-f]{8}\.js$/.test(f));
    const bridge = fs.readdirSync(out).find((f) => /^bridge\.[0-9a-f]{8}\.js$/.test(f));
    assert.ok(vendor, 'neutral hashed vendor.<hash>.js is written');
    assert.ok(bridge, 'neutral hashed bridge.<hash>.js is written');
    const html = fs.readFileSync(path.join(out, 'index.html'), 'utf8');
    assert.ok(html.includes(`<script src="${vendor}"></script>`), 'index.html loads vendor.<hash>.js');
    assert.ok(html.includes(`<script src="${bridge}"></script>`), 'index.html loads bridge.<hash>.js');
    assert.ok(!html.includes('kreftjs.js'), 'index.html has no kreftjs.js reference');
    assert.ok(!html.includes('kreftjs-native.js'), 'index.html has no kreftjs-native.js reference');
    assert.ok(!html.includes('data-kreft'), 'index.html uses neutral data-v-* attributes');
    assert.ok(html.includes('data-v-presets'), 'index.html has data-v-presets');
    const vendorCode = fs.readFileSync(path.join(out, vendor), 'utf8');
    assert.ok(!vendorCode.startsWith('/*!'), 'Kreft license/version banner comment is stripped');
    assert.ok(!vendorCode.includes('global.Kreftjs ='), 'window.Kreftjs is not exposed globally');
    assert.ok(vendorCode.includes('global.__appRt = Kreftjs;'), 'runtime binds to neutral internal __appRt');
    assert.ok(vendorCode.includes("const VERSION = '';"), 'runtime version string is cleared');
    assert.ok(!vendorCode.includes('data-kreft'), 'runtime DOM attributes are neutralized');
    assert.doesNotThrow(() => new Function(vendorCode), 'vendor.<hash>.js is valid JavaScript');
    const mainCode = fs.readFileSync(path.join(out, 'main.js'), 'utf8');
    assert.ok(mainCode.includes('window.__appRt'), 'main.js binds to window.__appRt');
    assert.doesNotThrow(() => new Function(mainCode), 'main.js is valid JavaScript');
    assert.ok(!fs.readFileSync(path.join(out, 'app.js'), 'utf8').includes('Built by kreft build'), 'app.js banner stripped');
    assert.ok(!fs.readFileSync(path.join(out, 'app.js'), 'utf8').includes('window.Kreftjs'), 'app.js uses window.__appRt');
    assert.ok(!fs.readFileSync(path.join(out, 'app.css'), 'utf8').includes('Kreft k-animate'), 'app.css banner stripped');
    assert.ok(!fs.readFileSync(path.join(out, '.htaccess'), 'utf8').includes('Written by kreft build'), '.htaccess banner stripped');
    // Desktop Electron template strips Electron/<version> from default User-Agent
    const electronMain = fs.readFileSync(path.join(__dirname, '..', 'templates', 'desktop', 'electron-main.js'), 'utf8');
    assert.match(electronMain, /replace\(\/\\s\*Electron\\\/\[\^\\s\]\+\/gi,\s*''\)/, 'Electron strips Electron/<version> from default User-Agent');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('kreftjs.config.json build.stealth enables stealth automatically and --no-stealth overrides it', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-stealth-cfg-'));
  try {
    fs.writeFileSync(path.join(dir, 'package.json'), '{"name":"stealth-cfg"}\n');
    fs.writeFileSync(path.join(dir, 'kreftjs.config.json'), JSON.stringify({ build: { stealth: true } }) + '\n');
    fs.writeFileSync(path.join(dir, 'kreftjs.js'), fs.readFileSync(RUNTIME, 'utf8'));
    fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html><html><head><base href="/"></head><body><div id="app"></div><script src="kreftjs.js"></script><script>Kreftjs.app("App.kreft").mount("#app")</script></body></html>');
    fs.writeFileSync(path.join(dir, 'App.kreft'), '<view><p>auto-stealth</p></view>\n');

    const out1 = path.join(dir, 'out1');
    const r1 = spawnSync(process.execPath, [CLI, 'build', dir, '--out', out1, '--no-minify'], { encoding: 'utf8' });
    assert.strictEqual(r1.status, 0, r1.stdout + r1.stderr);
    assert.ok(!fs.existsSync(path.join(out1, 'kreftjs.js')), 'config build.stealth hides kreftjs.js automatically');
    assert.ok(fs.readdirSync(out1).some((f) => /^vendor\.[0-9a-f]{8}\.js$/.test(f)), 'vendor.<hash>.js generated automatically');

    const out2 = path.join(dir, 'out2');
    const r2 = spawnSync(process.execPath, [CLI, 'build', dir, '--out', out2, '--no-minify', '--no-stealth'], { encoding: 'utf8' });
    assert.strictEqual(r2.status, 0, r2.stdout + r2.stderr);
    assert.ok(fs.existsSync(path.join(out2, 'kreftjs.js')), '--no-stealth overrides config build.stealth');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('a build without esbuild says that it did not minify, and how to install esbuild; --no-minify and a build with esbuild say nothing', () => {
  // a preload file that hides esbuild from Node, as in a new app, where only kreftjs is installed
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-no-esbuild-'));
  const hide = path.join(dir, 'hide-esbuild.js');
  fs.writeFileSync(hide, "const Module = require('module');\nconst resolve = Module._resolveFilename;\n" +
    "Module._resolveFilename = function (request, ...rest) {\n  if (request === 'esbuild') { const e = new Error('Cannot find module esbuild'); e.code = 'MODULE_NOT_FOUND'; throw e; }\n" +
    '  return resolve.call(this, request, ...rest);\n};\n');
  const site = path.join(dir, 'site');
  fs.mkdirSync(site);
  fs.writeFileSync(path.join(site, 'index.html'), '<!doctype html><html><head><base href="/"></head><body><div id="app"></div><script src="kreftjs.js"></script><script>Kreftjs.app("App.kreft").mount("#app")</script></body></html>');
  fs.writeFileSync(path.join(site, 'App.kreft'), '<view><p>hi</p></view>\n');
  const run = (pre, ...flags) => {
    const r = spawnSync(process.execPath, [...pre, CLI, 'build', site, '--out', path.join(dir, 'out'), ...flags], { encoding: 'utf8' });
    assert.strictEqual(r.status, 0, r.stdout + r.stderr);
    return r.stdout + r.stderr;
  };
  try {
    const without = run(['--require', hide]);
    assert.match(without, /Not minified: esbuild is not installed/, 'the build says it did not minify');
    assert.match(without, /kreft add -D esbuild/, 'and how to fix it');
    assert.doesNotMatch(run(['--require', hide], '--no-minify'), /Not minified/, '--no-minify asked for it: nothing to say');
    if (hasEsbuild) assert.doesNotMatch(run([]), /Not minified/, 'with esbuild the files are minified: nothing to say');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
