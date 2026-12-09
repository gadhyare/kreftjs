// The throttle middleware's counting (bin/backend/rate-limit.js): in this process's memory, or in Redis so that every
// server process (pm2 cluster, several servers) shares one count per visitor.
const test = require('node:test');
const assert = require('node:assert');

const RATE_LIMIT = require.resolve('../bin/backend/rate-limit.js');

// A new copy of the module, as a second server process would have: its own memory, nothing shared but Redis.
function freshRateLimit() {
  delete require.cache[RATE_LIMIT];
  return require(RATE_LIMIT);
}

// Just enough of Redis for the counter: SET … EX … NX, INCR, TTL and EXPIRE, with keys that run out.
function fakeRedis({ now = () => Date.now() } = {}) {
  const keys = new Map(); // key → { value, expiresAt (ms, or null for never) }
  const live = (key) => {
    const entry = keys.get(key);
    if (entry && entry.expiresAt !== null && entry.expiresAt <= now()) keys.delete(key);
    return keys.get(key);
  };
  return {
    keys,
    async set(key, value, ...options) {
      const onlyIfNew = options.includes('NX');
      if (onlyIfNew && live(key)) return null;
      const seconds = options.includes('EX') ? Number(options[options.indexOf('EX') + 1]) : null;
      keys.set(key, { value: String(value), expiresAt: seconds === null ? null : now() + seconds * 1000 });
      return 'OK';
    },
    async incr(key) {
      const entry = live(key) || { value: '0', expiresAt: null };
      entry.value = String(Number(entry.value) + 1);
      keys.set(key, entry);
      return Number(entry.value);
    },
    async ttl(key) {
      const entry = live(key);
      if (!entry) return -2;
      if (entry.expiresAt === null) return -1;
      return Math.ceil((entry.expiresAt - now()) / 1000);
    },
    async expire(key, seconds) {
      const entry = live(key);
      if (!entry) return 0;
      entry.expiresAt = now() + seconds * 1000;
      return 1;
    },
  };
}

function withCacheStore(store, fn) {
  const before = process.env.CACHE_STORE;
  if (store === null) delete process.env.CACHE_STORE;
  else process.env.CACHE_STORE = store;
  return Promise.resolve().then(fn).finally(() => {
    if (before === undefined) delete process.env.CACHE_STORE;
    else process.env.CACHE_STORE = before;
  });
}

function captureWarnings(fn) {
  const warnings = [];
  const original = console.warn;
  console.warn = (...args) => warnings.push(args.join(' '));
  return Promise.resolve().then(fn).then(() => warnings).finally(() => { console.warn = original; });
}

// The throttle middleware itself, as a route with throttle:max,minutes runs it.
async function throttledRequest(max, minutes, ip = '203.0.113.7') {
  const { builtIn } = require('../bin/backend/http.js');
  const req = { ip: () => ip, path: '/api/orders', routeEntry: { methods: ['GET'], uri: 'api/orders' } };
  const next = async () => ({ withHeaders: (headers) => ({ status: 200, headers }) });
  try {
    return await builtIn.throttle(req, next, String(max), String(minutes));
  } catch (error) {
    if (error.status !== 429) throw error;
    return { status: 429, headers: error.extra.headers };
  }
}

test('without CACHE_STORE=redis, throttle:2,1 counts in memory and answers the third request with 429', async () => {
  await withCacheStore(null, async () => {
    const ip = '198.51.100.' + Math.floor(Math.random() * 200); // a visitor no other test has counted
    const first = await throttledRequest(2, 1, ip);
    assert.equal(first.status, 200);
    assert.equal(first.headers['X-RateLimit-Remaining'], '1');
    assert.equal((await throttledRequest(2, 1, ip)).status, 200);
    const third = await throttledRequest(2, 1, ip);
    assert.equal(third.status, 429);
    assert.equal(third.headers['X-RateLimit-Remaining'], '0');
    assert.ok(Number(third.headers['Retry-After']) >= 1 && Number(third.headers['Retry-After']) <= 60);
  });
});

test('with CACHE_STORE=redis, two server processes share one count per visitor', async () => {
  await withCacheStore('redis', async () => {
    const redis = fakeRedis();
    const processA = freshRateLimit().useRedis(redis);
    const processB = freshRateLimit().useRedis(redis);
    assert.equal((await processA.countHit('visitor|GET api/orders|3/60000', 60000)).count, 1);
    assert.equal((await processA.countHit('visitor|GET api/orders|3/60000', 60000)).count, 2);
    assert.equal((await processB.countHit('visitor|GET api/orders|3/60000', 60000)).count, 3);
    const fourth = await processB.countHit('visitor|GET api/orders|3/60000', 60000);
    assert.equal(fourth.count, 4, 'the second process sees the first one\'s hits, so the limit is not doubled');
    assert.equal(await redis.ttl('throttle:visitor|GET api/orders|3/60000'), 60, 'the count ends with its window');
    const secondsLeft = (fourth.resetAt - Date.now()) / 1000;
    assert.ok(secondsLeft > 58 && secondsLeft <= 60, `the window ends in about 60 seconds, not ${secondsLeft}`);
  });
});

test('with CACHE_STORE=redis, a window that ends counts from 1 again', async () => {
  await withCacheStore('redis', async () => {
    let clock = 1_000_000;
    const redis = fakeRedis({ now: () => clock });
    const rateLimit = freshRateLimit().useRedis(redis);
    await rateLimit.countHit('visitor', 60000);
    await rateLimit.countHit('visitor', 60000);
    clock += 61_000;
    assert.equal((await rateLimit.countHit('visitor', 60000)).count, 1);
  });
});

test('a count that Redis made without an expiry gets one, so a visitor is never blocked for good', async () => {
  await withCacheStore('redis', async () => {
    const redis = fakeRedis();
    // the key ran out just after SET found it there, so INCR made a new key that never ends
    redis.set = async () => null;
    const rateLimit = freshRateLimit().useRedis(redis);
    const hit = await rateLimit.countHit('visitor', 30000);
    assert.equal(hit.count, 1);
    assert.equal(await redis.ttl('throttle:visitor'), 30);
  });
});

test('when Redis fails, throttle counts in this process and warns once with what to check', async () => {
  await withCacheStore('redis', async () => {
    const broken = { set: async () => { throw new Error('connect ECONNREFUSED 127.0.0.1:6379'); } };
    const rateLimit = freshRateLimit().useRedis(broken);
    const counts = [];
    const warnings = await captureWarnings(async () => {
      counts.push((await rateLimit.countHit('visitor', 60000)).count);
      counts.push((await rateLimit.countHit('visitor', 60000)).count);
    });
    assert.deepEqual(counts, [1, 2], 'the requests are still counted, in memory');
    assert.equal(warnings.length, 1, 'one warning, not one per request');
    assert.match(warnings[0], /ECONNREFUSED/);
    assert.match(warnings[0], /REDIS_URL/);
  });
});

test('when Redis does not answer, throttle stops waiting and counts in this process', async () => {
  await withCacheStore('redis', async () => {
    const silent = { set: () => new Promise(() => {}) };
    const rateLimit = freshRateLimit().useRedis(silent, 50);
    const started = Date.now();
    const warnings = await captureWarnings(async () => {
      assert.equal((await rateLimit.countHit('visitor', 60000)).count, 1);
    });
    assert.ok(Date.now() - started < 1000, 'the request did not wait for Redis');
    assert.match(warnings[0], /did not answer within 50 ms/);
  });
});
