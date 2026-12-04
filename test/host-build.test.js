'use strict';
// A Node.js host that builds the project itself (Hostinger "Node.js app" with uploaded files): npm install, npm run build,
// then npm start or the entry file server.js. A new app used to have no dependencies (the host said "kreft: command not
// found") and `npm start` was `kreft dev --seed` (the development server, with the demo login).   Run: npm test
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const net = require('node:net');
const http = require('node:http');
const { spawn, spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const KREFT = path.join(ROOT, 'bin', 'kreftjs.js');
const VERSION = require('../package.json').version;

function newApp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-hostbuild-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const made = spawnSync(process.execPath, [KREFT, 'new', 'app', '--js', '--db', 'sqlite'], { cwd: dir, encoding: 'utf8', input: '' });
  assert.equal(made.status, 0, made.stdout + made.stderr);
  return { app: path.join(dir, 'app'), out: made.stdout };
}

test('kreft new: package.json lists kreftjs, and npm start / main is the production server, not kreft dev', (t) => {
  const { app, out } = newApp(t);
  const pkg = JSON.parse(fs.readFileSync(path.join(app, 'package.json'), 'utf8'));
  assert.equal(pkg.dependencies.kreftjs, VERSION, 'npm install gives the host the kreft command');
  assert.equal(pkg.scripts.build, 'kreft build');
  assert.equal(pkg.scripts.start, 'node server.js');
  assert.equal(pkg.scripts.dev, 'kreft dev --seed', 'development keeps the dev server and the seed');
  assert.equal(pkg.main, 'server.js');
  assert.deepEqual(pkg.engines, { node: '>=22.5' });
  assert.ok(fs.existsSync(path.join(app, 'server.js')), 'the entry file a host looks for');
  assert.match(out, /npm install\s+\(kreftjs\)/, 'the next steps say to install');
});

test('server.js before a build says to run npm run build, instead of a stack trace', (t) => {
  const { app } = newApp(t);
  const r = spawnSync(process.execPath, [path.join(app, 'server.js')], { cwd: os.tmpdir(), encoding: 'utf8' });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /dist\/ is missing: run `npm run build` first/);
});

const freePort = () => new Promise((ok) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });
const get = (port, url) => new Promise((ok, fail) => http.get({ port, host: '127.0.0.1', path: url }, (res) => {
  let body = ''; res.on('data', (d) => (body += d)); res.on('end', () => ok({ status: res.statusCode, body }));
}).on('error', fail));
const canLoopback = spawnSync(process.execPath, ['-e', "const s=require('net').createServer().listen(0,'127.0.0.1',()=>{const c=require('net').connect(s.address().port,'127.0.0.1',()=>{c.end();s.close();process.exit(0)});c.on('error',()=>process.exit(1))});s.on('error',()=>process.exit(1))"]).status === 0;
const cleanEnv = () => { const e = { ...process.env }; for (const k of Object.keys(e)) if (/^(APP_|DATABASE_URL|PORT|HOST|KREFT_|HEALTH_PATH|QUEUE_|SCHEDULER|NODE_ENV)/.test(k)) delete e[k]; return e; };

test('the host flow: build in the project, then server.js serves dist/ and the API, and a new build keeps the database and uploads', { skip: !canLoopback && 'loopback network connection is restricted' }, async (t) => {
  const { app } = newApp(t);
  // npm install, without the network: kreftjs from this repository
  fs.mkdirSync(path.join(app, 'node_modules'));
  fs.symlinkSync(ROOT, path.join(app, 'node_modules', 'kreftjs'), 'junction');
  fs.rmSync(path.join(app, '.env')); // a host has its settings in the environment, not in an uploaded .env
  const b = spawnSync(process.execPath, [KREFT, 'build'], { cwd: app, encoding: 'utf8' });
  assert.equal(b.status, 0, b.stdout + b.stderr);
  assert.ok(fs.existsSync(path.join(app, 'dist', 'index.html')));

  const port = await freePort();
  const env = { ...cleanEnv(), APP_ENV: 'production', APP_DEBUG: 'false', APP_KEY: 'base64:' + Buffer.alloc(32, 7).toString('base64'),
    APP_URL: `http://127.0.0.1:${port}`, DATABASE_URL: 'sqlite:backend/database/app.db', KREFT_MIGRATE_ON_START: 'true', PORT: String(port), HOST: '127.0.0.1', KREFT_SSR: 'off' };
  let out = '';
  const child = spawn(process.execPath, [path.join(app, 'server.js')], { cwd: os.tmpdir(), env });
  t.after(() => child.kill());
  child.stdout.on('data', (d) => (out += d));
  child.stderr.on('data', (d) => (out += d));
  let up = null;
  for (let i = 0; i < 150 && !up; i++) { try { up = await get(port, '/up'); } catch (_) { await new Promise((k) => setTimeout(k, 100)); } }
  assert.ok(up, 'the server did not start: ' + out);
  assert.equal(up.status, 200, up.body);
  assert.equal(JSON.parse(up.body).database, 'ok');
  assert.match(out, /PRODUCTION/, 'the production server, not kreft dev');
  assert.doesNotMatch(out, /test@example\.com/, 'no demo login is seeded');
  assert.equal((await get(port, '/')).status, 200);
  for (const secret of ['/backend/routes/api.js', '/.env', '/server.js', '/package.json']) assert.equal((await get(port, secret)).status, 404, secret);
  child.kill();
  await new Promise((k) => child.once('exit', k));

  // the live data is in the project's backend/, not in deploy/: building again (a redeploy) keeps it
  const db = path.join(app, 'backend', 'database', 'app.db');
  const upload = path.join(app, 'backend', 'storage', 'app', 'public', 'avatar.png');
  assert.ok(fs.existsSync(db), 'the SQLite database is in backend/database');
  fs.mkdirSync(path.dirname(upload), { recursive: true });
  fs.writeFileSync(upload, 'x');
  const again = spawnSync(process.execPath, [KREFT, 'build'], { cwd: app, encoding: 'utf8' });
  assert.equal(again.status, 0, again.stdout + again.stderr);
  assert.ok(fs.existsSync(db), 'a build keeps the database');
  assert.ok(fs.existsSync(upload), 'a build keeps the uploads');
});

test('root server.js resolves kreftjs via NODE_PATH, falls back to public/, and filters launcher/stray args', (t) => {
  const { app } = newApp(t);
  const venv = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-root-venv-'));
  t.after(() => fs.rmSync(venv, { recursive: true, force: true }));
  fs.mkdirSync(path.join(venv, 'kreftjs', 'bin'), { recursive: true });
  fs.writeFileSync(path.join(venv, 'kreftjs', 'package.json'), '{"name":"kreftjs","version":"0.0.0"}');
  fs.writeFileSync(path.join(venv, 'kreftjs', 'bin', 'kreftjs.js'), 'console.log(JSON.stringify(process.argv.slice(2)));\n');
  fs.mkdirSync(path.join(app, 'dist'), { recursive: true });
  fs.writeFileSync(path.join(app, 'dist', 'index.html'), '<!doctype html>');

  const env = { ...cleanEnv(), NODE_PATH: venv };
  const direct = spawnSync(process.execPath, [path.join(app, 'server.js'), 'production', '--port', '4100'], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  assert.equal(direct.status, 0, direct.stdout + direct.stderr);
  assert.deepEqual(JSON.parse(direct.stdout.trim()), ['serve', 'dist', '--port', '4100']);

  const viaHost = spawnSync(process.execPath, ['-e', `require(${JSON.stringify(path.join(app, 'server.js'))})`, 'lsnode-arg', '--port', '9999'], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  assert.equal(viaHost.status, 0, viaHost.stdout + viaHost.stderr);
  assert.deepEqual(JSON.parse(viaHost.stdout.trim()), ['serve', 'dist']);

  // if dist/ is absent but public/ is present, server.js serves public/
  fs.rmSync(path.join(app, 'dist'), { recursive: true, force: true });
  fs.mkdirSync(path.join(app, 'public'), { recursive: true });
  fs.writeFileSync(path.join(app, 'public', 'index.html'), '<!doctype html>');
  const pubRun = spawnSync(process.execPath, [path.join(app, 'server.js')], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  assert.equal(pubRun.status, 0, pubRun.stdout + pubRun.stderr);
  assert.deepEqual(JSON.parse(pubRun.stdout.trim()), ['serve', 'public']);
});
