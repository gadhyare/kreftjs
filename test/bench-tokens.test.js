'use strict';
// bench/tokens: the same five apps in Kreft, React, Vue and Svelte, and a whole feature (fullstack/) in Kreft, Next.js and
// Nuxt. The Kreft versions must pass kreft check, and take fewer code tokens.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const APPS = path.join(ROOT, 'bench', 'tokens', 'apps');
const FULLSTACK = path.join(ROOT, 'bench', 'tokens', 'fullstack');

const counted = () => {
  const r = spawnSync(process.execPath, [path.join(ROOT, 'bench', 'tokens', 'count.js'), '--json'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
};

test('every Kreft version passes kreft check: script, template blocks and every expression', () => {
  const { inspectKreft } = require(path.join(ROOT, 'bin', 'build.js'));
  for (const app of fs.readdirSync(APPS)) {
    const dir = path.join(APPS, app, 'kreft');
    for (const f of fs.readdirSync(dir)) assert.deepEqual(inspectKreft(path.join(dir, f), f, dir), [], `${app}/${f}`);
  }
});

test('Kreft takes the fewest code tokens in every app', () => {
  const { rows, total } = counted();
  assert.equal(rows.length, 5);
  for (const row of rows) for (const fw of ['react', 'vue', 'svelte']) assert.ok(row.kreft.tokens < row[fw].tokens, `${row.app}: kreft ${row.kreft.tokens} vs ${fw} ${row[fw].tokens}`);
  for (const fw of ['react', 'vue', 'svelte']) assert.ok(total[fw].tokens / total.kreft.tokens > 1.4, fw);
});

test('every full app in Kreft passes kreft check: its pages, routes and backend, in a project made around it', () => {
  for (const app of fs.readdirSync(FULLSTACK).filter((d) => fs.existsSync(path.join(FULLSTACK, d, 'parts.json')))) {
    // the files kreft new makes and the app does not change (index.html) are all kreft check needs besides
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-bench-'));
    try {
      fs.cpSync(path.join(FULLSTACK, app, 'kreft'), dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'frontend', 'index.html'), '<!doctype html><div id="app"></div>');
      const r = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'kreftjs.js'), 'check', dir, '--json'], { encoding: 'utf8' });
      const result = JSON.parse(r.stdout);
      assert.deepEqual(result.problems, [], app);
      assert.ok(result.checked.kreft >= 5 && result.checked.backend >= 5, `${app}: ${JSON.stringify(result.checked)}`);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

test('every file of a full app has a part, and Kreft takes fewer code tokens in all', () => {
  const { fullstack } = counted();
  assert.ok(fullstack.length >= 1);
  for (const f of fullstack) {
    assert.deepEqual(f.frameworks, ['kreft', 'next', 'nuxt'], f.app);
    for (const fw of f.frameworks) {
      assert.equal(Object.values(f[fw].parts).reduce((a, b) => a + b, 0), f[fw].tokens, `${f.app}/${fw}: the parts add up`);
      assert.ok(f[fw].parts.api > 0 && f[fw].parts.pages > 0 && f[fw].parts.filters > 0 && f[fw].parts.auth > 0, `${f.app}/${fw}: every part has code`);
    }
    for (const fw of ['next', 'nuxt']) assert.ok(f.kreft.tokens < f[fw].tokens, `${f.app}: kreft ${f.kreft.tokens} vs ${fw} ${f[fw].tokens}`);
  }
});

test('the Expo app: Kreft passes kreft check and kreft expo:check, every file has a part, and takes fewer code tokens', () => {
  const EXPO = path.join(ROOT, 'bench', 'tokens', 'expo');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-bench-expo-'));
  try {
    fs.cpSync(path.join(EXPO, 'kreft'), dir, { recursive: true });
    const expo = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'kreftjs.js'), 'expo:check', dir, '--strict', '--json'], { encoding: 'utf8' });
    assert.equal(expo.status, 0, expo.stdout + expo.stderr);
    fs.writeFileSync(path.join(dir, 'frontend', 'index.html'), '<!doctype html><div id="app"></div>');
    const web = JSON.parse(spawnSync(process.execPath, [path.join(ROOT, 'bin', 'kreftjs.js'), 'check', dir, '--json'], { encoding: 'utf8' }).stdout);
    assert.deepEqual(web.problems, []);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  const r = spawnSync(process.execPath, [path.join(EXPO, 'count.js'), '--json'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const result = JSON.parse(r.stdout);
  for (const fw of ['kreft', 'react-native']) {
    assert.equal(Object.values(result[fw].parts).reduce((a, b) => a + b, 0), result[fw].tokens, fw);
    for (const [part, n] of Object.entries(result[fw].parts)) assert.ok(n > 0, `${fw}/${part} has code`);
  }
  for (const part of Object.keys(result.kreft.parts)) assert.ok(result.kreft.parts[part] < result['react-native'].parts[part], part);
});
