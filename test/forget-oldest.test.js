// forgetOldest (bin/backend/forget-oldest.js): the bounded maps of throttle, the memory cache, SSR and TOTP drop their
// oldest key, and doing so stays fast with many keys.
const test = require('node:test');
const assert = require('node:assert/strict');
const { forgetOldest } = require('../bin/backend/forget-oldest.js');

test('forgetOldest deletes the oldest key still in the map, after other deletes and re-inserts', () => {
  const map = new Map([['a', 1], ['b', 2], ['c', 3], ['d', 4]]);
  assert.equal(forgetOldest(map), true);
  assert.deepEqual([...map.keys()], ['b', 'c', 'd']);
  map.delete('c'); // a key deleted by someone else is skipped
  map.delete('b'); // a used key moved to the end, as the memory cache does
  map.set('b', 2);
  map.set('e', 5);
  forgetOldest(map);
  assert.deepEqual([...map.keys()], ['b', 'e']);
  forgetOldest(map);
  assert.deepEqual([...map.keys()], ['e']);
});

test('forgetOldest starts again after the map was emptied or cleared, and says false on an empty map', () => {
  const map = new Map([['a', 1]]);
  forgetOldest(map);
  assert.equal(forgetOldest(map), false);
  map.set('b', 2);
  map.set('c', 3);
  map.clear();
  map.set('d', 4);
  map.set('e', 5);
  forgetOldest(map);
  assert.deepEqual([...map.keys()], ['e']);
});

test('a full map of 20,000 keys drops its oldest key fast, as throttle does for every new visitor', () => {
  const map = new Map();
  for (let i = 0; i < 20000; i++) map.set('old' + i, i);
  const started = Date.now();
  for (let i = 0; i < 100000; i++) {
    forgetOldest(map);
    map.set('new' + i, i);
  }
  const ms = Date.now() - started;
  assert.equal(map.size, 20000);
  assert.equal(map.keys().next().value, 'new80000', 'the oldest 100,000 keys are the ones that went');
  // about 20 ms with forgetOldest; map.delete(map.keys().next().value) took about 1.5 s on the same machine
  assert.ok(ms < 750, `100,000 deletes took ${ms} ms`);
});
