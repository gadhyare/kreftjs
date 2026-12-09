'use strict';
// kreft build in a project with a backend also writes deploy/: the whole app in its own folders (public/ + backend/ +
// package.json + .env.example), ready to upload to a Node.js host. Secrets, the local database, node_modules and
// storage contents never go in, and a deploy/ folder kreft build did not make is never deleted.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync, spawn } = require('node:child_process');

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
      'package.json', '.env.example', 'README.md', '.kreft-deploy', 'server.js', '.htaccess', 'backend/.htaccess', 'lang/.htaccess',
      'Dockerfile', '.dockerignore', 'ecosystem.config.cjs']) assert.ok(list.includes(f), `deploy/${f} is there`);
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
    assert.equal(pkg.scripts.start, 'node server.js');
    assert.equal(pkg.main, 'server.js');
    assert.equal(pkg.scripts.serve, 'kreft serve public');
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

/* ------------------------------------------------------------------ the production server (bin/production.js) */
const prod = require('../bin/production.js');
const KEY = 'base64:' + Buffer.alloc(32, 7).toString('base64');

function backendDir({ migrations = true } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-prod-'));
  w(path.join(dir, 'backend', 'routes', 'api.js'), '');
  if (migrations) w(path.join(dir, 'backend', 'database', 'migrations', '0001_x.js'), 'module.exports = { up() {}, down() {} }\n');
  return dir;
}
const check = (dir, env, more = {}) => prod.inspect({ project: dir, backendDir: path.join(dir, 'backend'), hasBackend: true, dbRoot: dir, dbUrl: env.DATABASE_URL || null, env, ...more });

test('the start-up check lists every missing setting at once', () => {
  const dir = backendDir();
  try {
    const r = check(dir, {});
    assert.equal(r.errors.length, 3, r.errors.join('\n'));
    assert.match(r.errors.join('\n'), /APP_KEY is not set[\s\S]*APP_URL is not set[\s\S]*DATABASE_URL is not set, and the app has migrations/);
    // one message, every problem in it, no values
    const text = prod.report(r, { envFile: '.env' });
    assert.match(text, /Kreft can not start: 3 settings are missing or wrong/);
    // a short key, an address that is not one, a database Kreft does not know
    const bad = check(dir, { APP_KEY: 'short', APP_URL: 'not a url', DATABASE_URL: 'oracle://x' });
    assert.match(bad.errors.join('\n'), /APP_KEY is too short \(5 bytes/);
    assert.match(bad.errors.join('\n'), /APP_URL is not a web address/);
    assert.match(bad.errors.join('\n'), /DATABASE_URL is not an address Kreft knows/);
    assert.ok(!bad.errors.join('\n').includes('oracle://x'), 'the value is never repeated');
    // all good: no errors; localhost and APP_DEBUG are warnings
    const ok = check(dir, { APP_KEY: KEY, APP_URL: 'http://localhost:8000', DATABASE_URL: 'sqlite:backend/database/app.db', APP_DEBUG: 'true' });
    assert.deepEqual(ok.errors, []);
    assert.match(ok.warnings.join('\n'), /points at this computer/);
    assert.match(ok.warnings.join('\n'), /APP_DEBUG=true/);
    // a 24-byte key works but is a warning
    assert.match(check(dir, { APP_KEY: 'x'.repeat(24), APP_URL: 'https://shop.test', DATABASE_URL: 'sqlite:db.db' }).warnings.join('\n'), /APP_KEY has 24 bytes/);
    // no migrations: no database needed
    fs.rmSync(path.join(dir, 'backend', 'database'), { recursive: true, force: true });
    assert.deepEqual(check(dir, { APP_KEY: KEY, APP_URL: 'https://shop.test' }).errors, []);
    // a site without a backend needs nothing
    assert.deepEqual(prod.inspect({ project: dir, hasBackend: false, env: {} }).errors, []);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('a MySQL or PostgreSQL DATABASE_URL without its driver says which package to install', () => {
  const dir = backendDir();
  const has = (name) => { try { require.resolve(name, { paths: [dir, process.cwd(), path.join(ROOT, 'bin')] }); return true; } catch (_) { return false; } };
  try {
    const env = { APP_KEY: KEY, APP_URL: 'https://shop.test' };
    if (!has('mysql2')) assert.match(check(dir, { ...env, DATABASE_URL: 'mysql://u:p@db/shop' }).errors.join('\n'), /driver is not installed\. Run: npm install mysql2$/);
    if (!has('pg')) assert.match(check(dir, { ...env, DATABASE_URL: 'postgres://u:p@db/shop' }).errors.join('\n'), /npm install pg$/);
    // installed in the app's node_modules: found there
    w(path.join(dir, 'node_modules', 'mysql2', 'package.json'), '{"name":"mysql2","version":"3.11.0","main":"index.js"}');
    w(path.join(dir, 'node_modules', 'mysql2', 'index.js'), '');
    assert.deepEqual(check(dir, { ...env, DATABASE_URL: 'mysql://u:p@db/shop' }).errors, []);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('startupCheck exits 1 with the message and writes it to storage/logs/startup.log; KREFT_ENV_CHECK=off skips it', () => {
  const dir = backendDir();
  const lines = [];
  const log = { error: (t) => lines.push(t), warn: (t) => lines.push(t) };
  let code = null;
  const saved = { ...process.env };
  try {
    for (const k of ['APP_KEY', 'APP_URL', 'KREFT_ENV_CHECK']) delete process.env[k];
    const opts = { project: dir, backendDir: path.join(dir, 'backend'), hasBackend: true, dbUrl: null, dbRoot: dir };
    assert.equal(prod.startupCheck(opts, { exit: (c) => { code = c; }, log }), false);
    assert.equal(code, 1);
    assert.match(lines.join('\n'), /APP_KEY is not set/);
    assert.match(fs.readFileSync(path.join(dir, 'backend', 'storage', 'logs', 'startup.log'), 'utf8'), /APP_URL is not set/);
    process.env.KREFT_ENV_CHECK = 'off';
    code = null;
    assert.equal(prod.startupCheck(opts, { exit: (c) => { code = c; }, log }), true);
    assert.equal(code, null);
  } finally {
    for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k];
    Object.assign(process.env, saved);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('GET /up answers { status, version, database }, 503 when the database fails; HEALTH_PATH moves or turns it off', async () => {
  const call = async (handler, url, method = 'GET') => {
    const res = { status: 0, headers: null, body: '', writeHead(s, h) { this.status = s; this.headers = h; }, end(b) { this.body = b || ''; } };
    const answered = await handler({ method, url }, res, url);
    return { answered, ...res, json: res.body ? JSON.parse(res.body) : null };
  };
  const saved = process.env.HEALTH_PATH;
  try {
    delete process.env.HEALTH_PATH;
    const up = prod.healthCheck({ db: { query: async () => [{ 1: 1 }] }, version: '1.2.3' });
    assert.equal(up.path, '/up');
    const r = await call(up, '/up');
    assert.equal(r.status, 200);
    assert.deepEqual(r.json, { status: 'ok', version: '1.2.3', database: 'ok' });
    assert.equal(r.headers['Cache-Control'], 'no-store');
    assert.equal((await call(up, '/other')).answered, false);
    assert.equal((await call(up, '/up', 'POST')).status, 405);
    const down = await call(prod.healthCheck({ db: { query: async () => { throw new Error('ECONNREFUSED secret-host'); } }, version: '1' }), '/up');
    assert.equal(down.status, 503);
    assert.deepEqual(down.json, { status: 'error', version: '1', database: 'error' });
    assert.ok(!down.body.includes('secret-host'), 'no error text in the answer');
    assert.equal((await call(prod.healthCheck({ db: null }), '/up')).json.database, 'none');
    process.env.HEALTH_PATH = 'healthz/';
    assert.equal(prod.healthCheck({ db: null }).path, '/healthz');
    process.env.HEALTH_PATH = 'off';
    assert.equal(prod.healthCheck({ db: null }), null);
  } finally { if (saved === undefined) delete process.env.HEALTH_PATH; else process.env.HEALTH_PATH = saved; }
});

/* ------------------------------------------------------------------ deploy/.htaccess */
// The rules, read the way Apache reads them in deploy/ (per-folder: the path without the leading /), with JavaScript
// regular expressions (the patterns use nothing PCRE and JavaScript read differently). Checked against a real Apache 2.4 too.
function apache(htaccess) {
  const files = new RegExp(htaccess.match(/<FilesMatch "([^"]+)">/)[1]);
  const rules = [...htaccess.matchAll(/^\s*RewriteRule (\S+) (\S+) \[([^\]]+)\]/gm)].map(([, pat, to, flags]) => ({ re: new RegExp(pat, /NC/.test(flags) ? 'i' : ''), to, flags }));
  const alias = new RegExp(htaccess.match(/RedirectMatch 403 (\S+)/)[1]);
  return (url) => {
    if (alias.test(url)) return 403;
    const rel = url.replace(/^\//, '');
    for (const r of rules) {
      if (!r.re.test(rel)) continue;
      if (/F/.test(r.flags)) return 403;
      if (r.to === '-') return 'public/.htaccess';
      return files.test(path.posix.basename(r.to.replace('$1', rel))) ? 403 : r.to.replace('$1', rel);
    }
    return files.test(path.posix.basename(rel)) ? 403 : rel;
  };
}

test('deploy/.htaccess serves the site from public/ and refuses the server files (Apache 2.2 and 2.4)', () => {
  const { rootHtaccess } = require('../bin/deploy.js');
  const text = rootHtaccess(['index.html', 'app.js', '.htaccess']);
  // both kinds of Apache: 2.4 (Require) and 2.2 (Order / Deny)
  assert.match(text, /<IfModule mod_authz_core\.c>\s+Require all denied\s+<\/IfModule>\s+<IfModule !mod_authz_core\.c>\s+Order allow,deny\s+Deny from all/);
  assert.doesNotMatch(text, /\[[^\]]*END/, 'no [END] flag: Apache 2.2 does not know it');
  const route = apache(text);
  for (const url of ['/backend/routes/api.js', '/backend/', '/Backend/.env', '/lang/ar.json', '/node_modules/kreftjs/package.json', '/server/x.js',
    '/package.json', '/package-lock.json', '/README.md', '/server.js', '/ecosystem.config.cjs', '/Dockerfile', '/.env', '/.env.example',
    '/.env.production', '/.htaccess', '/.kreft-deploy', '/.dockerignore', '/.git/config', '/kreftjs.config.json']) {
    assert.equal(route(url), 403, `${url} is refused`);
  }
  assert.equal(route('/'), 'public/');
  assert.equal(route('/about'), 'public/about');
  assert.equal(route('/app.js'), 'public/app.js');
  assert.equal(route('/.well-known/acme-challenge/x'), 'public/.well-known/acme-challenge/x');
  assert.equal(route('/public/index.html'), 'public/.htaccess', 'already in public/: its own rules take over');
  // a page folder of the site with the same name as a server folder is served from public/
  const withLang = rootHtaccess(['index.html', 'lang']);
  assert.equal(apache(withLang)('/lang/ar.json'), 'public/lang/ar.json');
  assert.equal(apache(withLang)('/backend/x'), 403);
  // backend/, lang/ and server/ refuse everything on their own, even without mod_rewrite
  const dir = project();
  try {
    assert.equal(build(dir).status, 0);
    for (const d of ['backend', 'lang']) assert.match(fs.readFileSync(path.join(dir, 'deploy', d, '.htaccess'), 'utf8'), /Require all denied[\s\S]*Deny from all/);
    assert.match(fs.readFileSync(path.join(dir, 'deploy', '.htaccess'), 'utf8'), /RewriteRule \^\(\.\*\)\$ public\/\$1 \[L\]/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('the pm2 file runs the website once per CPU core when Redis carries the broadcasts, or as WEB_INSTANCES says', () => {
  const dir = project();
  const saved = { WEB_INSTANCES: process.env.WEB_INSTANCES, BROADCAST_CONNECTION: process.env.BROADCAST_CONNECTION };
  delete process.env.WEB_INSTANCES;
  delete process.env.BROADCAST_CONNECTION;
  try {
    assert.equal(build(dir).status, 0);
    const dep = path.join(dir, 'deploy');
    // require keeps a module under its real path (/private/var/… on macOS), so that is the one to forget
    const file = fs.realpathSync(path.join(dep, 'ecosystem.config.cjs'));
    const webWith = (env) => {
      if (env === null) fs.rmSync(path.join(dep, '.env'), { force: true });
      else fs.writeFileSync(path.join(dep, '.env'), env);
      delete require.cache[file];
      return require(file).apps[0];
    };
    // the memory broadcast driver reaches only the browsers of its own process: one copy, as before
    let web = webWith(null);
    assert.equal(web.instances, undefined);
    assert.equal(web.exec_mode, undefined);
    web = webWith('APP_ENV=production\nBROADCAST_CONNECTION=memory\n');
    assert.equal(web.instances, undefined);
    web = webWith('APP_ENV=production\nBROADCAST_CONNECTION="redis"\r\n');
    assert.equal(web.instances, 'max');
    assert.equal(web.exec_mode, 'cluster');
    web = webWith('WEB_INSTANCES=4\n');
    assert.equal(web.instances, 4);
    assert.equal(web.exec_mode, 'cluster');
    web = webWith('BROADCAST_CONNECTION=redis\nWEB_INSTANCES=1\n');
    assert.equal(web.instances, undefined, 'WEB_INSTANCES=1 keeps one copy even with Redis');
    process.env.WEB_INSTANCES = 'max'; // the host's own settings win over .env, as for server.js
    assert.equal(webWith('WEB_INSTANCES=2\n').instances, 'max');
    delete process.env.WEB_INSTANCES;
    assert.throws(() => webWith('WEB_INSTANCES=lots\n'), /WEB_INSTANCES=lots .*a number \(4\) or max/);
    // the queue worker and the scheduler stay one process each, or every job would run more than once
    webWith('WEB_INSTANCES=max\n');
    const [, queue, scheduler] = require(file).apps;
    assert.equal(queue.instances, undefined);
    assert.equal(scheduler.instances, undefined);
  } finally {
    for (const [key, value] of Object.entries(saved)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('KREFT_MIGRATE_ON_START: only the first pm2 copy runs the migrations, so two never change a table together', async () => {
  const { migrateOnStart } = require('../bin/production.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-migrations-'));
  const saved = { KREFT_MIGRATE_ON_START: process.env.KREFT_MIGRATE_ON_START, NODE_APP_INSTANCE: process.env.NODE_APP_INSTANCE };
  process.env.KREFT_MIGRATE_ON_START = 'true';
  process.env.NODE_APP_INSTANCE = '2';
  try {
    const lines = [];
    const db = new Proxy({}, { get: () => { throw new Error('copy 2 touched the database'); } });
    assert.equal(await migrateOnStart({ db, dir, log: (line) => lines.push(line) }), null);
    assert.match(lines.join('\n'), /pm2 copy 2 leaves the migrations to copy 0/);
  } finally {
    for (const [key, value] of Object.entries(saved)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Dockerfile, .dockerignore and the pm2 file run the web, the queue worker and the scheduler', () => {
  const dir = project();
  try {
    assert.equal(build(dir).status, 0);
    const dep = path.join(dir, 'deploy');
    const docker = fs.readFileSync(path.join(dep, 'Dockerfile'), 'utf8');
    assert.match(docker, /^FROM node:22/m);
    assert.match(docker, /npm install --omit=dev/);
    assert.match(docker, /HEALTHCHECK[\s\S]*\/up/);
    assert.match(docker, /CMD \["node", "server\.js"\]/);
    assert.match(docker, /^USER node$/m);
    assert.match(fs.readFileSync(path.join(dep, '.dockerignore'), 'utf8'), /^\.env$/m);
    // a build keeps SQLite files wherever DATABASE_URL put them in deploy/: none of them goes into the image
    for (const re of [/^\*\*\/\*\.db$/m, /^\*\*\/\*\.db-\*$/m, /^\*\*\/\*\.sqlite\*$/m]) assert.match(fs.readFileSync(path.join(dep, '.dockerignore'), 'utf8'), re);
    const pm2 = require(path.join(dep, 'ecosystem.config.cjs'));
    const [web, queue, scheduler] = pm2.apps;
    assert.equal(web.script, 'server.js');
    assert.equal(fs.realpathSync(web.cwd), fs.realpathSync(dep));
    assert.equal(web.env.QUEUE_WORKER, 'off');
    assert.equal(web.env.SCHEDULER, 'off');
    assert.match(queue.args, /^queue:work/);
    assert.equal(scheduler.args, 'schedule:work');
    assert.match(queue.script, /kreftjs\.js$/);
    const readme = fs.readFileSync(path.join(dep, 'README.md'), 'utf8');
    for (const host of ['Setup Node.js App', 'GoDaddy', 'Hostinger', 'pm2', 'Docker', 'Not on a static host', 'NAME=value']) assert.ok(readme.includes(host), `README: ${host}`);
    // an ES module project gets an ES module server.js
    const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
    fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ ...pkg, type: 'module' }));
    assert.equal(build(dir).status, 0);
    const esm = fs.readFileSync(path.join(dep, 'server.js'), 'utf8');
    assert.match(esm, /^import path from 'node:path';/m);
    assert.equal(spawnSync(process.execPath, ['--check', path.join(dep, 'server.js')]).status, 0);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

/* ------------------------------------------------------------------ end to end: deploy/ copied to a server folder */
const net = require('node:net');
const http = require('node:http');
const freePort = () => new Promise((ok) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });
const get = (port, url, headers = {}) => new Promise((ok, fail) => http.get({ port, host: '127.0.0.1', path: url, headers }, (res) => {
  let body = ''; res.on('data', (d) => (body += d)); res.on('end', () => ok({ status: res.statusCode, headers: res.headers, body }));
}).on('error', fail));
// the server folder: deploy/ with node_modules/kreftjs linked to this repository (instead of npm install)
function serverFolder() {
  const dir = project();
  assert.equal(build(dir).status, 0);
  const srv = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-srv-'));
  fs.cpSync(path.join(dir, 'deploy'), srv, { recursive: true });
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(path.join(srv, 'node_modules'));
  fs.symlinkSync(ROOT, path.join(srv, 'node_modules', 'kreftjs'), 'junction');
  return srv;
}
// some sandboxes forbid connections to 127.0.0.1: the servers can not be reached there
const canLoopback = spawnSync(process.execPath, ['-e', "const s=require('net').createServer().listen(0,'127.0.0.1',()=>{const c=require('net').connect(s.address().port,'127.0.0.1',()=>{c.end();s.close();process.exit(0)});c.on('error',()=>process.exit(1))});s.on('error',()=>process.exit(1))"]).status === 0;
const cleanEnv = () => { const e = { ...process.env }; for (const k of Object.keys(e)) if (/^(APP_|DATABASE_URL|PORT|HOST|KREFT_|HEALTH_PATH|QUEUE_|SCHEDULER|NODE_ENV)/.test(k)) delete e[k]; return e; };

test('node server.js: refuses to start with every missing setting, then starts from any folder with .env, migrates and answers /up', { skip: !canLoopback && 'loopback network connection is restricted' }, async () => {
  const srv = serverFolder();
  const elsewhere = os.tmpdir();
  let child;
  try {
    // nothing set: exit 1, one message with every problem (not a crash loop on the first request)
    const r = spawnSync(process.execPath, [path.join(srv, 'server.js')], { cwd: elsewhere, encoding: 'utf8', env: { ...cleanEnv(), PORT: '1' }, timeout: 20000 });
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stderr, /Kreft can not start: 3 settings are missing or wrong[\s\S]*APP_KEY[\s\S]*APP_URL[\s\S]*DATABASE_URL/);
    assert.match(fs.readFileSync(path.join(srv, 'backend', 'storage', 'logs', 'startup.log'), 'utf8'), /APP_KEY is not set/);
    // kreft deploy:check says the same, without starting
    const c = spawnSync(process.execPath, [CLI, 'deploy:check', srv], { cwd: elsewhere, encoding: 'utf8', env: cleanEnv() });
    assert.equal(c.status, 1, c.stdout + c.stderr);
    assert.match(c.stdout, /The server needs:[\s\S]*Node\.js 22\.5[\s\S]*APP_KEY[\s\S]*write access to backend\/storage/);
    assert.match(c.stdout, /The server would not start/);

    // .env filled in: PORT and HOST from it, migrations at start, /up over plain HTTP even with an https APP_URL
    const port = await freePort();
    fs.writeFileSync(path.join(srv, '.env'), `APP_ENV=production\nAPP_DEBUG=false\nAPP_KEY=${KEY}\nAPP_URL=https://shop.test\nDATABASE_URL=sqlite:backend/database/app.db\nKREFT_MIGRATE_ON_START=true\nPORT=${port}\nHOST=127.0.0.1\nKREFT_SSR=off\n`);
    const ok = spawnSync(process.execPath, [CLI, 'deploy:check', '--json'], { cwd: srv, encoding: 'utf8', env: cleanEnv() });
    assert.equal(ok.status, 0, ok.stdout + ok.stderr);
    assert.deepEqual(JSON.parse(ok.stdout).errors, []);
    // started the way Passenger (cPanel) does: require() of the start file, from another folder
    let out = '';
    child = spawn(process.execPath, ['-e', `require(${JSON.stringify(path.join(srv, 'server.js'))})`], { cwd: elsewhere, env: cleanEnv() });
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    let up = null;
    for (let i = 0; i < 100 && !up; i++) { try { up = await get(port, '/up'); } catch (_) { await new Promise((k) => setTimeout(k, 100)); } }
    assert.ok(up, 'the server did not start: ' + out);
    assert.equal(up.status, 200);
    assert.deepEqual(JSON.parse(up.body), { status: 'ok', version: '1.2.3', database: 'ok' });
    assert.match(out, /migrated\s+0001_create_products\.js/);
    assert.ok(fs.existsSync(path.join(srv, 'backend', 'database', 'app.db')), 'the SQLite file is in deploy/backend/database');
    // the rest still goes to HTTPS, and the server code is not reachable
    assert.equal((await get(port, '/')).status, 301);
    const page = await get(port, '/', { 'X-Forwarded-Proto': 'https' });
    assert.equal(page.status, 200);
    assert.match(page.body, /<div id="app">/);
    assert.equal((await get(port, '/backend/routes/api.js', { 'X-Forwarded-Proto': 'https' })).status, 404);
    assert.equal((await get(port, '/.env', { 'X-Forwarded-Proto': 'https' })).status, 404);
    assert.equal((await get(port, '/server.js', { 'X-Forwarded-Proto': 'https' })).status, 404);
    const api = await get(port, '/api/hello', { 'X-Forwarded-Proto': 'https', Accept: 'application/json' });
    assert.equal(api.status, 200, api.body);
    assert.deepEqual(JSON.parse(api.body), { hi: 1 });
  } finally {
    if (child) child.kill();
    fs.rmSync(srv, { recursive: true, force: true });
  }
});

test('server.js without npm install says to install, instead of a stack trace', () => {
  const srv = serverFolder();
  try {
    fs.rmSync(path.join(srv, 'node_modules'), { recursive: true, force: true });
    const r = spawnSync(process.execPath, [path.join(srv, 'server.js')], { cwd: os.tmpdir(), encoding: 'utf8', env: cleanEnv() });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /The kreftjs package is not installed[\s\S]*npm install --omit=dev/);
  } finally { fs.rmSync(srv, { recursive: true, force: true }); }
});

/* ------------------------------------------------------------------ a new build keeps the app's settings and data */
test('building again keeps .env, the databases, backend/storage/, node_modules/, .well-known and the storage link; the code is replaced', () => {
  const dir = project();
  try {
    assert.equal(build(dir).status, 0);
    const dep = path.join(dir, 'deploy');
    // what a live app and its host wrote into deploy/
    const live = {
      '.env': 'APP_KEY=base64:server-key\nDATABASE_URL=sqlite:backend/database/app.db\n',
      '.env.production': 'APP_URL=https://shop.test\n',
      'backend/database/app.db': 'live-db', 'backend/database/app.db-wal': 'wal',
      'data/other.sqlite': 'elsewhere',
      'backend/storage/app/public/avatars/1.png': 'photo', 'backend/storage/framework/sessions/abc': 'session',
      'backend/storage/logs/kreft.log': 'log',
      'node_modules/kreftjs/package.json': '{"name":"kreftjs"}',
      'public/.well-known/acme-challenge/token': 'ssl',
    };
    for (const [rel, text] of Object.entries(live)) w(path.join(dep, rel), text);
    fs.symlinkSync(path.join(dep, 'backend', 'storage', 'app', 'public'), path.join(dep, 'public', 'storage'), 'junction');
    // build output that must go: an old page, an edited copy of the code, a stale file
    w(path.join(dep, 'public', 'old-page', 'index.html'), 'old');
    w(path.join(dep, 'backend', 'routes', 'api.js'), '// edited on the server');
    w(path.join(dep, 'backend', 'routes', 'removed.js'), '// no longer in the project');

    const r = build(dir);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    for (const [rel, text] of Object.entries(live)) assert.equal(fs.readFileSync(path.join(dep, rel), 'utf8'), text, rel + ' is kept as it was');
    assert.ok(fs.lstatSync(path.join(dep, 'public', 'storage')).isSymbolicLink(), 'the storage link is kept');
    assert.match(r.stdout, /Kept:.*\.env.*backend\/database\/app\.db.*backend\/storage/);

    assert.ok(!fs.existsSync(path.join(dep, 'public', 'old-page')), 'a page that is gone is removed');
    assert.ok(!fs.existsSync(path.join(dep, 'backend', 'routes', 'removed.js')), 'a file that is gone is removed');
    assert.equal(fs.readFileSync(path.join(dep, 'backend', 'routes', 'api.js'), 'utf8'), fs.readFileSync(path.join(dir, 'backend', 'routes', 'api.js'), 'utf8'), 'the code is the new build');
    assert.ok(fs.existsSync(path.join(dep, '.env.example')) && fs.existsSync(path.join(dep, 'server.js')), 'the build files are written again');
    assert.doesNotMatch(fs.readFileSync(path.join(dep, '.env.example'), 'utf8'), /server-key/, '.env.example is the project\'s, not the server .env');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('keptOnRebuild: settings and data are kept, build output is not', () => {
  const { keptOnRebuild } = require('../bin/deploy.js');
  for (const rel of ['.env', '.env.production', 'backend/storage', 'node_modules', 'public/.well-known', 'public/storage', 'backend/database/app.db', 'backend/database/app.db-shm', 'app.sqlite3']) assert.ok(keptOnRebuild(rel, false), rel);
  for (const rel of ['.env.example', 'server.js', 'package.json', 'backend/routes/api.js', 'backend/database/migrations', 'public/index.html', 'public/app.db', '.htaccess']) assert.ok(!keptOnRebuild(rel, rel.endsWith('migrations')), rel);
});

test('deploy/ omits stale package-lock.json when dependencies differ, and copies it when they match', () => {
  const dir = project();
  try {
    w(path.join(dir, 'package-lock.json'), '{"name":"shop","lockfileVersion":3}');
    assert.equal(build(dir).status, 0);
    assert.equal(fs.existsSync(path.join(dir, 'deploy', 'package-lock.json')), false, 'omitted when devDependencies exist or kreftjs/mysql2 are added');

    // exact match: no devDependencies, same kreftjs version, SQLite (no added driver)
    const ver = require('../package.json').version;
    fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'shop', version: '1.2.3', private: true, dependencies: { kreftjs: ver } }));
    fs.writeFileSync(path.join(dir, '.env'), 'APP_NAME=Shop\nAPP_KEY=base64:SECRETSECRETSECRET\nDATABASE_URL=sqlite:backend/database/app.db\n');
    assert.equal(build(dir).status, 0);
    assert.equal(fs.existsSync(path.join(dir, 'deploy', 'package-lock.json')), true, 'copied when dependencies match deploy/package.json');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('deploy/package.json has a build script and kreft build inside deploy/ exits cleanly', () => {
  const dir = project();
  try {
    assert.equal(build(dir).status, 0);
    const dep = path.join(dir, 'deploy');
    const pkg = JSON.parse(fs.readFileSync(path.join(dep, 'package.json'), 'utf8'));
    assert.ok(pkg.scripts.build, 'deploy/package.json has a build script for hosts that run npm run build');
    const ok = spawnSync('npm', ['run', 'build'], { cwd: dep, encoding: 'utf8' });
    assert.equal(ok.status, 0, ok.stdout + ok.stderr);

    const kBuild = spawnSync(process.execPath, [CLI, 'build'], { cwd: dep, encoding: 'utf8' });
    assert.equal(kBuild.status, 0, kBuild.stdout + kBuild.stderr);
    assert.match(kBuild.stdout, /Already built for production/);

    fs.rmSync(path.join(dep, 'public', 'index.html'));
    const bad = spawnSync('npm', ['run', 'build'], { cwd: dep, encoding: 'utf8' });
    assert.notEqual(bad.status, 0);
    assert.match(bad.stderr, /public\/index\.html is missing/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('deploy/ copies 0600/0700 backend files with readable modes and Dockerfile sets --chown=node:node', () => {
  const dir = project();
  try {
    if (process.platform !== 'win32') {
      fs.chmodSync(path.join(dir, 'backend', 'routes', 'api.js'), 0o600);
      fs.chmodSync(path.join(dir, 'backend', 'routes'), 0o700);
    }
    assert.equal(build(dir).status, 0);
    const dep = path.join(dir, 'deploy');
    assert.match(fs.readFileSync(path.join(dep, 'Dockerfile'), 'utf8'), /COPY --chown=node:node \. \./);
    if (process.platform !== 'win32') {
      const fileMode = fs.statSync(path.join(dep, 'backend', 'routes', 'api.js')).mode & 0o777;
      const dirMode = fs.statSync(path.join(dep, 'backend', 'routes')).mode & 0o777;
      assert.equal(fileMode & 0o044, 0o044, 'copied file is group/world readable');
      assert.equal(dirMode & 0o055, 0o055, 'copied directory is group/world traversable');
    }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('deploy/server.js (CJS and ESM) resolves kreftjs via NODE_PATH and filters launcher/stray args', () => {
  const dir = project();
  const venv = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-venv-'));
  try {
    w(path.join(venv, 'kreftjs', 'package.json'), '{"name":"kreftjs","version":"0.0.0"}');
    w(path.join(venv, 'kreftjs', 'bin', 'kreftjs.js'), 'console.log(JSON.stringify(process.argv.slice(2)));\n');

    for (const isEsm of [false, true]) {
      const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
      if (isEsm) pkg.type = 'module'; else delete pkg.type;
      fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify(pkg));
      assert.equal(build(dir).status, 0);
      const dep = path.join(dir, 'deploy');
      const env = { ...cleanEnv(), NODE_PATH: venv };

      // stray positional argument `production` is ignored while `--port 9000` is kept
      const direct = spawnSync(process.execPath, [path.join(dep, 'server.js'), 'production', '--port', '9000', '--share'], { cwd: os.tmpdir(), env, encoding: 'utf8' });
      assert.equal(direct.status, 0, direct.stdout + direct.stderr);
      assert.deepEqual(JSON.parse(direct.stdout.trim()), ['serve', 'public', '--port', '9000', '--share']);

      // loaded via require() / import() by Passenger or lsnode: launcher argv is never forwarded
      const runner = isEsm
        ? `import(${JSON.stringify(require('node:url').pathToFileURL(path.join(dep, 'server.js')).href)})`
        : `require(${JSON.stringify(path.join(dep, 'server.js'))})`;
      const viaHost = spawnSync(process.execPath, [...(isEsm ? ['--input-type=module'] : []), '-e', runner, 'host-launcher-arg', '--port', '9999'], { cwd: os.tmpdir(), env, encoding: 'utf8' });
      assert.equal(viaHost.status, 0, viaHost.stdout + viaHost.stderr);
      assert.deepEqual(JSON.parse(viaHost.stdout.trim()), ['serve', 'public']);
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(venv, { recursive: true, force: true });
  }
});

test('bin/env.js: BOM, password $ preservation, .env.production fallback, empty host placeholders, and quoted host panel values', () => {
  const envMod = require('../bin/env.js');
  const parsed = envMod.parse('\uFEFFAPP_NAME="My Shop"\nDB_PASS=MyP$ss123\nREF=${APP_NAME}\nEMPTY_REF=${MISSING:-fallback}\n');
  assert.equal(parsed.APP_NAME.value, 'My Shop');
  assert.equal(parsed.DB_PASS.value, 'MyP$ss123');

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-env-'));
  const saved = { ...process.env };
  try {
    fs.writeFileSync(path.join(dir, '.env.production'), '\uFEFFAPP_NAME="Prod App"\nDB_PASSWORD=MyP$ss123\nPUBLIC_APP_NAME="${APP_NAME}"\n');
    // empty placeholder in process.env does not shadow .env.production
    process.env.DB_PASSWORD = '';
    delete process.env.APP_NAME;
    delete process.env.PUBLIC_APP_NAME;
    assert.equal(envMod.loadEnv(dir, { production: false }), null, 'without production flag, .env.production is not loaded');
    const loaded = envMod.loadEnv(dir, { production: true });
    assert.equal(loaded, path.join(dir, '.env.production'));
    assert.equal(process.env.APP_NAME, 'Prod App');
    assert.equal(process.env.DB_PASSWORD, 'MyP$ss123');
    assert.equal(process.env.PUBLIC_APP_NAME, 'Prod App');

    // hosting panels often store pasted quotes verbatim in process.env
    const panelEnv = { APP_NAME: '"Panel Shop"', APP_KEY: " 'base64:abc' ", PUBLIC_APP_NAME: '"${APP_NAME}"', CUSTOM_VAR: '"keep-me"' };
    envMod.normalizeEnv(panelEnv);
    assert.equal(panelEnv.APP_NAME, 'Panel Shop');
    assert.equal(panelEnv.APP_KEY, 'base64:abc');
    assert.equal(panelEnv.PUBLIC_APP_NAME, 'Panel Shop');
    assert.equal(panelEnv.CUSTOM_VAR, '"keep-me"', 'non-Kreft keys are untouched');
  } finally {
    for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k];
    Object.assign(process.env, saved);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('DB_* env vars and quoted APP_KEY/APP_URL/DATABASE_URL work across urlFromEnv, inspect, and deploy driversFor', () => {
  const { urlFromEnv, parseUrl } = require('../bin/db.js');
  const url = urlFromEnv({ DB_CONNECTION: 'mysql', DB_HOST: 'db.host', DB_PORT: '3307', DB_DATABASE: 'my_shop', DB_USERNAME: 'admin@host', DB_PASSWORD: 'p@ss#1$2%3/4' });
  assert.equal(url, 'mysql://admin%40host:p%40ss%231%242%253%2F4@db.host:3307/my_shop');
  assert.equal(parseUrl(`"${url}"`).kind, 'mysql');

  const pgUrl = urlFromEnv({ DB_CONNECTION: 'pgsql', DB_HOST: 'pg.host', DB_DATABASE: 'shop', DB_USERNAME: 'u', DB_PASSWORD: 'pw', DB_SSL: 'true' });
  assert.equal(pgUrl, 'postgres://u:pw@pg.host:5432/shop?sslmode=require');

  const dir = backendDir();
  try {
    w(path.join(dir, 'node_modules', 'mysql2', 'package.json'), '{"name":"mysql2","version":"3.11.0","main":"index.js"}');
    w(path.join(dir, 'node_modules', 'mysql2', 'index.js'), '');
    const res = prod.inspect({
      project: dir, backendDir: path.join(dir, 'backend'), hasBackend: true, dbRoot: dir,
      env: { APP_KEY: `"${KEY}"`, APP_URL: "'https://shop.test'", DB_CONNECTION: 'mysql', DB_HOST: 'localhost', DB_DATABASE: 'shop', DB_USERNAME: 'root' },
    });
    assert.deepEqual(res.errors, []);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }

  // deploy/package.json picks up mysql2 from DB_CONNECTION in .env too
  const proj = project();
  try {
    fs.writeFileSync(path.join(proj, '.env'), 'APP_NAME=Shop\nAPP_KEY=base64:SECRETSECRETSECRET\nDB_CONNECTION=mysql\nDB_HOST=db\nDB_DATABASE=shop\n');
    assert.equal(build(proj).status, 0);
    const pkg = JSON.parse(fs.readFileSync(path.join(proj, 'deploy', 'package.json'), 'utf8'));
    assert.match(pkg.dependencies.mysql2, /^\^\d+\./);
  } finally { fs.rmSync(proj, { recursive: true, force: true }); }
});

test('isTrustedProxy trusts local Unix domain sockets without trusting external IPs or empty objects', () => {
  const { isTrustedProxy } = require('../bin/backend/http.js');
  const saved = process.env.TRUSTED_PROXIES;
  try {
    delete process.env.TRUSTED_PROXIES;
    assert.equal(isTrustedProxy({ socket: { server: { address: () => '/tmp/passenger.sock' } } }), true);
    assert.equal(isTrustedProxy({ socket: { remoteAddress: '10.0.0.5', server: { address: () => ({ port: 8000 }) } } }), false);
    assert.equal(isTrustedProxy({}), false);
  } finally {
    if (saved === undefined) delete process.env.TRUSTED_PROXIES; else process.env.TRUSTED_PROXIES = saved;
  }
});

test('layout() stays inside a project root named src, app, or public', () => {
  const { layout } = require('../bin/layout.js');
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-layout-'));
  try {
    w(path.join(base, 'index.html'), '<h1>parent</h1>'); // would previously trick layout() into climbing out
    for (const folder of ['src', 'app', 'public']) {
      const proj = path.join(base, folder);
      w(path.join(proj, 'package.json'), '{"name":"site"}');
      w(path.join(proj, 'frontend', 'index.html'), '<h1>app</h1>');
      fs.mkdirSync(path.join(proj, 'backend'), { recursive: true });
      const lay = layout(proj);
      assert.equal(fs.realpathSync(lay.project), fs.realpathSync(proj), `${folder}/ keeps its own project root`);
      assert.equal(fs.realpathSync(lay.frontend), fs.realpathSync(path.join(proj, 'frontend')));
    }
  } finally { fs.rmSync(base, { recursive: true, force: true }); }
});

test('guard.problem() treats EACCES/EPERM from realpathSync as non-fatal', () => {
  const guard = require('../bin/guard.js');
  const orig = fs.realpathSync;
  fs.realpathSync = () => { throw Object.assign(new Error('permission denied'), { code: 'EACCES' }); };
  try {
    assert.equal(guard.problem('/restricted/host/app'), null);
  } finally {
    fs.realpathSync = orig;
  }
});

test('ssr.render() gracefully skips drawing when origin() returns null (e.g. Unix domain socket)', async () => {
  const ssr = require('../bin/ssr.js').create({ root: ROOT, origin: () => null, cached: false });
  assert.equal(await ssr.render('/', ''), null);
});

test('kreft build generates SEO & AI discovery files (sitemap.xml, robots.txt, llms.txt, head tags) and AI-ready deploy/ manifest + AGENTS.md', () => {
  const dir = project();
  try {
    w(path.join(dir, 'frontend', 'index.html'), '<!doctype html><html><head><base href="/"><title>Acme Shop</title><meta name="description" content="Fast handmade goods"></head><body><div id="app"></div><script src="kreftjs.js"></script><script>Kreftjs.app("App.kreft").mount("#app")</script></body></html>');
    w(path.join(dir, 'frontend', 'routes', 'web.kreft'), [
      "Route.view('/', 'pages/Home.kreft').title('Home')",
      "Route.view('/about', 'pages/About.kreft').title('About Us')",
      "Route.middleware('auth').group(() => { Route.view('/dashboard', 'pages/Dashboard.kreft').title('Dashboard') })",
      "Route.dev(() => { Route.view('/error-monitor', 'pages/ErrorMonitor.kreft') })",
    ].join('\n') + '\n');
    w(path.join(dir, 'frontend', 'pages', 'Home.kreft'), '<view><h1>Home</h1></view>\n');
    w(path.join(dir, 'frontend', 'pages', 'About.kreft'), '<view><h1>About</h1></view>\n');
    w(path.join(dir, 'frontend', 'pages', 'Dashboard.kreft'), '<view><h1>Dash</h1></view>\n');
    w(path.join(dir, 'frontend', 'pages', 'ErrorMonitor.kreft'), '<view><h1>Err</h1></view>\n');

    const r = build(dir, '--url', 'https://acme.example');
    assert.equal(r.status, 0, r.stdout + r.stderr);

    const dist = path.join(dir, 'dist');
    const dep = path.join(dir, 'deploy');

    // SEO & AI discovery files in dist/ and deploy/public/
    const sitemap = fs.readFileSync(path.join(dist, 'sitemap.xml'), 'utf8');
    assert.match(sitemap, /https:\/\/acme\.example\//);
    assert.match(sitemap, /https:\/\/acme\.example\/about/);
    assert.doesNotMatch(sitemap, /dashboard|error-monitor/, 'private and dev routes stay out of sitemap.xml');

    const robots = fs.readFileSync(path.join(dist, 'robots.txt'), 'utf8');
    assert.match(robots, /Allow: \//);
    assert.match(robots, /Disallow: \/api\//);
    assert.match(robots, /Sitemap: https:\/\/acme\.example\/sitemap\.xml/);

    const llms = fs.readFileSync(path.join(dist, 'llms.txt'), 'utf8');
    assert.match(llms, /# Acme Shop/);
    assert.match(llms, /> Fast handmade goods/);
    assert.match(llms, /\[About Us\]\(https:\/\/acme\.example\/about\)/);
    assert.doesNotMatch(llms, /dashboard|error-monitor|SECRETSECRETSECRET|hunter2/);

    // Head SEO enrichment without overwriting existing tags
    const html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
    assert.match(html, /property="og:title" content="Acme Shop"/);
    assert.match(html, /name="twitter:card" content="summary"/);
    assert.match(html, /rel="canonical" href="https:\/\/acme\.example\/"/);
    assert.match(html, /rel="sitemap"[^>]*href="sitemap\.xml"/);
    assert.match(html, /href="llms\.txt"/);
    assert.match(html, /application\/ld\+json[\s\S]*"@type":"WebSite"/);

    // .htaccess compression & security headers
    const htaccess = fs.readFileSync(path.join(dist, '.htaccess'), 'utf8');
    assert.match(htaccess, /mod_deflate\.c/);
    assert.match(htaccess, /X-Content-Type-Options "nosniff"/);

    // AI-accessible deploy/ files (zero secrets, refused by deploy/.htaccess)
    assert.ok(fs.existsSync(path.join(dep, 'AGENTS.md')));
    assert.ok(fs.existsSync(path.join(dep, 'CLAUDE.md')));
    const manifest = JSON.parse(fs.readFileSync(path.join(dep, 'deploy-manifest.json'), 'utf8'));
    assert.equal(manifest.schema, 'kreft-deploy/v1');
    assert.equal(manifest.runtime.entry, 'server.js');
    assert.equal(manifest.seo.sitemap, 'public/sitemap.xml');
    assert.equal(manifest.seo.llms, 'public/llms.txt');
    assert.ok(manifest.api.some((a) => a.includes('/api/hello')));
    assert.ok(manifest.models.some((m) => m.includes('Product')));
    assert.ok(manifest.envKeys.includes('APP_KEY'));
    const manifestRaw = JSON.stringify(manifest);
    for (const secret of ['SECRETSECRETSECRET', 'hunter2', 'u:pw@mail']) assert.ok(!manifestRaw.includes(secret));

    const route = apache(fs.readFileSync(path.join(dep, '.htaccess'), 'utf8'));
    for (const priv of ['/AGENTS.md', '/CLAUDE.md', '/deploy-manifest.json']) assert.equal(route(priv), 403, `${priv} is refused`);

    // rewriteLocalOrigin replaces local placeholder with live server APP_URL
    const { rewriteLocalOrigin } = require('../bin/build-seo.js');
    assert.equal(rewriteLocalOrigin('Sitemap: http://localhost:8000/sitemap.xml', 'https://live.example/'), 'Sitemap: https://live.example/sitemap.xml');

    // --no-seo skips generating sitemap.xml, robots.txt, and llms.txt
    const noSeo = build(dir, '--no-seo');
    assert.equal(noSeo.status, 0, noSeo.stdout + noSeo.stderr);
    assert.equal(fs.existsSync(path.join(dist, 'sitemap.xml')), false);
    assert.equal(fs.existsSync(path.join(dist, 'robots.txt')), false);
    assert.equal(fs.existsSync(path.join(dist, 'llms.txt')), false);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
