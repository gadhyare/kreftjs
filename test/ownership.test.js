'use strict';
// Ownership, as in Rust: timers and connections a component's script starts belong to the component and stop when
// it is removed. In `kreft dev`, the leak finder reports what a removed component left running.
// These tests need jsdom (npm i -D jsdom) and are skipped without it.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let JSDOM = null;
try { ({ JSDOM } = require('jsdom')); } catch (_) { /* not installed */ }
const needDom = JSDOM ? {} : { skip: 'jsdom is not installed' };
const ROOT = path.join(__dirname, '..');
const RUNTIME = fs.readFileSync(path.join(ROOT, 'kreftjs.js'), 'utf8');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
// Arrays made inside jsdom belong to its own window, so they are compared as plain data.
const plain = (value) => JSON.parse(JSON.stringify(value));
const openWindows = [];
test.after(() => openWindows.forEach((w) => w.close()));

async function mountApp(appSource, { dev = false, before, afterRuntime, server } = {}) {
  const dom = new JSDOM('<!doctype html><html><body><div id="app"></div></body></html>', {
    runScripts: 'outside-only', pretendToBeVisual: true, url: 'http://localhost/',
  });
  const w = dom.window;
  openWindows.push(w);
  const warns = [];
  w.console.warn = (...args) => warns.push(args.join(' '));
  if (dev) w.__KREFT_DEV__ = true;
  if (before) before(w);
  w.eval(RUNTIME);
  const K = w.Kreftjs;
  if (afterRuntime) afterRuntime(w);
  w.fetch = async (url, init) => {
    if (server && String(url).includes('/api/')) return server(String(url), init || {}, w);
    const files = typeof appSource === 'string' ? { 'App.kreft': appSource } : appSource;
    const file = files[String(url).split('/').pop()];
    return { ok: file != null, status: file != null ? 200 : 404, text: async () => file };
  };
  const app = K.app('App.kreft');
  await app.mount(w.document.getElementById('app'));
  await sleep(20);
  return { w, K, app, warns };
}

test('setInterval and setTimeout in a script stop when the component is removed', needDom, async () => {
  const { w, app, warns } = await mountApp(`state ticks = 0
setInterval(() => { ticks++; window.__ticks = ticks }, 10)
window.__wait = () => setTimeout(() => { window.__late = true }, 30)
<view><p>{ticks}</p></view>`);
  await sleep(40);
  assert.ok(w.__ticks >= 2, 'the interval ran while the component was shown');
  w.__wait();
  app.unmount();
  const ticksAtRemoval = w.__ticks;
  await sleep(80);
  assert.equal(w.__ticks, ticksAtRemoval, 'the interval stopped with the component');
  assert.equal(w.__late, undefined, 'the waiting timeout was cancelled');
  assert.deepEqual(warns, []);
});

test('clearInterval, clearTimeout and window.setInterval still work as the browser\'s own', needDom, async () => {
  const { w, app } = await mountApp(`const id = setInterval(() => { window.__cleared = (window.__cleared || 0) + 1 }, 10)
clearInterval(id)
const waiting = setTimeout(() => { window.__timeout = true }, 10)
clearTimeout(waiting)
window.__global = window.setInterval(() => { window.__globalTicks = (window.__globalTicks || 0) + 1 }, 10)
<view><p>x</p></view>`);
  await sleep(40);
  assert.equal(w.__cleared, undefined);
  assert.equal(w.__timeout, undefined);
  app.unmount();
  const globalTicks = w.__globalTicks;
  await sleep(40);
  assert.ok(w.__globalTicks > globalTicks, 'window.setInterval is not owned: it outlives the component');
  w.clearInterval(w.__global);
});

test('a timer started after the component is gone does not start, and says why', needDom, async () => {
  const { w, app, warns } = await mountApp(`window.__later = () => setTimeout(() => { window.__ran = true }, 0)
<view><p>x</p></view>`);
  app.unmount();
  assert.equal(w.__later(), 0);
  await sleep(20);
  assert.equal(w.__ran, undefined);
  assert.ok(warns.some((m) => m.includes('App: setTimeout was called after the component was removed')), warns.join('\n'));
});

test('a WebSocket made in a script is closed with the component, and is still a WebSocket', needDom, async () => {
  const before = (w) => {
    w.WebSocket = class FakeSocket {
      constructor(url) { this.url = url; this.closed = false; w.__sockets = (w.__sockets || []).concat(this); }
      addEventListener() {}
      close() { this.closed = true; }
    };
    w.WebSocket.OPEN = 1;
  };
  const { w, app } = await mountApp(`const socket = new WebSocket('ws://localhost/live')
window.__isSocket = socket instanceof WebSocket
window.__open = WebSocket.OPEN
<view><p>x</p></view>`, { before });
  assert.equal(w.__isSocket, true);
  assert.equal(w.__open, 1);
  assert.equal(w.__sockets[0].closed, false);
  app.unmount();
  assert.equal(w.__sockets[0].closed, true);
});

test('a name the browser does not have is left alone', needDom, async () => {
  const { w } = await mountApp(`window.__type = typeof ResizeObserver
<view><p>x</p></view>`, { before: (w) => { delete w.ResizeObserver; } });
  assert.equal(w.__type, 'undefined');
});

test('kreft dev: a window listener left by a removed component is reported, with the component and the fix', needDom, async () => {
  const { K, app, warns } = await mountApp(`const fit = () => {}
on ready { window.addEventListener('resize', fit) }
<view><p>x</p></view>`, { dev: true });
  app.unmount();
  await sleep(10);
  const report = warns.find((m) => m.includes('App was removed, but it left this running'));
  assert.ok(report, warns.join('\n'));
  assert.match(report, /a "resize" listener on window/);
  assert.match(report, /on destroy/);
  assert.deepEqual(plain(K.leaks()), [{ component: 'App', what: 'a "resize" listener on window' }]);
});

test('kreft dev: a listener removed in on destroy, and an owned interval, are not reported', needDom, async () => {
  const { K, app, warns } = await mountApp(`const fit = () => {}
setInterval(() => {}, 10)
on ready { window.addEventListener('resize', fit) }
on destroy { window.removeEventListener('resize', fit) }
<view><p>x</p></view>`, { dev: true });
  app.unmount();
  await sleep(10);
  assert.deepEqual(plain(K.leaks()), []);
  assert.ok(!warns.some((m) => m.includes('left this running')), warns.join('\n'));
});

test('kreft dev: an interval started by window.setInterval and never stopped is reported', needDom, async () => {
  const { w, K, app } = await mountApp(`on ready { window.__id = window.setInterval(() => {}, 10) }
<view><p>x</p></view>`, { dev: true });
  app.unmount();
  await sleep(10);
  assert.deepEqual(plain(K.leaks()), [{ component: 'App', what: 'an interval (setInterval) that still repeats' }]);
  w.clearInterval(w.__id);
});

test('outside kreft dev the browser\'s own functions are not wrapped', needDom, async () => {
  const { w } = await mountApp('<view><p>x</p></view>');
  assert.equal(Object.prototype.hasOwnProperty.call(w, 'addEventListener'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(w.document, 'addEventListener'), false);
});

test('kreft dev: the app\'s realtime connection, first asked for by a component, is not blamed on it', needDom, async () => {
  const { K, app } = await mountApp(`const orders = channel('orders')
<view><p>x</p></view>`, { dev: true });
  app.unmount();
  await sleep(10);
  assert.deepEqual(plain(K.leaks()), []);
});

/* ---- requests: fetch and api belong to the component too ---- */

// A server that answers after `ms`, unless the request is aborted first; it notes each request and how it ended.
function slowServer(ms = 40) {
  const seen = [];
  const server = (url, init, w) => new Promise((resolve, reject) => {
    const entry = { url, ended: 'waiting' };
    seen.push(entry);
    const answer = setTimeout(() => {
      entry.ended = 'answered';
      resolve({
        ok: true, status: 200, statusText: 'OK',
        headers: { get: () => 'application/json' },
        text: async () => '{"ok":true}', json: async () => ({ ok: true }),
      });
    }, ms);
    if (!init.signal) return;
    init.signal.addEventListener('abort', () => {
      clearTimeout(answer);
      entry.ended = 'aborted';
      reject(new w.DOMException('The operation was aborted.', 'AbortError'));
    });
  });
  return { server, seen };
}

test('a fetch from a script is aborted when the component is removed, without an error in the console', needDom, async () => {
  const { server, seen } = slowServer();
  const errors = [];
  const { app } = await mountApp(`state answer = null
on ready { answer = await (await fetch('/api/slow')).json() }
<view><p>{answer}</p></view>`, { server, before: (w) => { w.console.error = (...a) => errors.push(a.join(' ')); } });
  assert.equal(seen[0].ended, 'waiting');
  app.unmount();
  await sleep(60);
  assert.equal(seen[0].ended, 'aborted');
  assert.deepEqual(errors, []);
});

test('a fetch with its own signal still stops when that signal aborts', needDom, async () => {
  const { server, seen } = slowServer();
  const { w } = await mountApp(`const stopper = new AbortController()
window.__stop = () => stopper.abort()
window.__ask = () => fetch('/api/slow', { signal: stopper.signal }).catch((error) => error.name)
<view><p>x</p></view>`, { server });
  const result = w.__ask();
  w.__stop();
  assert.equal(await result, 'AbortError');
  assert.equal(seen[0].ended, 'aborted');
});

test('api from a click, after an await, is cancelled with the component; a request after removal is not sent', needDom, async () => {
  const { server, seen } = slowServer();
  const { w, app, warns } = await mountApp(`action save() {
  await Promise.resolve()
  await api.post('/api/save', { a: 1 })
}
window.__save = () => save().catch((error) => error.message)
window.__later = () => api.get('/api/later').catch((error) => error.name)
<view><p>x</p></view>`, { server });
  const saving = w.__save();
  await sleep(5);
  app.unmount();
  assert.equal(await saving, 'Request was cancelled');
  assert.equal(seen[0].ended, 'aborted');
  assert.equal(await w.__later(), 'AbortError');
  assert.equal(seen.length, 1, 'the request after removal was never sent');
  assert.ok(warns.some((m) => m.includes('App: api.get was called after the component was removed')), warns.join('\n'));
});

test('a load still on its way when the page is left is cancelled without a "load failed" warning', needDom, async () => {
  const { server, seen } = slowServer();
  const { app, warns } = await mountApp(`load posts = api.get('/api/posts')
<view><p>{posts.loading}</p></view>`, { server });
  app.unmount();
  await sleep(60);
  assert.equal(seen[0].ended, 'aborted');
  assert.ok(!warns.some((m) => m.includes('load failed')), warns.join('\n'));
});

test('a component that makes many requests does not keep a clean-up for each one after it is answered', needDom, async () => {
  const cleanupsAfter = async (count) => {
    const { server } = slowServer(5);
    const { K } = await mountApp(`state count = ${count}
on ready { for (let i = 0; i < count; i++) api.get('/api/tick') }
<view><p>x</p></view>`, { server, dev: true });
    await sleep(40);
    return K.__devtools.instances()[0].scope.cleanups.length;
  };
  assert.equal(await cleanupsAfter(30), await cleanupsAfter(1));
});

/* ---- borrowing: `receive cart` reads, `receive mut cart` may change ---- */

const OWNER = `shared cart = { items: ['tea'] }
window.__ownerAdd = (item) => cart.items.push(item)
import Child from './Child.kreft'
<view><p class="owner">{cart.items.length}</p><Child></Child></view>`;

test('receive mut cart compiles to a borrow that may change; receive mut alone still receives "mut"', () => {
  const { splitKreft } = require(path.join(ROOT, 'kreftjs.js')).__internal;
  const code = (script) => splitKreft(`${script}\n<view><p>x</p></view>`, 'Child.kreft').code;
  assert.match(code('receive mut cart'), /\$h\.receive\("cart", \(\) => \(undefined\), false, true\);/);
  assert.match(code('receive cart'), /\$h\.receive\("cart", \(\) => \(undefined\), false, false\);/);
  assert.match(code("receive mut cart = { items: [] }"), /\$h\.receive\("cart", \(\) => \(\{ items: \[\] \}\), true, true\);/);
  assert.match(code('receive mut'), /\$h\.receive\("mut", /);
});

test('a read-only borrow follows the owner\'s changes and does not warn while it only reads', needDom, async () => {
  const { w, warns } = await mountApp({
    'App.kreft': OWNER,
    'Child.kreft': `receive cart
<view><p class="child">{cart.items.join(',')}</p></view>`,
  });
  const text = (selector) => w.document.querySelector(selector).textContent;
  assert.equal(text('.child'), 'tea');
  w.__ownerAdd('milk');
  await sleep(10);
  assert.equal(text('.child'), 'tea,milk');
  assert.equal(text('.owner'), '2');
  assert.deepEqual(warns, []);
});

test('changing a read-only borrow still works, and warns once with the component, the owner and the fix', needDom, async () => {
  const { w, warns } = await mountApp({
    'App.kreft': OWNER,
    'Child.kreft': `receive cart
window.__childAdd = (item) => cart.items.push(item)
window.__childReplace = () => { cart = { items: [] } }
<view><p class="child">{cart.items.length}</p></view>`,
  });
  w.__childAdd('milk');
  w.__childAdd('sugar');
  await sleep(10);
  assert.equal(w.document.querySelector('.owner').textContent, '3', 'the change was made');
  const borrowWarnings = warns.filter((m) => m.includes('received it read-only'));
  assert.equal(borrowWarnings.length, 1, warns.join('\n'));
  assert.match(borrowWarnings[0], /Child changes "cart", but it received it read-only \(receive cart\)/);
  assert.match(borrowWarnings[0], /`receive mut cart`/);
  assert.match(borrowWarnings[0], /let App, which owns it/);
  w.__childReplace();
  await sleep(10);
  assert.equal(w.document.querySelector('.owner').textContent, '0', 'replacing it reaches the owner too');
});

test('receive mut cart changes the owner\'s state without a warning', needDom, async () => {
  const { w, warns } = await mountApp({
    'App.kreft': OWNER,
    'Child.kreft': `receive mut cart
window.__childAdd = (item) => cart.items.push(item)
<view><p class="child">{cart.items.length}</p></view>`,
  });
  w.__childAdd('milk');
  await sleep(10);
  assert.equal(w.document.querySelector('.owner').textContent, '2');
  assert.equal(w.document.querySelector('.child').textContent, '2');
  assert.deepEqual(warns, []);
});

test('what is shared with share (not shared) is received as it is', needDom, async () => {
  const { w, warns } = await mountApp({
    'App.kreft': `share settings = { theme: 'dark' }
import Child from './Child.kreft'
<view><Child></Child></view>`,
    'Child.kreft': `receive settings
window.__childTheme = () => { settings.theme = 'light'; return settings.theme }
<view><p>x</p></view>`,
  });
  assert.equal(w.__childTheme(), 'light');
  assert.deepEqual(warns, []);
});

test('a change from the template (@click) through a read-only borrow warns too', needDom, async () => {
  const { w, warns } = await mountApp({
    'App.kreft': OWNER,
    'Child.kreft': `receive cart
<view><button @click="cart.items.push('milk')">add</button></view>`,
  });
  w.document.querySelector('button').click();
  await sleep(10);
  assert.equal(w.document.querySelector('.owner').textContent, '2');
  assert.ok(warns.some((m) => m.includes('Child changes "cart"')), warns.join('\n'));
});

test('a {for} over a read-only borrow hands out read-only items, so a change from a row warns', needDom, async () => {
  const { w, warns } = await mountApp({
    'App.kreft': `shared cart = { items: [{ name: 'tea', qty: 1 }] }
import Child from './Child.kreft'
<view><Child></Child></view>`,
    'Child.kreft': `receive cart
<view>{for item in cart.items}<button @click="item.qty++">{item.name} {item.qty}</button>{/for}</view>`,
  });
  w.document.querySelector('button').click();
  await sleep(10);
  assert.equal(w.document.querySelector('button').textContent, 'tea 2');
  const borrowWarnings = warns.filter((m) => /Child changes "cart", but it received it read-only/.test(m));
  assert.equal(borrowWarnings.length, 1, warns.join('\n'));
});

/* ---- desktop and phone bridges: their listeners belong to the component too ---- */

// A bridge like Electron's preload gives: frozen, each listener returns a function that stops it.
function fakeBridges(w) {
  w.__listening = new Set();
  const listen = (name) => (callback) => {
    w.__listening.add(name);
    return () => w.__listening.delete(name);
  };
  w.kreftDesktop = Object.freeze({ isElectron: true, getInfo: () => 'info', onMenu: listen('menu'), onTray: listen('tray') });
}
const addNative = (w) => {
  const listen = (name) => () => { w.__listening.add(name); return () => w.__listening.delete(name); };
  w.Kreftjs.native = {
    platform: 'android',
    on: (event) => listen('native:' + event)(),
    pushBack: listen('back'),
    position: { get: () => 'here', watch: listen('gps') },
  };
};

test('desktop and phone listeners from a script stop when the component is removed, also from a click', needDom, async () => {
  const { w, app } = await mountApp(`on ready {
  kreftDesktop.onMenu(() => {})
  Kreftjs.native.on('resume', () => {})
  native.position.watch(() => {})
}
window.__click = () => { kreftDesktop.onTray(() => {}); native.pushBack(() => {}) }
window.__plain = () => [kreftDesktop.getInfo(), kreftDesktop.isElectron, native.position.get(), native.platform]
<view><p>x</p></view>`, { before: fakeBridges, afterRuntime: addNative });
  w.__click();
  assert.deepEqual([...w.__listening].sort(), ['back', 'gps', 'menu', 'native:resume', 'tray']);
  assert.deepEqual(plain(w.__plain()), ['info', true, 'here', 'android'], 'other functions and values are the bridge\'s own');
  app.unmount();
  assert.deepEqual([...w.__listening], [], 'every listener was stopped');
});

test('a bridge listener the script stopped itself is not stopped again', needDom, async () => {
  let stops = 0;
  const before = (w) => {
    w.kreftDesktop = Object.freeze({ onMenu: () => () => { stops++; } });
  };
  const { w, app } = await mountApp(`window.__stop = kreftDesktop.onMenu(() => {})
<view><p>x</p></view>`, { before });
  w.__stop();
  app.unmount();
  assert.equal(stops, 1);
});
