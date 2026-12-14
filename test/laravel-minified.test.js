'use strict';
// `kreft init laravel` copies minified kreftjs.js and kreft-bridge.js into the app when the package has up-to-date
// minified copies (bin/integrations/minified.js, written by scripts/minify-runtime.js when the package is packed).
// Laravel for Rust and Laravel for Go serve public/ without compression: the readable files cost about 480 KB on every
// first visit. These tests minify copies in a temporary folder, never in the checkout, which other tests read at the
// same time.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const { ROOT, FILES, header, isFresh, fileToCopy } = require('../bin/integrations/minified.js');
const { installRuntime } = require('../bin/integrations/laravel-assets.js');
const { minifyAll } = require('../scripts/minify-runtime.js');

function tempDir(t, name) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `kreft-${name}-`));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

// A folder with copies of kreftjs.js and kreft-bridge.js at their package paths, and their minified copies.
// Returns minified.js's filesIn() for it: { 'kreftjs.js': { source, minified }, 'kreft-bridge.js': … }.
function minifiedPackage(t) {
  const dir = tempDir(t, 'minified-package');
  for (const { source } of Object.values(FILES)) {
    fs.mkdirSync(path.dirname(path.join(dir, source)), { recursive: true });
    fs.copyFileSync(path.join(ROOT, source), path.join(dir, source));
  }
  return minifyAll(dir, { quiet: true });
}

// Runs installRuntime and returns what it printed.
function install(appDir, from) {
  const printed = [];
  const log = console.log;
  console.log = (...args) => printed.push(args.join(' '));
  try {
    installRuntime(appDir, 'js', { force: false, created: [], skipped: [], updated: [], removed: [] }, from);
  } finally {
    console.log = log;
  }
  return printed.join('\n');
}

const read = (file) => fs.readFileSync(file, 'utf8');

test('a minified copy is used only while it was made from the file as it is now', (t) => {
  const dir = tempDir(t, 'fresh');
  const file = { source: path.join(dir, 'kreftjs.js'), minified: path.join(dir, 'kreftjs.min.js') };

  fs.writeFileSync(file.source, 'var a = 1;\n');
  assert.equal(isFresh(file), false, 'no copy yet');
  assert.equal(fileToCopy(file), file.source);

  fs.writeFileSync(file.minified, header('kreftjs.js', 'var a = 1;\n') + 'var a=1;');
  assert.equal(isFresh(file), true);
  assert.equal(fileToCopy(file), file.minified);

  fs.writeFileSync(file.source, 'var a = 2;\n');
  assert.equal(isFresh(file), false, 'the file changed after the copy was made');
  assert.equal(fileToCopy(file), file.source);
});

test('the minified runtime and bridge are smaller than half the readable ones together', (t) => {
  const pkg = minifiedPackage(t);
  const files = Object.values(pkg);
  const readable = files.reduce((sum, file) => sum + fs.statSync(file.source).size, 0);
  const minified = files.reduce((sum, file) => sum + fs.statSync(file.minified).size, 0);
  assert.ok(minified < readable / 2, `${minified} bytes minified, ${readable} readable`);
});

test('the minified runtime has the same public API as the readable one', (t) => {
  const pkg = minifiedPackage(t);
  const names = (file) => Object.keys(require(file)).sort();
  assert.deepEqual(names(pkg['kreftjs.js'].minified), names(path.join(ROOT, 'kreftjs.js')));
});

test('the minified bridge passes the bridge redirect tests', (t) => {
  const pkg = minifiedPackage(t);
  // Without NODE_TEST_CONTEXT, the child reports on its own stdout instead of to this test runner.
  const { NODE_TEST_CONTEXT, ...env } = process.env;
  const run = spawnSync(process.execPath, [
    '--test', '--test-reporter=tap', path.join(__dirname, 'laravel-bridge-redirects.test.js'),
  ], { encoding: 'utf8', env: { ...env, KREFT_TEST_BRIDGE: pkg['kreft-bridge.js'].minified } });
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.match(run.stdout, /# pass [1-9]/);
  assert.match(run.stdout, /# fail 0/);
});

test('kreft init laravel copies the minified runtime and bridge when they are up to date', (t) => {
  const pkg = minifiedPackage(t);
  const app = tempDir(t, 'minified-app');
  const printed = install(app, pkg);
  assert.equal(read(path.join(app, 'public', 'js', 'kreftjs.js')), read(pkg['kreftjs.js'].minified));
  assert.equal(read(path.join(app, 'public', 'js', 'kreft-bridge.js')), read(pkg['kreft-bridge.js'].minified));
  assert.doesNotMatch(printed, /readable/);
});

test('kreft init laravel copies the readable file, and says so, when its minified copy is out of date', (t) => {
  const pkg = minifiedPackage(t);
  fs.appendFileSync(pkg['kreftjs.js'].source, '\n// changed after it was minified\n');
  const app = tempDir(t, 'stale-app');
  const printed = install(app, pkg);
  assert.equal(read(path.join(app, 'public', 'js', 'kreftjs.js')), read(pkg['kreftjs.js'].source));
  assert.equal(read(path.join(app, 'public', 'js', 'kreft-bridge.js')), read(pkg['kreft-bridge.js'].minified), 'the bridge copy is still up to date');
  assert.match(printed, /Copying the readable kreftjs\.js: .*\n.*node scripts\/minify-runtime\.js/);
});
