// Measures the Kreft backend: starts `kreft serve` on the small app in app/, asks it for a few seconds per route, and
// prints requests a second. Compare two versions with KREFT_CLI=/path/to/other/bin/kreftjs.js.
// Several copies of the server: WORKERS=4 LOADERS=4 node bench/server/run.js
// Usage:  node bench/server/run.js [seconds per route, default 3]
'use strict';
const { spawn, execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const REPO = path.resolve(__dirname, '..', '..');
const CLI = process.env.KREFT_CLI || path.join(REPO, 'bin', 'kreftjs.js');
const SECONDS = Number(process.argv[2]) || 3;
const PORT = Number(process.env.PORT) || 4790;
const WORKERS = process.env.WORKERS || '1'; // kreft serve --workers
const LOADERS = Number(process.env.LOADERS) || 2; // more copies of the server need more load
const CONNECTIONS_PER_LOADER = 32;
const POSTS = 1000;
const ROUTES = [
  ['a plain route', '/api/hello'],
  ['with a middleware', '/api/guarded/7'],
  ['one model by id', '/api/posts/7'],
  ['20 rows', '/api/rows'],
];

function makeDatabase(file) {
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(file);
  db.exec('CREATE TABLE posts (id INTEGER PRIMARY KEY, title TEXT, body TEXT, created_at TEXT, updated_at TEXT)');
  const insert = db.prepare('INSERT INTO posts (title, body) VALUES (?, ?)');
  db.exec('BEGIN');
  for (let i = 1; i <= POSTS; i++) insert.run(`Post ${i}`, 'A short text. '.repeat(8));
  db.exec('COMMIT');
  db.close();
}

async function waitUntilUp(url) {
  for (let i = 0; i < 100; i++) {
    try { return await fetch(url); } catch (_) { await new Promise((r) => setTimeout(r, 100)); /* not listening yet */ }
  }
  throw new Error(`Nothing answered at ${url} within 10 seconds. Is port ${PORT} in use? Set PORT to another one.`);
}

function runLoader(route, seconds) {
  const args = [path.join(__dirname, 'load.js'), PORT, route, seconds, CONNECTIONS_PER_LOADER];
  return new Promise((resolve, reject) => {
    execFile(process.execPath, args.map(String), (error, out) => (error ? reject(error) : resolve(JSON.parse(out))));
  });
}

async function measure(name, route) {
  const loadAll = (seconds) => Promise.all(Array.from({ length: LOADERS }, () => runLoader(route, seconds)));
  await loadAll(1); // warm up: V8 compiles the hot code first
  const results = await loadAll(SECONDS);
  const sum = (key) => results.reduce((total, r) => total + r[key], 0);
  const slowest = (key) => Math.max(...results.map((r) => r.latencies[key]));
  console.log(`${name.padEnd(20)} ${String(Math.round(sum('requests') / SECONDS)).padStart(8)} req/s   `
    + `p50 ${slowest('p50')} ms   p99 ${slowest('p99')} ms   failed ${sum('failed')}`);
}

async function withServer(args, firstUrl, work) {
  const env = { ...process.env, NODE_ENV: 'production', APP_KEY: 'base64:' + Buffer.alloc(32, 7).toString('base64') };
  const server = spawn(process.execPath, args, { cwd: path.join(__dirname, 'app'), env, stdio: ['ignore', 'ignore', 'inherit'] });
  try {
    await waitUntilUp(`http://127.0.0.1:${PORT}${firstUrl}`);
    await work();
  } finally {
    server.kill();
    await new Promise((resolve) => server.once('exit', resolve));
  }
}

async function main() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-bench-'));
  const database = path.join(dir, 'bench.db');
  makeDatabase(database);
  try {
    if (!process.env.SKIP_NODE) {
      await withServer([path.join(__dirname, 'plain-node.js'), String(PORT)], '/', () => measure('plain Node.js', '/'));
    }
    const args = [CLI, 'serve', 'public', '--backend', '.', '--db', `sqlite:${database}`, '--port', String(PORT)];
    if (WORKERS !== '1') args.push('--workers', WORKERS);
    await withServer(args, '/api/hello', async () => {
      for (const [name, route] of ROUTES) await measure(name, route);
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

main();
