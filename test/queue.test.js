'use strict';
// Jobs, queues, chains, batches, job middleware, fakes and the worker (bin/backend/queue.js), and events (events.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

process.env.CACHE_STORE = 'memory';
const server = require('../server.js');
const { Job, Queue, Bus, Event, RateLimited, WithoutOverlapping, Skip } = server;
const queue = require('../bin/backend/queue.js');

const log = [];
class Hello extends Job { constructor(n) { super(); this.n = n; } async handle() { log.push('hello:' + this.n); } }
class Flaky extends Job { static tries = 3; static backoff = 0; async handle() { log.push('flaky:' + this.attempts()); if (this.attempts() < 3) throw new Error('boom'); } }
class Broken extends Job { static tries = 2; static backoff = 0; async handle() { throw new Error('broken'); } failed(e) { log.push('failed:' + e.message); } }
class Slow extends Job { static timeout = 0.05; static tries = 1; async handle() { await new Promise((r) => setTimeout(r, 300)); } }
class Caught extends Job { async handle() { log.push('caught:' + this.chainError.job + ':' + this.chainError.message); } }
class BatchDone extends Job { async handle() { const b = await this.batch(); log.push('then:' + b.progress()); } }
class BatchCaught extends Job { async handle() { log.push('catch:' + Boolean(this.failedJobId)); } }
class BatchFinally extends Job { async handle() { log.push('finally'); } }
class Once extends Job { static unique = true; constructor(id) { super(); this.id = id; } uniqueId() { return this.id; } async handle() { log.push('once:' + this.id); } }
class Limited extends Job { static tries = 0; retryUntil() { return Date.now() + 60000; } middleware() { return [new RateLimited('limited-test', { max: 1, per: 60 })]; } async handle() { log.push('limited'); } }
class Skipped extends Job { middleware() { return [Skip.when(true)]; } async handle() { log.push('should-not-run'); } }
class Overlap extends Job { middleware() { return [new WithoutOverlapping('k')]; } async handle() { log.push('overlap'); } }
class Selfish extends Job { static tries = 5; async handle() { this.fail('no thanks'); } }
Queue.register(Hello, Flaky, Broken, Slow, Caught, BatchDone, BatchCaught, BatchFinally, Once, Limited, Skipped, Overlap, Selfish);

const drain = (queues = ['default']) => Queue.work({ queues, stopWhenEmpty: true, log: () => {} });
const reset = async () => { log.length = 0; Queue.useConnection('memory'); await Queue.clear(); await Queue.flushFailed(); };

test('memory driver: a job runs, a failing job is tried again and then stored as failed (with failed() called)', async () => {
  await reset();
  await Hello.dispatch(1);
  await Flaky.dispatch();
  await Broken.dispatch();
  await drain();
  assert.deepEqual(log, ['hello:1', 'flaky:1', 'flaky:2', 'flaky:3', 'failed:broken']);
  const failed = await Queue.failed();
  assert.equal(failed.length, 1);
  assert.equal(JSON.parse(failed[0].payload).class, 'Broken');
  // queue:retry puts it back with its tries counted from zero
  const again = await Queue.retry('all');
  assert.equal(again.length, 1);
  assert.equal((await Queue.failed()).length, 0);
  assert.equal(await Queue.size('default'), 1);
  await drain();
  assert.equal((await Queue.failed()).length, 1);
});

test('named queues are taken in the order given (high before default), delay waits', async () => {
  await reset();
  await Hello.dispatch('low').onQueue('default');
  await Hello.dispatch('urgent').onQueue('high');
  await Hello.dispatch('later').delay(60);
  await drain(['high', 'default']);
  assert.deepEqual(log, ['hello:urgent', 'hello:low']);
  assert.equal(await Queue.size('default'), 1, 'the delayed job still waits');
});

test('timeout, fail() and the lifecycle hooks', async () => {
  await reset();
  const seen = [];
  const off = Queue.on('failed', (i) => seen.push(i.job + ':' + i.error.message));
  await Slow.dispatch();
  await Selfish.dispatch();
  await drain();
  off();
  assert.equal(seen.length, 2);
  assert.match(seen[0], /^Slow:Slow took longer than 0.05 seconds/);
  assert.equal(seen[1], 'Selfish:no thanks', 'fail() ends it at once, even with tries left');
});

test('chains: one after the other; an error stops the rest and queues the catch job', async () => {
  await reset();
  await Bus.chain([new Hello('a'), new Hello('b')]).dispatch();
  await drain();
  assert.deepEqual(log, ['hello:a', 'hello:b']);
  log.length = 0;
  await Bus.chain([new Hello('c'), new Broken(), new Hello('never')]).catch(new Caught()).dispatch();
  await drain();
  assert.deepEqual(log, ['hello:c', 'failed:broken', 'caught:Broken:broken']);
  // chain callbacks must be jobs, never functions
  await assert.rejects(Bus.chain([new Hello('x')]).catch(() => {}).dispatch(), /not functions/);
});

test('batches: progress, then / finally, and catch with allowFailures', async () => {
  await reset();
  const b = await Bus.batch([new Hello(1), new Hello(2), new Hello(3)]).name('import').then(new BatchDone()).finally(new BatchFinally()).dispatch();
  assert.equal(b.totalJobs, 3);
  assert.equal(b.progress(), 0);
  await drain();
  const done = await b.fresh();
  assert.equal(done.progress(), 100);
  assert.ok(done.finished());
  assert.deepEqual(log.filter((x) => !x.startsWith('hello')), ['then:100', 'finally']);

  log.length = 0;
  const b2 = await Bus.batch([new Hello(4), new Broken()]).then(new BatchDone()).catch(new BatchCaught()).finally(new BatchFinally()).allowFailures().dispatch();
  await drain();
  const r = await b2.fresh();
  assert.equal(r.failedJobs, 1);
  assert.ok(r.finished() && !r.cancelled(), 'allowFailures: not cancelled');
  assert.deepEqual(log.filter((x) => !x.startsWith('hello') && !x.startsWith('failed')), ['catch:true', 'finally'], 'no then when a job failed');

  // a cancelled batch skips the jobs that did not run yet
  log.length = 0;
  const b3 = await Bus.batch([new Hello(5), new Hello(6)]).dispatch();
  await b3.cancel();
  await drain();
  assert.deepEqual(log, []);
  assert.ok((await b3.fresh()).finished());
});

test('unique jobs are not queued twice while one waits', async () => {
  await reset();
  assert.equal(await Once.dispatch(7), true);
  assert.equal(await Once.dispatch(7), false);
  assert.equal(await Once.dispatch(8), true);
  await drain();
  assert.deepEqual(log.sort(), ['once:7', 'once:8']);
  assert.equal(await Once.dispatch(7), true, 'after it ran, it may be queued again');
});

test('job middleware: RateLimited releases the extra job, Skip removes it, WithoutOverlapping runs it', async () => {
  await reset();
  await Limited.dispatch(); await Limited.dispatch();
  await Skipped.dispatch();
  await Overlap.dispatch();
  await drain();
  assert.deepEqual(log, ['limited', 'overlap']);
  assert.equal(await Queue.size('default'), 1, 'the rate-limited job waits for the next window');
});

test('the worker: maxJobs, and SIGTERM lets the current job finish before it stops', async () => {
  await reset();
  for (let i = 0; i < 5; i++) await Hello.dispatch(i);
  assert.equal(await Queue.work({ queues: ['default'], maxJobs: 2, log: () => {} }), 2);
  const p = Queue.work({ queues: ['default'], handleSignals: true, sleep: 5, log: () => {} });
  await new Promise((r) => setTimeout(r, 50));
  process.emit('SIGTERM', 'SIGTERM');
  const n = await p;
  assert.equal(n, 3, 'it finished what was waiting, then stopped on the signal');
  assert.equal(process.listenerCount('SIGTERM'), 0, 'its signal handlers are removed');
});

test('Queue.fake records instead of running; Bus.assertChained / assertBatched', async () => {
  log.length = 0;
  Queue.fake();
  try {
    await Hello.dispatch(1).onQueue('high');
    await Bus.chain([new Hello(2), new Flaky()]).dispatch();
    await Bus.batch([new Hello(3)]).name('b').dispatch();
    Queue.assertPushed(Hello, 2);
    Queue.assertPushedOn('high', Hello, (j) => j.n === 1);
    Queue.assertNotPushed(Broken);
    Bus.assertChained([Hello, Flaky]);
    Bus.assertBatched((b) => b.name === 'b' && b.jobs.length === 1);
    assert.throws(() => Queue.assertNothingPushed());
    assert.deepEqual(log.filter((x) => x === 'hello:1'), []);
  } finally { Queue.restore(); }
  assert.equal(Queue.isFake, false);
});

test('security: a stored job only runs classes the app knows, and drops prototype keys', async () => {
  await reset();
  const { runPayload, serialize } = queue;
  await assert.rejects(runPayload({ kind: 'job', class: 'constructor', data: {} }), /not in app\/Jobs/);
  await assert.rejects(runPayload({ kind: 'job', class: '../../etc/passwd', data: {} }), /not in app\/Jobs/);
  await assert.rejects(runPayload({ kind: 'job', class: 'Object', data: {} }), /not in app\/Jobs/);
  await assert.rejects(runPayload({ kind: 'nope', class: 'Hello', data: {} }), /Unknown queued kind/);
  const evil = JSON.parse('{"n":1,"__proto__":{"polluted":true},"nested":{"constructor":{"prototype":{"x":1}}}}');
  const s = serialize(evil);
  assert.equal(Object.prototype.hasOwnProperty.call(s, '__proto__'), false);
  await runPayload({ kind: 'job', class: 'Hello', data: { n: 'safe', __proto__: { polluted: true } } });
  assert.equal({}.polluted, undefined);
  assert.deepEqual(log, ['hello:safe']);
  // a bad payload in the queue is dropped, not run
  await queue._drivers.memory.push('default', '{not json', 0);
  assert.equal(await Queue.workOne({ queues: ['default'] }), 'failed');
});

test('database driver: jobs, retries, a reserved job whose worker died is taken again, batches in job_batches', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-queue-'));
  const { setConnection } = require('../bin/backend/query.js');
  const { createSchema } = require('../bin/backend/schema.js');
  const db = await require('../bin/db.js').connect('sqlite:' + path.join(dir, 'q.db'));
  setConnection(db);
  const schema = createSchema(db);
  const jobsMigration = require('../templates/app/backend/database/migrations/0001_01_01_000002_create_jobs_table.js');
  await jobsMigration.up(schema);
  await schema.dropIfExists('kreft_nothing'); // waits for the statements before it
  try {
    Queue.useConnection('database');
    queue.forget();
    assert.equal(await Queue.connection(), 'database');
    log.length = 0;
    await Hello.dispatch('db');
    await Flaky.dispatch();
    await drain();
    assert.deepEqual(log, ['hello:db', 'flaky:1', 'flaky:2', 'flaky:3']);

    // a worker took a job and died: after QUEUE_RETRY_AFTER it is taken again
    await Hello.dispatch('orphan');
    const { Builder } = require('../bin/backend/query.js');
    await new Builder('jobs').update({ reserved_at: Math.floor(Date.now() / 1000) - 3600, attempts: 0 });
    log.length = 0;
    await drain();
    assert.deepEqual(log, ['hello:orphan']);

    const b = await Bus.batch([new Hello('x'), new Broken()]).then(new BatchDone()).catch(new BatchCaught()).dispatch();
    log.length = 0;
    await drain();
    const row = await new Builder('job_batches').where('id', b.id).first();
    assert.equal(Number(row.failed_jobs), 1);
    assert.ok(row.cancelled_at, 'without allowFailures the first failure cancels the batch');
    assert.ok(log.includes('catch:true') && !log.some((x) => x.startsWith('then')));
    assert.equal((await Queue.failed()).length, 1);
    assert.equal(await Queue.forgetFailed((await Queue.failed())[0].id), true);
  } finally {
    Queue.useConnection('memory');
    queue.forget();
    if (db.close) await db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('events: wildcard listeners, subscribers, once, until, and Event.fake', async () => {
  Event.reset();
  const got = [];
  Event.listen('user.*', (e) => got.push('wild:' + e));
  const off = Event.listen('user.login', () => got.push('login'));
  class Sub { subscribe(events) { events.listen('user.logout', () => got.push('sub:logout')); return { 'user.login': 'onLogin' }; } onLogin() { got.push('sub:login'); } }
  Event.subscribe(Sub);
  Event.once('order', () => got.push('once'));
  await Event.dispatch('user.login');
  await Event.dispatch('user.logout');
  await Event.dispatch('order'); await Event.dispatch('order');
  off();
  await Event.dispatch('user.login');
  assert.deepEqual(got, ['login', 'sub:login', 'wild:user.login', 'sub:logout', 'wild:user.logout', 'once', 'sub:login', 'wild:user.login']);
  Event.listen('price', () => null); Event.listen('price', () => 42);
  assert.equal(await Event.until('price'), 42);

  class OrderShipped { constructor(id) { this.id = id; } }
  Event.fake();
  try {
    await Event.dispatch(new OrderShipped(5));
    Event.assertDispatched(OrderShipped, (e) => e.id === 5);
    Event.assertNotDispatched('user.login');
    assert.equal(got.length, 8, 'listeners did not run');
  } finally { Event.restore(); Event.reset(); }
});

test('queued listeners run on the queue, with tries and failed(event, error)', async () => {
  await reset();
  Event.reset();
  class Shipped { constructor(id) { this.id = id; } }
  class Notify { static queue = true; static tries = 2; async handle(e) { log.push('notify:' + e.id + ':' + (e instanceof Shipped)); throw new Error('mail down'); } failed(e, err) { log.push('listener-failed:' + e.id + ':' + err.message); } }
  Queue.register(Shipped, Notify);
  require('../bin/backend/queue.js').register(Shipped, Notify);
  const app = require('../bin/backend/app.js');
  const find = app.find;
  app.find = (name, kind) => (kind === 'event' && name === 'Shipped' ? Shipped : find(name, kind));
  try {
    Event.listen('Shipped', Notify);
    await Event.dispatch(new Shipped(3));
    assert.deepEqual(log, [], 'not run yet');
    await drain();
    assert.deepEqual(log, ['notify:3:true', 'notify:3:true', 'listener-failed:3:mail down']);
  } finally { app.find = find; Event.reset(); }
});
