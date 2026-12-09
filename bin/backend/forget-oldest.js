/*
 * forgetOldest(map): delete the oldest key of a Map (the first one still in it), for caches and counters that keep
 * at most so many keys.
 *
 *   if (hits.size >= 20000) forgetOldest(hits)
 *
 * Why not map.delete(map.keys().next().value): a Map keeps a deleted key's slot until it is rebuilt, and every new
 * keys() starts at the first slot, so each call walks past all the keys deleted before. With 20,000 keys that made
 * each delete about 100 times slower, and the throttle middleware spent a third of the server's time there.
 * One iterator is kept per map instead: it only moves forward, and every key it returned was deleted, so the next key
 * it gives is the oldest one still in the map.
 */
const iterators = new WeakMap(); // map → the keys() iterator kept for it; changed only by forgetOldest

function forgetOldest(map) {
  let keys = iterators.get(map);
  let next = keys ? keys.next() : { done: true };
  if (next.done) {
    // the first call for this map, or the iterator reached the end (the map was cleared or emptied): start again
    keys = map.keys();
    iterators.set(map, keys);
    next = keys.next();
  }
  if (next.done) return false; // the map is empty
  map.delete(next.value);
  return true;
}

module.exports = { forgetOldest };
