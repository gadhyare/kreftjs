'use strict';
// Lightweight Bun runtime compatibility: CLI, bun:sqlite, safe ESM check (no execution), build, and bun.lock secrecy.
// Skipped automatically on machines without Bun installed.   Run: npm test
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const KREFT = path.join(__dirname, '..', 'bin', 'kreftjs.js');
const hasBun = spawnSync('bun', ['--version'], { encoding: 'utf8' }).status === 0;
const needBun = hasBun ? {} : { skip: 'Bun is not installed on this machine' };
const runBun = (args, cwd) => spawnSync('bun', [KREFT, ...args], { cwd, encoding: 'utf8', input: '' });

test('kreft new --bun configures package.json and next-steps output for Bun', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-bun-flag-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const r = spawnSync(process.execPath, [KREFT, 'new', 'bun-app', '--bun', '--js', '--no-auth'], { cwd: dir, encoding: 'utf8', input: '' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /bun install/);
  assert.match(r.stdout, /bun run dev/);
  const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'bun-app', 'package.json'), 'utf8'));
  assert.equal(pkg.scripts.start, 'bun server.js');
  assert.equal(pkg.engines.bun, '>=1.1');
});

test('Bun runs kreft new, map, build, and migrate (bun:sqlite), and keeps bun.lock out of dist/', needBun, (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-bun-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  const mk = runBun(['new', 'app', '--js', '--no-auth'], dir);
  assert.equal(mk.status, 0, mk.stdout + mk.stderr);
  const app = path.join(dir, 'app');

  // Plant bun.lock & bun.lockb in frontend/ to verify build never copies them to dist/
  fs.writeFileSync(path.join(app, 'frontend', 'bun.lock'), '{}');
  fs.writeFileSync(path.join(app, 'frontend', 'bun.lockb'), 'binary');

  const map = runBun(['map', '--json'], app);
  assert.equal(map.status, 0, map.stdout + map.stderr);
  assert.ok(JSON.parse(map.stdout).pages, 'kreft map --json returned valid JSON under Bun');

  const built = runBun(['build'], app);
  assert.equal(built.status, 0, built.stdout + built.stderr);
  assert.ok(!fs.existsSync(path.join(app, 'dist', 'bun.lock')), 'bun.lock must not be copied into dist/');
  assert.ok(!fs.existsSync(path.join(app, 'dist', 'bun.lockb')), 'bun.lockb must not be copied into dist/');

  const mig = runBun(['migrate', '--db', 'sqlite:backend/database/app.db'], app);
  assert.equal(mig.status, 0, mig.stdout + mig.stderr);
  assert.ok(fs.existsSync(path.join(app, 'backend', 'database', 'app.db')), 'SQLite database created under Bun');
});

test('Bun kreft check syntax-checks ESM backend files via Bun.Transpiler without executing them', needBun, (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-bun-check-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  assert.equal(runBun(['new', 'app', '--js', '--no-auth'], dir).status, 0);
  const app = path.join(dir, 'app');
  const marker = path.join(dir, 'executed.txt');

  // Valid ESM file that would write a marker if executed
  fs.writeFileSync(
    path.join(app, 'backend', 'routes', 'esm-safe.mjs'),
    `import fs from 'fs'; fs.writeFileSync(${JSON.stringify(marker)}, 'ran'); export const ok = true;\n`,
  );
  const okRun = runBun(['check', '--json'], app);
  assert.equal(okRun.status, 0, okRun.stdout + okRun.stderr);
  assert.equal(JSON.parse(okRun.stdout).ok, true);
  assert.ok(!fs.existsSync(marker), 'kreft check under Bun must NEVER execute backend .mjs files');

  // Broken ESM file must be flagged as a backend syntax problem
  fs.writeFileSync(path.join(app, 'backend', 'routes', 'esm-broken.mjs'), 'export const bad = {;\n');
  const badRun = runBun(['check', '--json'], app);
  assert.equal(badRun.status, 1);
  const out = JSON.parse(badRun.stdout);
  assert.equal(out.ok, false);
  assert.ok(out.problems.some((p) => p.file.endsWith('esm-broken.mjs') && p.kind === 'backend'), JSON.stringify(out.problems));
});
