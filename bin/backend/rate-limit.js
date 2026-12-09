/*
 * Counting requests for the throttle middleware (throttle:60,1 on a route, or in app/Http/Kernel.js).
 *
 * Where the counts live:
 *   CACHE_STORE=redis   in Redis, so every copy of the server (pm2 cluster mode, several machines) shares one count
 *                       per visitor and route. The queue's rate limits use Redis on the same setting.
 *   anything else       in this process's memory. With 4 copies of the server a visitor could make 4 × the limit.
 *
 * If Redis fails or does not answer within a second, the request is counted in memory and one warning is printed
 * (until Redis answers again): a short Redis outage must not stop the whole site.
 *
 *   const { countHit } = require('./rate-limit.js')
 *   const { count, resetAt } = await countHit('203.0.113.7|GET api/orders|60/60000', 60000)
 */
const { forgetOldest } = require('./forget-oldest.js');

const MAX_MEMORY_KEYS = 20000;
const REDIS_TIMEOUT_MS = 1000;

// key → { count, resetAt }. Changed only by countInMemory and the cleanup below.
const memoryHits = new Map();
setInterval(() => {
  const now = Date.now();
  for (const [key, hit] of memoryHits) if (hit.resetAt < now) memoryHits.delete(key);
}, 60000).unref();

// Set by useRedis() (tests); otherwise the 'cache' connection is opened at the first count.
let redisClient = null;
let redisTimeoutMs = REDIS_TIMEOUT_MS;
// True after a warning, false again once Redis answers, so an outage prints one line, not one per request.
let warnedAboutRedis = false;

function countInMemory(key, windowMs) {
  const now = Date.now();
  let hit = memoryHits.get(key);
  if (!hit || hit.resetAt < now) {
    // forget the oldest visitor rather than grow without end during a flood of new addresses
    if (!hit && memoryHits.size >= MAX_MEMORY_KEYS) forgetOldest(memoryHits);
    hit = { count: 0, resetAt: now + windowMs };
    memoryHits.set(key, hit);
  }
  hit.count++;
  return { count: hit.count, resetAt: hit.resetAt };
}

async function countInRedis(key, windowMs) {
  const redis = redisClient || require('./redis.js').Redis.connection('cache');
  const redisKey = 'throttle:' + key;
  const windowSeconds = Math.max(1, Math.ceil(windowMs / 1000));
  // NX: only the first hit of a window makes the key, with its expiry. INCR keeps that expiry.
  await redis.set(redisKey, 0, 'EX', windowSeconds, 'NX');
  const count = Number(await redis.incr(redisKey));
  let secondsLeft = Number(await redis.ttl(redisKey));
  // The key ran out between SET and INCR, so INCR made a new one that never ends: without an expiry this
  // visitor would stay blocked for good.
  if (secondsLeft < 0) {
    await redis.expire(redisKey, windowSeconds);
    secondsLeft = windowSeconds;
  }
  return { count, resetAt: Date.now() + secondsLeft * 1000 };
}

function failAfter(ms) {
  let timer;
  const promise = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Redis did not answer within ${ms} ms`)), ms);
  });
  return { promise, cancel: () => clearTimeout(timer) };
}

function warnAboutRedis(error) {
  if (warnedAboutRedis) return;
  warnedAboutRedis = true;
  console.warn(`  throttle: ${error.message}. Requests are counted in this process until Redis answers, so each `
    + 'copy of the server has its own limit. Check REDIS_URL (or REDIS_HOST) in .env, or remove CACHE_STORE=redis.');
}

const usesRedis = () => String(process.env.CACHE_STORE || process.env.CACHE_DRIVER || '').trim().toLowerCase() === 'redis';

// One more request for this key. Returns how many there were in the window, and when the window ends (ms).
async function countHit(key, windowMs) {
  if (!usesRedis()) return countInMemory(key, windowMs);
  const timeout = failAfter(redisTimeoutMs);
  try {
    const hit = await Promise.race([countInRedis(key, windowMs), timeout.promise]);
    warnedAboutRedis = false;
    return hit;
  } catch (error) {
    warnAboutRedis(error);
    return countInMemory(key, windowMs);
  } finally {
    timeout.cancel();
  }
}

// Tests: count in this client instead of the 'cache' Redis connection, and wait at most timeoutMs for it.
function useRedis(client, timeoutMs = REDIS_TIMEOUT_MS) {
  redisClient = client;
  redisTimeoutMs = timeoutMs;
  return module.exports;
}

module.exports = { countHit, useRedis };
