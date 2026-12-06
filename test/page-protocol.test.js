'use strict';
// docs/PAGE_PROTOCOL.md describes how the Laravel helper (Kreft.php) and kreft-bridge.js talk.
// Helpers for other backends are written from that document, so it must not drift from the two files.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const LARAVEL = path.join(ROOT, 'templates', 'integrations', 'laravel');

function read(...parts) {
  return fs.readFileSync(path.join(...parts), 'utf8');
}

const spec = read(ROOT, 'docs', 'PAGE_PROTOCOL.md');
const helper = read(LARAVEL, 'app', 'Support', 'Kreft.php');
const bridge = read(LARAVEL, 'public', 'js', 'kreft-bridge.js');
const shell = read(LARAVEL, 'resources', 'views', 'kreft.blade.php');

test('every X-Kreft header the protocol names is used by both the PHP helper and the bridge', () => {
  const headers = [...new Set(spec.match(/X-Kreft[A-Za-z-]*/g))];
  assert.deepEqual(headers.sort(), ['X-Kreft', 'X-Kreft-Location', 'X-Kreft-Partial-Data', 'X-Kreft-Partial-Except']);
  for (const header of headers) {
    assert.ok(helper.includes(`'${header}'`), `Kreft.php uses the header ${header}`);
    assert.ok(bridge.includes(`'${header}'`), `kreft-bridge.js uses the header ${header}`);
  }
});

test('the page object fields in the protocol are the ones Kreft.php sends and the bridge reads', () => {
  const fields = ['component', 'src', 'props', 'title', 'url', 'deferred', 'merge'];
  for (const field of fields) {
    assert.ok(spec.includes(`| \`${field}\``), `PAGE_PROTOCOL.md describes the field ${field}`);
    assert.ok(helper.includes(`'${field}' =>`), `Kreft.php sends the field ${field}`);
  }
  for (const field of fields.filter((f) => f !== 'component')) {
    assert.ok(bridge.includes(`page.${field}`), `kreft-bridge.js reads page.${field}`);
  }
});

test('the HTML shell markers in the protocol match the Blade shell and the bridge', () => {
  for (const marker of ['data-kreft-page', 'data-kreft-props', '__KREFT_ROUTES__', 'name="csrf-token"', '__deferred']) {
    assert.ok(spec.includes(marker), `PAGE_PROTOCOL.md names ${marker}`);
    assert.ok(bridge.includes(marker), `kreft-bridge.js reads ${marker}`);
  }
  for (const marker of ['data-kreft-page', 'data-kreft-props', '__KREFT_ROUTES__', 'name="csrf-token"']) {
    assert.ok(shell.includes(marker), `kreft.blade.php writes ${marker}`);
  }
  assert.ok(helper.includes("'__deferred'"), 'Kreft.php writes __deferred into the first-visit props');
});

test('the prop kinds, the 409 status and the _method field in the protocol are what the code uses', () => {
  for (const kind of ['defer', 'lazy', 'merge']) {
    assert.ok(spec.includes(`Kreft::${kind}(`), `PAGE_PROTOCOL.md describes Kreft::${kind}`);
    assert.ok(helper.includes(`'__kreft_prop' => '${kind}'`), `Kreft.php marks ${kind} props`);
  }
  assert.match(helper, /response\('', 409\)/);
  assert.match(bridge, /function followKreftLocation\(res\) \{\n\s+if \(res\.status !== 409\) return false;/);
  assert.match(spec, /`_method`/);
  assert.match(bridge, /fd\.append\('_method', method\)/);
  assert.match(spec, /`X-HTTP-Method-Override`/);
  assert.match(bridge, /headers\['X-HTTP-Method-Override'\] = upper/);
});
