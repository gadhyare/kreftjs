// Language additions: pipes ({ price | currency }), typed props (prop size: 'sm' | 'lg' = 'sm'), k-match / k-case.
// The rendering tests need jsdom (npm i -D jsdom) and are skipped without it.
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const Kreftjs = require(path.join(ROOT, 'kreftjs.js'));
const { splitInterp, exactBrace, typeCheck, caseCond } = Kreftjs.__internal;

let JSDOM = null;
try { ({ JSDOM } = require('jsdom')); } catch (_) { /* not installed */ }
const needDom = JSDOM ? {} : { skip: 'jsdom is not installed' };

/* ---- no DOM needed ---- */
test('a pipe becomes a call; || and |= are left alone', () => {
  const [p] = splitInterp('{ name | upper }');
  assert.match(p.expr, /^Kreftjs\.__pipe\("upper".*\)\(\(name\)\)$/);
  assert.strictEqual(splitInterp('{ a || b }')[0].expr, 'a || b');
  assert.strictEqual(splitInterp("{ x ? 'a|b' : /c|d/.test(y) }")[0].expr, "x ? 'a|b' : /c|d/.test(y)");
  assert.match(splitInterp("{ price | currency:'EUR' | upper }")[0].expr, /__pipe\("upper".*__pipe\("currency".*\)\(\(price\), 'EUR'\)\)$/);
  assert.match(splitInterp("{ n | number(2) }")[0].expr, /\(\(n\), 2\)$/);
  assert.match(exactBrace('{ n | upper }'), /__pipe/, 'attributes too');
});

test('typeCheck understands TypeScript types and lets unknown ones through', () => {
  const sizes = typeCheck("'sm' | 'lg'");
  assert.ok(sizes('sm') && sizes('lg') && !sizes('xl') && !sizes(3));
  assert.ok(typeCheck('string[]')([]) && !typeCheck('string[]')('x'));
  assert.ok(typeCheck('number | null')(null) && typeCheck('number | null')(2) && !typeCheck('number | null')('2'));
  assert.ok(typeCheck('(x: number) => void')(() => {}));
  assert.strictEqual(typeCheck('User'), null);
  assert.strictEqual(typeCheck('string | User'), null);
  assert.strictEqual(typeCheck('any'), null);
});

test('caseCond: one value, or one of several', () => {
  assert.strictEqual(caseCond('status', "'ok'"), "(status) === ('ok')");
  assert.strictEqual(caseCond('status', "'a', 'b'"), "['a', 'b'].includes(status)");
});

/* ---- rendering ---- */
function boot() {
  const dom = new JSDOM('<!doctype html><html><body><div id="app"></div></body></html>', { runScripts: 'outside-only', pretendToBeVisual: true, url: 'http://localhost/' });
  const w = dom.window;
  const warns = [];
  w.console.warn = (...a) => warns.push(a.join(' '));
  w.eval(require('node:fs').readFileSync(path.join(ROOT, 'kreftjs.js'), 'utf8'));
  return { w, K: w.Kreftjs, warns };
}

test('pipes render in text and attributes', needDom, () => {
  const { K } = boot();
  const html = K.render(`<p title={name | upper}>{ name | upper } {price | currency:'USD'} {'  hi ' | trim | capitalize} {list | join:' + '} {missing | fallback:'n/a'}</p>`,
    { name: 'kreft', price: 1234.5, list: ['a', 'b'], missing: null });
  assert.match(html, /title="KREFT"/);
  assert.match(html, /KREFT \$1,234\.50 Hi a \+ b n\/a/);
});

test('ago and date read a Kreft database date as UTC', needDom, () => {
  const { K } = boot();
  const stamp = new Date(Date.now() - 2 * 3600 * 1000).toISOString().slice(0, 19).replace('T', ' '); // 2 h ago, written the way the database does
  assert.match(K.render('<i>{ at | ago }</i>', { at: stamp }), /2 hours ago/);
});

test('your own function is a pipe, and Kreftjs.pipe adds one', needDom, () => {
  const { K } = boot();
  K.pipe('shout', (v) => String(v).toUpperCase() + '!');
  assert.match(K.render('<i>{ w | shout }</i>', { w: 'hey' }), /HEY!/);
  assert.match(K.render('<i>{ w | twice:2 }</i>', { w: 'ab', twice: (v, n) => v.repeat(n) }), /abab/);
});

test('k-match shows the first matching case, several values, and the default', needDom, () => {
  const { K } = boot();
  const tpl = `<div k-match="s"><b k-case="'ok'">Fine</b><i k-case="'wait', 'queued'">Waiting</i><u k-default>Unknown</u></div>`;
  assert.match(K.render(tpl, { s: 'ok' }), /<b>Fine<\/b>/);
  assert.match(K.render(tpl, { s: 'queued' }), /<i>Waiting<\/i>/);
  const other = K.render(tpl, { s: 'zzz' });
  assert.match(other, /<u>Unknown<\/u>/);
  assert.ok(!/Fine|Waiting/.test(other));
});

test('typed props warn on a wrong value and when a required one is missing', needDom, async () => {
  const { w, K, warns } = boot();
  const files = {
    'Badge.kreft': `prop tone: 'info' | 'warn' = 'info'\nprop label: string\nprop count: number = 0\n<view><b>{label}:{tone}:{count}</b></view>`,
    'App.kreft': `<view><badge label="A" tone="warn"></badge><badge label="B" tone="loud"></badge><badge tone="info"></badge></view>`,
  };
  files['App.kreft'] = `import Badge from './Badge.kreft'\n` + files['App.kreft'];
  w.fetch = async (url) => { const f = files[String(url).split('/').pop()]; return { ok: !!f, status: f ? 200 : 404, text: async () => f }; };
  const root = w.document.getElementById('app');
  await K.app('App.kreft').mount(root);
  await new Promise((r) => setTimeout(r, 50));
  assert.match(root.innerHTML, /A:warn:0/);
  assert.ok(warns.some((m) => /prop "tone" should be 'info' \| 'warn'/.test(m)), warns.join('\n'));
  assert.ok(warns.some((m) => /Missing required prop: "label"/.test(m)), warns.join('\n'));
});

// `shared settings = { … }` reads like English and is the same as `state settings = { … }` + `share settings = settings`
const SHARED_FILES = (parent) => ({
  'App.kreft': `import Child from './Child.kreft'\n${parent}\n<view><p class="top">{settings.theme}/{settings.lang}</p><child></child><button class="local" @click="settings.lang = 'so'">so</button></view>`,
  // the child changes what it received, so it borrows it with `mut` (a plain `receive` would warn)
  'Child.kreft': `receive mut settings\n<view><i>{settings.theme}</i><button class="dark" @click="settings.theme = 'light'">light</button></view>`,
});
async function mountShared(parent) {
  const { w, K, warns } = boot();
  const files = SHARED_FILES(parent);
  w.fetch = async (url) => { const f = files[String(url).split('/').pop()]; return { ok: !!f, status: f ? 200 : 404, text: async () => f }; };
  const root = w.document.getElementById('app');
  await K.app('App.kreft').mount(root);
  await new Promise((r) => setTimeout(r, 50));
  const click = async (sel) => { root.querySelector(sel).click(); await new Promise((r) => setTimeout(r, 20)); };
  return { root, click, warns };
}

for (const [label, parent] of [
  ['shared settings = { … }', "shared settings = { theme: 'dark', lang: 'en' }"],
  ['state + share (the long form)', "state settings = { theme: 'dark', lang: 'en' }\nshare settings = settings"],
]) {
  test(`${label}: the component uses it as state, a child receives it, and a change on either side shows on both`, needDom, async () => {
    const { root, click, warns } = await mountShared(parent);
    assert.match(root.querySelector('.top').textContent, /^dark\/en$/);
    assert.strictEqual(root.querySelector('i').textContent, 'dark', 'the child received it');
    await click('.dark');                                   // the child changes it
    assert.strictEqual(root.querySelector('.top').textContent, 'light/en', 'the parent sees the child\'s change');
    assert.strictEqual(root.querySelector('i').textContent, 'light');
    await click('.local');                                  // the parent changes it
    assert.strictEqual(root.querySelector('.top').textContent, 'light/so');
    assert.deepStrictEqual(warns, []);
  });
}

test('shared: a variable named shared is still code, and "shared x" without a value says how to write it', needDom, async () => {
  const { K } = boot();
  const def = await K.compile(`state shared = 1\naction more() { shared = shared + 1 }\n<view><p>{shared}</p></view>`, 'Plain.kreft');
  assert.ok(def.init, 'a state named shared compiles');
  await assert.rejects(() => K.compile(`shared settings\n<view></view>`, 'Bad.kreft'));
  await assert.rejects(() => K.compile(`shared settings =\n<view></view>`, 'Bad.kreft'), /"shared settings" needs a value, like: shared settings = \{ theme: 'dark' \}/);
});

test('shared: replacing the whole value (settings = { … }) in the component or in a receiver shows on both sides', needDom, async () => {
  const { w, K, warns } = boot();
  const files = {
    'App.kreft': `import Child from './Child.kreft'\nshared settings = { theme: 'dark' }\n<view><p class="top">{settings.theme}</p><child></child><button class="swap" @click="settings = { theme: 'blue' }">swap</button></view>`,
    'Child.kreft': `receive mut settings\n<view><i>{settings.theme}</i><button class="mine" @click="settings = { theme: 'green' }">mine</button></view>`,
  };
  w.fetch = async (url) => { const f = files[String(url).split('/').pop()]; return { ok: !!f, status: f ? 200 : 404, text: async () => f }; };
  const root = w.document.getElementById('app');
  await K.app('App.kreft').mount(root);
  await new Promise((r) => setTimeout(r, 50));
  const click = async (sel) => { root.querySelector(sel).click(); await new Promise((r) => setTimeout(r, 20)); };
  await click('.swap');
  assert.strictEqual(root.querySelector('.top').textContent, 'blue');
  assert.strictEqual(root.querySelector('i').textContent, 'blue', 'the receiver follows a new value');
  await click('.mine');
  assert.strictEqual(root.querySelector('i').textContent, 'green');
  assert.strictEqual(root.querySelector('.top').textContent, 'green', 'a receiver that replaces it changes it in the component');
  assert.deepStrictEqual(warns, []);
});

/* ---- {if} blocks, every / after timers, watch … after: words that read like English ---- */
async function mountFiles(files, setup) {
  const { w, K, warns } = boot();
  if (setup) setup(w);
  w.fetch = async (url) => { const f = files[String(url).split('/').pop()]; return { ok: !!f, status: f ? 200 : 404, text: async () => f }; };
  const root = w.document.getElementById('app');
  const app = K.app('App.kreft');
  await app.mount(root);
  await new Promise((r) => setTimeout(r, 30));
  return { w, K, warns, root, app };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('{if} / {elif} / {else} / {/if} show one branch and follow the state, also inside {for}', needDom, async () => {
  const { root, warns } = await mountFiles({ 'App.kreft': `state role = 'guest'
state items = [{ n: 1, on: true }, { n: 2, on: false }]
<view>
  {if role === 'admin'}<b>admin</b>{elif role === 'user'}<i>user</i>{else}<u>guest</u>{/if}
  <ul>{for it in items key it.n}<li>{if it.on}on {it.n}{else}off {it.n}{/if}</li>{/for}</ul>
  <button class="u" @click="role = 'user'">u</button><button class="a" @click="role = 'admin'">a</button>
</view>` });
  const tags = () => ['b', 'i', 'u'].filter((t) => root.querySelector(t)).join(',');
  assert.equal(tags(), 'u');
  root.querySelector('.u').click(); await sleep(10);
  assert.equal(tags(), 'i');
  root.querySelector('.a').click(); await sleep(10);
  assert.equal(tags(), 'b');
  assert.deepStrictEqual([...root.querySelectorAll('li')].map((l) => l.textContent.trim()), ['on 1', 'off 2']);
  assert.deepStrictEqual(warns, []);
});

test('a { } whose ( or [ is not closed is an expression that says so; a lone { in a sentence stays text', () => {
  const [broken] = splitInterp('{item.toUpperCase(}');
  assert.deepStrictEqual({ ...broken }, { expr: 'item.toUpperCase(', source: '{item.toUpperCase(}', unclosed: '(' });
  assert.strictEqual(splitInterp('{a[0}')[0].unclosed, '[');
  assert.strictEqual(splitInterp('{f(a, {b: 1}}')[0].unclosed, '(', 'an object inside does not hide the open call');
  const prose = splitInterp('Press { then type {name}');
  assert.deepStrictEqual(prose.map((p) => p.text ?? p.expr), ['Press { then type ', 'name']);
  assert.deepStrictEqual(splitInterp('a { b').map((p) => p.text), ['a { b']);
  assert.strictEqual(splitInterp('{ "(" + x }')[0].unclosed, undefined, 'a bracket in a string is not code');
});

test('a broken { } shows as written with a warning naming only it; the { } next to it still update', needDom, async () => {
  const { w, K, warns } = boot();
  const def = await K.compile(`state count = 1
<view><p id="a">{ "{ ok }" } {count} and {count +}</p><p id="b">{item.toUpperCase(} {count * 10}</p><button @click="count++">+</button></view>`, 'Broken.kreft');
  await K.app(def).mount(w.document.getElementById('app'));
  const text = (id) => w.document.getElementById(id).textContent;
  assert.strictEqual(text('a'), '{ ok } 1 and {count +}');
  assert.strictEqual(text('b'), '{item.toUpperCase(} 10');
  assert.ok(warns.some((m) => m.includes('"{count +}" is not a complete expression')), warns.join('\n'));
  assert.ok(warns.some((m) => m.includes('"{item.toUpperCase(}" is not a complete expression') && m.includes('Missing closing bracket for "("')), warns.join('\n'));
  assert.ok(!warns.some((m) => m.includes('{ ok }') || m.includes('{count * 10}')), 'the valid ones are not blamed');
  const before = warns.length;
  w.document.querySelector('button').click();
  await new Promise((r) => setTimeout(r, 20));
  assert.strictEqual(text('a'), '{ ok } 2 and {count +}');
  assert.strictEqual(text('b'), '{item.toUpperCase(} 20');
  assert.strictEqual(warns.length, before, 'a broken { } is reported once, not on every change');
});

test('{if} mistakes say what is wrong and where', needDom, async () => {
  const { prepareTemplate } = Kreftjs.__internal; // the step kreft build, kreft check and the browser run on a template
  const bad = async (tpl, re) => assert.throws(() => prepareTemplate(tpl), re);
  await bad('{if x}<p>a</p>', /A \{if\} block is missing its \{\/if\}/);
  await bad('<p>a</p>{/if}', /\{\/if\} without an \{if\}/);
  await bad('{else}', /\{else\} must be inside an \{if\}/);
  await bad('{for i in list}{else}{/for}', /\{empty\} shows when the list is empty/);
  await bad('{if a}1{else}2{elif b}3{/if}', /\{elif\} after \{else\}/);
  await bad('{if a}{for i in l}{/if}{/for}', /add \{\/for\} first/);
  await bad('{if}x{/if}', /Write a condition like \{if user\}/);
});

test('every / after run while the component is on the screen, and stop when it goes', needDom, async () => {
  const { w, root, app, warns } = await mountFiles({ 'App.kreft': `state ticks = 0
state note = 'shown'
every 20ms { ticks++; window.__ticks = ticks }
after 40ms { note = 'hidden' }
<view><p class="t">{ticks}</p><p class="n">{note}</p></view>` });
  await sleep(110);
  assert.ok(Number(root.querySelector('.t').textContent) >= 3, 'every ran several times: ' + root.querySelector('.t').textContent);
  assert.equal(root.querySelector('.n').textContent, 'hidden', 'after ran once');
  app.unmount();
  const at = w.__ticks;
  await sleep(80);
  assert.equal(w.__ticks, at, 'every stopped with the component');
  assert.deepStrictEqual(warns, []);
});

test('every / after take seconds, minutes, a name or an expression; they never start while a page is drawn on the server', needDom, async () => {
  const { K } = boot();
  for (const head of ['every 30 seconds', 'every 1 minute', 'every 2h', 'after 500ms', 'after delay seconds', 'after (n * 2) s', 'every 1.5 s']) {
    await K.compile(`state delay = 1\nstate n = 1\n${head} { n++ }\n<view></view>`, 'T.kreft');
  }
  await assert.rejects(() => K.compile('every 5 parsecs { }\n<view></view>', 'T.kreft'));
  // plain code named every / after stays code
  await K.compile('const after = 3\nconst list = [1]\nconst ok = list.every((x) => x > after)\n<view><p>{ok}</p></view>', 'T.kreft');
  const { w } = await mountFiles({ 'App.kreft': 'state n = 0\nevery 10ms { window.__ran = true }\nafter 10ms { window.__ran = true }\n<view><p>{n}</p></view>' }, (win) => { win.__KREFT_SSR__ = true; });
  await sleep(60);
  assert.equal(w.__ran, undefined, 'no timer while drawing on the server');
});

test('watch … after: runs once the value has stopped changing, with the value from before the changes as old', needDom, async () => {
  const { w, root, warns } = await mountFiles({ 'App.kreft': `state q = ''
state calls = []
watch q after 80ms { calls.push(old + '>' + value) }
<view><input class="q" k-model="q"><p class="c">{calls.join(',')}</p></view>` });
  const input = root.querySelector('.q');
  for (const v of ['a', 'ab', 'abc']) { input.value = v; input.dispatchEvent(new w.Event('input')); await sleep(10); }
  await sleep(20);
  assert.equal(root.querySelector('.c').textContent, '', 'not yet: still inside the 80 ms');
  await sleep(100);
  assert.equal(root.querySelector('.c').textContent, '>abc', 'once, after the typing stopped');
  input.value = 'x'; input.dispatchEvent(new w.Event('input'));
  await sleep(140);
  assert.equal(root.querySelector('.c').textContent, '>abc,abc>x');
  assert.deepStrictEqual(warns, []);
});

test('watch … after …, at most …: a value that keeps changing still runs by the limit, then waits again', needDom, async () => {
  const { w, root, warns } = await mountFiles({ 'App.kreft': `state q = ''
state calls = []
watch q after 60ms, at most 150ms { calls.push(old + '>' + value) }
<view><input class="q" k-model="q"><p class="c">{calls.join(',')}</p></view>` });
  const input = root.querySelector('.q');
  const started = Date.now();
  // typing that never stops for 60 ms: a change every 25 ms for about 260 ms
  for (let i = 1; i <= 10; i++) { input.value = 'x'.repeat(i); input.dispatchEvent(new w.Event('input')); await sleep(25); }
  const during = root.querySelector('.c').textContent;
  assert.ok(Date.now() - started >= 240);
  assert.match(during, /^>x{4,7}$/, 'one run by the 150 ms limit while the typing went on: ' + during);
  await sleep(120);
  const after = root.querySelector('.c').textContent.split(',');
  assert.equal(after.length, 2, 'and one more once it stopped: ' + after.join(','));
  assert.equal(after[1], during.slice(1) + '>' + 'x'.repeat(10), 'old is where the first run left off');
  assert.deepStrictEqual(warns, []);
});

test('watch … after: a run still waiting when the component goes away runs then (a draft is not lost), never on the server', needDom, async () => {
  const src = `state draft = ''
watch draft after 5 seconds { window.__saved = (window.__saved || []).concat(value) }
<view><input class="d" k-model="draft"></view>`;
  let r = await mountFiles({ 'App.kreft': src });
  let input = r.root.querySelector('.d');
  input.value = 'last words'; input.dispatchEvent(new r.w.Event('input'));
  await sleep(20);
  assert.equal(r.w.__saved, undefined, 'still waiting');
  r.app.unmount();
  assert.equal(JSON.stringify(r.w.__saved), '["last words"]', 'run when the component went away');
  await sleep(30);
  assert.equal(JSON.stringify(r.w.__saved), '["last words"]', 'and only once');

  r = await mountFiles({ 'App.kreft': src }, (win) => { win.__KREFT_SSR__ = true; });
  input = r.root.querySelector('.d');
  input.value = 'x'; input.dispatchEvent(new r.w.Event('input'));
  await sleep(10);
  r.app.unmount();
  assert.equal(r.w.__saved, undefined, 'nothing runs while a page is drawn on the server');
});

test('watch … after …, at most …: unclear limits say how to write them', async () => {
  await Kreftjs.compile('state q = 1\nstate cap = 5\nwatch q after 300ms, at most 2 seconds { }\nwatch q after 1 second, at most cap seconds { }\n<view></view>', 'T.kreft');
  await assert.rejects(() => Kreftjs.compile('state q = 1\nwatch q after 300ms, at most soon { }\n<view></view>', 'T.kreft'),
    /Write it like: watch q after 1 second, at most 5 seconds/);
  await assert.rejects(() => Kreftjs.compile('state q = 1\nwatch q after 300 days { }\n<view></view>', 'T.kreft'),
    /Write it like: watch q after 300ms/);
});

test('{if} is only a block on one line with a condition: JavaScript in handlers and code samples stays as it is', () => {
  const { prepareTemplate } = Kreftjs.__internal;
  for (const js of [
    '<button @click="() => { if (open) close() }">x</button>',
    '<p @click={() => { if (open) close(); }}>x</p>',
    '<pre>action pick(id) {\n  if (id === current) return\n}</pre>',
    '<pre>function f() { if (a) { b() } else { c() } }</pre>',
  ]) assert.ok(!/<template k-(if|else|elif)/.test(prepareTemplate(js)), js);
  assert.match(prepareTemplate('{if (a || b)}<p>1</p>{/if}'), /<template k-if="\(a \|\| b\)"><p>1<\/p><\/template>/);
  assert.match(prepareTemplate('{ if user }<p>1</p>{ else }<p>2</p>{ /if }'), /<template k-if="user"><p>1<\/p><\/template><template k-else><p>2<\/p><\/template>/);
});

test('durations read like English, and unclear ones say how to write them', async () => {
  for (const ok of ['every second', 'every minute', 'after hour', 'every 300ms', 'after 1.5 seconds', 'every delay ms', 'after (n * 2) seconds', 'every 5m']) {
    await Kreftjs.compile(`state n = 1\nstate delay = 5\n${ok} { n++ }\n<view></view>`, 'T.kreft');
  }
  for (const bad of ['every minutes', 'after delayms', 'every s', 'every 5 parsecs']) {
    await assert.rejects(() => Kreftjs.compile(`state delayms = 1\n${bad} { }\n<view></view>`, 'T.kreft'), /Write it like: (every|after) /, bad);
  }
});

test('a time that is not a number does not run, 0ms is held to 10ms, a too-long wait is capped, a slow every never overlaps', needDom, async () => {
  let r = await mountFiles({ 'App.kreft': 'state n = 0\nstate none = undefined\nevery none seconds { n++ }\n<view><p>{n}</p></view>' });
  await sleep(40);
  assert.equal(r.root.querySelector('p').textContent, '0');
  assert.ok(r.warns.some((x) => /"every" needs a time/.test(x)), r.warns.join('\n'));
  r = await mountFiles({ 'App.kreft': 'state n = 0\nafter 1000 hours { n++ }\n<view><p>{n}</p></view>' });
  await sleep(30);
  assert.equal(r.root.querySelector('p').textContent, '0', 'not fired at once by an overflowing timer');
  assert.ok(r.warns.some((x) => /longer than a browser timer can wait/.test(x)));
  r.app.unmount();
  r = await mountFiles({ 'App.kreft': 'state n = 0\nevery 0ms { n++ }\n<view><p>{n}</p></view>' });
  await sleep(55);
  assert.ok(Number(r.root.querySelector('p').textContent) <= 8, 'held to 10ms, not nonstop: ' + r.root.querySelector('p').textContent);
  assert.ok(r.warns.some((x) => /would run without a pause/.test(x)));
  r.app.unmount();
  r = await mountFiles({ 'App.kreft': 'state starts = 0\nevery 20ms { starts++; await new Promise((ok) => setTimeout(ok, 70)) }\n<view><p>{starts}</p></view>' });
  await sleep(150);
  assert.ok(Number(r.root.querySelector('p').textContent) <= 3, 'a slow run is not started again on top of itself: ' + r.root.querySelector('p').textContent);
  r.app.unmount();
});

test('a block inside a tag says what to write instead of breaking the HTML', () => {
  const { prepareTemplate } = Kreftjs.__internal;
  assert.throws(() => prepareTemplate('<p class="{if on}x{/if}">t</p>'), /\{if\} can't go inside a tag's attributes \(line 1\)\. Use an expression there/);
  assert.throws(() => prepareTemplate('<div title={if a}>x</div>'), /\{if\} can't go inside a tag's attributes/);
  assert.throws(() => prepareTemplate('<ul class="{for i in l}"></ul>'), /\{for\} can't go inside a tag's attributes.*Repeat the whole element/);
  assert.throws(() => prepareTemplate('<p @click={() => go()} class="{if x}a{/if}">t</p>'), /can't go inside a tag's attributes/);
  // what looks like a tag but is not one leaves blocks after it working
  assert.match(prepareTemplate('<p>{count<max ? 1 : 2}</p>{if a}<b>y</b>{/if}'), /<template k-if="a">/);
  assert.match(prepareTemplate('<p k-if="a > b">x</p>{if c}<i>z</i>{/if}'), /<template k-if="c">/);
  assert.match(prepareTemplate('<p @click={() => go()}>a</p>{if q}<b>1</b>{/if}'), /<template k-if="q">/);
});

test('shared works for a plain value too: the component and a receiver change it, both see it', needDom, async () => {
  const { root, warns } = await mountFiles({
    'App.kreft': `import C from './C.kreft'\nshared count = 1\n<view><p class="p">{count}</p><c></c><button class="pp" @click="count++">+</button></view>`,
    'C.kreft': `receive mut count\n<view><i>{count}</i><button class="cc" @click="count = count + 10">+10</button></view>`,
  });
  root.querySelector('.pp').click(); await sleep(10);
  assert.equal(root.querySelector('.p').textContent + '/' + root.querySelector('i').textContent, '2/2');
  root.querySelector('.cc').click(); await sleep(10);
  assert.equal(root.querySelector('.p').textContent + '/' + root.querySelector('i').textContent, '12/12');
  assert.deepStrictEqual(warns, []);
});

test('shared in a component with a <slot> reaches what is put in the slot: a component, and a page inside its router layout', needDom, async () => {
  for (const kind of ['slot', 'layout']) {
    const files = {
      'Box.kreft': "shared settings = { name: 'friend' }\n<view><section><slot></slot></section></view>",
      'app.kreft': "shared settings = { name: 'friend' }\n<view><header>{settings.name}</header><main><slot></slot></main></view>",
      'Inner.kreft': "receive mut settings\n<view><p class=\"got\">{settings.name}</p><button @click=\"settings.name = 'Ada'\">x</button></view>",
      'App.kreft': kind === 'slot' ? "import Box from './Box.kreft'\nimport Inner from './Inner.kreft'\n<view><box><inner></inner></box></view>" : '<view><kreft-view></kreft-view></view>',
    };
    const { w, K, warns } = boot();
    w.fetch = async (url) => { const f = files[String(url).split('/').pop()]; return { ok: !!f, status: f ? 200 : 404, text: async () => f }; };
    const root = w.document.getElementById('app');
    const app = K.app('App.kreft');
    if (kind === 'layout') app.use(K.router({ routes: [{ path: '/', component: 'Inner.kreft' }], layout: 'app' }));
    await app.mount(root);
    await sleep(80);
    assert.strictEqual(root.querySelector('.got').textContent, 'friend', kind + ': the slotted component received it');
    root.querySelector('button').click();
    await sleep(20);
    assert.strictEqual(root.querySelector('.got').textContent, 'Ada');
    if (kind === 'layout') assert.strictEqual(root.querySelector('header').textContent, 'Ada', 'the layout sees the page change it');
    assert.deepStrictEqual(warns, [], kind);
  }
});

test('saved recovers safely from corrupt or wrong-typed localStorage and persists toggle()', needDom, async () => {
  const { w, K, warns } = boot();
  w.localStorage.setItem('kreft:shaafi_favorites', '"not-an-array"');
  const files = {
    'App.kreft': `
saved favorites = [] as 'shaafi_favorites'
state lastAdded = null
action toggleFav(id) {
  lastAdded = toggle(favorites, id)
}
<view>
  <p class="favs">{favorites.join(',')}</p>
  <span class="added">{String(lastAdded)}</span>
  <button class="a" @click="toggleFav('latte')">latte</button>
  <button class="b" @click="toggleFav('mocha')">mocha</button>
</view>`,
  };
  w.fetch = async (url) => { const f = files[String(url).split('/').pop()]; return { ok: !!f, status: f ? 200 : 404, text: async () => f }; };
  const root = w.document.getElementById('app');
  await K.app('App.kreft').mount(root);
  await sleep(40);
  assert.strictEqual(root.querySelector('.favs').textContent, '', 'falls back to [] when stored value is not an array');

  root.querySelector('.a').click(); await sleep(20);
  assert.strictEqual(root.querySelector('.favs').textContent, 'latte');
  assert.strictEqual(root.querySelector('.added').textContent, 'true');
  assert.deepStrictEqual(JSON.parse(w.localStorage.getItem('kreft:shaafi_favorites')), ['latte']);

  root.querySelector('.b').click(); await sleep(20);
  assert.strictEqual(root.querySelector('.favs').textContent, 'latte,mocha');

  root.querySelector('.a').click(); await sleep(20);
  assert.strictEqual(root.querySelector('.favs').textContent, 'mocha');
  assert.strictEqual(root.querySelector('.added').textContent, 'false');
  assert.deepStrictEqual(JSON.parse(w.localStorage.getItem('kreft:shaafi_favorites')), ['mocha']);
  assert.deepStrictEqual(warns, []);
});

test('session persists state in sessionStorage and supports custom keys', needDom, async () => {
  const { w, K, warns } = boot();
  w.sessionStorage.setItem('kreft:checkout.step', '2');
  const files = {
    'App.kreft': `
session step = 1 as 'checkout.step'
session note = ''
<view>
  <p class="step">{step}</p>
  <p class="note">{note}</p>
  <button class="next" @click="step++">next</button>
  <button class="set" @click="note = 'extra hot'">note</button>
</view>`,
  };
  w.fetch = async (url) => { const f = files[String(url).split('/').pop()]; return { ok: !!f, status: f ? 200 : 404, text: async () => f }; };
  const root = w.document.getElementById('app');
  await K.app('App.kreft').mount(root);
  await sleep(40);
  assert.strictEqual(root.querySelector('.step').textContent, '2');
  root.querySelector('.next').click(); await sleep(20);
  assert.strictEqual(root.querySelector('.step').textContent, '3');
  assert.strictEqual(w.sessionStorage.getItem('kreft:checkout.step'), '3');
  root.querySelector('.set').click(); await sleep(20);
  assert.strictEqual(w.sessionStorage.getItem('kreft:App.note'), '"extra hot"');
  assert.deepStrictEqual(warns, []);
});

test('query syncs reactive state with URL search params and popstate', needDom, async () => {
  const dom = new JSDOM('<!doctype html><html><body><div id="app"></div></body></html>', {
    runScripts: 'outside-only',
    pretendToBeVisual: true,
    url: 'http://localhost/menu?q=espresso&cat=Iced&page=3',
  });
  const w = dom.window;
  const warns = [];
  w.console.warn = (...a) => warns.push(a.join(' '));
  w.eval(require('node:fs').readFileSync(path.join(ROOT, 'kreftjs.js'), 'utf8'));
  const K = w.Kreftjs;

  const files = {
    'App.kreft': `
query search = '' as 'q'
query category = 'All' as 'cat'
query page = 1
<view>
  <p class="state">{search}|{category}|{page}</p>
  <button class="reset" @click="search = ''; category = 'All'; page = 1">reset</button>
  <button class="hot" @click="category = 'Hot'; page = 2">hot</button>
</view>`,
  };
  w.fetch = async (url) => { const f = files[String(url).split('/').pop()]; return { ok: !!f, status: f ? 200 : 404, text: async () => f }; };
  const root = w.document.getElementById('app');
  await K.app('App.kreft').mount(root);
  await sleep(40);
  assert.strictEqual(root.querySelector('.state').textContent, 'espresso|Iced|3');

  root.querySelector('.hot').click(); await sleep(20);
  assert.strictEqual(w.location.search, '?q=espresso&cat=Hot&page=2');

  root.querySelector('.reset').click(); await sleep(20);
  assert.strictEqual(w.location.search, '', 'default values are omitted from the URL');

  // Simulate browser back navigation updating the URL
  w.history.replaceState(null, '', '/menu?q=latte&cat=Cold&page=4');
  w.dispatchEvent(new w.PopStateEvent('popstate'));
  await sleep(20);
  assert.strictEqual(root.querySelector('.state').textContent, 'latte|Cold|4');
  assert.deepStrictEqual(warns, []);
});

test('toggle, copy, online, and media work in .kreft components', needDom, async () => {
  const { w, K, warns } = boot();
  let copiedText = '';
  Object.defineProperty(w.navigator, 'clipboard', {
    configurable: true,
    value: { writeText: async (text) => { copiedText = text; } },
  });
  let mqListener = null;
  let mqMatches = false;
  w.matchMedia = () => ({
    get matches() { return mqMatches; },
    addEventListener: (_ev, fn) => { mqListener = fn; },
    removeEventListener: () => { mqListener = null; },
  });

  const files = {
    'App.kreft': `
state compact = media('(max-width: 768px)')
state items = [{ id: 1 }, { id: 2 }]
state copyOk = false
action doCopy() {
  copyOk = await copy('hello kreft')
}
action toggleSecond() {
  toggle(items, { id: 2 }, 'id')
}
<view>
  <p class="status">{online ? 'up' : 'down'}|{compact ? 'mobile' : 'desktop'}|{items.length}|{copyOk}</p>
  <button class="cp" @click={doCopy}>copy</button>
  <button class="tg" @click={toggleSecond}>toggle</button>
</view>`,
  };
  w.fetch = async (url) => { const f = files[String(url).split('/').pop()]; return { ok: !!f, status: f ? 200 : 404, text: async () => f }; };
  const root = w.document.getElementById('app');
  const app = K.app('App.kreft');
  await app.mount(root);
  await sleep(40);
  assert.strictEqual(root.querySelector('.status').textContent, 'up|desktop|2|false');

  w.dispatchEvent(new w.Event('offline'));
  mqMatches = true;
  mqListener({ matches: true });
  await sleep(20);
  assert.strictEqual(root.querySelector('.status').textContent, 'down|mobile|2|false');

  root.querySelector('.tg').click(); await sleep(20);
  assert.strictEqual(root.querySelector('.status').textContent, 'down|mobile|1|false');

  root.querySelector('.cp').click(); await sleep(20);
  assert.strictEqual(copiedText, 'hello kreft');
  assert.strictEqual(root.querySelector('.status').textContent, 'down|mobile|1|true');

  app.unmount();
  assert.strictEqual(mqListener, null, 'media() cleans up its listener on unmount');
  assert.deepStrictEqual(warns, []);
});
