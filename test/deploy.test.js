'use strict';
// kreft build in a project with a backend also writes deploy/: the whole app in its own folders (public/ + backend/ +
// package.json + .env.example), ready to upload to a Node.js host. Secrets, the local database, node_modules and
// storage contents never go in, and a deploy/ folder kreft build did not make is never deleted.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const CLI = path.join(ROOT, 'bin', 'kreftjs.js');
const w = (f, text) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };

function project({ envExample = false } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-deploy-'));
  w(path.join(dir, 'package.json'), JSON.stringify({ name: 'shop', version: '1.2.3', private: true, dependencies: { dayjs: '^1.11.0' }, devDependencies: { esbuild: '0.28.2' } }));
  w(path.join(dir, '.env'), 'APP_NAME=Shop\nAPP_KEY=base64:SECRETSECRETSECRET\nDATABASE_URL=mysql://root:hunter2@db/shop\nMAIL_URL=smtp://u:pw@mail\nQUEUE_CONNECTION=database\nAPP_ENV=local\n');
  if (envExample) w(path.join(dir, '.env.example'), 'APP_NAME=Shop\nAPP_KEY=\nAPP_ENV=local\n');
  w(path.join(dir, 'frontend', 'index.html'), '<!doctype html><html><head><base href="/"></head><body><div id="app"></div><script src="kreftjs.js"></script><script>Kreftjs.app("App.kreft").mount("#app")</script></body></html>');
  fs.copyFileSync(path.join(ROOT, 'kreftjs.js'), path.join(dir, 'frontend', 'kreftjs.js'));
  w(path.join(dir, 'frontend', 'App.kreft'), '<view><p>shop</p></view>\n');
  w(path.join(dir, 'frontend', 'test', 'note.txt'), 'a page folder named test is part of the site');
  w(path.join(dir, 'backend', 'routes', 'api.js'), "const { Route } = require('kreftjs/server')\nRoute.get('/hello', () => ({ hi: 1 }))\n");
  w(path.join(dir, 'backend', 'app', 'Models', 'Product.js'), "const { Model } = require('kreftjs/server')\nclass Product extends Model {}\nmodule.exports = Product\n");
  w(path.join(dir, 'backend', 'database', 'migrations', '0001_create_products.js'), 'module.exports = { up() {}, down() {} }\n');
  w(path.join(dir, 'backend', 'database', 'app.db'), 'SQLITE DATA OF THIS COMPUTER');
  w(path.join(dir, 'backend', 'database', 'app.db-wal'), 'WAL');
  w(path.join(dir, 'backend', 'storage', 'logs', 'kreft.log'), 'secret log line');
  w(path.join(dir, 'backend', 'storage', 'app', 'public', 'avatar.png'), 'PNG');
  w(path.join(dir, 'backend', '.env'), 'NESTED=secret');
  w(path.join(dir, 'backend', 'node_modules', 'x', 'index.js'), '');
  w(path.join(dir, 'backend', 'certs', 'server.key'), 'PRIVATE KEY');
  w(path.join(dir, 'lang', 'ar.json'), '{"Hello":"مرحبا"}');
  return dir;
}
const build = (dir, ...flags) => spawnSync(process.execPath, [CLI, 'build', '--no-minify', ...flags], { cwd: dir, encoding: 'utf8' });
const files = (root) => {
  const out = [];
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else out.push(path.relative(root, f).split(path.sep).join('/')); } };
  walk(root);
  return out.sort();
};

test('deploy/: public/ + backend/ in their own folders, package.json and .env.example, and no secrets', () => {
  const dir = project();
  try {
    const r = build(dir);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /Deploy:\s+deploy\//);
    const dep = path.join(dir, 'deploy');
    const list = files(dep);
    // the structure, as it is in the project
    for (const f of ['public/index.html', 'public/app.js', 'public/kreftjs.js', 'public/.htaccess', 'public/test/note.txt',
      'backend/routes/api.js', 'backend/app/Models/Product.js', 'backend/database/migrations/0001_create_products.js',
      'backend/storage/logs/.gitkeep', 'backend/storage/app/public/.gitkeep', 'lang/ar.json',
      'package.json', '.env.example', 'README.md', '.kreft-deploy']) assert.ok(list.includes(f), `deploy/${f} is there`);
    // dist/ is still written as before (the desktop and phone builds use it)
    assert.ok(fs.existsSync(path.join(dir, 'dist', 'index.html')));
    // what stays on this computer
    for (const bad of [/(^|\/)\.env$/, /\.db(-wal)?$/, /node_modules/, /kreft\.log$/, /avatar\.png$/, /\.key$/]) {
      assert.ok(!list.some((f) => bad.test(f)), `nothing like ${bad} in deploy/: ${list.filter((f) => bad.test(f))}`);
    }
    const all = list.map((f) => fs.readFileSync(path.join(dep, f), 'utf8')).join('\n');
    for (const secret of ['SECRETSECRETSECRET', 'hunter2', 'u:pw@mail', 'SQLITE DATA', 'PRIVATE KEY']) assert.ok(!all.includes(secret), `${secret} is not in deploy/`);
    // package.json: starts the server, migrates, the app's own packages plus kreftjs, no dev tools
    const pkg = JSON.parse(fs.readFileSync(path.join(dep, 'package.json'), 'utf8'));
    assert.equal(pkg.scripts.start, 'kreft serve public');
    assert.equal(pkg.scripts.migrate, 'kreft migrate');
    assert.equal(pkg.dependencies.dayjs, '^1.11.0');
    assert.equal(pkg.dependencies.kreftjs, require('../package.json').version);
    // DATABASE_URL is MySQL: its driver is a dependency, or the server stops with "install its driver"
    assert.match(pkg.dependencies.mysql2, /^\^\d+\./);
    assert.equal(pkg.devDependencies, undefined);
    assert.equal(pkg.version, '1.2.3');
    // .env.example made from .env: the names, with only safe values
    const ex = fs.readFileSync(path.join(dep, '.env.example'), 'utf8');
    assert.match(ex, /^APP_KEY=$/m);
    assert.match(ex, /^DATABASE_URL=$/m);
    assert.match(ex, /^APP_NAME=Shop$/m);
    assert.match(ex, /^APP_ENV=production$/m);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("the project's own .env.example is used, and building again replaces deploy/", () => {
  const dir = project({ envExample: true });
  try {
    assert.equal(build(dir).status, 0);
    fs.writeFileSync(path.join(dir, 'deploy', 'stale.txt'), 'old');
    const r = build(dir);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.ok(!fs.existsSync(path.join(dir, 'deploy', 'stale.txt')));
    assert.equal(fs.readFileSync(path.join(dir, 'deploy', '.env.example'), 'utf8'), 'APP_NAME=Shop\nAPP_KEY=\nAPP_ENV=production\n');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('a deploy/ folder kreft build did not make is never deleted; --no-deploy skips the step', () => {
  const dir = project();
  try {
    w(path.join(dir, 'deploy', 'mine.txt'), 'my own files');
    const r = build(dir);
    assert.notEqual(r.status, 0);
    assert.match(r.stdout + r.stderr, /was not made by kreft build/);
    assert.equal(fs.readFileSync(path.join(dir, 'deploy', 'mine.txt'), 'utf8'), 'my own files');
    const r2 = build(dir, '--no-deploy');
    assert.equal(r2.status, 0, r2.stdout + r2.stderr);
    assert.ok(fs.existsSync(path.join(dir, 'dist', 'index.html')));
    assert.equal(fs.readFileSync(path.join(dir, 'deploy', 'mine.txt'), 'utf8'), 'my own files');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('a site without a backend gets only dist/', () => {
  const dir = project();
  try {
    fs.rmSync(path.join(dir, 'backend'), { recursive: true, force: true });
    const r = build(dir);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.ok(!fs.existsSync(path.join(dir, 'deploy')));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('the message for a missing database driver names the package to install (mysql2, not mysql2/promise)', async () => {
  let installed = true;
  try { require.resolve('mysql2/promise'); } catch (_) { installed = false; }
  if (installed) return; // the driver is installed here: nothing to report
  const { connect } = require('../bin/db.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-driver-'));
  try {
    await assert.rejects(connect('mysql://u:p@127.0.0.1:1/x', { root: dir }), (e) => /npm install mysql2\n/.test(e.message) && !/mysql2\/promise/.test(e.message));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
