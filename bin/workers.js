/*
 * kreft serve --workers 4 (or max): several copies of the server share one port, so the app uses more than one CPU core.
 *
 *   the main process   answers no requests. It starts the copies, starts a copy again when it stops by itself, and stops
 *                      them all on Ctrl+C or SIGTERM (requests that are running get 8 seconds to finish).
 *   copy 0             starts alone first: it checks the settings and runs the migrations (KREFT_MIGRATE_ON_START). If it
 *                      cannot start, nothing starts, and its message is shown once. It also runs the queue and the schedule.
 *   copies 1, 2 …      start when copy 0 answers.
 *
 * When a copy crashes, the requests it was answering are lost. A connection that Node.js was handing to it in that moment
 * stays open without an answer until the visitor's side gives up (a limit of Node's cluster module, not of a normal stop).
 *
 * The copies share no memory. What must be the same in all of them belongs in Redis: see sharingWarnings().
 */
const cluster = require('cluster');
const os = require('os');

const STOP_MESSAGE = 'kreft:stop';
const READY_MESSAGE = 'kreft:ready'; // { type, port }: a copy answers requests now
const STOP_TIMEOUT_MS = 8000; // shorter than the 10 seconds Docker waits before it ends everything
const FIRST_RESTART_DELAY_MS = 500;
const MAX_RESTART_DELAY_MS = 30000;
const HEALTHY_AFTER_MS = 10000; // a copy that ran this long and then stopped is started again without a longer wait

// '4' → 4, 'max' → one per CPU core; anything else is an error that says what to write
function parseWorkers(text) {
  if (String(text).toLowerCase() === 'max') return os.availableParallelism();
  const count = Number(text);
  if (/^\d+$/.test(String(text)) && count >= 1 && count <= 256) return count;
  throw new Error(`--workers needs a number from 1 to 256, or max (one per CPU core): kreft serve --workers 4. It got: ${text}`);
}

// Which copy is this process? null when it was not started by runWorkers (KREFT_WORKER alone could come from the shell).
function currentCopy() {
  if (!cluster.isWorker || process.env.KREFT_WORKER === undefined) return null;
  return Number(process.env.KREFT_WORKER);
}

// Why this process cannot start copies, or null when it can
function cannotStartCopies() {
  if (process.versions.bun) return '--workers needs Node.js (Bun cannot share a port between copies on every system), so one copy runs.';
  if (cluster.isWorker) return '--workers is ignored: this server is already one of several copies (pm2). Choose their number with WEB_INSTANCES.';
  return null;
}

// Settings that keep something in the memory of one copy, and what goes wrong then
function sharingWarnings(count, env = process.env) {
  // the first of these names that is set: BROADCAST_DRIVER and CACHE_DRIVER are the older names
  const setting = (...names) => String(names.map((name) => env[name]).find(Boolean) || '').trim().toLowerCase();
  const warnings = [];
  if (setting('BROADCAST_CONNECTION', 'BROADCAST_DRIVER') !== 'redis') {
    warnings.push('Broadcasts reach only the browsers connected to the same copy, and browsers without WebSocket (event streams) cannot subscribe. Set BROADCAST_CONNECTION=redis.');
  }
  if (setting('CACHE_STORE', 'CACHE_DRIVER') !== 'redis') {
    warnings.push(`Each copy counts the throttle limits by itself, so a visitor can make up to ${count} times as many requests. Set CACHE_STORE=redis.`);
  }
  if (setting('SHIELD') && !['false', '0', 'off', 'no'].includes(setting('SHIELD'))) {
    warnings.push('SHIELD counts visitors in each copy by itself. Lower SHIELD_MAX_REQUESTS, or limit requests in nginx or your CDN.');
  }
  return warnings;
}

// Starts the copies and stays until they are stopped. `args` are the arguments of `kreft`: ['serve', 'dist', …]
function runWorkers({ script, args, count, log = console }) {
  const copies = new Map(); // copy number → its cluster worker. Changed by startCopy and when a copy stops
  let sharedPort = null;    // the port copy 0 got; the others must use the same one
  let othersStarted = false;
  let stopping = false;
  let restartDelay = FIRST_RESTART_DELAY_MS;
  cluster.setupPrimary({ exec: script, args });

  function startCopy(number) {
    const env = { KREFT_WORKER: String(number), KREFT_WORKERS: String(count), NODE_APP_INSTANCE: String(number) };
    if (sharedPort) env.PORT = String(sharedPort);
    const worker = cluster.fork(env);
    const startedAt = Date.now();
    copies.set(number, worker);
    // (not the 'listening' event of cluster: that also comes for a port the app opens for something of its own)
    if (number === 0) worker.on('message', (message) => { if (message && message.type === READY_MESSAGE) startOthers(message.port); });
    worker.once('exit', (code, signal) => {
      copies.delete(number);
      afterExit(number, { code, signal, ranFor: Date.now() - startedAt });
    });
  }

  function startOthers(port) {
    if (othersStarted) return;
    othersStarted = true;
    sharedPort = port;
    for (let number = 1; number < count; number++) startCopy(number);
  }

  function afterExit(number, { code, signal, ranFor }) {
    if (stopping) {
      if (!copies.size) process.exit(0);
      return;
    }
    if (!othersStarted) process.exit(code || 1); // copy 0 could not start, and has said why
    restartDelay = ranFor > HEALTHY_AFTER_MS ? FIRST_RESTART_DELAY_MS : Math.min(restartDelay * 2, MAX_RESTART_DELAY_MS);
    log.error(`  Copy ${number} of the server stopped (${signal || 'exit code ' + code}). It starts again in ${restartDelay / 1000} s.`);
    setTimeout(() => { if (!stopping) startCopy(number); }, restartDelay);
  }

  function stop() {
    if (stopping) return;
    stopping = true;
    if (!copies.size) process.exit(0);
    for (const worker of copies.values()) if (worker.isConnected()) worker.send(STOP_MESSAGE);
    setTimeout(() => {
      for (const worker of copies.values()) worker.process.kill('SIGKILL');
    }, STOP_TIMEOUT_MS);
  }

  require('./guard.js').watch([process.cwd()]); // the folder is gone: do not start copies again and again
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
  startCopy(0);
}

// In a copy: when the main process says stop, take no new requests, finish the running ones, then leave.
function stopWhenAsked(server) {
  // Ctrl+C reaches every process of the terminal, and systemd sends SIGTERM to all of them. The main process decides, so
  // the running requests can finish. (When the main process itself is gone, Node.js ends its copies.)
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.removeAllListeners(signal);
    process.on(signal, () => {});
  }
  process.on('message', (message) => {
    if (message !== STOP_MESSAGE) return;
    server.close(() => process.exit(0));
    closeOpenConnections(server);
  });
}

// server.close() waits for every connection. A browser keeps its connection after an answer, and a WebSocket or an event
// stream stays open for hours, so without this each stop would take the full STOP_TIMEOUT_MS.
function closeOpenConnections(server) {
  const { sockets } = require('./backend/broadcast.js').Broadcast._hub;
  for (const connection of [...sockets.values()]) connection.close(1001, 'The server is restarting'); // browsers connect again
  setInterval(() => server.closeIdleConnections(), 100); // a connection is idle once its running request is answered
}

// In a copy: tell the main process that this copy answers, and on which port (null for a Unix socket)
function reportReady(server) {
  const address = server.address();
  process.send({ type: READY_MESSAGE, port: address && typeof address === 'object' ? address.port : null });
}

module.exports = { parseWorkers, currentCopy, cannotStartCopies, sharingWarnings, runWorkers, stopWhenAsked, reportReady };
