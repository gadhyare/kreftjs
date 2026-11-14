/*
 * Jobs, queues, chains and batches.
 *
 *   // app/Jobs/SendWelcomeEmail.js
 *   const { Job, Mail, RateLimited } = require('kreftjs/server')
 *   class SendWelcomeEmail extends Job {
 *     static tries = 3                 // try again after an error, up to 3 times (0 = no limit; use retryUntil then)
 *     static backoff = [10, 60]        // seconds before the 2nd, 3rd… try ('exponential' doubles: 2, 4, 8 … 3600)
 *     static timeout = 30              // seconds one try may take
 *     static maxExceptions = 2         // errors allowed (a release() is not an error)
 *     static queue = 'emails'          // a named queue (the worker takes queues in the order given: --queue=high,default)
 *     static unique = true             // not queued again while one is waiting (uniqueId() / uniqueFor = 3600)
 *     constructor(user) { super(); this.user = user }   // models are stored as their id and read again
 *     middleware() { return [new RateLimited('emails', { max: 100, per: 60 })] }
 *     async handle() { await Mail.to(this.user.email).send(new WelcomeMail(this.user)) }
 *     failed(error) { … }              // after the last try
 *   }
 *
 *   await SendWelcomeEmail.dispatch(user).delay(60).onQueue('high')
 *   await dispatch(new SendWelcomeEmail(user))                       // on the queue
 *   await dispatchSync(new SendWelcomeEmail(user))                   // now
 *   await Bus.chain([new A(), new B()]).catch(new Alert()).dispatch()     // one after the other
 *   const batch = await Bus.batch([new Import(1), new Import(2)]).then(new Done()).dispatch()   // in parallel
 *
 * QUEUE_CONNECTION in .env: database (the jobs table), redis, memory (this process, for tests), or sync (at once).
 * kreft dev runs a worker by itself; on a server: kreft queue:work.
 *
 * Security: a stored job only names a class, and only classes in app/ (or given to Queue.register) are made again,
 * through app.find(). Their data is plain JSON; keys like __proto__ are dropped and models are read again by id.
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const EventEmitter = require('events');
const { Builder, getConnection } = require('./query.js');
const { isBadKey, parseJson } = require('../safe-json.js');

/* ------------------------------------------------------------------ stop / resume / restart (a small file every worker reads) */
function controlPath() {
  const app = require('./app.js');
  const base = (app && typeof app.baseDir === 'function' && app.baseDir()) || process.cwd();
  return path.join(base, 'storage', 'framework', 'queue_control.json');
}

let controlCache = { at: 0, data: { stoppedAll: false, stoppedQueues: [], restartAt: 0 } };

function readControl() {
  if (Date.now() - controlCache.at < 500) return controlCache.data;
  const p = controlPath();
  try {
    if (fs.existsSync(p)) {
      const data = JSON.parse(fs.readFileSync(p, 'utf8'));
      controlCache = {
        at: Date.now(),
        data: {
          stoppedAll: Boolean(data.stoppedAll),
          stoppedQueues: Array.isArray(data.stoppedQueues) ? data.stoppedQueues : [],
          restartAt: Number(data.restartAt) || 0,
        }
      };
      return controlCache.data;
    }
  } catch (_) {}
  controlCache = { at: Date.now(), data: { stoppedAll: false, stoppedQueues: [], restartAt: 0 } };
  return controlCache.data;
}

function writeControl(data) {
  const p = controlPath();
  try {
    const dir = path.dirname(p);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(p, JSON.stringify(data, null, 2), 'utf8');
    controlCache = { at: Date.now(), data };
  } catch (_) {
    controlCache = { at: Date.now(), data };
  }
}

function stop(queueName = null) {
  const current = readControl();
  if (!queueName || queueName === 'all' || queueName === '*') {
    current.stoppedAll = true;
    current.stoppedQueues = [];
  } else {
    const q = String(queueName).trim();
    if (!current.stoppedQueues.includes(q)) current.stoppedQueues.push(q);
  }
  current.updatedAt = new Date().toISOString();
  writeControl(current);
  return current;
}
const stopAll = () => stop('all');
function resume(queueName = null) {
  const current = readControl();
  if (!queueName || queueName === 'all' || queueName === '*') {
    current.stoppedAll = false;
    current.stoppedQueues = [];
  } else {
    const q = String(queueName).trim();
    current.stoppedQueues = current.stoppedQueues.filter((x) => x !== q);
    current.stoppedAll = false;
  }
  current.updatedAt = new Date().toISOString();
  writeControl(current);
  return current;
}
const resumeAll = () => resume('all');
function isStopped(queueName = null) {
  const ctrl = readControl();
  if (ctrl.stoppedAll) return true;
  if (!queueName) return false;
  return ctrl.stoppedQueues.includes(String(queueName).trim());
}
function restart() {
  const current = readControl();
  current.restartAt = Date.now();
  current.updatedAt = new Date().toISOString();
  writeControl(current);
  return current;
}
const status = () => readControl();
const getStoppedQueues = () => readControl().stoppedQueues;

/* ------------------------------------------------------------------ helpers */
const now = () => Math.floor(Date.now() / 1000);
const retryAfter = () => Math.max(1, Number(process.env.QUEUE_RETRY_AFTER) || 90); // a reserved job whose worker died is taken again after this
const stamp = () => new Date().toISOString().slice(0, 19).replace('T', ' ');
const hooks = new EventEmitter();
hooks.setMaxListeners(100);
const emit = (name, info) => { for (const fn of hooks.listeners(name)) { try { const r = fn(info); if (r && r.catch) r.catch(() => {}); } catch (_) { /* a hook must not stop the worker */ } } };

class JobTimeoutError extends Error { constructor(name, s) { super(`${name} took longer than ${s} seconds.`); this.name = 'JobTimeoutError'; this.timedOut = true; } }
class MaxAttemptsExceededError extends Error { constructor(name, why) { super(`${name} ${why}`); this.name = 'MaxAttemptsExceededError'; } }

// classes that may be made again from a stored job: app/ (app.find) or the ones you register
const registered = new Map();
function register(...classes) {
  for (const C of classes.flat()) if (typeof C === 'function' && C.name && !isBadKey(C.name)) registered.set(C.name, C);
  return api;
}
function resolveClass(name, kind) {
  if (typeof name !== 'string' || !name || isBadKey(name)) return null;
  if (registered.has(name)) return registered.get(name);
  const app = require('./app.js');
  return (kind && app.find(name, kind)) || app.find(name) || null;
}
const isKnown = (C) => Boolean(C && C.name && !isBadKey(C.name) && (registered.get(C.name) === C || require('./app.js').find(C.name)));

/* ---- models become { __kreft_model, id } on the queue, and models again when the job runs */
function hydrateInstance(Proto, data) {
  const inst = Object.create(Proto);
  if (data && typeof data === 'object') {
    for (const [k, v] of Object.entries(data)) {
      if (isBadKey(k) || typeof Proto[k] === 'function') continue;
      inst[k] = v;
    }
  }
  return inst;
}
function serialize(value, seen = new Set()) {
  const { Model } = require('./model.js');
  if (value instanceof Model) return { __kreft_model: value.constructor.name, id: value[value.constructor.primaryKey] };
  if (value instanceof Date) return { __kreft_date: value.toISOString() };
  if (value && typeof value === 'object') {
    if (seen.has(value)) return null; // a circular reference is not stored
    seen.add(value);
    const out = Array.isArray(value) ? value.map((v) => serialize(v, seen)) : Object.fromEntries(Object.entries(value).filter(([k, v]) => !isBadKey(k) && typeof v !== 'function').map(([k, v]) => [k, serialize(v, seen)]));
    seen.delete(value);
    return out;
  }
  return typeof value === 'function' ? undefined : value;
}
async function restore(value) {
  if (Array.isArray(value)) return Promise.all(value.map(restore));
  if (value && typeof value === 'object') {
    if (value.__kreft_model) {
      const M = resolveClass(value.__kreft_model, 'model');
      if (!M || typeof M.query !== 'function') throw new Error(`The model ${value.__kreft_model} is not in app/Models.`);
      const q = M.query();
      const m = await (typeof q.withTrashed === 'function' ? q.withTrashed() : q).find(value.id);
      if (!m) throw Object.assign(new Error(`${value.__kreft_model} ${value.id} no longer exists.`), { missingModel: true });
      return m;
    }
    if (value.__kreft_date) return new Date(value.__kreft_date);
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (isBadKey(k)) continue;
      out[k] = await restore(v);
    }
    return out;
  }
  return value;
}

/* ------------------------------------------------------------------ what the running job can do: this.release(30), this.attempts() … */
const contexts = new WeakMap();
class Job {
  static tries = 1;
  static backoff = 0;
  static queue = 'default';
  static dispatch(...args) { return pending(new this(...args)); }
  static dispatchIf(cond, ...args) { return cond ? this.dispatch(...args) : Promise.resolve(false); }
  static dispatchUnless(cond, ...args) { return cond ? Promise.resolve(false) : this.dispatch(...args); }
  static dispatchSync(...args) { return dispatchSync(new this(...args)); }
  static dispatchAfterResponse(...args) { const j = new this(...args); setImmediate(() => Promise.resolve(dispatchSync(j)).catch((e) => console.error(`  ${this.name}: ${e && e.message}`))); return Promise.resolve(true); }
  static withChain(jobs) { return { dispatch: (...args) => Bus.chain([new this(...args), ...jobs]).dispatch() }; }
  // inside handle()
  attempts() { const c = contexts.get(this); return c ? c.attempts : 1; }
  release(delay = 0) { const c = contexts.get(this); if (c) c.released = Math.max(0, Number(delay) || 0); }
  fail(error) { const c = contexts.get(this); const e = error instanceof Error ? error : new Error(error || `${this.constructor.name} was marked as failed.`); if (c) c.failed = e; else throw e; }
  delete() { const c = contexts.get(this); if (c) c.deleted = true; }
  get jobId() { const c = contexts.get(this); return c ? c.uuid : null; }
  get batchId() { const c = contexts.get(this); return c ? c.batchId || null : null; }
  async batch() { const c = contexts.get(this); return c && c.batchId ? Bus.findBatch(c.batchId) : null; }
  async handle() {}
}

// Job.dispatch(...) → await it, or set .delay(60).onQueue('high').chain([...]) first
function pending(job) {
  const opts = {};
  let chain = null, promise = null;
  const run = () => promise || (promise = chain ? Bus.chain([job, ...chain]).onQueue(opts.queue).delay(opts.delay || 0).dispatch() : dispatch(job, opts));
  return {
    delay(seconds) { opts.delay = seconds instanceof Date ? Math.max(0, (seconds - Date.now()) / 1000) : Number(seconds) || 0; return this; },
    onQueue(queueName) { opts.queue = queueName; return this; },
    chain(jobs) { chain = [].concat(jobs); return this; },
    then(onFulfilled, onRejected) { return run().then(onFulfilled, onRejected); },
    catch(onRejected) { return run().catch(onRejected); },
    finally(onFinally) { return run().finally(onFinally); },
  };
}

/* ------------------------------------------------------------------ the stored job */
const optionOf = (job, name) => {
  const own = job && Object.prototype.hasOwnProperty.call(job, name) ? job[name] : undefined;
  if (own !== undefined && typeof own !== 'function') return own;
  const C = job && job.constructor;
  return C ? C[name] : undefined;
};
function backoffOf(job) {
  if (job && typeof job.backoff === 'function') { try { return job.backoff(); } catch (_) { return 0; } }
  return optionOf(job, 'backoff') || 0;
}
function delayFor(p, attempts) {
  const b = p.backoff;
  if (b === 'exponential') return Math.min(3600, 2 ** Math.max(0, attempts - 1) * 2);
  const list = [].concat(b == null ? 0 : b);
  return Math.max(0, Number(list[Math.min(attempts - 1, list.length - 1)]) || 0);
}

// a plain description of what to run: { uuid, kind, class, data, attempts, … } (no functions, nothing to execute)
function payloadOf(kind, className, data, extra = {}) {
  return { uuid: crypto.randomUUID(), kind, class: className, data: serialize(data), attempts: 0, pushedAt: Date.now(), ...extra };
}
async function jobPayload(job, opts = {}) {
  const C = job.constructor;
  const extra = {
    queue: opts.queue || optionOf(job, 'queue') || 'default',
    maxTries: Number(optionOf(job, 'tries') ?? 1),
    backoff: backoffOf(job),
  };
  const timeout = Number(optionOf(job, 'timeout')) || 0;
  if (timeout > 0) extra.timeout = timeout;
  if (optionOf(job, 'failOnTimeout')) extra.failOnTimeout = true;
  const maxExceptions = Number(optionOf(job, 'maxExceptions')) || 0;
  if (maxExceptions > 0) extra.maxExceptions = maxExceptions;
  if (typeof job.retryUntil === 'function') {
    const until = await job.retryUntil();
    const t = until instanceof Date ? until.getTime() : Number(until);
    if (Number.isFinite(t)) extra.retryUntil = t;
  }
  if (opts.delay) extra.delay = Number(opts.delay) || 0;
  if (!opts.skipUnique && (C.unique || typeof job.uniqueId === 'function' || C.uniqueFor)) {
    const id = typeof job.uniqueId === 'function' ? await job.uniqueId() : '';
    const key = `unique-job:${C.name}${id != null && id !== '' ? ':' + id : ''}`;
    const owner = crypto.randomUUID();
    const { Cache } = require('./cache.js');
    const got = await Cache.add(key, owner, Number(optionOf(job, 'uniqueFor')) || 3600);
    if (!got) return null; // one is already waiting: this one is not queued
    extra.unique = { key, owner, untilProcessing: Boolean(C.uniqueUntilProcessing) };
  }
  return payloadOf('job', C.name, { ...job }, extra);
}
async function releaseUnique(p) {
  if (!p || !p.unique || !p.unique.key) return;
  try {
    const { Cache } = require('./cache.js');
    if ((await Cache.get(p.unique.key)) === p.unique.owner) await Cache.forget(p.unique.key);
  } catch (_) {}
}

/* ------------------------------------------------------------------ drivers: where waiting jobs are kept */
let hasTables = null, hasBatchTable = null;
async function tablesReady() {
  if (hasTables !== null) return hasTables;
  try { const names = (await getConnection().tables()).map((t) => t.name); hasTables = names.includes('jobs') && names.includes('failed_jobs'); hasBatchTable = names.includes('job_batches'); }
  catch (_) { hasTables = false; hasBatchTable = false; }
  return hasTables;
}
async function batchTableReady() {
  if (hasBatchTable !== null) return hasBatchTable;
  try { hasBatchTable = (await getConnection().tables()).some((t) => t.name === 'job_batches'); } catch (_) { hasBatchTable = false; }
  return hasBatchTable;
}
const forget = () => { hasTables = null; hasBatchTable = null; };
let forcedConnection = null;
async function connection() {
  const want = (forcedConnection || process.env.QUEUE_CONNECTION || 'database').toLowerCase();
  if (want === 'sync' || want === 'redis' || want === 'memory') return want;
  return (await tablesReady()) ? 'database' : 'sync';
}

const databaseDriver = {
  async push(queue, raw, delay) {
    await new Builder('jobs').insert({ queue, payload: raw, attempts: 0, reserved_at: null, available_at: now() + Math.max(0, Math.floor(delay) || 0), created_at: now() });
  },
  async pop(queue) {
    const t = now();
    let row = await new Builder('jobs').where('queue', queue).whereNull('reserved_at').where('available_at', '<=', t).orderBy('id').first();
    if (!row) row = await new Builder('jobs').where('queue', queue).whereNotNull('reserved_at').where('reserved_at', '<=', t - retryAfter()).orderBy('id').first();
    if (!row) return null;
    // claim it: only one worker wins (the reserved_at it read must still be there)
    const claim = new Builder('jobs').where('id', row.id);
    if (row.reserved_at == null) claim.whereNull('reserved_at'); else claim.where('reserved_at', row.reserved_at);
    const changed = await claim.update({ reserved_at: t, attempts: Number(row.attempts) + 1 });
    if (!changed) return 'skipped';
    return {
      raw: row.payload, attempts: Number(row.attempts) + 1, queue: row.queue,
      ack: () => new Builder('jobs').where('id', row.id).delete(),
      release: (delay, raw) => new Builder('jobs').where('id', row.id).update({ reserved_at: null, available_at: now() + Math.max(0, Math.floor(delay) || 0), payload: raw }),
    };
  },
  async size(queue) { const r = await new Builder('jobs').where('queue', queue).count(); return Number(r) || 0; },
  async clear(queue) { return queue ? new Builder('jobs').where('queue', queue).delete() : new Builder('jobs').delete(); },
  async queues() { return (await getConnection().query('SELECT DISTINCT queue FROM jobs')).map((r) => r.queue); },
};

// one more try counted in the stored job (a payload that is not JSON stays as it is, and the worker drops it)
function bump(raw) {
  try { const p = parseJson(raw); p.attempts = Number(p.attempts || 0) + 1; return { reserved: JSON.stringify(p), attempts: p.attempts }; }
  catch (_) { return { reserved: raw, attempts: 1 }; }
}
const redisDriver = {
  conn() { return require('./redis.js').Redis.connection('queue'); },
  async push(queue, raw, delay) {
    const r = this.conn();
    await r.sadd('kreft:queues', queue);
    if (delay > 0) await r.zadd('kreft:delayed:' + queue, now() + Math.floor(delay), raw);
    else await r.lpush('kreft:queue:' + queue, raw);
  },
  async migrate(from, to) { // move jobs whose time came (delayed ones, or reserved ones whose worker died) back to the list
    const r = this.conn();
    const due = await r.zrangebyscore(from, '-inf', now());
    if (Array.isArray(due)) for (const item of due) if (Number(await r.zrem(from, item)) > 0) await r.rpush(to, item);
  },
  async pop(queue) {
    const r = this.conn();
    try { await this.migrate('kreft:delayed:' + queue, 'kreft:queue:' + queue); await this.migrate('kreft:reserved:' + queue, 'kreft:queue:' + queue); } catch (_) {}
    const raw = await r.rpop('kreft:queue:' + queue);
    if (!raw) return null;
    const { reserved, attempts } = bump(raw);
    await r.zadd('kreft:reserved:' + queue, now() + retryAfter(), reserved);
    return {
      raw: reserved, attempts, queue,
      ack: () => r.zrem('kreft:reserved:' + queue, reserved),
      release: async (delay, raw2) => { await r.zrem('kreft:reserved:' + queue, reserved); await this.push(queue, raw2, delay); },
    };
  },
  async size(queue) { const r = this.conn(); return Number(await r.llen('kreft:queue:' + queue)) || 0; },
  async clear(queue) { const r = this.conn(); const qs = queue ? [queue] : await this.queues(); for (const q of qs) await r.del('kreft:queue:' + q, 'kreft:delayed:' + q, 'kreft:reserved:' + q); return qs.length; },
  async queues() { const list = await this.conn().smembers('kreft:queues'); return Array.isArray(list) ? list : []; },
};

// this process only: for tests and small scripts (jobs are gone when it stops)
const memoryQueues = new Map();
const memoryDriver = {
  list(queue) { if (!memoryQueues.has(queue)) memoryQueues.set(queue, []); return memoryQueues.get(queue); },
  async push(queue, raw, delay) { this.list(queue).push({ raw, availableAt: Date.now() + Math.max(0, delay) * 1000, reservedUntil: 0 }); },
  async pop(queue) {
    const list = this.list(queue), t = Date.now();
    const item = list.find((x) => x.availableAt <= t && x.reservedUntil <= t);
    if (!item) return null;
    const { reserved, attempts } = bump(item.raw);
    item.raw = reserved;
    item.reservedUntil = t + retryAfter() * 1000;
    return {
      raw: item.raw, attempts, queue,
      ack: async () => { const i = list.indexOf(item); if (i >= 0) list.splice(i, 1); },
      release: async (delay, raw2) => { item.raw = raw2; item.reservedUntil = 0; item.availableAt = Date.now() + Math.max(0, delay) * 1000; },
    };
  },
  async size(queue) { return this.list(queue).length; },
  async clear(queue) { if (queue) memoryQueues.delete(queue); else memoryQueues.clear(); return true; },
  async queues() { return [...memoryQueues.keys()]; },
};
const drivers = { database: databaseDriver, redis: redisDriver, memory: memoryDriver };

/* ------------------------------------------------------------------ failed jobs: the failed_jobs table (or Redis / memory without it) */
const memoryFailed = [];
const failedStore = {
  async add(p, raw, queue, error) {
    const row = { uuid: p.uuid || crypto.randomUUID(), queue, payload: raw, exception: String((error && error.stack) || error).slice(0, 8000), failed_at: stamp() };
    if (await tablesReady()) return new Builder('failed_jobs').insert(row);
    if ((await connection()) === 'redis') return redisDriver.conn().hset('kreft:failed', row.uuid, JSON.stringify(row));
    memoryFailed.push({ id: memoryFailed.length + 1, ...row });
    if (memoryFailed.length > 1000) memoryFailed.shift();
  },
  async all() {
    if (await tablesReady()) return getConnection().query('SELECT id, uuid, queue, payload, exception, failed_at FROM failed_jobs ORDER BY id DESC');
    if ((await connection()) === 'redis') return Object.values(await redisDriver.conn().hgetall('kreft:failed')).map((s) => { const r = parseJson(s); r.id = r.uuid; return r; });
    return [...memoryFailed].reverse();
  },
  async find(id) { return (await this.all()).find((r) => String(r.id) === String(id) || r.uuid === String(id)) || null; },
  async remove(row) {
    if (await tablesReady()) return new Builder('failed_jobs').where('id', row.id).delete();
    if ((await connection()) === 'redis') return redisDriver.conn().hdel('kreft:failed', row.uuid);
    const i = memoryFailed.indexOf(memoryFailed.find((r) => r.uuid === row.uuid)); if (i >= 0) memoryFailed.splice(i, 1);
  },
};
// kreft queue:retry <id|uuid|all>: back on its queue, with its tries counted from zero
async function retryFailed(which = 'all') {
  const rows = which === 'all' ? await failedStore.all() : [await failedStore.find(which)].filter(Boolean);
  const out = [];
  for (const r of rows) {
    const p = parseJson(r.payload);
    p.attempts = 0; p.exceptions = 0;
    if (p.retryUntil) delete p.retryUntil; // retried by hand: no old deadline
    await pushPayload(p, { queue: r.queue });
    await failedStore.remove(r);
    out.push({ id: r.id, class: p.class });
  }
  return out;
}
async function forgetFailed(id) { const r = await failedStore.find(id); if (r) await failedStore.remove(r); return Boolean(r); }
async function flushFailed() { const rows = await failedStore.all(); for (const r of rows) await failedStore.remove(r); return rows.length; }
async function pruneFailed(hours = 24) {
  const before = Date.now() - hours * 3600000;
  const rows = (await failedStore.all()).filter((r) => new Date(String(r.failed_at).replace(' ', 'T') + 'Z').getTime() < before);
  for (const r of rows) await failedStore.remove(r);
  return rows.length;
}

/* ------------------------------------------------------------------ putting jobs on the queue */
let fake = null;
async function pushPayload(p, { queue, delay } = {}) {
  const qName = queue || p.queue || 'default';
  p.queue = qName;
  const wait = Number(delay != null ? delay : p.delay) || 0;
  delete p.delay;
  if (fake) { fake.pushed.push({ kind: p.kind, name: p.class, queue: qName, delay: wait, payload: p, job: p.__instance || null }); return true; }
  const conn = await connection();
  if (conn === 'sync') return runSync(p);
  const { __instance, ...stored } = p; void __instance;
  await drivers[conn].push(qName, JSON.stringify(stored), wait);
  emit('queued', { job: p.class, queue: qName, uuid: p.uuid, connection: conn });
  return true;
}
// mails, notifications, listeners and broadcasts use this
async function push(kind, className, data, { delay = 0, queue } = {}) {
  const C = resolveClass(className);
  const p = payloadOf(kind, className, data, { queue: queue || (C && typeof C.queue === 'string' ? C.queue : 'default'), maxTries: Number((C && C.tries) ?? 1), backoff: (C && C.backoff) || 0 });
  if (C && Number(C.timeout) > 0) p.timeout = Number(C.timeout);
  return pushPayload(p, { queue: p.queue, delay });
}
async function dispatch(job, opts = {}) {
  const C = job.constructor;
  if (!fake && !isKnown(C)) return runJob(job); // not in app/Jobs: nothing could find it later, so run it now
  const p = await jobPayload(job, { ...opts, skipUnique: opts.skipUnique || Boolean(fake) });
  if (!p) return false; // unique: already waiting
  if (fake) p.__instance = job;
  return pushPayload(p, { queue: p.queue, delay: opts.delay });
}
async function dispatchSync(job) { return runJob(job); }
async function runJob(job) {
  const ctx = { attempts: 1, released: null, failed: null, deleted: false, uuid: crypto.randomUUID() };
  contexts.set(job, ctx);
  await throughMiddleware(job, () => job.handle());
  if (ctx.failed) throw ctx.failed;
}
async function throughMiddleware(job, last) {
  const list = typeof job.middleware === 'function' ? [].concat((await job.middleware()) || []) : [];
  const run = async (i) => {
    if (i >= list.length) return last();
    const m = list[i];
    const next = () => run(i + 1);
    if (typeof m === 'function') return m(job, next);
    if (m && typeof m.handle === 'function') return m.handle(job, next);
    return next();
  };
  return run(0);
}

/* ------------------------------------------------------------------ running a stored job */
async function runPayload(p, ctx = { attempts: 1 }) {
  const data = await restore(p.data);
  if (p.kind === 'job') {
    const C = resolveClass(p.class, 'job');
    if (!C || !C.prototype || typeof C.prototype.handle !== 'function') throw new Error(`The job ${p.class} is not in app/Jobs.`);
    const job = hydrateInstance(C.prototype, data);
    contexts.set(job, ctx);
    ctx.instance = job;
    return throughMiddleware(job, () => job.handle());
  }
  if (p.kind === 'listener') {
    const L = resolveClass(p.class, 'listener');
    if (!L || !L.prototype || typeof L.prototype.handle !== 'function') throw new Error(`The listener ${p.class} is not in app/Listeners.`);
    let ev = data.event;
    if (ev && ev.class) { const E = resolveClass(ev.class, 'event'); ev = E ? hydrateInstance(E.prototype, ev.data) : ev.data; }
    const l = new L();
    contexts.set(l, ctx);
    ctx.instance = l;
    return throughMiddleware(l, () => l.handle(ev, ...(data.payload || [])));
  }
  if (p.kind === 'mail') {
    const M = resolveClass(p.class, 'mail');
    if (!M) throw new Error(`The mail ${p.class} is not in app/Mail.`);
    const mailable = hydrateInstance(M.prototype, data.mailable);
    return require('./mail.js').Mail.to(data.to).cc(data.cc || []).bcc(data.bcc || []).send(mailable);
  }
  if (p.kind === 'notification') {
    const N = resolveClass(p.class, 'notification');
    if (!N) throw new Error(`The notification ${p.class} is not in app/Notifications.`);
    const n = hydrateInstance(N.prototype, data.notification);
    return require('./notifications.js').sendNow(data.notifiable, n, data.channels);
  }
  if (p.kind === 'broadcast') {
    return require('./broadcast.js').Broadcast.deliver(data.channels, data.event, data.payload, { except: data.except });
  }
  throw new Error(`Unknown queued kind ${p.kind}`);
}

function withTimeout(promise, seconds, name) {
  if (!seconds) return promise;
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => { timer = setTimeout(() => reject(new JobTimeoutError(name, seconds)), seconds * 1000); if (timer.unref) timer.unref(); }),
  ]).finally(() => clearTimeout(timer));
}

// runs one stored job and says what should happen to it: done | released (delay) | failed (error)
async function execute(p) {
  const ctx = { attempts: p.attempts || 1, released: null, failed: null, deleted: false, uuid: p.uuid, batchId: p.batchId || p.batchRef || null };
  if (p.retryUntil && Date.now() > p.retryUntil) return { status: 'failed', error: new MaxAttemptsExceededError(p.class, 'is past its retryUntil time.') };
  if (p.maxTries > 0 && ctx.attempts > p.maxTries) return { status: 'failed', error: new MaxAttemptsExceededError(p.class, `has been attempted too many times (${p.maxTries}); its worker may have stopped while it ran.`) };
  if (p.batchId) {
    const b = await Bus.findBatch(p.batchId).catch(() => null);
    if (b && b.cancelled()) return { status: 'done', skipped: true };
  }
  if (p.unique && p.unique.untilProcessing) await releaseUnique(p);
  try {
    await withTimeout(Promise.resolve().then(() => runPayload(p, ctx)), Number(p.timeout) || 0, p.class);
  } catch (e) {
    if (ctx.failed) return { status: 'failed', error: ctx.failed, ctx };
    return { status: 'error', error: e, ctx };
  }
  if (ctx.failed) return { status: 'failed', error: ctx.failed, ctx };
  if (ctx.deleted) return { status: 'done', ctx };
  if (ctx.released !== null) return { status: 'released', delay: ctx.released, ctx };
  return { status: 'done', ctx };
}

async function afterSuccess(p) {
  await releaseUnique(p);
  if (Array.isArray(p.chain) && p.chain.length) {
    const [next, ...rest] = p.chain;
    next.chain = rest;
    if (p.chainCatch) next.chainCatch = p.chainCatch;
    await pushPayload(next, { queue: next.queue, delay: next.delay });
  }
  if (p.batchId) await batchStore.recordSuccess(p.batchId);
}
async function afterFailure(p, raw, error, ctx) {
  await failedStore.add(p, raw, p.queue || 'default', error).catch(() => {});
  try {
    const C = resolveClass(p.class, p.kind);
    if (C && C.prototype && typeof C.prototype.failed === 'function') {
      if (p.kind === 'listener') { // failed(event, error)
        const data = await restore(p.data).catch(() => p.data);
        let ev = data && data.event;
        if (ev && ev.class) { const E = resolveClass(ev.class, 'event'); ev = E ? hydrateInstance(E.prototype, ev.data) : ev.data; }
        await ((ctx && ctx.instance) || new C()).failed(ev, error);
      } else {
        const inst = (ctx && ctx.instance) || hydrateInstance(C.prototype, await restore(p.data).catch(() => p.data));
        await inst.failed(error);
      }
    }
  } catch (_) { /* failed() itself failed */ }
  await releaseUnique(p);
  if (p.chainCatch) {
    const c = { ...p.chainCatch, uuid: crypto.randomUUID() };
    c.data = { ...(c.data || {}), chainError: { job: p.class, message: String((error && error.message) || error) } };
    await pushPayload(c, { queue: c.queue }).catch(() => {});
  }
  if (p.batchId) await batchStore.recordFailure(p.batchId, p.uuid);
}

// the sync connection: run now; an error still reaches failed(), the chain's catch and the batch, then it is thrown
async function runSync(p) {
  p.attempts = 1;
  const out = await execute(p);
  if (out.status === 'done' || out.status === 'released') { await afterSuccess(p); return true; }
  await afterFailure(p, JSON.stringify(p), out.error, out.ctx);
  throw out.error;
}

const line = (name, what) => `  ${new Date().toISOString().slice(11, 19)} ${name} ${'.'.repeat(Math.max(2, 40 - String(name).length))} ${what}`;

// takes one job that is due, runs it; → 'done' | 'failed' | 'released' | 'skipped' | null (nothing to do)
async function workOne({ queues = ['default'], log = () => {} } = {}) {
  const ctrl = readControl();
  if (ctrl.stoppedAll) return null;
  const conn = await connection();
  if (conn === 'sync') return null;
  if (conn === 'database' && !(await tablesReady())) return null;
  const driver = drivers[conn];
  let names = queues.includes('*') ? await driver.queues().catch(() => ['default']) : queues;
  names = names.filter((q) => !isStopped(q));
  for (const qName of names) {
    let job;
    try { job = await driver.pop(qName); } catch (e) { if (conn === 'redis') { log(`  queue: ${e.message}`); return null; } throw e; }
    if (!job) continue;
    if (job === 'skipped') return 'skipped';
    let p;
    try { p = parseJson(job.raw); } catch (_) { await job.ack(); log(line('?', 'DROPPED (not valid JSON)')); return 'failed'; }
    p.attempts = job.attempts;
    p.queue = p.queue || qName;
    const started = Date.now();
    emit('processing', { job: p.class, queue: qName, uuid: p.uuid, attempts: p.attempts });
    const out = await execute(p);
    if (out.status === 'done') {
      await job.ack();
      await afterSuccess(p).catch((e) => log(`  queue: ${e.message}`));
      log(line(p.class, `${out.skipped ? 'SKIPPED (batch cancelled)' : 'DONE'} ${Date.now() - started}ms`));
      emit('processed', { job: p.class, queue: qName, uuid: p.uuid, ms: Date.now() - started });
      return 'done';
    }
    if (out.status === 'released') {
      await job.release(out.delay, JSON.stringify(p));
      log(line(p.class, `RELEASED (${out.delay}s)`));
      emit('released', { job: p.class, queue: qName, uuid: p.uuid, delay: out.delay });
      return 'released';
    }
    const e = out.error;
    if (out.status === 'error') {
      p.exceptions = Number(p.exceptions || 0) + 1;
      const unlimited = !(p.maxTries > 0);
      const triesLeft = unlimited ? Boolean(p.retryUntil) : p.attempts < p.maxTries;
      const exceptionsLeft = !p.maxExceptions || p.exceptions < p.maxExceptions;
      if (triesLeft && exceptionsLeft && !e.missingModel && !(e.timedOut && p.failOnTimeout)) {
        const wait = delayFor(p, p.attempts);
        await job.release(wait, JSON.stringify(p));
        log(line(p.class, `RETRY (${p.attempts}/${unlimited ? '∞' : p.maxTries}) in ${wait}s: ${e.message}`));
        emit('retrying', { job: p.class, queue: qName, uuid: p.uuid, attempts: p.attempts, delay: wait, error: e });
        return 'released';
      }
    }
    await job.ack();
    await afterFailure(p, JSON.stringify(p), e, out.ctx);
    log(line(p.class, `FAILED: ${e && e.message}`));
    emit('failed', { job: p.class, queue: qName, uuid: p.uuid, error: e });
    return 'failed';
  }
  return null;
}

// kreft queue:work — runs jobs as they come; Ctrl+C (SIGINT) or SIGTERM lets the current job finish first
async function work({ queues = ['default'], once = false, sleep = 1, maxJobs = Infinity, maxTime = Infinity, memory = Infinity, rest = 0, log = console.log, stopWhenEmpty = false, handleSignals = false } = {}) {
  const startedAt = Date.now();
  let n = 0, stopping = false, wake = null;
  const onSignal = (sig) => { if (stopping) return; stopping = true; log(`  ${sig}: finishing the current job, then stopping.`); if (wake) wake(); };
  if (handleSignals) { process.on('SIGINT', onSignal); process.on('SIGTERM', onSignal); }
  const pause = (s) => new Promise((res) => { const t = setTimeout(res, s * 1000); wake = () => { clearTimeout(t); res(); }; });
  const why = () => {
    if (stopping) return 'signal';
    const ctrl = readControl();
    if (ctrl.restartAt && ctrl.restartAt > startedAt) return 'restart';
    if (n >= maxJobs) return 'max-jobs';
    if (Date.now() - startedAt >= maxTime * 1000) return 'max-time';
    if (process.memoryUsage().rss / 1048576 > memory) return 'memory';
    return null;
  };
  try {
    for (;;) {
      const reason = why();
      if (reason) { if (reason !== 'signal') log(`  Queue worker stopping (${reason}).`); return n; }
      emit('looping', { queues });
      const ctrl = readControl();
      const targets = ctrl.stoppedAll ? [] : (queues.includes('*') ? ['*'] : queues.filter((q) => !isStopped(q)));
      const r = targets.length ? await workOne({ queues: targets, log }) : null;
      if (r === 'done' || r === 'failed' || r === 'released') {
        n++;
        if (once) return n;
        if (rest > 0) await pause(rest / 1000);
        continue;
      }
      if (r === 'skipped') continue;
      if (once || stopWhenEmpty) return n;
      await pause(sleep);
    }
  } finally {
    if (handleSignals) { process.off('SIGINT', onSignal); process.off('SIGTERM', onSignal); }
  }
}

async function size(queue = 'default') { const c = await connection(); return c === 'sync' ? 0 : drivers[c].size(queue); }
async function clear(queue) { const c = await connection(); return c === 'sync' ? 0 : drivers[c].clear(queue); }

/* ------------------------------------------------------------------ batches: many jobs at once, then / catch / finally when they are done */
const memoryBatches = new Map();
const batchStore = {
  async useTable() { return (await connection()) !== 'memory' && (await batchTableReady()); },
  async create(row) {
    if (await this.useTable()) {
      await new Builder('job_batches').insert({ ...row, options: JSON.stringify(row.options || {}), failed_job_ids: '[]' });
    } else memoryBatches.set(row.id, { ...row, failed_job_ids: '[]', options: JSON.stringify(row.options || {}) });
    return this.find(row.id);
  },
  async row(id) {
    if (await this.useTable()) return new Builder('job_batches').where('id', id).first();
    return memoryBatches.get(id) || null;
  },
  async find(id) { const r = await this.row(id); return r ? new Batch(r) : null; },
  async update(id, values, guard) { // guard: { column: value | null } → only when it still is (the one that changes it does the work)
    if (await this.useTable()) {
      const q = new Builder('job_batches').where('id', id);
      for (const [k, v] of Object.entries(guard || {})) { if (v === null) q.whereNull(k); else q.where(k, v); }
      return q.update(values);
    }
    const r = memoryBatches.get(id);
    if (!r) return 0;
    for (const [k, v] of Object.entries(guard || {})) if ((v === null ? r[k] != null : r[k] !== v)) return 0;
    Object.assign(r, values);
    return 1;
  },
  async addJobs(id, n) {
    if (await this.useTable()) return getConnection().run('UPDATE job_batches SET total_jobs = total_jobs + ?, pending_jobs = pending_jobs + ? WHERE id = ?', [n, n, id]);
    const r = memoryBatches.get(id); if (r) { r.total_jobs += n; r.pending_jobs += n; }
  },
  async decrementPending(id) {
    if (await this.useTable()) return getConnection().run('UPDATE job_batches SET pending_jobs = pending_jobs - 1 WHERE id = ?', [id]);
    const r = memoryBatches.get(id); if (r) r.pending_jobs -= 1;
  },
  async maybeFinish(id) {
    const r = await this.row(id);
    if (!r || Number(r.pending_jobs) > 0) return;
    const won = await this.update(id, { finished_at: now() }, { finished_at: null });
    if (!won) return; // another worker finished it
    const b = new Batch({ ...r, finished_at: now() });
    if (Number(r.failed_jobs) === 0) await b.fire('then');
    await b.fire('finally');
  },
  async recordSuccess(id) { await this.decrementPending(id); await this.maybeFinish(id); },
  async recordFailure(id, uuid) {
    let first;
    if (await this.useTable()) first = (await getConnection().run('UPDATE job_batches SET failed_jobs = failed_jobs + 1, failed_job_ids = ? WHERE id = ? AND failed_jobs = 0', [JSON.stringify([uuid]), id])).changes > 0;
    else { const r = memoryBatches.get(id); first = Boolean(r && Number(r.failed_jobs) === 0); if (r && first) { r.failed_jobs = 1; r.failed_job_ids = JSON.stringify([uuid]); } }
    if (!first) {
      const r = await this.row(id);
      if (r) {
        const ids = (() => { try { return JSON.parse(r.failed_job_ids || '[]'); } catch (_) { return []; } })();
        ids.push(uuid);
        if (await this.useTable()) await getConnection().run('UPDATE job_batches SET failed_jobs = failed_jobs + 1, failed_job_ids = ? WHERE id = ?', [JSON.stringify(ids.slice(-1000)), id]);
        else { r.failed_jobs = Number(r.failed_jobs) + 1; r.failed_job_ids = JSON.stringify(ids.slice(-1000)); }
      }
    }
    const b = await this.find(id);
    if (b && first) {
      if (!b.options.allowFailures) await this.update(id, { cancelled_at: now() }, { cancelled_at: null });
      await b.fire('catch', uuid);
    }
    await this.decrementPending(id);
    await this.maybeFinish(id);
  },
  async list(limit = 50) {
    if (await this.useTable()) return (await new Builder('job_batches').orderBy('created_at', 'desc').limit(limit).get()).map((r) => new Batch(r));
    return [...memoryBatches.values()].reverse().slice(0, limit).map((r) => new Batch(r));
  },
  async prune(hours = 24) {
    const before = now() - hours * 3600;
    if (await this.useTable()) return new Builder('job_batches').whereNotNull('finished_at').where('finished_at', '<', before).delete();
    let n = 0; for (const [id, r] of memoryBatches) if (r.finished_at && r.finished_at < before) { memoryBatches.delete(id); n++; } return n;
  },
};

class Batch {
  constructor(r) {
    this.id = r.id;
    this.name = r.name || '';
    this.totalJobs = Number(r.total_jobs) || 0;
    this.pendingJobs = Number(r.pending_jobs) || 0;
    this.failedJobs = Number(r.failed_jobs) || 0;
    try { this.failedJobIds = JSON.parse(r.failed_job_ids || '[]'); } catch (_) { this.failedJobIds = []; }
    try { this.options = typeof r.options === 'string' ? parseJson(r.options || '{}') : (r.options || {}); } catch (_) { this.options = {}; }
    this.createdAt = r.created_at ? new Date(Number(r.created_at) * 1000) : null;
    this.cancelledAt = r.cancelled_at ? new Date(Number(r.cancelled_at) * 1000) : null;
    this.finishedAt = r.finished_at ? new Date(Number(r.finished_at) * 1000) : null;
  }
  processedJobs() { return this.totalJobs - this.pendingJobs; }
  progress() { return this.totalJobs ? Math.round((this.processedJobs() / this.totalJobs) * 100) : 100; }
  finished() { return Boolean(this.finishedAt); }
  cancelled() { return Boolean(this.cancelledAt); }
  hasFailures() { return this.failedJobs > 0; }
  async cancel() { await batchStore.update(this.id, { cancelled_at: now() }, { cancelled_at: null }); this.cancelledAt = new Date(); return this; }
  async fresh() { return batchStore.find(this.id); }
  async add(jobs) {
    jobs = [].concat(jobs);
    await batchStore.addJobs(this.id, jobs.length);
    for (const j of jobs) { const p = await jobPayload(j, { queue: this.options.queue, skipUnique: true }); p.batchId = this.id; await pushPayload(p, { queue: p.queue }); }
    return this.fresh();
  }
  async fire(which, failedUuid) {
    for (const cb of [].concat(this.options[which] || [])) {
      const c = { ...cb, uuid: crypto.randomUUID(), batchRef: this.id };
      if (failedUuid) c.data = { ...(c.data || {}), failedJobId: failedUuid };
      await pushPayload(c, { queue: c.queue || this.options.queue }).catch((e) => console.error(`  batch ${which}: ${e && e.message}`));
    }
  }
  toJSON() {
    return { id: this.id, name: this.name, totalJobs: this.totalJobs, pendingJobs: this.pendingJobs, processedJobs: this.processedJobs(), progress: this.progress(), failedJobs: this.failedJobs, failedJobIds: this.failedJobIds, createdAt: this.createdAt, cancelledAt: this.cancelledAt, finishedAt: this.finishedAt };
  }
}

// callbacks are jobs (new NotifyAdmin()), never functions: a function can't be stored and run in another process
async function callbackPayloads(list, queue) {
  const out = [];
  for (const j of list) {
    if (typeof j === 'function' && !(j.prototype instanceof Job) && !/^class\s/.test(Function.prototype.toString.call(j))) throw new TypeError('Batch and chain callbacks are jobs (new NotifyAdmin()), not functions: a function cannot be stored on the queue.');
    const inst = typeof j === 'function' ? new j() : j;
    out.push(await jobPayload(inst, { queue, skipUnique: true }));
  }
  return out;
}

class PendingBatch {
  constructor(jobs) { this.jobs = [].concat(jobs).flat(); this.opts = { then: [], catch: [], finally: [], allowFailures: false, queue: null }; this._name = ''; }
  name(n) { this._name = String(n); return this; }
  then(job) { this.opts.then.push(job); return this; }
  catch(job) { this.opts.catch.push(job); return this; }
  finally(job) { this.opts.finally.push(job); return this; }
  allowFailures(v = true) { this.opts.allowFailures = Boolean(v); return this; }
  onQueue(q) { this.opts.queue = q; return this; }
  async dispatch() {
    const id = crypto.randomUUID();
    const options = {
      allowFailures: this.opts.allowFailures, queue: this.opts.queue,
      then: await callbackPayloads(this.opts.then, this.opts.queue),
      catch: await callbackPayloads(this.opts.catch, this.opts.queue),
      finally: await callbackPayloads(this.opts.finally, this.opts.queue),
    };
    if (fake) { fake.batches.push({ id, name: this._name, jobs: this.jobs, options: this.opts }); return new Batch({ id, name: this._name, total_jobs: this.jobs.length, pending_jobs: this.jobs.length, failed_jobs: 0, options }); }
    const payloads = [];
    for (const j of this.jobs) {
      const p = await jobPayload(j, { queue: this.opts.queue || undefined, skipUnique: true });
      p.batchId = id;
      payloads.push(p);
    }
    await batchStore.create({ id, name: this._name, total_jobs: payloads.length, pending_jobs: payloads.length, failed_jobs: 0, options, created_at: now(), cancelled_at: null, finished_at: null });
    if (!payloads.length) await batchStore.maybeFinish(id);
    for (const p of payloads) {
      try { await pushPayload(p, { queue: p.queue }); }
      catch (e) { if ((await connection()) !== 'sync') throw e; } // sync: the batch already counted the failure
    }
    return batchStore.find(id);
  }
}

class PendingChain {
  constructor(jobs) { this.jobs = [].concat(jobs).flat(); this._catch = []; this.opts = {}; }
  onQueue(q) { this.opts.queue = q; return this; }
  delay(s) { this.opts.delay = Number(s) || 0; return this; }
  catch(job) { this._catch.push(job); return this; }
  async dispatch() {
    if (!this.jobs.length) return false;
    const payloads = [];
    for (let i = 0; i < this.jobs.length; i++) payloads.push(await jobPayload(this.jobs[i], { queue: this.opts.queue || undefined, skipUnique: i > 0 }));
    if (!payloads[0]) return false;
    const [first, ...rest] = payloads;
    first.chain = rest.filter(Boolean);
    const catches = await callbackPayloads(this._catch, this.opts.queue);
    if (catches[0]) first.chainCatch = catches[0];
    if (fake) { fake.chains.push({ jobs: this.jobs, catch: this._catch }); first.__instance = this.jobs[0]; }
    return pushPayload(first, { queue: first.queue, delay: this.opts.delay });
  }
}

const Bus = {
  dispatch: (job, opts) => dispatch(job, opts),
  dispatchSync: (job) => dispatchSync(job),
  chain: (jobs) => new PendingChain(jobs),
  batch: (jobs) => new PendingBatch(jobs),
  findBatch: (id) => batchStore.find(id),
  batches: (limit) => batchStore.list(limit),
  pruneBatches: (hours) => batchStore.prune(hours),
  assertBatched(fn) { if (!fake) throw new Error('Call Queue.fake() first.'); if (!fake.batches.some((b) => (fn ? fn(b) : true))) throw new Error('No matching batch was dispatched.'); },
  assertChained(names) {
    if (!fake) throw new Error('Call Queue.fake() first.');
    const want = names.map((n) => (typeof n === 'function' ? n.name : typeof n === 'string' ? n : n.constructor.name));
    if (!fake.chains.some((c) => JSON.stringify(c.jobs.map((j) => j.constructor.name)) === JSON.stringify(want))) throw new Error(`No chain ${want.join(' → ')} was dispatched.`);
  },
};

/* ------------------------------------------------------------------ job middleware: return them from middleware() */
// new RateLimited('emails', { max: 100, per: 60 }): at most 100 jobs a minute with this key; the others wait for the next minute
class RateLimited {
  constructor(key, { max = 60, per = 60, release = true } = {}) { this.key = String(key); this.max = Math.max(1, Number(max) || 60); this.per = Math.max(1, Number(per) || 60); this.shouldRelease = release; }
  dontRelease() { this.shouldRelease = false; return this; }
  async handle(job, next) {
    const t = now(), window = Math.floor(t / this.per);
    const hits = await hit(`queue-limit:${this.key}:${window}`, this.per * 2);
    if (hits > this.max) {
      const wait = (window + 1) * this.per - t;
      if (this.shouldRelease && typeof job.release === 'function') job.release(wait); else if (typeof job.delete === 'function') job.delete();
      return;
    }
    return next();
  }
}
// new WithoutOverlapping(`user:${this.user.id}`): two jobs with the same key never run at the same time
class WithoutOverlapping {
  constructor(key = '', { releaseAfter = 5, expireAfter = 300, release = true } = {}) { this.key = String(key); this.releaseAfter = releaseAfter; this.expireAfter = expireAfter; this.shouldRelease = release; }
  dontRelease() { this.shouldRelease = false; return this; }
  async handle(job, next) {
    const { Cache } = require('./cache.js');
    const lock = await Cache.lock(`job-overlap:${job.constructor.name}:${this.key}`, this.expireAfter);
    if (!lock) {
      if (this.shouldRelease && typeof job.release === 'function') job.release(this.releaseAfter); else if (typeof job.delete === 'function') job.delete();
      return;
    }
    try { return await next(); } finally { await lock.release(); }
  }
}
// new ThrottlesExceptions(5, 600): after 5 errors in a row the job waits 10 minutes before it is tried again
class ThrottlesExceptions {
  constructor(maxAttempts = 10, decaySeconds = 600, { key } = {}) { this.maxAttempts = maxAttempts; this.decaySeconds = decaySeconds; this.key = key; }
  async handle(job, next) {
    const { Cache } = require('./cache.js');
    const k = `job-exceptions:${this.key || job.constructor.name}`;
    const state = (await Cache.get(k)) || { n: 0, until: 0 };
    if (state.until > Date.now()) { job.release(Math.ceil((state.until - Date.now()) / 1000)); return; }
    try {
      const r = await next();
      await Cache.forget(k);
      return r;
    } catch (e) {
      state.n += 1;
      if (state.n >= this.maxAttempts) { state.until = Date.now() + this.decaySeconds * 1000; state.n = 0; }
      await Cache.put(k, state, this.decaySeconds * 2);
      throw e;
    }
  }
}
// Skip.when(() => order.cancelled): the job is removed without running
const Skip = {
  when: (cond) => ({ async handle(job, next) { if (await (typeof cond === 'function' ? cond(job) : cond)) { if (typeof job.delete === 'function') job.delete(); return; } return next(); } }),
  unless: (cond) => Skip.when(async (job) => !(await (typeof cond === 'function' ? cond(job) : cond))),
};
// a counter shared by every process when Redis is the cache, otherwise the cache (close enough for limits)
async function hit(key, ttl) {
  const store = (process.env.CACHE_STORE || process.env.CACHE_DRIVER || '').toLowerCase();
  if (store === 'redis') {
    const r = require('./redis.js').Redis.connection('cache');
    const n = Number(await r.incr(key));
    if (n === 1) await r.expire(key, ttl);
    return n;
  }
  const { Cache } = require('./cache.js');
  const n = Number(await Cache.get(key, 0)) + 1;
  await Cache.put(key, n, ttl);
  return n;
}

/* ------------------------------------------------------------------ tests: Queue.fake() records what would be queued */
const nameOfJob = (x) => (typeof x === 'function' ? x.name : typeof x === 'string' ? x : x && x.constructor ? x.constructor.name : String(x));
function pushedList(job, fn) {
  if (!fake) throw new Error('Call Queue.fake() first.');
  const name = nameOfJob(job);
  return fake.pushed.filter((r) => r.name === name && (!fn || fn(r.job || r.payload.data, r)));
}
const api = {
  // the kinds of work
  Job, Bus, Batch, dispatch, dispatchSync, push, register,
  // workers
  work, workOne, runPayload, size, clear, connection, tablesReady, forget,
  useConnection(name) { forcedConnection = name || null; return api; },
  // failed jobs
  failed: () => failedStore.all(), retry: retryFailed, forgetFailed, flushFailed, pruneFailed,
  // lifecycle: Queue.on('processing' | 'processed' | 'failed' | 'retrying' | 'released' | 'queued' | 'looping', fn)
  on(name, fn) { hooks.on(name, fn); return () => hooks.off(name, fn); },
  before(fn) { return api.on('processing', fn); },
  after(fn) { return api.on('processed', fn); },
  failing(fn) { return api.on('failed', fn); },
  looping(fn) { return api.on('looping', fn); },
  // stop / resume
  stop, stopAll, pause: stop, resume, resumeAll, restart, status, isStopped, getStoppedQueues,
  serialize,
  // tests
  fake() { fake = { pushed: [], batches: [], chains: [] }; return api; },
  pushed: (job, fn) => pushedList(job, fn).map((r) => r.job || r.payload),
  assertPushed(job, fnOrCount) {
    const list = pushedList(job, typeof fnOrCount === 'function' ? fnOrCount : null);
    if (typeof fnOrCount === 'number' ? list.length !== fnOrCount : !list.length) throw new Error(`Expected ${nameOfJob(job)} to be pushed${typeof fnOrCount === 'number' ? ` ${fnOrCount} time(s), it was ${list.length}` : ''}.`);
  },
  assertPushedOn(queue, job, fn) { if (!pushedList(job, fn).some((r) => r.queue === queue)) throw new Error(`Expected ${nameOfJob(job)} on the "${queue}" queue.`); },
  assertNotPushed(job, fn) { if (pushedList(job, fn).length) throw new Error(`${nameOfJob(job)} was pushed.`); },
  assertNothingPushed() { if (!fake) throw new Error('Call Queue.fake() first.'); if (fake.pushed.length) throw new Error(`${fake.pushed.length} job(s) were pushed: ${fake.pushed.map((r) => r.name).join(', ')}.`); },
  assertCount(n) { if (!fake) throw new Error('Call Queue.fake() first.'); if (fake.pushed.length !== n) throw new Error(`Expected ${n} pushed job(s), found ${fake.pushed.length}.`); },
  get isFake() { return Boolean(fake); },
  // the stores, for the CLI
  _batchStore: batchStore, _drivers: drivers, _failedStore: failedStore, _execute: execute,
};
// Queue.restore() puts the real queue back after Queue.fake(); restore(value) (old name) still reads stored values
api.restore = function (value) { if (arguments.length === 0) { fake = null; return api; } return restore(value); };

module.exports = Object.assign(api, {
  RateLimited, WithoutOverlapping, ThrottlesExceptions, Skip, JobTimeoutError, MaxAttemptsExceededError,
  _payloadOf: payloadOf, _hydrateInstance: hydrateInstance,
});
