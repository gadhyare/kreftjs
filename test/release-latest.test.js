'use strict';
// 0.1.14-beta is the public `latest` release of the unscoped `kreftjs` package.
// Kreft is a developer tool: install it with `npm i -g kreftjs`, then run `kreft new` in a project.
// These tests keep the name, the version and the publish settings in step.   Run: npm test
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const KREFT = path.join(ROOT, 'bin', 'kreftjs.js');
const pkg = require('../package.json');
const lock = require('../package-lock.json');
const runtime = require('../kreftjs.js');

test('the package is kreftjs 0.1.14-beta, and the version is the same everywhere it is written', () => {
  assert.equal(pkg.name, 'kreftjs');
  assert.equal(pkg.version, '0.1.14-beta');
  assert.equal(runtime.version, pkg.version, 'Kreftjs.version');
  assert.deepEqual([lock.name, lock.version], [pkg.name, pkg.version], 'package-lock.json');
  assert.deepEqual([lock.packages[''].name, lock.packages[''].version], [pkg.name, pkg.version], 'package-lock.json -> packages[""]');
  const source = fs.readFileSync(path.join(ROOT, 'kreftjs.js'), 'utf8');
  assert.equal(source.split('\n')[1], ` * Kreft v${pkg.version} — reactive by nature`, 'the header line');
  assert.equal(fs.readFileSync(path.join(ROOT, 'templates', 'app', 'frontend', 'kreftjs.js'), 'utf8'), source, 'templates/app/frontend/kreftjs.js is the same file');
});

test('publish settings: public, the official registry, the latest tag, both commands, and every export has its file', () => {
  assert.equal(pkg.private, undefined, 'a private package cannot be published');
  assert.deepEqual(pkg.publishConfig, { access: 'public', tag: 'latest', registry: 'https://registry.npmjs.org/' });
  assert.equal(pkg.scripts.prepublishOnly, 'node bin/esm.js --check && npm test');
  assert.deepEqual(pkg.bin, { kreftjs: 'bin/kreftjs.js', kreft: 'bin/kreftjs.js' });
  for (const [name, entry] of Object.entries(pkg.exports)) {
    const target = typeof entry === 'string' ? entry : entry.default || entry.import || entry.require;
    assert.ok(fs.existsSync(path.join(ROOT, target)), `${name} -> ${target}`);
    if (entry.types) assert.ok(fs.existsSync(path.join(ROOT, entry.types)), `${name} types -> ${entry.types}`);
  }
  for (const f of pkg.files.filter((x) => !x.startsWith('!'))) assert.ok(fs.existsSync(path.join(ROOT, f)), `${f} is listed in "files" and exists`);
  assert.ok(pkg.files.includes('CHANGELOG.md'), 'the changelog ships with the package');
  assert.equal(pkg.license, 'Elastic-2.0');
});

test('a new app lists kreftjs at the release version, and installs it with npm install', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-release-new-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const r = spawnSync(process.execPath, [KREFT, 'new', 'app', '--js', '--no-auth'], { cwd: dir, encoding: 'utf8', input: '' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const app = path.join(dir, 'app');
  const manifest = JSON.parse(fs.readFileSync(path.join(app, 'package.json'), 'utf8'));
  assert.deepEqual(manifest.dependencies, { kreftjs: pkg.version });
  assert.match(r.stdout, /npm install\s+\(kreftjs\)/);
  const agents = fs.readFileSync(path.join(app, 'AGENTS.md'), 'utf8');
  assert.match(agents, /npm package `kreftjs`/);
  assert.match(agents, /require\('kreftjs\/server'\)/);
});

test('the start file and the TypeScript map use the kreftjs name that is installed', () => {
  const server = fs.readFileSync(path.join(ROOT, 'templates', 'app', 'server.js'), 'utf8');
  assert.match(server, /require\.resolve\('kreftjs\/package\.json'/);
  const { TSCONFIG } = require('../bin/to-ts.js');
  assert.deepEqual(TSCONFIG.compilerOptions.paths, {
    kreftjs: ['./frontend/kreftjs.d.ts'],
    'kreftjs/server': ['./backend/server.d.ts'],
  });
});

test('the README and the manual give the developer install command, and no scoped name appears', () => {
  const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  assert.match(readme, /npm i -g kreftjs/);
  for (const file of ['README.md', path.join('docs', 'README.md')]) {
    const text = fs.readFileSync(path.join(ROOT, file), 'utf8');
    assert.doesNotMatch(text, /@kreftjs\/kreftjs/, `${file}: no scoped package name`);
  }
  const manual = fs.readFileSync(path.join(ROOT, 'docs', 'README.md'), 'utf8');
  assert.match(manual, /npm install -g kreftjs@latest/, 'the global install with the latest tag');
  assert.match(manual, /npm i -g kreftjs/, 'the short developer install');
});

test('the manual says how this version becomes latest on npm', () => {
  const manual = fs.readFileSync(path.join(ROOT, 'docs', 'README.md'), 'utf8');
  assert.match(manual, /npm publish --access public/);
  assert.match(manual, /puts this version on `latest`/);
  assert.match(manual, /npm view kreftjs dist-tags/);
});
