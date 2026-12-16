'use strict';
// Memory of lists: each row of a `{for}` list should hold only what it needs. These tests count what the runtime makes
// per row and check that the leaner rows still behave the same.
// They need jsdom (npm i -D jsdom) and are skipped without it.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let JSDOM = null;
try { ({ JSDOM } = require('jsdom')); } catch (_) { /* not installed */ }
const needDom = JSDOM ? {} : { skip: 'jsdom is not installed' };
const RUNTIME = fs.readFileSync(path.join(__dirname, '..', 'kreftjs.js'), 'utf8');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const openWindows = [];
test.after(() => openWindows.forEach((w) => w.close()));

// Counts every Set, Map and Proxy the runtime makes while `window.__counting` is true.
function countAllocations(w) {
  w.__made = { Set: 0, Map: 0, Proxy: 0, listener: 0 };
  const counted = (name) => { if (w.__counting) w.__made[name]++; };
  const addListener = w.EventTarget.prototype.addEventListener;
  w.EventTarget.prototype.addEventListener = function (...args) {
    counted('listener');
    return addListener.apply(this, args);
  };
  const BaseSet = w.Set;
  const BaseMap = w.Map;
  w.Set = class extends BaseSet { constructor(items) { super(items); counted('Set'); } };
  w.Map = class extends BaseMap { constructor(items) { super(items); counted('Map'); } };
  w.Proxy = new w.Proxy(w.Proxy, { construct(Target, args) { counted('Proxy'); return new Target(...args); } });
}

// `files` serves other .kreft files by name (for components); every other request gets `source`.
async function mountApp(source, { before, files = {} } = {}) {
  const dom = new JSDOM('<!doctype html><html><body><div id="app"></div></body></html>', {
    runScripts: 'outside-only', pretendToBeVisual: true, url: 'http://localhost/',
  });
  const w = dom.window;
  openWindows.push(w);
  const warns = [];
  w.console.warn = (...args) => warns.push(args.join(' '));
  if (before) before(w);
  w.eval(RUNTIME);
  w.fetch = async (url) => {
    const name = String(url).split('/').pop();
    return { ok: true, status: 200, text: async () => (name in files ? files[name] : source) };
  };
  const app = w.Kreftjs.app('App.kreft');
  await app.mount(w.document.getElementById('app'));
  await sleep(20);
  return { w, app, warns };
}

const TABLE_APP = `state rows = []
state selected = 0
window.__fill = (count) => { rows = Array.from({ length: count }, (_, i) => ({ id: i + 1, label: 'row ' + (i + 1) })) }
window.__rows = () => rows
window.__select = (id) => { selected = id }
<view>
  <table>
    <tbody>
      {for row in rows key row.id}
        <tr class={selected === row.id ? 'danger' : ''}>
          <td>{row.id}</td>
          <td><a class="lbl" @click="selected = row.id">{row.label}</a></td>
        </tr>
      {/for}
    </tbody>
  </table>
</view>`;

const rowTexts = (w) => [...w.document.querySelectorAll('tbody tr')]
  .map((tr) => [...tr.querySelectorAll('td')].map((td) => td.textContent).join(' '));

test('a list row makes three dependency Sets, three proxies, no Map and no listener', needDom, async () => {
  const { w } = await mountApp(TABLE_APP, { before: countAllocations });
  w.__counting = true;
  w.__fill(200);
  await sleep(20);
  w.__counting = false;
  assert.equal(w.document.querySelectorAll('tbody tr').length, 200);
  const perRow = (name) => w.__made[name] / 200;
  // Sets: `row` of the row's own variables, and `id` and `label` of its item (before: also `$d`, `__v_isRef`,
  // the array index and the scope's list of children, seven in all).
  assert.ok(perRow('Set') <= 3.1, `Sets per row: ${perRow('Set')}`);
  // The dependencies of each reactive object are kept in a small object (DepsByKey), not a Map.
  assert.ok(perRow('Map') <= 0.1, `Maps per row: ${perRow('Map')}`);
  // Proxies: the row's variables, its item, and the scope that reads them.
  assert.ok(perRow('Proxy') <= 3.1, `Proxies per row: ${perRow('Proxy')}`);
  // The rows' `@click` is heard by one listener on the <tbody>, not one per row. The first row keeps its own: a list's
  // first row is drawn before the list makes its row plan.
  assert.ok(w.__made.listener <= 2, `listeners added: ${w.__made.listener}`);
});

test('the blank text between the cells of a row template is dropped, the text inside a cell is kept', needDom, async () => {
  const { w } = await mountApp(`state rows = [{ id: 1, a: 'x', b: 'y' }, { id: 2, a: 'p', b: 'q' }, { id: 3, a: 'm', b: 'n' }]
<view>
  <table>
    <tbody>
      {for row in rows key row.id}
        <tr>
          <td> <b>{row.a}</b> <i>{row.b}</i> </td>
          <td>end</td>
        </tr>
      {/for}
    </tbody>
  </table>
</view>`);
  for (const tr of w.document.querySelectorAll('tbody tr')) {
    assert.deepEqual([...tr.childNodes].map((node) => node.nodeName), ['TD', 'TD']);
  }
  assert.deepEqual([...w.document.querySelectorAll('tbody tr td:first-child')].map((td) => td.textContent), [' x y ', ' p q ', ' m n ']);
});

test('rows of a list bind their class and click after they are cloned', needDom, async () => {
  const { w } = await mountApp(TABLE_APP);
  w.__fill(3);
  await sleep(20);
  // These held before rows were cloned from a bare template too: they guard that no binding attribute is left behind.
  for (const tr of w.document.querySelectorAll('tbody tr')) {
    assert.equal(tr.hasAttribute('class'), false, tr.outerHTML);
    assert.equal(tr.querySelector('a').getAttribute('@click'), null, tr.outerHTML);
  }
  w.document.querySelectorAll('tbody a')[1].click();
  await sleep(20);
  assert.deepEqual([...w.document.querySelectorAll('tbody tr')].map((tr) => tr.className), ['', 'danger', '']);
  w.__select(3);
  await sleep(20);
  assert.deepEqual([...w.document.querySelectorAll('tbody tr')].map((tr) => tr.className), ['', '', 'danger']);
});

const EVENTS_APP = `state rows = [{ id: 1 }, { id: 2 }, { id: 3 }]
window.__log = []
window.__rows = () => rows
window.note = (what, event) => __log.push(what + ':' + (event.currentTarget && event.currentTarget.tagName))
<view>
  <table @click="note('table', $event)">
    <tbody @click="note('tbody', $event)">
      {for row in rows key row.id}
        <tr @click="note('tr' + row.id, $event)">
          <td><a @click="note('a' + row.id, $event); if (row.id === 2) $event.stopPropagation()">{row.id}</a></td>
        </tr>
      {/for}
    </tbody>
  </table>
</view>`;

test('row clicks heard by the list run in bubbling order, with the row element as currentTarget', needDom, async () => {
  const { w, warns } = await mountApp(EVENTS_APP);
  w.document.querySelectorAll('tbody a')[0].click();
  assert.deepEqual([...w.__log], ['a1:A', 'tr1:TR', 'tbody:TBODY', 'table:TABLE']);
  w.__log.length = 0;
  // `$event.stopPropagation()` in a row stops the handlers above it, the list's own included.
  w.document.querySelectorAll('tbody a')[1].click();
  assert.deepEqual([...w.__log], ['a2:A']);
  w.__log.length = 0;
  // A click dispatched without bubbling reaches only its target.
  w.document.querySelectorAll('tbody a')[2].dispatchEvent(new w.Event('click'));
  assert.deepEqual([...w.__log], ['a3:A']);
  assert.deepEqual(warns, []);
});

test('rows added later and rows that moved still hear their clicks', needDom, async () => {
  const { w } = await mountApp(EVENTS_APP);
  w.__rows().push({ id: 4 });
  w.__rows().reverse();
  await sleep(20);
  const links = () => [...w.document.querySelectorAll('tbody a')];
  assert.deepEqual(links().map((a) => a.textContent), ['4', '3', '2', '1']);
  links()[0].click();
  links()[3].click();
  assert.deepEqual([...w.__log].filter((entry) => entry.startsWith('a')), ['a4:A', 'a1:A']);
});

test('a click in a list inside a list runs the inner row handler once, then the outer one', needDom, async () => {
  const { w } = await mountApp(`state groups = [{ id: 1, items: [{ id: 11 }, { id: 12 }] }, { id: 2, items: [{ id: 21 }] }]
window.__log = []
<view>
  <ul>
    {for g in groups key g.id}
      <li @click="__log.push('group ' + g.id)"><ol>{for it in g.items key it.id}<li @click="__log.push('item ' + it.id)">{it.id}</li>{/for}</ol></li>
    {/for}
  </ul>
</view>`);
  w.document.querySelectorAll('ol li')[1].click();
  assert.deepEqual([...w.__log], ['item 12', 'group 1']);
});

test('a row with a modifier on an event keeps its listeners of that type on its elements', needDom, async () => {
  const { w } = await mountApp(`state rows = [{ id: 1 }, { id: 2 }]
window.__log = []
<view>
  <ul @click="__log.push('ul')">
    {for row in rows key row.id}
      <li @click="__log.push('li ' + row.id)"><b @click.stop="__log.push('b ' + row.id)">{row.id}</b></li>
    {/for}
  </ul>
</view>`, { before: countAllocations });
  w.__counting = true;
  w.document.querySelectorAll('b')[1].click();
  w.document.querySelectorAll('li')[0].click();
  assert.deepEqual([...w.__log], ['b 2', 'li 1', 'ul']);
});

test('a row class bound to a shared selector follows it and leaves it with its row; in k-once it is drawn once', needDom, async () => {
  const { w, warns } = await mountApp(`state rows = [{ id: 1 }, { id: 2 }, { id: 3 }]
state selected = 0
window.__rows = () => rows
window.__select = (id) => { selected = id }
<view>
  <ul>{for row in rows key row.id}<li class={selected === row.id ? 'on' : ''}>{row.id}</li>{/for}</ul>
  <ol k-once>{for row in rows key row.id}<li class={selected === row.id ? 'on' : ''}>{row.id}</li>{/for}</ol>
</view>`);
  const classes = (list) => [...w.document.querySelectorAll(list + ' li')].map((li) => li.className);
  w.__select(2);
  await sleep(20);
  assert.deepEqual(classes('ul'), ['', 'on', '']);
  assert.deepEqual(classes('ol'), ['', '', '']);
  const removed = w.document.querySelectorAll('ul li')[2];
  w.__rows().splice(2, 1);
  await sleep(20);
  w.__select(3);
  await sleep(20);
  assert.equal(removed.className, '', 'a removed row no longer follows the selector');
  assert.deepEqual(classes('ul'), ['', '']);
  assert.deepEqual(warns, []);
});

test('a list follows changes to single indexes and to the length of its array', needDom, async () => {
  const { w } = await mountApp(TABLE_APP);
  w.__fill(4);
  await sleep(20);
  const rows = w.__rows();
  rows[1] = { id: 9, label: 'new' };
  await sleep(20);
  assert.deepEqual(rowTexts(w), ['1 row 1', '9 new', '3 row 3', '4 row 4']);
  const third = rows[2];
  rows[2] = rows[3];
  rows[3] = third;
  await sleep(20);
  assert.deepEqual(rowTexts(w), ['1 row 1', '9 new', '4 row 4', '3 row 3']);
  rows.length = 2;
  await sleep(20);
  assert.deepEqual(rowTexts(w), ['1 row 1', '9 new']);
  rows.push({ id: 5, label: 'pushed' });
  rows[0].label = 'changed';
  await sleep(20);
  assert.deepEqual(rowTexts(w), ['1 changed', '9 new', '5 pushed']);
});

test('a removed row stops following its item', needDom, async () => {
  const { w, warns } = await mountApp(TABLE_APP);
  w.__fill(3);
  await sleep(20);
  const removed = w.__rows()[0];
  w.__rows().splice(0, 1);
  await sleep(20);
  removed.label = 'after removal';
  await sleep(20);
  assert.deepEqual(rowTexts(w), ['2 row 2', '3 row 3']);
  assert.deepEqual(warns, []);
});

test('rows inside k-once are drawn once and keep their first text', needDom, async () => {
  const { w } = await mountApp(`state rows = [{ id: 1, t: 'a' }, { id: 2, t: 'b' }, { id: 3, t: 'c' }]
window.__rows = () => rows
<view><div k-once>{for r in rows key r.id}<p>{r.t}</p>{/for}</div></view>`);
  w.__rows()[2].t = 'changed';
  await sleep(20);
  assert.deepEqual([...w.document.querySelectorAll('p')].map((p) => p.textContent), ['a', 'b', 'c']);
});

test('a {for} over Kreftjs.readonly(...) hands out read-only items', needDom, async () => {
  const { w, warns } = await mountApp(`state src = { items: [{ n: 1 }] }
<view>{for it in Kreftjs.readonly(src).items}<button @click="it.n++">{it.n}</button>{/for}</view>`);
  w.document.querySelector('button').click();
  await sleep(20);
  assert.equal(w.document.querySelector('button').textContent, '1');
  assert.ok(warns.some((m) => m.includes('Set operation on key "n" failed: target is readonly.')), warns.join('\n'));
});

test('derived values listed by a removed component stop following state', needDom, async () => {
  // The signal lives in the app, which stays; the list lives in Cols, which is removed.
  const { w, warns } = await mountApp(`import Cols from './Cols.kreft'
state show = true
window.__rate = Kreftjs.signal(1)
window.__hide = () => { show = false }
<view>{if show}<Cols />{/if}</view>`, {
    files: {
      'Cols.kreft': `state cols = [Kreftjs.derived(() => __rate.value * 2), Kreftjs.derived(() => __rate.value * 3)]
<view><ul>{for c in cols}<li>{c}</li>{/for}</ul></view>`,
    },
  });
  assert.deepEqual([...w.document.querySelectorAll('li')].map((li) => li.textContent), ['2', '3']);
  assert.equal(w.__rate.dep.size, 2);
  w.__hide();
  await sleep(20);
  assert.equal(w.document.querySelectorAll('li').length, 0);
  // Before the fix, each derived value was wrapped in a proxy for its row, and the proxy stayed in the signal's list.
  assert.equal(w.__rate.dep.size, 0, 'nothing follows the signal after the list is gone');
  assert.deepEqual(warns, []);
});

// A plain test without jsdom: in Node, requiring kreftjs.js gives the Kreftjs object.
test('state keys named like Object.prototype members are followed like any other key', () => {
  const K = require(path.join(__dirname, '..', 'kreftjs.js'));
  const s = K.state({ constructor: 1, toString: 'a', hasOwnProperty: true, list: [1, 2, 3] });
  const seen = [];
  K.effect(() => { seen.push([s.constructor, s.toString, s.hasOwnProperty, s.list[2]].join(' ')); }, { flush: 'sync' });
  s.constructor = 2;
  s.toString = 'b';
  s.hasOwnProperty = false;
  s.list.length = 2; // shrinking the array stops index 2
  assert.deepEqual(seen, ['1 a true 3', '2 a true 3', '2 b true 3', '2 b false 3', '2 b false ']);
});


test('an effect re-run inside its own run stops following state it no longer reads', () => {
  const K = require(path.join(__dirname, '..', 'kreftjs.js'));
  const s = K.state({ a: 0, b: 0, c: 0 });
  let runs = 0;
  let bump = true;
  let readC = true;
  // The first time it is read, this derived value changes `a`, so the effect below runs again inside its own run.
  const d = K.derived(() => {
    s.b;
    if (bump) {
      bump = false;
      s.a++;
    }
    return 1;
  });
  K.effect(() => {
    runs++;
    s.a;
    d.value;
    if (readC && runs >= 2) s.c;
  }, { flush: 'sync' });
  readC = false;
  s.a++;
  const before = runs;
  s.c++;
  assert.equal(runs - before, 0);
});
