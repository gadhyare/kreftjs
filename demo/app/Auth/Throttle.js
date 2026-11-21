// Failed-attempt counters, kept per account in the cache so every server process shares them.
// The route's `throttle:6,1` counts one address; this stops someone who changes address.
const { Cache, Hash } = require('kreftjs/server')

const key = (scope, id) => `throttle:${scope}:${Hash.sha256(String(id).trim().toLowerCase())}`

// seconds until this account may try again, or 0 when it may try now
async function wait(scope, id, max) {
  const state = await Cache.get(key(scope, id))
  if (!state || !(state.resetAt > Date.now()) || state.count < max) return 0
  return Math.max(1, Math.ceil((state.resetAt - Date.now()) / 1000))
}

// one more failure, counted for windowSeconds from the first one
async function hit(scope, id, windowSeconds = 900) {
  const k = key(scope, id)
  const state = await Cache.get(k)
  const current = state && state.resetAt > Date.now()
    ? state
    : { count: 0, resetAt: Date.now() + windowSeconds * 1000 }
  current.count++
  await Cache.put(k, current, Math.max(1, Math.ceil((current.resetAt - Date.now()) / 1000)))
}

async function clear(scope, id) {
  await Cache.forget(key(scope, id))
}

module.exports = { wait, hit, clear }
