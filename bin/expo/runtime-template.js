/*
 * Generates `_kreft/runtime.js` for compiled Expo / React Native projects.
 *
 * Provides `useKreft`, `__pipes`, `__resolveClass`, `api`, and `edge` helpers
 * with zero third-party dependencies beyond React and React Native.
 */
'use strict';

const { tailwindRuntimeSource } = require('./tailwind-rn.js');

/*
 * `secure token = ''` and `secure.get / set / delete / has`: secrets in the iOS Keychain and the Android
 * Keystore, through expo-secure-store. Where that is missing (Expo web, or the package is not installed),
 * values stay in memory only and a warning says so: a secret is never written to AsyncStorage.
 *
 * `secureKeys` are the keys of every `secure` declaration the build found, so they are read before the
 * first screen draws, as `saved` values are.
 */
function secureRuntimeSource(secureKeys = []) {
  return `let SecureStore = null;
try { SecureStore = require('expo-secure-store'); } catch (_) { /* not installed: secure values stay in memory, with a warning */ }

// expo-secure-store refuses other characters in a key, and warns above 2048 bytes (later SDKs may refuse).
const SECURE_PREFIX = 'kreft.';
const SECURE_KEY_RE = /^[A-Za-z0-9._-]+$/;
const SECURE_MAX_BYTES = 2048;
const SECURE_KEYS = ${JSON.stringify(secureKeys)};
// Plain words for expo-secure-store's keychainAccessible constants (iOS; Android ignores them).
const SECURE_WHEN = {
  'unlocked': 'WHEN_UNLOCKED',
  'unlocked-this-device': 'WHEN_UNLOCKED_THIS_DEVICE_ONLY',
  'after-first-unlock': 'AFTER_FIRST_UNLOCK',
  'after-first-unlock-this-device': 'AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY',
  'passcode-this-device': 'WHEN_PASSCODE_SET_THIS_DEVICE_ONLY',
};
// The values read or written while the app runs, so screens read them without waiting. Items saved
// with { biometrics: true } are not kept here: each read of those asks for Face ID or a fingerprint.
const secureCache = new Map();
// Keys already read from the device (found or not), so a missing value is not asked for again.
const secureRead = new Set();
// Screens with a \`secure\` value listen here, so secure.set() on one screen redraws the others.
const secureListeners = new Set();
// null until asked; then true (Keychain / Keystore) or false (memory only).
let secureOnDevice = null;

function secureKeyError(key) {
  const suggestion = String(key).replace(/[^A-Za-z0-9._-]+/g, '-');
  return new Error('secure key "' + key + '" may use only letters, digits, ".", "-" and "_" (the Keychain refuses others). '
    + 'Try "' + suggestion + '".');
}

function checkSecureKey(key) {
  if (typeof key !== 'string' || !key) throw new Error('secure needs a key, like: secure.get(\\'auth.token\\')');
  if (!SECURE_KEY_RE.test(key)) throw secureKeyError(key);
}

function utf8Length(text) {
  return encodeURIComponent(text).replace(/%[0-9A-F]{2}/gi, 'x').length;
}

function encodeSecret(key, value) {
  const text = JSON.stringify(value);
  const bytes = utf8Length(text);
  if (bytes > SECURE_MAX_BYTES) {
    throw new Error('secure "' + key + '" is ' + bytes + ' bytes, but the Keychain and the Keystore hold at most '
      + SECURE_MAX_BYTES + ' bytes in one item. Keep only the secret here (a token, a key, a PIN) and the rest in \`saved\`.');
  }
  return text;
}

// Secrets go in and come out as copies, as the Keychain keeps text: changing an object after secure.set()
// does not change the stored one, and a change made in place on a \`secure\` state is size-checked when written.
function copySecret(value) {
  if (value === undefined) return undefined;
  return JSON.parse(JSON.stringify(value));
}

// A value written by other code with expo-secure-store directly may be plain text, not JSON.
function decodeSecret(raw) {
  try { return JSON.parse(raw); } catch (_) { return raw; }
}

function secureStoreOptions(opts = {}) {
  const out = {};
  if (opts.biometrics) {
    out.requireAuthentication = true;
    if (opts.prompt) out.authenticationPrompt = String(opts.prompt);
  }
  if (opts.when != null) {
    const constant = SECURE_WHEN[opts.when];
    if (!constant) {
      throw new Error('secure: "when" is "' + opts.when + '", but it must be one of: ' + Object.keys(SECURE_WHEN).join(', ') + '.');
    }
    if (SecureStore && SecureStore[constant] !== undefined) out.keychainAccessible = SecureStore[constant];
  }
  return out;
}

async function isSecureOnDevice() {
  if (secureOnDevice !== null) return secureOnDevice;
  let found = Boolean(SecureStore && typeof SecureStore.getItemAsync === 'function');
  if (found && typeof SecureStore.isAvailableAsync === 'function') {
    try { found = Boolean(await SecureStore.isAvailableAsync()); } catch (_) { found = false; }
  }
  secureOnDevice = found;
  if (!found) {
    console.warn('[Kreft] secure: there is no Keychain or Keystore here (Expo web, or expo-secure-store is not installed: '
      + 'run \`npx expo install expo-secure-store\` in dist-expo). Secure values are kept in memory only and are gone '
      + 'when the app closes. They are never written to AsyncStorage or localStorage.');
  }
  return found;
}

function emitSecure(key) {
  for (const fn of secureListeners) fn(key);
}

// Reads one item from the device. A read can fail while the phone is locked (see the "when" option), or
// after a backup restore or a new lock screen changed the key. The item is never deleted here: it may still
// be readable later, and only the app knows whether starting over is right.
async function readSecureItem(key, options, biometrics) {
  let raw;
  try {
    raw = await SecureStore.getItemAsync(SECURE_PREFIX + key, options);
  } catch (err) {
    // A cancelled Face ID prompt: the app shows its own message.
    if (biometrics) throw err;
    const reason = (err && err.message) || err;
    throw new Error('secure "' + key + '" could not be read (' + reason + '). The phone may be locked (see the "when" '
      + 'option), or a backup restore or a new lock screen changed its key. It is kept; to start over, call '
      + 'secure.delete(\\'' + key + '\\').');
  }
  return raw == null ? undefined : decodeSecret(raw);
}

// The value, or undefined when nothing is saved. The options are checked first, even for a value in memory,
// so a mistyped "when" is found at once.
async function readSecure(key, opts = {}) {
  checkSecureKey(key);
  const options = secureStoreOptions(opts);
  if (!opts.biometrics && secureCache.has(key)) return copySecret(secureCache.get(key));
  if (!opts.biometrics && secureRead.has(key)) return undefined;
  if (!(await isSecureOnDevice())) return undefined;
  // A failed read throws before the key is marked as read, so the next read tries the device again.
  const value = await readSecureItem(key, options, opts.biometrics);
  if (opts.biometrics) return value;
  secureRead.add(key);
  if (value !== undefined) secureCache.set(key, value);
  return copySecret(value);
}

export const secure = {
  // The value, or \`fallback\` when nothing is saved. { biometrics: true, prompt } asks for Face ID / a fingerprint.
  async get(key, fallback = null, opts = {}) {
    const value = await readSecure(key, opts);
    return value === undefined ? fallback : value;
  },
  // Saves any JSON value up to 2048 bytes. null or undefined removes the item.
  async set(key, value, opts = {}) {
    checkSecureKey(key);
    if (value == null) return secure.delete(key);
    const text = encodeSecret(key, value);
    const options = secureStoreOptions(opts);
    if (opts.biometrics) {
      secureCache.delete(key);
      secureRead.delete(key);
    } else {
      secureCache.set(key, JSON.parse(text));
      secureRead.add(key);
    }
    emitSecure(key);
    if (await isSecureOnDevice()) await SecureStore.setItemAsync(SECURE_PREFIX + key, text, options);
    return value;
  },
  async delete(key) {
    checkSecureKey(key);
    secureCache.delete(key);
    secureRead.add(key);
    emitSecure(key);
    if (await isSecureOnDevice()) await SecureStore.deleteItemAsync(SECURE_PREFIX + key);
    return true;
  },
  remove: (key) => secure.delete(key),
  async has(key, opts = {}) {
    return (await readSecure(key, opts)) !== undefined;
  },
  // true when values reach the Keychain / Keystore; false when they are kept in memory only.
  available: () => isSecureOnDevice(),
  // true when the phone has Face ID, Touch ID or a fingerprint set up, for { biometrics: true }.
  canUseBiometrics() {
    if (!SecureStore || typeof SecureStore.canUseBiometricAuthentication !== 'function') return false;
    try { return Boolean(SecureStore.canUseBiometricAuthentication()); } catch (_) { return false; }
  },
};

// Reads the \`secure\` values the build found, before the first screen draws (see __hydrateStore).
// Each key is read on its own: one item that cannot be read warns, and the others still load.
async function hydrateSecure() {
  if (!SECURE_KEYS.length || !(await isSecureOnDevice())) return;
  await Promise.all(SECURE_KEYS.map((key) => readSecure(key).catch((err) => {
    console.warn('[Kreft] ' + ((err && err.message) || err) + ' It starts from its default.');
  })));
}

// \`secure token = ''\` writes each change; a write that fails says which value and screen. secure.set is
// called at once: its checks and the memory copy run before its first await, so an api call on the next
// line already sees the new value. Only the write to the Keychain finishes later.
function writeSecureState(storeKey, value, where) {
  secure.set(storeKey, value).catch((err) => {
    console.error('[Kreft] secure ' + where + ' was not saved: ' + ((err && err.message) || err));
  });
}`;
}

function runtimeSource({ apiUrl = '', publicEnv = {}, secureKeys = [], rtl = false } = {}) {
  return `/* Auto-generated by kreft build --target expo. */
import { createContext, useContext, useEffect, useReducer, useRef } from 'react';
import { Alert, I18nManager, Linking, Share } from 'react-native';
import { loadFonts } from './fonts.js';

// APP_DIRECTION=rtl in .env lays the app out right to left (Arabic, Hebrew, Persian, Urdu) whatever the phone's
// language; without it, a phone set to such a language still does. React Native turns a new direction on at the
// next start, so after changing it, close the app and open it again (in Expo Go: reload).
// An installed build also gets it from the expo-localization plugin in app.json.
const RTL = ${rtl ? 'true' : 'false'};
I18nManager.allowRTL(true);
I18nManager.forceRTL(RTL);

let AsyncStorage = null;
try { AsyncStorage = require('@react-native-async-storage/async-storage').default; } catch (_) { /* optional */ }

const API_BASE = ${JSON.stringify(apiUrl)};
const memoryStore = new Map();
const sharedStore = new Map();
const sharedListeners = new Set();

function persistWrite(key, val) {
  memoryStore.set(key, val);
  if (typeof globalThis.localStorage !== 'undefined') {
    try { globalThis.localStorage.setItem('kreft:' + key, JSON.stringify(val)); } catch (_) { /* ignore */ }
  }
  if (AsyncStorage && typeof AsyncStorage.setItem === 'function') {
    try {
      Promise.resolve(AsyncStorage.setItem('kreft:' + key, JSON.stringify(val))).catch(() => { AsyncStorage = null; });
    } catch (_) { AsyncStorage = null; }
  }
}

function persistHydrate(key, onLoaded) {
  if (typeof globalThis.localStorage !== 'undefined') {
    try {
      const raw = globalThis.localStorage.getItem('kreft:' + key);
      if (raw != null) {
        const parsed = JSON.parse(raw);
        memoryStore.set(key, parsed);
        onLoaded(parsed);
        return;
      }
    } catch (_) { /* ignore */ }
  }
  if (!AsyncStorage || typeof AsyncStorage.getItem !== 'function') return;
  try {
    Promise.resolve(AsyncStorage.getItem('kreft:' + key)).then((raw) => {
      if (raw == null) return;
      try {
        const parsed = JSON.parse(raw);
        memoryStore.set(key, parsed);
        onLoaded(parsed);
      } catch (_) { /* invalid JSON */ }
    }).catch(() => { AsyncStorage = null; });
  } catch (_) { AsyncStorage = null; }
}

function notifyShared() {
  for (const fn of sharedListeners) fn();
}

${secureRuntimeSource(secureKeys)}

const namedRoutes = new Map();

function resolveRouteTarget(target, params) {
  if (!target) return '/';
  const raw = String(target).trim();
  let pathStr = raw.startsWith('/')
    ? raw
    : (namedRoutes.get(raw) || ('/' + raw.replace(/^\\/+/, '')));
  if (params && typeof params === 'object') {
    pathStr = pathStr.replace(/:([A-Za-z0-9_]+)/g, (_, k) =>
      params[k] !== undefined ? encodeURIComponent(String(params[k])) : ':' + k
    );
  }
  return pathStr;
}

const routerState = {
  path: '/',
  params: {},
  history: ['/'],
  listeners: new Set(),
  registerRoutes(list = []) {
    namedRoutes.clear();
    for (const r of list) {
      if (!r || !r.path) continue;
      if (r.name) namedRoutes.set(r.name, r.path);
      const autoName = r.path === '/' ? 'home' : r.path.replace(/^\\/+/, '').replace(/\\/+/g, '.');
      if (autoName && !namedRoutes.has(autoName)) namedRoutes.set(autoName, r.path);
    }
  },
  resolve(target, params) {
    return resolveRouteTarget(target, params);
  },
  has(nameOrPath) {
    if (!nameOrPath) return false;
    return namedRoutes.has(nameOrPath) || Array.from(namedRoutes.values()).includes(nameOrPath);
  },
  go(nextTarget, params) {
    const target = resolveRouteTarget(nextTarget, params);
    if (routerState.path !== target) routerState.history.push(target);
    routerState.path = target;
    $route.path = target;
    for (const fn of routerState.listeners) fn(routerState.path);
  },
  push(nextTarget, params) {
    routerState.go(nextTarget, params);
  },
  replace(nextTarget, params) {
    const target = resolveRouteTarget(nextTarget, params);
    if (routerState.history.length > 0) routerState.history[routerState.history.length - 1] = target;
    else routerState.history.push(target);
    routerState.path = target;
    $route.path = target;
    for (const fn of routerState.listeners) fn(routerState.path);
  },
  back() {
    if (routerState.history.length > 1) {
      routerState.history.pop();
      const prev = routerState.history[routerState.history.length - 1] || '/';
      routerState.path = prev;
      $route.path = prev;
      for (const fn of routerState.listeners) fn(prev);
    } else {
      routerState.go('/');
    }
  },
  // True while there is a screen to go back to (Android's back button leaves the app otherwise).
  canGoBack() {
    return routerState.history.length > 1;
  },
  subscribe(fn) {
    routerState.listeners.add(fn);
    return () => routerState.listeners.delete(fn);
  },
};

export const $router = routerState;
export const $route = { path: '/', params: {} };

// false while a kept tab screen is hidden (see generateAppEntry in index.js). The page's \`on ready\` runs again
// when it is shown again, as it does in the browser when you arrive on a page.
export const ScreenShownContext = createContext(true);

// The strips under the status bar and the home indicator. A top bar, or a bottom bar that runs edge to edge,
// paints its strip in its own colour and claims it while it is on screen. With no claim, TopInset and
// BottomInset in the generated App.js keep the page clear of the strip, in the page colour.
function insetClaims() {
  const state = { count: 0, color: null, height: 0, listeners: new Set() };
  const emit = () => { for (const fn of state.listeners) fn(state.count > 0); };
  return {
    claimed: () => state.count > 0,
    // The colour of the bar that claimed the strip last (the status-bar icons are chosen from it).
    color: () => (state.count > 0 ? state.color : null),
    claim(color) {
      state.count++;
      state.color = color || null;
      emit();
      let released = false;
      return () => {
        if (released) return;
        released = true;
        state.count--;
        emit();
      };
    },
    subscribe(fn) {
      state.listeners.add(fn);
      return () => state.listeners.delete(fn);
    },
    // The bottom bar's height on screen (0 without one), so <edge-fab> sits above it (EdgeFabHost)
    height: () => state.height,
    setHeight(h) {
      const next = Number(h) || 0;
      if (next === state.height) return;
      state.height = next;
      emit();
    },
  };
}
export const __topBars = insetClaims();
export const __bottomBars = insetClaims();

// The <edge-fab> buttons on screen. A page's <edge-fab> draws nothing where it is written: while its page is shown
// it puts its props here, and EdgeFabHost (edge.js), at the top of the app, draws them over the whole screen,
// as the web button floats over the page. One key per <edge-fab>: a new render replaces its props.
function fabStore() {
  const entries = new Map();
  const listeners = new Set();
  const emit = () => { const list = [...entries.values()]; for (const fn of listeners) fn(list); };
  return {
    list: () => [...entries.values()],
    set(key, props) { entries.set(key, props); emit(); },
    remove(key) { if (entries.delete(key)) emit(); },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
}
export const __fabs = fabStore();

const scaffoldState = {
  top: {},
  bottom: { show: null, items: null, floating: false, indicator: 'none', border: true },
  side: { title: '', items: null },
  toast: {},
  theme: {},
  listeners: new Set(),
  emit() {
    const snap = { top: scaffoldState.top, bottom: scaffoldState.bottom, side: scaffoldState.side, toast: scaffoldState.toast, theme: scaffoldState.theme };
    for (const fn of scaffoldState.listeners) fn(snap);
  },
  updateTop(nextTop) {
    const patch = nextTop && nextTop.show === undefined ? Object.assign({ show: true }, nextTop) : nextTop;
    scaffoldState.top = Object.assign({}, scaffoldState.top, patch);
    scaffoldState.emit();
  },
  updateBottom(nextBottom) {
    const patch = nextBottom && nextBottom.show === undefined ? Object.assign({ show: true }, nextBottom) : nextBottom;
    scaffoldState.bottom = Object.assign({}, scaffoldState.bottom, patch);
    scaffoldState.emit();
  },
  updateSide(nextSide) {
    scaffoldState.side = Object.assign({}, scaffoldState.side, nextSide);
    scaffoldState.emit();
  },
  updateToast(nextToast) {
    scaffoldState.toast = Object.assign({}, scaffoldState.toast, nextToast);
    scaffoldState.emit();
  },
  updateTheme(nextTheme) {
    scaffoldState.theme = Object.assign({}, scaffoldState.theme, nextTheme);
    scaffoldState.emit();
  },
  subscribe(fn) {
    scaffoldState.listeners.add(fn);
    fn({ top: scaffoldState.top, bottom: scaffoldState.bottom, side: scaffoldState.side, toast: scaffoldState.toast, theme: scaffoldState.theme });
    return () => scaffoldState.listeners.delete(fn);
  },
};
export const __scaffold = scaffoldState;

export function toggle(list, item) {
  if (!Array.isArray(list)) return false;
  const idx = list.indexOf(item);
  if (idx >= 0) { list.splice(idx, 1); return false; }
  list.push(item);
  return true;
}

export function buzz() {}

export function kreftSearch(list, query, fields = []) {
  if (!Array.isArray(list)) return [];
  const q = String(query ?? '').trim().toLowerCase();
  if (!q) return list;
  return list.filter((item) => {
    if (item == null) return false;
    if (typeof item === 'string') return item.toLowerCase().includes(q);
    const keys = fields.length ? fields : Object.keys(item);
    return keys.some((k) => String(item[k] ?? '').toLowerCase().includes(q));
  });
}

export const theme = {
  current: 'light',
  get dark() { return this.current === 'dark'; },
  get isDark() { return this.dark; },
  set(mode) { this.current = mode === 'dark' ? 'dark' : 'light'; notifyShared(); },
  toggle() { this.set(this.dark ? 'light' : 'dark'); },
};

const nativeDb = {
  _tables: new Map(),
  _name: 'app',
  _opened: false,
  async open(name = 'app') {
    this._name = String(name || 'app');
    this._opened = true;
    return { name: this._name, engine: 'memory' };
  },
  async migrations() { return []; },
  async migrate() { return { engine: 'memory', ran: [], skipped: [], total: 0 }; },
  async exec() { return true; },
  async execute() { return { changes: 0, lastId: 0, lastInsertRowid: 0 }; },
  async run() { return { changes: 0, lastId: 0, lastInsertRowid: 0 }; },
  async all() { return []; },
  async get() { return null; },
  async query() { return []; },
  async reset() {
    this._tables.clear();
    this._opened = false;
    return true;
  },
  async close() {
    this._opened = false;
    return true;
  },
};

export const Kreftjs = {
  env: ${JSON.stringify(publicEnv)},
  theme,
  search: kreftSearch,
  toggle,
  currentRouter: () => $router,
  secure,
  native: {
    back: () => $router.back(),
    buzz,
    db: nativeDb,
    haptics: { impact: () => {}, selection: () => {}, notification: () => {} },
    browser: { open: async (url) => { if (url) Linking.openURL(url); return { opened: true, mode: 'external' }; } },
    api: {
      get: (p) => request('GET', p).then((data) => ({ ok: true, status: 200, data }), (e) => ({ ok: false, status: e.status || 0, error: e.message })),
      post: (p, b) => request('POST', p, b).then((data) => ({ ok: true, status: 200, data }), (e) => ({ ok: false, status: e.status || 0, error: e.message })),
    },
  },
};

// Expose standard Kreft globals so helper modules and compiled components work identically to web.
globalThis.Kreftjs = Kreftjs;
globalThis.theme = theme;
globalThis.db = nativeDb;
globalThis.$router = $router;
globalThis.$route = $route;
globalThis.buzz = buzz;
globalThis.toggle = toggle;
globalThis.toast = (msg) => __modals.showToast(msg);

// A value's fingerprint: primitives as they are, objects by their content, so a list changed in place
// (\`items.push(x)\`, \`item.done = true\`) counts as a change for \`saved\`, \`watch\` and \`load\`.
function fingerprint(value) {
  if (value === null || typeof value !== 'object') return value;
  try { return 'json:' + JSON.stringify(value); } catch (_) { return value; }
}

// The names a \`load\` reads while it starts, so it can ask again when one of them changes (as in the browser).
let tracking = null;
function track(key) { if (tracking) tracking.add(key); }

// \`saved\` values read from the device before the first screen draws (see __hydrateStore).
let storeHydrated = false;
export function __storeReady() { return storeHydrated; }
export async function __hydrateStore() {
  if (storeHydrated) return;
  try {
    if (AsyncStorage && typeof AsyncStorage.getAllKeys === 'function') {
      const keys = (await AsyncStorage.getAllKeys()).filter((k) => String(k).startsWith('kreft:'));
      const pairs = keys.length ? await AsyncStorage.multiGet(keys) : [];
      for (const [k, raw] of pairs) {
        if (raw == null) continue;
        try { memoryStore.set(k.slice(6), JSON.parse(raw)); } catch (_) { /* not JSON: skip */ }
      }
    } else if (typeof globalThis.localStorage !== 'undefined') {
      for (let i = 0; i < globalThis.localStorage.length; i++) {
        const k = globalThis.localStorage.key(i);
        if (!k || !k.startsWith('kreft:')) continue;
        try { memoryStore.set(k.slice(6), JSON.parse(globalThis.localStorage.getItem(k))); } catch (_) { /* skip */ }
      }
    }
  } catch (_) { /* no device store: values start from their defaults */ }
  await hydrateSecure();
  await loadFonts(); // the files in frontend/fonts/, so the first screen draws in the app's font
  storeHydrated = true;
}

const sessionStore = new Map();

function shallowEqual(a, b) {
  if (a === b) return true;
  if (!a || !b) return false;
  const ka = Object.keys(a);
  if (ka.length !== Object.keys(b).length) return false;
  for (const k of ka) if (a[k] !== b[k]) return false;
  return true;
}

function wrapAction(fn, trigger) {
  let loading = false;
  let error = null;

  const wrapped = function (...args) {
    error = null;
    let res;
    try {
      res = fn.apply(this, args);
    } catch (err) {
      error = (err && err.message) || String(err);
      trigger();
      throw err;
    }
    if (res && typeof res.then === 'function') {
      loading = true;
      trigger();
      return res.then(
        (val) => { loading = false; trigger(); return val; },
        (err) => { loading = false; error = (err && err.message) || String(err); trigger(); throw err; }
      );
    }
    // A sync action may change a list in place (items.push): draw again and let \`saved\` compare.
    trigger();
    return res;
  };

  Object.defineProperties(wrapped, {
    loading: { get: () => loading, enumerable: true },
    pending: { get: () => loading, enumerable: true },
    error: { get: () => error, enumerable: true },
    reset: { value: () => { loading = false; error = null; trigger(); } },
  });
  return wrapped;
}

// Ownership, as in the browser runtime (see "ownership" in kreftjs.js): a timer, a request or a socket a screen's
// script starts belongs to the screen and is stopped when it goes away. The build puts these in place of the
// global names at the top of the script (see ownedNamesLine in bin/expo/compile-script.js).
const API_OPTIONS_AT = { get: 1, delete: 1, post: 2, put: 2, patch: 2, request: 2 };

function ownedGlobals(life, unmounts, name) {
  const timers = new Map(); // id -> the function that stops it
  const frames = new Map();
  const requests = new Set(); // an AbortController for each request still on its way
  const sockets = new Set();
  unmounts.push(() => {
    timers.forEach((stop, id) => stop(id));
    frames.forEach((stop, id) => stop(id));
    requests.forEach((controller) => controller.abort());
    sockets.forEach((socket) => { try { socket.close(); } catch (_) { /* it was closed already */ } });
    timers.clear();
    frames.clear();
    requests.clear();
    sockets.clear();
  });

  // Starting something after the screen is gone would leave it running with nobody to stop it.
  const isGone = (what) => {
    if (!life.disposed) return false;
    console.warn('[Kreft warn] ' + name + ': ' + what + ' was called after the screen was removed, so it does not start.');
    return true;
  };
  const cancelled = (what) => {
    const error = new Error(what + ' was cancelled because its screen was removed.');
    error.name = 'AbortError';
    return error;
  };

  const ownedTimer = (label, pool, start, stop, once) => (callback, ...args) => {
    if (isGone(label)) return 0;
    let id;
    // A timer that runs once is forgotten when it has run, so a long-lived screen does not collect old ids.
    const run = once && typeof callback === 'function'
      ? (...runArgs) => { pool.delete(id); return callback(...runArgs); }
      : callback;
    id = start(run, ...args);
    pool.set(id, stop);
    return id;
  };
  const ownedStop = (pool, stop) => (id) => { pool.delete(id); return stop(id); };

  const { ownedFetch, ownedApi } = ownedRequests(isGone, cancelled, requests);

  const owned = {
    setTimeout: ownedTimer('setTimeout', timers, setTimeout, clearTimeout, true),
    setInterval: ownedTimer('setInterval', timers, setInterval, clearInterval, false),
    clearTimeout: ownedStop(timers, clearTimeout),
    clearInterval: ownedStop(timers, clearInterval),
    fetch: ownedFetch,
    api: ownedApi,
  };
  // Every phone has these; a name the platform lacks is left out, so it is the global one, as without Kreft.
  if (typeof requestAnimationFrame === 'function') {
    owned.requestAnimationFrame = ownedTimer('requestAnimationFrame', frames, requestAnimationFrame, cancelAnimationFrame, true);
    owned.cancelAnimationFrame = ownedStop(frames, cancelAnimationFrame);
  }
  if (typeof WebSocket === 'function') owned.WebSocket = ownedWebSocket(isGone, sockets);
  return owned;
}

function ownedRequests(isGone, cancelled, requests) {
  // A signal for one request: aborted when the screen goes, or when the caller's own signal is.
  const requestSignal = (callerSignal) => {
    const controller = new AbortController();
    requests.add(controller);
    const abortWithCaller = () => controller.abort();
    if (callerSignal && callerSignal.aborted) controller.abort();
    else if (callerSignal) callerSignal.addEventListener('abort', abortWithCaller);
    const release = () => {
      requests.delete(controller);
      if (callerSignal) callerSignal.removeEventListener('abort', abortWithCaller);
    };
    return { signal: controller.signal, release };
  };

  const ownedFetch = (input, init) => {
    if (isGone('fetch')) return Promise.reject(cancelled('fetch'));
    const request = requestSignal((init && init.signal) || null);
    const response = fetch(input, Object.assign({}, init, { signal: request.signal }));
    response.then(request.release, request.release);
    return response;
  };

  // The app's api with each request owned by the screen; api.setup() and the rest are the app's own.
  const ownedApi = Object.create(api);
  Object.keys(API_OPTIONS_AT).forEach((method) => {
    ownedApi[method] = (...args) => {
      if (isGone('api.' + method)) return Promise.reject(cancelled('api.' + method));
      const at = API_OPTIONS_AT[method];
      const options = args[at] || {};
      const request = requestSignal(options.signal);
      args[at] = Object.assign({}, options, { signal: request.signal });
      const response = api[method](...args);
      response.then(request.release, request.release);
      return response;
    };
  });

  return { ownedFetch, ownedApi };
}

function ownedWebSocket(isGone, sockets) {
  function OwnedWebSocket(...args) {
    const socket = new WebSocket(...args);
    if (isGone('new WebSocket()')) { socket.close(); return socket; }
    sockets.add(socket);
    if (typeof socket.addEventListener === 'function') socket.addEventListener('close', () => sockets.delete(socket));
    return socket;
  }
  // \`socket instanceof WebSocket\` and \`WebSocket.OPEN\` still work.
  OwnedWebSocket.prototype = WebSocket.prototype;
  Object.setPrototypeOf(OwnedWebSocket, WebSocket);
  return OwnedWebSocket;
}

export function useKreft(setupFn, props = {}, name = 'app') {
  const [, forceUpdate] = useReducer((n) => n + 1, 0);
  const boxRef = useRef(null);
  const shown = useContext(ScreenShownContext);

  if (!boxRef.current) {
    // Fixed-slot array storage + direct property descriptors: zero Proxy overhead on Hermes.
    const slots = [];
    const scope = {};
    const watchers = [];
    const timers = [];
    const cleanups = [];
    const readyCallbacks = [];
    const unmounts = [];
    const propsRef = { current: props };
    const life = { disposed: false };
    let version = 0;
    let flushQueued = false;
    let usesShared = false;

    Object.defineProperty(scope, 'props', { enumerable: false, get: () => propsRef.current });
    for (const propKey of Object.keys(props)) {
      Object.defineProperty(scope, propKey, {
        enumerable: true,
        configurable: true,
        get: () => { track(propKey); return propsRef.current[propKey]; },
      });
    }

    const flush = () => {
      flushQueued = false;
      if (life.disposed) return;
      let fired = false;
      for (const w of watchers) {
        const next = w.get();
        if (w.whenOnly) {
          const on = Boolean(next);
          if (on && !w.prev) { fired = true; w.run(next); }
          w.prev = on;
          continue;
        }
        const key = fingerprint(next);
        if (key !== w.prev) {
          const old = w.prevValue;
          w.prev = key;
          w.prevValue = next;
          fired = true;
          w.run(next, old);
        }
      }
      forceUpdate();
      // A callback may itself have changed state in place: look once more (stops when nothing changes).
      if (fired) notify();
    };

    // Batch multiple state writes inside an action into a single React render via microtask.
    const notify = () => {
      version++;
      if (!flushQueued) {
        flushQueued = true;
        queueMicrotask(flush);
      }
    };
    // After a handler, a timer or a callback: in-place changes are seen, and shared values reach the others.
    const touch = () => { notify(); if (usesShared) notifyShared(); };
    const guard = (fn) => function (...args) {
      let res;
      try { res = fn.apply(this, args); } finally { if (!res || typeof res.then !== 'function') touch(); }
      if (res && typeof res.then === 'function') res.then(touch, touch);
      return res;
    };
    Object.defineProperty(scope, '$touch', { enumerable: false, value: touch });
    Object.defineProperty(scope, '$wrap', { enumerable: false, value: (fn) => (typeof fn === 'function' ? guard(fn) : fn) });
    Object.defineProperty(scope, '$bump', { enumerable: false, value: () => { version++; } });

    // \`onAssign(value)\`, when given, runs during the assignment itself (\`secure\` uses it), not at the next flush.
    const defineSlot = (key, initialVal, onAssign) => {
      const idx = slots.length;
      slots.push(initialVal);
      Object.defineProperty(scope, key, {
        enumerable: true,
        configurable: true,
        get: () => { track(key); return slots[idx]; },
        set: (value) => {
          if (slots[idx] !== value) {
            slots[idx] = value;
            if (onAssign) onAssign(value);
            notify();
          }
        },
      });
      return idx;
    };

    const sharedProp = (key) => {
      usesShared = true;
      Object.defineProperty(scope, key, {
        enumerable: true,
        configurable: true,
        get: () => { track(key); return sharedStore.get(key); },
        set: (val) => { sharedStore.set(key, val); notifyShared(); },
      });
      sharedListeners.add(notify);
      cleanups.push(() => () => sharedListeners.delete(notify));
    };

    let owned = null;
    const helpers = {
      // Made on first use: only a script that names one of them gets them (see ownedGlobals).
      get own() { return owned || (owned = ownedGlobals(life, unmounts, name)); },
      state: (key, initFn) => { defineSlot(key, initFn()); },
      derive: (key, getterFn) => {
        let cachedVer = -1;
        let cachedVal;
        Object.defineProperty(scope, key, {
          enumerable: true,
          configurable: true,
          get: () => {
            track(key);
            if (cachedVer === version) return cachedVal;
            cachedVal = getterFn();
            cachedVer = version;
            return cachedVal;
          },
        });
      },
      action: (key, fn) => { scope[key] = wrapAction(fn, touch); },
      saved: (key, initFn, customKey) => {
        // The same key as the browser (\`<Component>.<name>\`), so two pages with \`saved items\` keep two lists.
        const storeKey = customKey || name + '.' + key;
        // Before 0.1.13 Expo kept \`saved items\` under "items": carry that value over once.
        const legacyKey = customKey ? null : key;
        let start;
        if (memoryStore.has(storeKey)) start = memoryStore.get(storeKey);
        else if (legacyKey && memoryStore.has(legacyKey)) { start = memoryStore.get(legacyKey); persistWrite(storeKey, start); }
        else start = initFn();
        const idx = defineSlot(key, start);
        const w = { get: () => slots[idx], prev: fingerprint(start), prevValue: start, run: (val) => persistWrite(storeKey, val) };
        watchers.push(w);
        if (!storeHydrated) {
          // The app did not wait for __hydrateStore (a component used outside App.js): read it now,
          // unless the user already changed the value, which must not be overwritten by the old one.
          cleanups.push(() => {
            persistHydrate(storeKey, (loaded) => {
              if (w.prev !== fingerprint(start)) return;
              slots[idx] = loaded;
              w.prev = fingerprint(loaded);
              w.prevValue = loaded;
              notify();
            });
          });
        }
      },
      // In the Keychain / Keystore (see \`secure\` above). Same key as \`saved\`: \`<Component>.<name>\` or \`as 'key'\`.
      secure: (key, initFn, customKey) => {
        const storeKey = customKey || name + '.' + key;
        const where = '"' + key + '" in ' + name;
        const start = secureCache.has(storeKey) ? copySecret(secureCache.get(storeKey)) : initFn();
        // \`token = data.token\` is written at once, so the next api call sends it. The flush below then sees
        // nothing new; it still writes changes made in place (\`session.user = …\`).
        const writeNow = (value) => {
          w.prev = fingerprint(value);
          w.prevValue = value;
          writeSecureState(storeKey, value, where);
        };
        const idx = defineSlot(key, start, writeNow);
        const w = { get: () => slots[idx], prev: fingerprint(start), prevValue: start, run: (val) => writeSecureState(storeKey, val, where) };
        watchers.push(w);
        // Shows a value another screen or secure.set() saved, without writing it back.
        const show = (next) => {
          if (fingerprint(next) === w.prev) return;
          slots[idx] = next;
          w.prev = fingerprint(next);
          w.prevValue = next;
          notify();
        };
        const onSecureChange = (changedKey) => {
          if (changedKey !== storeKey) return;
          show(secureCache.has(storeKey) ? copySecret(secureCache.get(storeKey)) : initFn());
        };
        cleanups.push(() => {
          secureListeners.add(onSecureChange);
          // A key the build did not know (a component used outside App.js): read it now, unless the
          // user already changed the value.
          if (!secureCache.has(storeKey) && !secureRead.has(storeKey)) {
            readSecure(storeKey).then((loaded) => {
              if (loaded !== undefined && w.prev === fingerprint(start)) show(loaded);
            }).catch((err) => console.warn('[Kreft] ' + ((err && err.message) || err) + ' It starts from its default.'));
          }
          return () => secureListeners.delete(onSecureChange);
        });
      },
      // Kept while the app runs (a tab's sessionStorage in the browser), not written to the device.
      session: (key, initFn, customKey) => {
        const storeKey = customKey || name + '.' + key;
        const start = sessionStore.has(storeKey) ? sessionStore.get(storeKey) : initFn();
        const idx = defineSlot(key, start);
        watchers.push({ get: () => slots[idx], prev: fingerprint(start), prevValue: start, run: (val) => sessionStore.set(storeKey, val) });
      },
      query: (key, initFn) => { defineSlot(key, initFn()); },
      shared: (key, initFn) => {
        if (!sharedStore.has(key)) sharedStore.set(key, initFn());
        sharedProp(key);
      },
      share: (key, initFn) => helpers.shared(key, initFn),
      receive: (key, initFn) => {
        if (!sharedStore.has(key) && initFn) sharedStore.set(key, initFn());
        sharedProp(key);
      },
      use: (key, factoryFn) => {
        if (factoryFn) scope[key] = factoryFn();
        else if (key === 'edge') scope[key] = edge;
        else scope[key] = {};
      },
      load: (key, fetcher) => {
        const slot = { value: null, data: null, loading: true, loaded: false, error: null, reload: null };
        let runId = 0;
        let deps = [];
        const depValues = () => deps.map((k) => scope[k]);
        const w = { get: depValues, prev: undefined, prevValue: undefined, run: () => { start(); } };
        const start = (trackDeps = true) => {
          const id = ++runId;
          slot.loading = true;
          slot.error = null;
          let promise;
          const seen = new Set();
          const outer = tracking;
          if (trackDeps) tracking = seen;
          try { promise = fetcher(); } catch (err) { promise = Promise.reject(err); } finally { tracking = outer; }
          if (trackDeps) {
            deps = Array.from(seen).filter((k) => k !== key);
            const values = depValues();
            w.prev = fingerprint(values);
            w.prevValue = values;
          }
          notify();
          return Promise.resolve(promise).then(
            (data) => {
              if (id !== runId || life.disposed) return data;
              slot.value = data;
              slot.data = data;
              slot.loaded = true;
              return data;
            },
            (err) => {
              if (id !== runId || life.disposed) return undefined;
              // An Error, as in the browser: \`posts.error.message\`, \`.status\`, \`.data\`.
              slot.error = err instanceof Error ? err : new Error(String((err && err.message) || err));
              return undefined;
            }
          ).finally(() => {
            if (id !== runId || life.disposed) return;
            slot.loading = false;
            notify();
          });
        };
        slot.reload = () => start(false);
        scope[key] = slot;
        watchers.push(w);
        cleanups.push(() => { start(); });
      },
      watch: (getter, cb, delayFn, maxFn) => {
        const first = getter();
        const w = { get: getter, prev: fingerprint(first), prevValue: first, run: guard(cb) };
        if (delayFn) {
          // \`watch query after 300ms\` waits until the changes stop; \`at most 5 seconds\` caps the wait.
          const runNow = w.run;
          let timer = null;
          let firstOld;
          let latest;
          let firstAt = 0;
          const fire = () => { clearTimeout(timer); timer = null; runNow(latest, firstOld); };
          w.run = (value, old) => {
            if (timer == null) { firstOld = old; firstAt = Date.now(); } else clearTimeout(timer);
            latest = value;
            let wait = Number(delayFn()) || 0;
            if (maxFn) wait = Math.max(0, Math.min(wait, firstAt + (Number(maxFn()) || 0) - Date.now()));
            timer = setTimeout(fire, wait);
          };
          // A run still waiting runs when the screen goes (a draft is saved), as in the browser.
          unmounts.push(() => { if (timer != null) fire(); });
        }
        watchers.push(w);
      },
      when: (getter, cb) => { watchers.push({ get: getter, prev: false, run: guard(cb), whenOnly: true }); },
      every: (msFn, cb) => { timers.push({ repeat: true, ms: msFn(), cb: guard(cb) }); },
      after: (msFn, cb) => { timers.push({ repeat: false, ms: msFn(), cb: guard(cb) }); },
      on: (event, cb) => {
        if (event === 'ready' || event === 'mount') readyCallbacks.push(guard(cb));
        else if (event === 'destroy' || event === 'unmount' || event === 'leave') unmounts.push(cb);
      },
    };

    setupFn(scope, helpers);
    boxRef.current = { scope, propsRef, timers, cleanups, readyCallbacks, unmounts, life, notify };
  }

  const box = boxRef.current;
  // New props (a parent drew again with other values): a derive that reads a prop must compute again.
  if (box.propsRef.current !== props && !shallowEqual(box.propsRef.current, props)) box.scope.$bump();
  box.propsRef.current = props;

  useEffect(() => {
    const current = boxRef.current;
    current.life.disposed = false;
    const activeTimers = [];
    for (const t of current.timers) {
      const id = t.repeat ? setInterval(t.cb, t.ms) : setTimeout(t.cb, t.ms);
      activeTimers.push({ repeat: t.repeat, id });
    }
    const teardown = [];
    for (const fn of current.cleanups) {
      const res = fn();
      if (typeof res === 'function') teardown.push(res);
    }
    return () => {
      for (const t of activeTimers) (t.repeat ? clearInterval : clearTimeout)(t.id);
      for (const fn of current.unmounts) { try { fn(); } catch (_) { /* keep tearing down */ } }
      for (const fn of teardown) fn();
      current.life.disposed = true;
    };
  }, []);

  // \`on ready\` runs when the screen is shown: on first mount, and again each time a kept tab is shown
  // after being hidden. Leaving the screen tears down what it started, as leaving a page does in the browser.
  useEffect(() => {
    if (!shown) return undefined;
    const current = boxRef.current;
    const teardown = [];
    for (const fn of current.readyCallbacks) {
      const res = fn();
      if (typeof res === 'function') teardown.push(res);
    }
    // \`when\` is checked once on arrival, as in the browser.
    current.notify();
    return () => { for (const fn of teardown) fn(); };
  }, [shown]);

  return box.scope;
}

${tailwindRuntimeSource()}

// The class names of a class value: 'a b', ['a', 'b'] or { a: true, b: false }.
function __classNames(input) {
  const names = [];
  if (!input) return names;
  if (typeof input === 'string') {
    for (const part of input.trim().split(/\\s+/)) if (part) names.push(part);
  } else if (Array.isArray(input)) {
    for (const part of input) if (typeof part === 'string' && part.trim()) names.push(part.trim());
  } else if (typeof input === 'object') {
    for (const k of Object.keys(input)) if (input[k]) names.push(k);
  }
  return names;
}

// withTailwind false (NativeWind builds): only <style> and theme.css classes become styles; __twClasses gives
// NativeWind the rest.
export function __resolveClass(styles, input, themeStyles, withTailwind = true) {
  const names = __classNames(input);
  if (names.length === 0) return null;
  const ordered = twOrder(names);

  const out = [];
  const lookup = (key) => {
    let hit = false;
    if (themeStyles && themeStyles[key]) { out.push(themeStyles[key]); hit = true; }
    if (styles && styles[key]) { out.push(styles[key]); hit = true; }
    if (!hit && withTailwind) { const tw = __tw(key); if (tw) out.push(tw); }
  };
  for (const name of ordered) lookup(name);
  // Match compound selectors like .cat-pill.active when both classes are present.
  for (let i = 0; i < ordered.length; i++) {
    for (let j = i + 1; j < ordered.length; j++) {
      lookup(ordered[i] + '.' + ordered[j]);
      lookup(ordered[j] + '.' + ordered[i]);
    }
  }
  return out.length ? out : null;
}

// NativeWind builds: the className of an element, from its static classes and its class expressions, without
// the classes the file's <style> or theme.css define (those are styles, from __resolveClass).
export function __twClasses(styles, themeStyles, ...inputs) {
  const own = (name) => (styles && styles[name]) || (themeStyles && themeStyles[name]);
  const names = inputs.flatMap(__classNames).filter((name) => !own(name));
  return names.length ? names.join(' ') : undefined;
}

export const __pipes = {
  upper: (v) => String(v ?? '').toUpperCase(),
  lower: (v) => String(v ?? '').toLowerCase(),
  trim: (v) => String(v ?? '').trim(),
  json: (v) => JSON.stringify(v, null, 2),
  default: (v, fallback = '') => (v == null || v === '' ? fallback : v),
  number: (v, digits = 0) => Number(v ?? 0).toFixed(Number(digits)),
  currency: (v, code = 'USD') => {
    const num = Number(v ?? 0);
    try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: code }).format(num); }
    catch (_) { return \`\${code} \${num.toFixed(2)}\`; }
  },
  date: (v) => {
    const d = v instanceof Date ? v : new Date(v);
    return Number.isNaN(d.getTime()) ? String(v ?? '') : d.toLocaleDateString();
  },
};

// The browser's ApiError: \`message\`, \`status\`, \`data\` and the server's field \`errors\`.
export class ApiError extends Error {
  constructor(message, status, data) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
    this.errors = (data && data.errors) || null;
  }
}

let apiConfig = { base: API_BASE, headers: {}, timeout: 30000, token: null };

function queryString(query) {
  const out = [];
  for (const k of Object.keys(query || {})) {
    for (const v of [].concat(query[k])) {
      if (v != null) out.push(encodeURIComponent(k) + '=' + encodeURIComponent(v));
    }
  }
  return out.join('&');
}

// \`token\` is a value or a function, which may return a promise (\`() => secure.get('auth.token')\`);
// \`secureToken: 'auth.token'\` reads it from the Keychain / Keystore before each request.
async function tokenOf(o) {
  const token = o.secureToken ? await secure.get(o.secureToken) : await (typeof o.token === 'function' ? o.token() : o.token);
  if (token == null || token === '') return null;
  if (typeof token !== 'string' && typeof token !== 'number') {
    const from = o.secureToken ? 'secure "' + o.secureToken + '"' : 'the api token';
    throw new ApiError(from + ' holds ' + (Array.isArray(token) ? 'a list' : 'an object') + ', not the token text. '
      + 'Save the token itself, like: secure.set(\\'auth.token\\', data.token)', 0, null);
  }
  return String(token);
}

// "https://host:port" in lower case, without the default port; null for anything else, and for an address
// with a user name ("https://a.com@b.com" goes to b.com). Read by hand: React Native's URL can throw.
function originOf(address) {
  const match = /^(https?):[/][/]([^/?#]*)/i.exec(String(address));
  if (!match) return null;
  if (match[2].includes('@')) return null;
  const scheme = match[1].toLowerCase();
  let host = match[2].toLowerCase();
  const defaultPort = scheme === 'https' ? ':443' : ':80';
  if (host.endsWith(defaultPort)) host = host.slice(0, -defaultPort.length);
  return scheme + '://' + host;
}

// Joins the server's address and a path with one "/", as the browser's api does. Without it, a path like
// "@evil.net/x" or ".evil.net/x" would make another host: "https://api.example.com@evil.net/x".
function joinApiUrl(base, path) {
  if (!base) return String(path);
  return base + '/' + String(path).replace(/^[/]+/, '');
}

// The token goes only to the app's own server. With an address like --api-url, the scheme, host and port are
// compared, not the start of the text: "https://api.example.com.evil.net" starts like the server too.
// Without one (Expo web), a URL counts only when it goes to the page's own origin: "//evil.net/x" does not.
function isOwnServer(url, base) {
  const baseOrigin = originOf(base);
  if (baseOrigin !== null) return originOf(url) === baseOrigin;
  if (typeof location === 'undefined') return false;
  try {
    return new URL(url, location.href).origin === location.origin;
  } catch (_) {
    return false; // not a URL the page can read: keep the token back
  }
}

// Same options as the browser's api: { query, headers, token, secureToken, timeout, signal, base, full }.
async function request(method, path, body, opts = {}) {
  const o = Object.assign({}, apiConfig, opts, { headers: Object.assign({}, apiConfig.headers, opts.headers || {}) });
  const absolute = /^https?:/i.test(String(path));
  const base = String(o.base || '').replace(/[/]+$/, '');
  let url = absolute ? String(path) : joinApiUrl(base, path);
  const qs = queryString(o.query);
  if (qs) url += (url.includes('?') ? '&' : '?') + qs;
  if (!absolute && !base && !/^https?:/i.test(url) && typeof globalThis.document === 'undefined') {
    // A phone has no "same origin": /api/... goes nowhere without the server's address.
    throw new ApiError('No API address for ' + path + ': build with --api-url https://your-server or set PUBLIC_API_URL in .env', 0, null);
  }
  const headers = { Accept: 'application/json' };
  const token = await tokenOf(o);
  // Checked for every URL, relative ones too (see isOwnServer).
  if (token && isOwnServer(url, base)) headers.Authorization = 'Bearer ' + token;
  let payload = body;
  const asIs = body == null || (typeof FormData !== 'undefined' && body instanceof FormData) || typeof body === 'string';
  if (!asIs) { payload = JSON.stringify(body); headers['Content-Type'] = 'application/json'; }
  Object.assign(headers, o.headers);

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  let timedOut = false;
  const timer = controller && o.timeout ? setTimeout(() => { timedOut = true; controller.abort(); }, o.timeout) : null;
  if (controller && o.signal) {
    if (o.signal.aborted) controller.abort();
    else o.signal.addEventListener('abort', () => controller.abort());
  }
  let res;
  try {
    res = await fetch(url, { method, headers, body: payload == null ? undefined : payload, signal: controller ? controller.signal : undefined });
  } catch (err) {
    clearTimeout(timer);
    const wasCancelled = !timedOut && !!err && err.name === 'AbortError';
    const message = timedOut ? 'Request timed out after ' + o.timeout + ' ms'
      : wasCancelled ? 'Request was cancelled'
        : 'Network error: ' + ((err && err.message) || err);
    const apiError = new ApiError(message, 0, null);
    if (wasCancelled) apiError.cancelled = true;
    throw apiError;
  }
  clearTimeout(timer);
  const text = res.status === 204 ? '' : await res.text();
  let data = text || null;
  try { data = text ? JSON.parse(text) : null; } catch (_) { /* plain text response */ }
  if (!res.ok) {
    throw new ApiError((data && typeof data === 'object' && data.message) || (res.status + ' ' + (res.statusText || 'Request failed')), res.status, data);
  }
  return o.full ? { data, status: res.status, headers: res.headers } : data;
}

export const api = {
  get: (path, opts) => request('GET', path, undefined, opts),
  post: (path, body, opts) => request('POST', path, body, opts),
  put: (path, body, opts) => request('PUT', path, body, opts),
  patch: (path, body, opts) => request('PATCH', path, body, opts),
  delete: (path, opts = {}) => request('DELETE', path, opts.body, opts),
  request: (method, path, opts = {}) => request(String(method).toUpperCase(), path, opts.body, opts),
  // api.setup({ base, headers, token: () => session.token, timeout }), or { secureToken: 'auth.token' }
  setup(opts = {}) {
    apiConfig = Object.assign({}, apiConfig, opts, { headers: Object.assign({}, apiConfig.headers, opts.headers || {}) });
    return api;
  },
  get config() { return Object.assign({}, apiConfig); },
};

// Text in a view: an object or an Error must not reach <Text> (React Native throws on an object child).
export function __text(value) {
  if (value == null) return '';
  if (typeof value === 'boolean') return String(value);
  if (typeof value !== 'object') return value;
  if (value instanceof Error) return value.message;
  if (Array.isArray(value)) return value.map((v) => (v != null && typeof v === 'object' ? JSON.stringify(v) : String(v ?? ''))).join(',');
  try { return JSON.stringify(value); } catch (_) { return String(value); }
}

export function __resolveStyle(input) {
  if (!input || typeof input === 'string') return null;
  return input;
}

const modalListeners = new Set();
let toastTimer = null;
const modalState = { alert: null, prompt: null, sheet: null, loading: null, toast: null };
let alertResolver = null;
let promptResolver = null;

function emitModals() {
  const snap = Object.assign({}, modalState);
  for (const fn of modalListeners) fn(snap);
}

export const __modals = {
  get current() { return modalState; },
  subscribe(fn) {
    modalListeners.add(fn);
    return () => modalListeners.delete(fn);
  },
  openAlert(opts) {
    return new Promise((resolve) => {
      alertResolver = resolve;
      modalState.alert = opts;
      emitModals();
    });
  },
  resolveAlert(val) {
    modalState.alert = null;
    emitModals();
    if (alertResolver) { const r = alertResolver; alertResolver = null; r(val); }
  },
  openPrompt(opts) {
    return new Promise((resolve) => {
      promptResolver = resolve;
      modalState.prompt = opts;
      emitModals();
    });
  },
  resolvePrompt(val) {
    modalState.prompt = null;
    emitModals();
    if (promptResolver) { const r = promptResolver; promptResolver = null; r(val); }
  },
  openSheet(opts) {
    modalState.sheet = opts;
    emitModals();
  },
  closeSheet() {
    modalState.sheet = null;
    emitModals();
  },
  setLoading(open, message = 'Loading...') {
    modalState.loading = open ? { open: true, message } : null;
    emitModals();
  },
  showToast(message, optsOrMs = 2400) {
    if (toastTimer) clearTimeout(toastTimer);
    const defaults = scaffoldState.toast || {};
    let cfg;
    if (message && typeof message === 'object') {
      cfg = Object.assign({}, defaults, message);
    } else if (typeof optsOrMs === 'string') {
      cfg = Object.assign({}, defaults, { message: String(message || ''), tone: optsOrMs });
    } else if (optsOrMs && typeof optsOrMs === 'object') {
      cfg = Object.assign({}, defaults, optsOrMs, { message: String(message || '') });
    } else {
      cfg = Object.assign({}, defaults, { message: String(message || ''), duration: typeof optsOrMs === 'number' ? optsOrMs : undefined });
    }
    const ms = Number(cfg.duration || cfg.ms) || 2400;
    modalState.toast = cfg;
    emitModals();
    toastTimer = setTimeout(() => { modalState.toast = null; emitModals(); }, ms);
  },
};

export const edge = {
  db: nativeDb,
  toast: (message, opts) => __modals.showToast(message, opts),
  say: (message, opts) => __modals.showToast(message, opts),
  alert: (title, message = '') => __modals.openAlert(
    typeof title === 'object' ? title : { title: String(title || ''), message: String(message || ''), confirmLabel: 'OK' }
  ),
  confirm: (opts) => __modals.openAlert(
    typeof opts === 'string'
      ? { title: 'Confirm', message: opts, confirmLabel: 'Confirm', cancelLabel: 'Cancel' }
      : Object.assign({ title: 'Confirm', confirmLabel: 'Confirm', cancelLabel: 'Cancel' }, opts)
  ),
  prompt: (opts) => __modals.openPrompt(
    typeof opts === 'string' ? { title: opts } : (opts || { title: 'Input' })
  ),
  sheet: (opts) => __modals.openSheet(opts || { title: '', actions: [] }),
  loading: (open, message = 'Loading...') => __modals.setLoading(Boolean(open), message),
  share: (payload) => Share.share(typeof payload === 'string' ? { message: payload } : payload),
  openUrl: (url) => Linking.openURL(url),
  buzz: () => {},
  setup: (cfg) => {
    if (!cfg) return;
    if (cfg.bg) scaffoldState.updateTheme({ bg: cfg.bg });
    // 'light' or 'dark' status-bar icons; 'auto' (the default) picks them from the colour behind them.
    if (cfg.statusBar) scaffoldState.updateTheme({ statusBar: cfg.statusBar });
    if (cfg.top) scaffoldState.updateTop(cfg.top);
    if (cfg.bottom) scaffoldState.updateBottom(cfg.bottom);
    if (cfg.side || cfg.sidebar) scaffoldState.updateSide(cfg.side || cfg.sidebar);
    if (cfg.toast) scaffoldState.updateToast(cfg.toast);
  },
  title: (title, subtitle) => {
    scaffoldState.updateTop(subtitle !== undefined ? { show: true, title, subtitle } : { show: true, title });
  },
  hideBars: () => {
    scaffoldState.updateTop({ show: false });
    scaffoldState.updateBottom({ show: false });
  },
  showBars: () => {
    scaffoldState.updateTop({ show: true });
    scaffoldState.updateBottom({ show: true });
  },
  setTop: (top) => { if (top) scaffoldState.updateTop(top); },
  setBottom: (bottom) => { if (bottom) scaffoldState.updateBottom(bottom); },
  setSide: (side) => { if (side) scaffoldState.updateSide(side); },
  setToast: (toast) => { if (toast) scaffoldState.updateToast(toast); },
  setTheme: (colors) => { if (colors) scaffoldState.updateTheme(colors); },
};

// Lock pinch, double-tap, and Ctrl/Cmd+wheel zoom when running on Expo Web.
if (typeof document !== 'undefined' && typeof window !== 'undefined' && !window.__kreftExpoZoomLocked) {
  window.__kreftExpoZoomLocked = true;
  try {
    let vp = document.querySelector('meta[name="viewport"]');
    if (!vp) {
      vp = document.createElement('meta');
      vp.name = 'viewport';
      document.head && document.head.appendChild(vp);
    }
    vp.content = 'width=device-width, initial-scale=1, maximum-scale=1, minimum-scale=1, user-scalable=no, viewport-fit=cover';
    if (document.documentElement) document.documentElement.style.touchAction = 'manipulation';
    if (document.body) document.body.style.touchAction = 'manipulation';
    document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });
    document.addEventListener('gesturechange', (e) => e.preventDefault(), { passive: false });
    window.addEventListener('wheel', (e) => { if (e.ctrlKey || e.metaKey) e.preventDefault(); }, { passive: false });
  } catch (_) {}
}
`;
}

module.exports = { runtimeSource };
