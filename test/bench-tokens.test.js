'use strict';
// bench/tokens: the same five apps in Kreft, React, Vue and Svelte. The Kreft versions must work, and stay the shortest.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const APPS = path.join(ROOT, 'bench', 'tokens', 'apps');

test('every Kreft version passes kreft check: script, template blocks and every expression', () => {
  const { inspectKreft } = require(path.join(ROOT, 'bin', 'build.js'));
  for (const app of fs.readdirSync(APPS)) {
    const dir = path.join(APPS, app, 'kreft');
    for (const f of fs.readdirSync(dir)) assert.deepEqual(inspectKreft(path.join(dir, f), f, dir), [], `${app}/${f}`);
  }
});

test('Kreft takes the fewest code tokens in every app', () => {
  const r = spawnSync(process.execPath, [path.join(ROOT, 'bench', 'tokens', 'count.js'), '--json'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const { rows, total } = JSON.parse(r.stdout);
  assert.equal(rows.length, 5);
  for (const row of rows) for (const fw of ['react', 'vue', 'svelte']) assert.ok(row.kreft.tokens < row[fw].tokens, `${row.app}: kreft ${row.kreft.tokens} vs ${fw} ${row[fw].tokens}`);
  for (const fw of ['react', 'vue', 'svelte']) assert.ok(total[fw].tokens / total.kreft.tokens > 1.4, fw);
});
