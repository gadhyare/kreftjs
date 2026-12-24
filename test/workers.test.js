// kreft serve --workers: several copies of the server on one port (bin/workers.js)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

const { parseWorkers, sharingWarnings } = require('../bin/workers.js');

const CLI = path.join(__dirname, '..', 'bin', 'kreftjs.js');
const WAIT_MS = 15000;

const API = `
const { Route } = require('kreftjs/server')
if (process.env.OWN_PORT) require('http').createServer().listen(Number(process.env.OWN_PORT), '127.0.0.1')
Route.get('/copy', () => ({ copy: process.env.KREFT_WORKER, pid: process.pid, port: process.env.PORT }))
Route.get('/slow', async () => { await new Promise((r) => setTimeout(r, 1000)); return { done: true } })
`;
const MIGRATION = `
module.exports = {
  up: (schema) => schema.create('posts', (table) => { table.id() }),
  down: (schema) => schema.dropIfExists('posts'),
}
`;

function freePort() {
  return new Promise((resolve) => {
    const probe = net.createServer().listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

async function until(check, what) {
  const started = Date.now();
  while (Date.now() - started < WAIT_MS) {
    const result = await check();
    if (result) return result;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`Waited ${WAIT_MS / 1000} s for: ${what}`);
}

// Starts `kreft serve` on a small app; stops it and removes the app when the test ends
async function startServer(t, { args = ['--workers', '3'], env = {} } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-workers-'));
  const write = (name, text) => {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), text);
  };
  write('dist/index.html', '<!doctype html><title>Workers</title>');
  write('routes/api.js', API);
  write('database/migrations/2026_01_01_000000_create_posts.js', MIGRATION);
  const port = await freePort();
  const settings = {
    ...process.env, NODE_ENV: 'production', HOST: '127.0.0.1', APP_URL: 'http://localhost',
    APP_KEY: 'base64:' + Buffer.alloc(32, 1).toString('base64'), DATABASE_URL: 'sqlite:' + path.join(dir, 'app.db'),
    KREFT_MIGRATE_ON_START: 'true', ...env,
  };
  const child = spawn(process.execPath, [CLI, 'serve', 'dist', '--backend', '.', '--port', String(port), ...args], { cwd: dir, env: settings });
  const server = { child, port, output: '', exitCode: undefined };
  child.stdout.on('data', (text) => { server.output += text; });
  child.stderr.on('data', (text) => { server.output += text; });
  const exited = new Promise((resolve) => child.once('exit', (code) => { server.exitCode = code; resolve(code); }));
  server.exited = exited;
  t.after(async () => {
    if (server.exitCode === undefined) child.kill('SIGKILL');
    await exited;
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  });
  return server;
}

// one request on its own connection, so it can reach any copy; null when the server does not answer.
// The time limit matters: a connection that is handed to a copy in the moment that copy is killed never gets an answer.
function ask(server, address) {
  return new Promise((resolve) => {
    const request = http.get({ host: '127.0.0.1', port: server.port, path: address, agent: false }, (answer) => {
      let text = '';
      answer.on('data', (part) => { text += part; });
      answer.on('end', () => resolve(answer.statusCode === 200 ? JSON.parse(text) : null));
    });
    request.setTimeout(5000, () => request.destroy());
    request.on('error', () => resolve(null));
    request.on('close', () => resolve(null)); // after an answer this changes nothing
  });
}

// asks until `count` different copies have answered → Map of copy number → process id
function copiesThatAnswer(server, count) {
  const seen = new Map();
  return until(async () => {
    const answer = await ask(server, '/api/copy');
    if (answer) seen.set(answer.copy, answer.pid);
    return seen.size === count && seen;
  }, `${count} copies to answer. Output:\n${server.output}`);
}

const times = (text, pattern) => (text.match(pattern) || []).length;

test('--workers takes a number or max, and says what to write for anything else', () => {
  assert.strictEqual(parseWorkers('4'), 4);
  assert.strictEqual(parseWorkers('max'), os.availableParallelism());
  for (const wrong of ['0', '-1', '2.5', 'many', '', undefined, '1000']) {
    assert.throws(() => parseWorkers(wrong), /kreft serve --workers 4/);
  }
});

test('the warnings name each setting that keeps something in one copy, and Redis settles them', () => {
  assert.match(sharingWarnings(4, {}).join('\n'), /BROADCAST_CONNECTION=redis[^]*up to 4 times[^]*CACHE_STORE=redis/);
  assert.deepStrictEqual(sharingWarnings(4, { BROADCAST_CONNECTION: 'redis', CACHE_STORE: 'redis' }), []);
  assert.deepStrictEqual(sharingWarnings(4, { BROADCAST_DRIVER: 'redis', CACHE_DRIVER: 'redis' }), [], 'the older names count too');
  assert.match(sharingWarnings(2, { SHIELD: 'true' }).join('\n'), /SHIELD_MAX_REQUESTS/);
});

test('the copies share one port, migrate once, print the address once, and one that dies is started again', async (t) => {
  const server = await startServer(t);
  const before = await copiesThatAnswer(server, 3);
  assert.deepStrictEqual([...before.keys()].sort(), ['0', '1', '2']);
  assert.strictEqual(times(server.output, /Nothing to migrate|migrations? ran/g), 1, server.output);
  assert.strictEqual(times(server.output, /3 copies of the server share this address/g), 1, server.output);

  process.kill(before.get('1'), 'SIGKILL');
  await until(async () => {
    const answer = await ask(server, '/api/copy');
    return answer && answer.copy === '1' && answer.pid !== before.get('1');
  }, 'copy 1 to come back');
  assert.match(server.output, /Copy 1 of the server stopped/);
});

test('SIGTERM lets a running request finish, then every copy ends', { skip: process.platform === 'win32' }, async (t) => {
  const server = await startServer(t, { args: ['--workers', '2'] });
  const copies = await copiesThatAnswer(server, 2);
  const slow = ask(server, '/api/slow');
  await new Promise((resolve) => setTimeout(resolve, 300)); // the request has reached a copy
  server.child.kill('SIGTERM');
  assert.deepStrictEqual(await slow, { done: true });
  assert.strictEqual(await server.exited, 0);
  for (const pid of copies.values()) assert.throws(() => process.kill(pid, 0), /ESRCH/);
});

test('when the main process is killed, no copy stays behind', { skip: process.platform === 'win32' }, async (t) => {
  const server = await startServer(t, { args: ['--workers', '2'] });
  const copies = await copiesThatAnswer(server, 2);
  server.child.kill('SIGKILL');
  const isGone = (pid) => { try { process.kill(pid, 0); return false; } catch (_) { return true; /* no such process */ } };
  await until(() => [...copies.values()].every(isGone), 'the copies to end');
});

test('a wrong setting or an in-memory database stops the start with one message', async (t) => {
  const noKey = await startServer(t, { env: { APP_KEY: '' } });
  assert.strictEqual(await noKey.exited, 1);
  assert.strictEqual(times(noKey.output, /APP_KEY is not set/g), 1, noKey.output);
  const inMemory = await startServer(t, { env: { DATABASE_URL: 'sqlite::memory:' } });
  assert.strictEqual(await inMemory.exited, 1);
  assert.strictEqual(times(inMemory.output, /cannot use an in-memory database/g), 1, inMemory.output);
});

test('a wrong number of workers is an error, and --workers 1 is the plain server', async (t) => {
  const wrong = await startServer(t, { args: ['--workers', 'many'] });
  assert.strictEqual(await wrong.exited, 1);
  assert.match(wrong.output, /--workers needs a number/);
  const one = await startServer(t, { args: ['--workers', '1'] });
  const answer = await until(() => ask(one, '/api/copy'), 'the server to answer');
  assert.strictEqual(answer.pid, one.child.pid);
});

test('the schedule runs in copy 0 only, so a task does not run once per copy', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-schedule-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const preload = path.join(dir, 'preload.js'); // says which copy starts the schedule, instead of waiting a minute for a task
  const schedule = path.join(__dirname, '..', 'bin', 'backend', 'schedule.js');
  fs.writeFileSync(preload, `require(${JSON.stringify(schedule)}).startScheduler = () => console.log('schedule in copy ' + process.env.KREFT_WORKER)`);
  const server = await startServer(t, { env: { NODE_OPTIONS: `--require "${preload.replace(/\\/g, '/')}"` } });
  await copiesThatAnswer(server, 3);
  assert.deepStrictEqual(server.output.match(/schedule in copy \w+/g), ['schedule in copy 0'], server.output);
});

test('open connections (keep-alive, WebSocket, SSE) do not hold up a stop', { skip: process.platform === 'win32' }, async (t) => {
  const server = await startServer(t, { args: ['--workers', '2'] });
  await copiesThatAnswer(server, 2);
  const agent = new http.Agent({ keepAlive: true });
  t.after(() => agent.destroy());
  const open = (address, options) => new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port: server.port, path: address, ...options }, resolve).on('error', reject);
  });
  const events = await open('/broadcasting/sse', { agent: false });
  events.on('error', () => {}); // the server ends it
  events.resume();
  const socket = new WebSocket(`ws://127.0.0.1:${server.port}/broadcasting/ws`);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = () => reject(new Error('no WebSocket')); });
  const socketClosed = new Promise((resolve) => { socket.onclose = (event) => resolve(event.code); });
  const slow = open('/api/slow', { agent });
  await new Promise((resolve) => setTimeout(resolve, 300)); // the request has reached a copy

  const askedAt = Date.now();
  server.child.kill('SIGTERM');
  const answer = await slow;
  answer.resume();
  assert.strictEqual(answer.statusCode, 200);
  assert.strictEqual(await server.exited, 0);
  assert.ok(Date.now() - askedAt < 4000, `it took ${Date.now() - askedAt} ms`);
  assert.strictEqual(await socketClosed, 1001, 'the browser is told that the server goes away, so it connects again');
});

test('a port the app opens for itself is not taken for the port of the server', async (t) => {
  const ownPort = await freePort();
  const server = await startServer(t, { args: ['--workers', '2'], env: { OWN_PORT: String(ownPort) } });
  await copiesThatAnswer(server, 2);
  const second = await until(async () => { const a = await ask(server, '/api/copy'); return a && a.copy === '1' && a; }, 'copy 1');
  assert.strictEqual(second.port, String(server.port));
});

test('TOTP.verifyOnce: a two-factor code used in one copy is refused in another', async (t) => {
  const { execFileSync } = require('node:child_process');
  const { TOTP } = require('../server.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-totp-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const secret = TOTP.secret();
  const code = TOTP.code(secret);
  const script = `
    require(${JSON.stringify(path.join(__dirname, '..', 'bin', 'backend', 'model.js'))}).setBaseDir(process.cwd())
    const { TOTP } = require(${JSON.stringify(path.join(__dirname, '..', 'server.js'))})
    TOTP.verifyOnce(...process.argv.slice(1)).then((ok) => { console.log(ok); process.exit() })`;
  const inAnotherCopy = (given) => execFileSync(process.execPath, ['-e', script, secret, given], { cwd: dir, env: { ...process.env, CACHE_STORE: 'file' } }).toString().trim();
  assert.strictEqual(inAnotherCopy(code === '000000' ? '000001' : '000000'), 'false');
  assert.strictEqual(inAnotherCopy(code), 'true');
  assert.strictEqual(inAnotherCopy(code), 'false');
});
