'use strict';
/*
 * `secure` in the browser (`kreft dev`, `kreft build`). A browser has no Keychain, so secure values are
 * kept in memory only, with one warning, and never written to localStorage or sessionStorage. The rules
 * for keys and sizes are the phone's (see test/expo.test.js for the Keychain itself).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
let JSDOM = null;
try { ({ JSDOM } = require('jsdom')); } catch (_) { /* not installed */ }
const needDom = JSDOM ? {} : { skip: 'jsdom is not installed' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Objects made inside the page come from another realm: compare them as JSON.
const json = (value) => JSON.stringify(value);

// A page with the runtime, a fake server for .kreft files and /api, and the warnings it printed.
function boot(files = {}) {
  const dom = new JSDOM('<!doctype html><html><body><div id="app"></div></body></html>', { runScripts: 'outside-only', pretendToBeVisual: true, url: 'http://localhost/' });
  const w = dom.window;
  const warns = [];
  w.console.warn = (...a) => warns.push(a.join(' '));
  w.eval(fs.readFileSync(path.join(ROOT, 'kreftjs.js'), 'utf8'));
  const authHeaders = [];
  const signals = [];
  w.fetch = async (url, init = {}) => {
    const u = String(url);
    if (u.includes('/api/slow')) {
      // Never answers: it ends only when the request is cancelled.
      signals.push(init.signal);
      return new Promise((resolve, reject) => {
        init.signal.addEventListener('abort', () => reject(new w.DOMException('Aborted', 'AbortError')));
      });
    }
    if (u.includes('/api/')) {
      authHeaders.push(init.headers && init.headers.Authorization);
      return { ok: true, status: 200, statusText: 'OK', headers: { get: () => 'application/json' }, text: async () => '{"ok":true}' };
    }
    const file = files[u.split('/').pop()];
    return { ok: !!file, status: file ? 200 : 404, headers: { get: () => '' }, text: async () => file };
  };
  return { w, K: w.Kreftjs, warns, authHeaders, signals };
}

test('the .kreft parser reads `secure name = value as key` as a declaration, and secure.get(...) as a call', () => {
  const Kreftjs = require('../kreftjs.js');
  const parts = Kreftjs.__internal.splitKreft([
    "secure token = '' as 'auth.token'",
    'secure pin: string = ""',
    "action forget() { secure.delete('auth.token') }",
    '<view></view>',
  ].join('\n'), 'Lock.kreft');
  assert.match(parts.code, /\$h\.secure\("token", \(\) => \(''\), "auth\.token"\);/);
  assert.match(parts.code, /\$h\.secure\("pin", \(\) => \(""\), null\);/, 'the type is removed');
  assert.match(parts.code, /secure\.delete\('auth\.token'\)/, 'a call stays a call');
});

test('Kreftjs.secure keeps values in memory only, warns once, and never writes localStorage', needDom, async () => {
  const { w, K, warns } = boot();
  await K.secure.set('auth.token', 'abc');
  await K.secure.set('auth.user', { id: 1 });
  assert.equal(await K.secure.get('auth.token'), 'abc');
  assert.equal(json(await K.secure.get('auth.user')), '{"id":1}');
  assert.equal(await K.secure.get('missing', 'none'), 'none');
  assert.equal(await K.secure.has('auth.token'), true);
  assert.equal(await K.secure.available(), false, 'there is no Keychain in a browser');
  assert.equal(K.secure.canUseBiometrics(), false);
  assert.equal(w.localStorage.length, 0, 'nothing in localStorage');
  assert.equal(w.sessionStorage.length, 0, 'nothing in sessionStorage');
  const notes = warns.filter((m) => /secure:/.test(m));
  assert.equal(notes.length, 1, 'one warning, not one per value');
  assert.match(notes[0], /kept in memory only .* never written to localStorage/);
  await K.secure.delete('auth.token');
  assert.equal(await K.secure.has('auth.token'), false);
});

test('Kreftjs.secure keeps a copy and applies the phone\'s rules for keys, sizes and options', needDom, async () => {
  const { K, warns } = boot();
  const user = { name: 'Ayaan' };
  await K.secure.set('user', user);
  user.name = 'changed';
  assert.equal(json(await K.secure.get('user')), '{"name":"Ayaan"}', 'changing the object afterwards does not change the stored one');
  await assert.rejects(K.secure.set('auth token', 'x'), /may use only letters, digits, "\.", "-" and "_".*Try "auth-token"/);
  await assert.rejects(K.secure.set('big', 'x'.repeat(3000)), /"big" is 3002 bytes, but .* at most 2048 bytes/);
  await assert.rejects(K.secure.set('k', 'v', { when: 'later' }), /"when" is "later", but it must be one of/);
  await K.secure.set('vault', 'k', { biometrics: true });
  assert.ok(warns.some((m) => /cannot ask for Face ID .* has no effect here/.test(m)));
});

test('a secure state follows secure.set from elsewhere, and null brings back its default', needDom, async () => {
  const { w, K } = boot({
    'App.kreft': "import Badge from './Badge.kreft'\nimport Login from './Login.kreft'\n<view><Badge /><Login /></view>",
    'Badge.kreft': "secure token = '' as 'auth.token'\n<view><p class=\"badge\">{ token || 'guest' }</p></view>",
    'Login.kreft': "secure token = '' as 'auth.token'\naction login() { token = 'abc' }\naction logout() { token = null }\n"
      + '<view><button class="in" @click="login">In</button><button class="out" @click="logout">Out</button></view>',
  });
  await K.app('App.kreft').mount(w.document.getElementById('app'));
  await sleep(60);
  const badge = () => w.document.querySelector('.badge').textContent;
  assert.equal(badge(), 'guest');
  w.document.querySelector('.in').click();
  await sleep(20);
  assert.equal(await K.secure.get('auth.token'), 'abc', 'the state wrote the key');
  assert.equal(badge(), 'abc', 'the other component shows it');
  w.document.querySelector('.out').click();
  await sleep(20);
  assert.equal(await K.secure.has('auth.token'), false, 'null removes it');
  assert.equal(badge(), 'guest');
  await K.secure.set('auth.token', 'from-js');
  await sleep(20);
  assert.equal(badge(), 'from-js');
  assert.equal(w.localStorage.length, 0);
});

test('api reads its token from secure with secureToken, or from an async token function', needDom, async () => {
  const { K, authHeaders } = boot();
  K.api.setup({ secureToken: 'auth.token' });
  await K.api.get('/api/me');
  await K.secure.set('auth.token', 't1');
  await K.api.get('/api/me');
  K.api.setup({ secureToken: null, token: async () => 't2' });
  await K.api.get('/api/me');
  assert.deepEqual(authHeaders, [undefined, 'Bearer t1', 'Bearer t2']);
  await K.secure.set('auth.session', { token: 'x' });
  K.api.setup({ secureToken: 'auth.session', token: null });
  await assert.rejects(K.api.get('/api/me'), /secure "auth\.session" holds an object, not the token text/);
});

test('an api request started by a component is cancelled when the component goes away, even with a token to read', needDom, async () => {
  const { w, K, signals } = boot({
    'App.kreft': "load slow = api.get('/api/slow')\n<view><p>{slow.loading}</p></view>",
  });
  K.api.setup({ secureToken: 'auth.token' });
  const app = K.app('App.kreft');
  await app.mount(w.document.getElementById('app'));
  await sleep(30);
  assert.equal(signals.length, 1, 'the request was sent');
  app.unmount();
  assert.equal(signals[0].aborted, true, 'unmounting the component cancels its request');
});

test('api.onError hears a token that is an object', needDom, async () => {
  const { K } = boot();
  const seen = [];
  await K.secure.set('auth.session', { token: 'x' });
  K.api.setup({ secureToken: 'auth.session' });
  K.api.onError((error) => seen.push(error.message));
  await assert.rejects(K.api.get('/api/me'), /holds an object/);
  assert.equal(seen.length, 1);
  assert.match(seen[0], /holds an object/);
});

test('a token assigned to a secure state is sent by the next api call in the same action', needDom, async () => {
  const { w, K, authHeaders } = boot({
    'Login.kreft': "secure token = '' as 'auth.token'\n"
      + "action async login() { token = 'abc'; await api.get('/api/me') }\n"
      + '<view><button class="in" @click="login">In</button></view>',
  });
  K.api.setup({ secureToken: 'auth.token' });
  await K.app('Login.kreft').mount(w.document.getElementById('app'));
  await sleep(60);
  w.document.querySelector('.in').click();
  await sleep(20);
  assert.deepEqual(authHeaders, ['Bearer abc']);
});

test('secure.get and secure.has refuse a "when" the phone does not know, as secure.set does', needDom, async () => {
  const { K } = boot();
  await K.secure.set('auth.token', 'abc');
  const mistyped = { when: 'after-first-unlok' };
  await assert.rejects(K.secure.get('auth.token', null, mistyped), /"when" is "after-first-unlok", but it must be one of/);
  await assert.rejects(K.secure.has('auth.token', mistyped), /"when" is "after-first-unlok", but it must be one of/);
});

test('secure.get gives a copy: changing it does not change the stored value', needDom, async () => {
  const { K } = boot();
  await K.secure.set('auth.user', { name: 'Ayaan' });
  const user = await K.secure.get('auth.user');
  user.name = 'changed';
  assert.equal(json(await K.secure.get('auth.user')), '{"name":"Ayaan"}');
});

test('a secure state changed in place is still checked for size, and the stored value stays as it was', needDom, async () => {
  const { w, K, warns } = boot({
    'Notes.kreft': "secure note = {} as 'note'\n"
      + "action write() { note.text = 'x'.repeat(3000) }\n"
      + '<view><button class="write" @click="write">Write</button></view>',
  });
  await K.secure.set('note', {});
  await K.app('Notes.kreft').mount(w.document.getElementById('app'));
  await sleep(60);
  w.document.querySelector('.write').click();
  await sleep(20);
  assert.ok(warns.some((m) => /secure "note" is 30\d\d bytes/.test(m)), 'the size limit is applied');
  assert.equal(json(await K.secure.get('note')), '{}', 'the stored value did not change');
});

test('a secure key made from a file name the Keychain refuses says to give it a key with `as`', needDom, async () => {
  const { w, K } = boot({
    'App.kreft': "import Draft from './[slug].kreft'\n<view><Draft /></view>",
    '[slug].kreft': "secure draft = ''\n<view></view>",
  });
  const errors = [];
  w.console.error = (...a) => errors.push(a.map((part) => (part && part.message) || part).join(' '));
  await K.app('App.kreft').mount(w.document.getElementById('app'));
  await sleep(60);
  assert.match(errors.join('\n'), /kept under the key "\[slug\]\.draft" \(the file name and the name\).*as '-slug-\.draft'/);
});
