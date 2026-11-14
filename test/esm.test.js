'use strict';
// kreftjs.mjs: the runtime as an ES module (import { state } from 'kreftjs'), generated from kreftjs.js.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const pkg = require('../package.json');

test('kreftjs.mjs and the named exports in kreftjs.d.ts are up to date with kreftjs.js', () => {
  const stale = require('../bin/esm.js').run(true);
  assert.deepEqual(stale, [], 'run: node bin/esm.js');
});

test('package.json: import gets the ES module, require the classic file, and only the runtime has side effects', () => {
  assert.equal(pkg.module, 'kreftjs.mjs');
  assert.equal(pkg.exports['.'].import, './kreftjs.mjs');
  assert.equal(pkg.exports['.'].require, './kreftjs.js');
  assert.ok(pkg.files.includes('kreftjs.mjs'), 'kreftjs.mjs is published');
  // the runtime sets window.Kreftjs and adds small helpers for old phones on load: a bundler must keep it
  assert.ok(Array.isArray(pkg.sideEffects) && pkg.sideEffects.includes('./kreftjs.js') && pkg.sideEffects.includes('./kreftjs.mjs'));
  assert.match(pkg.scripts.prepublishOnly, /bin\/esm\.js --check/);
});

const node = (code) => spawnSync(process.execPath, ['--input-type=module', '-e', code], { cwd: ROOT, encoding: 'utf8' });

test('import: default and named exports are the same runtime, and window.Kreftjs is set', () => {
  const r = node(`
    const m = await import(${JSON.stringify(path.join(ROOT, 'kreftjs.mjs'))});
    const s = m.state({ n: 1 });
    console.log(JSON.stringify({ named: typeof m.app, same: m.app === m.default.app && m.state === m.default.state, global: globalThis.Kreftjs === m.default, n: s.n, version: m.version, esc: m.escapeHtml('<b>') }));
  `);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout), { named: 'function', same: true, global: true, n: 1, version: pkg.version, esc: '&lt;b&gt;' });
});

test('import after a <script src="kreftjs.js">: one copy, so state is shared', () => {
  const r = node(`
    import { createRequire } from 'module';
    const classic = createRequire(import.meta.url)(${JSON.stringify(path.join(ROOT, 'kreftjs.js'))});
    const m = await import(${JSON.stringify(path.join(ROOT, 'kreftjs.mjs'))});
    console.log(String(m.default === classic && m.store === classic.store)); // a string: a terminal colours a printed boolean
  `);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout.trim(), 'true');
});
