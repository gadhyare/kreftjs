/*
 * The light server renderer: draws a page of a running Kreft app with the small DOM of ./dom.js in a fresh sandbox
 * (node:vm), with no jsdom and no browser. Same result as createRenderer() in ../prerender.js:
 *   { html, id, title, tags, htmlAttrs, path, routes, errorStatus, problems, data }
 *
 * Each page gets its own sandbox, so nothing (stores, the signed-in user, caches) passes from one visitor to the next.
 * The page asks this same server for its files and its API, like a browser would. When the visitor is signed in, their
 * Cookie and Authorization headers go with the requests to this server only, so the page is drawn with their data.
 * `data` holds the JSON answers of the GET requests to /api the page made: they go into the page, and the browser uses
 * them for its first requests instead of asking again (see "data from the server" in kreftjs.js).
 */
'use strict';
const vm = require('vm');
const { parseDocument, Event, CustomEvent } = require('./dom.js');

const noop = () => {};
class NoObserver { constructor() {} observe() {} unobserve() {} disconnect() {} takeRecords() { return []; } }
function memoryStorage() {
  const m = new Map();
  return {
    get length() { return m.size; },
    key: (i) => [...m.keys()][i] ?? null,
    getItem: (k) => (m.has(String(k)) ? m.get(String(k)) : null),
    setItem: (k, v) => { m.set(String(k), String(v)); },
    removeItem: (k) => { m.delete(String(k)); },
    clear: () => m.clear(),
  };
}

// a Location that follows history.pushState / replaceState
function makeLocation(href, onNavigate) {
  let url = new URL(href);
  const loc = {
    get href() { return url.href; }, set href(v) { onNavigate(new URL(v, url).href); },
    get origin() { return url.origin; }, get protocol() { return url.protocol; }, get host() { return url.host; }, get hostname() { return url.hostname; },
    get port() { return url.port; }, get pathname() { return url.pathname; }, get search() { return url.search; }, get hash() { return url.hash; },
    set hash(v) { url = new URL((String(v).startsWith('#') ? '' : '#') + v, url); },
    assign: (v) => onNavigate(new URL(v, url).href), replace: (v) => onNavigate(new URL(v, url).href), reload: noop,
    toString() { return url.href; },
    _set(v) { url = new URL(v, url); },
  };
  return loc;
}

function createLightRenderer({ origin, basePath = '/', maxWait = 5000, userAgent, root = process.cwd() } = {}) {
  let script = null; // kreftjs.js compiled once: each page runs it in its own context
  const esbuild = (() => { try { return require('../deps.js').loadEsbuild(root); } catch (_) { return null; } })();

  return async function render(route, { headers: visitor = {} } = {}) {
    const problems = [];
    const pageUrl = origin + basePath + String(route).replace(/^\//, '');
    const base = new URL(origin);
    let pending = 0, last = Date.now();
    const data = {}; // '/api/posts?page=2' → { status, body }
    const sameOrigin = (u) => { try { return new URL(u).origin === base.origin; } catch (_) { return false; } };
    const timers = new Set();
    let win = null; // the page's window (made below, once the shell has arrived)

    // requests from the page: this server only gets the visitor's login
    async function pageFetch(input, init = {}) {
      const url = new URL(String(input && input.url ? input.url : input), win ? win.location.href : pageUrl).href;
      const method = String(init.method || (input && input.method) || 'GET').toUpperCase();
      if (!sameOrigin(url)) { problems.push('skipped a request to another site while drawing: ' + url); return new Response('', { status: 204 }); }
      const headers = new Headers(init.headers || (input && input.headers) || {});
      if (userAgent) headers.set('User-Agent', userAgent);
      if (visitor.cookie && !headers.has('Cookie')) headers.set('Cookie', visitor.cookie);
      if (visitor.authorization && !headers.has('Authorization')) headers.set('Authorization', visitor.authorization);
      if (visitor['accept-language'] && !headers.has('Accept-Language')) headers.set('Accept-Language', visitor['accept-language']);
      pending++; last = Date.now();
      try {
        const res = await fetch(url, { method, headers, body: init.body, redirect: 'manual' });
        const u = new URL(url);
        const type = res.headers.get('content-type') || '';
        if (method === 'GET' && /^\/api(\/|$)/.test(u.pathname) && /json/i.test(type) && res.status < 400) {
          const text = await res.text();
          if (text.length < 512 * 1024) { try { data[u.pathname + u.search] = { status: res.status, body: JSON.parse(text) }; } catch (_) {} }
          return new Response(text, { status: res.status, headers: res.headers });
        }
        return res;
      } finally { pending--; last = Date.now(); }
    }

    // who this visitor is (the server knows it from the cookie or token; the browser keeps it in its own storage).
    // window.__KREFT_SSR_USER__ lets the app's `auth` store start signed in, so guarded pages are drawn for them.
    let ssrUser;
    if (visitor.cookie || visitor.authorization) {
      try {
        const r = await pageFetch(new URL(process.env.KREFT_SSR_USER_URL || '/api/user', origin).href, { headers: { Accept: 'application/json' } });
        if (r.ok && /json/i.test(r.headers.get('content-type') || '')) { const u = await r.json(); ssrUser = u && u.user ? u.user : u; }
      } catch (_) { /* a guest */ }
    }

    // the page itself (the shell index.html this server sends)
    const shellRes = await fetch(pageUrl, { headers: { 'User-Agent': userAgent || '', Accept: 'text/html' } });
    const shell = await shellRes.text();
    const doc = parseDocument(shell, pageUrl);
    doc._onError = (e) => problems.push(String(e && e.stack || e).split('\n')[0]);

    win = {};
    const location = makeLocation(pageUrl, (href) => { if (sameOrigin(href)) location._set(href); });
    const historyStack = [{ state: null }];
    const history = {
      get length() { return historyStack.length; }, get state() { return historyStack[historyStack.length - 1].state; },
      pushState: (state, _t, url) => { historyStack.push({ state }); if (url != null) location._set(new URL(String(url), location.href).href); },
      replaceState: (state, _t, url) => { historyStack[historyStack.length - 1] = { state }; if (url != null) location._set(new URL(String(url), location.href).href); },
      back: noop, forward: noop, go: noop, scrollRestoration: 'auto',
    };
    const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); try { fn(); } catch (e) { problems.push(String(e && e.message || e)); } }, ms); timers.add(t); return t; };
    Object.assign(win, {
      document: doc, location, history, navigator: { userAgent: userAgent || 'kreft-ssr', language: (visitor['accept-language'] || 'en').split(',')[0], languages: [(visitor['accept-language'] || 'en').split(',')[0]], onLine: true, clipboard: { writeText: async () => {} }, serviceWorker: undefined },
      console: { log: noop, info: noop, debug: noop, warn: (...a) => problems.push(a.join(' ')), error: (...a) => problems.push(a.join(' ')) },
      setTimeout: (fn, ms) => later(fn, ms || 0), clearTimeout: (t) => { clearTimeout(t); timers.delete(t); },
      setInterval: () => 0, clearInterval: noop, // nothing repeats while a page is drawn
      requestAnimationFrame: (fn) => later(() => fn(Date.now()), 16), cancelAnimationFrame: (t) => { clearTimeout(t); timers.delete(t); },
      requestIdleCallback: (fn) => later(() => fn({ timeRemaining: () => 0, didTimeout: true }), 1), cancelIdleCallback: (t) => { clearTimeout(t); timers.delete(t); },
      queueMicrotask, structuredClone, Promise, URL, URLSearchParams, TextEncoder, TextDecoder, AbortController, AbortSignal, Headers, Request, Response, FormData, Blob, atob, btoa, crypto: globalThis.crypto, performance: { now: () => performance.now(), mark: noop, measure: noop },
      Event, CustomEvent, KeyboardEvent: Event, MouseEvent: Event, PopStateEvent: Event, HashChangeEvent: Event, FocusEvent: Event, InputEvent: Event,
      fetch: pageFetch,
      localStorage: memoryStorage(), sessionStorage: memoryStorage(),
      matchMedia: (q) => ({ matches: false, media: q, addEventListener: noop, removeEventListener: noop, addListener: noop, removeListener: noop }),
      getComputedStyle: () => ({ getPropertyValue: () => '' }),
      MutationObserver: NoObserver, IntersectionObserver: NoObserver, ResizeObserver: NoObserver, PerformanceObserver: NoObserver,
      WebSocket: class { constructor() { this.readyState = 3; } send() {} close() {} addEventListener() {} removeEventListener() {} }, // nothing real-time while drawing
      EventSource: class { constructor() { this.readyState = 2; } close() {} addEventListener() {} removeEventListener() {} },
      Image: class { constructor() { this.complete = true; } addEventListener() {} },
      scrollTo: noop, scrollBy: noop, scroll: noop, alert: noop, confirm: () => false, prompt: () => null, open: () => null, print: noop, focus: noop, blur: noop,
      innerWidth: 1280, innerHeight: 800, outerWidth: 1280, outerHeight: 800, devicePixelRatio: 1, scrollX: 0, scrollY: 0, pageXOffset: 0, pageYOffset: 0,
      __KREFT_DEV__: true, // lets the renderer find the app and its router (as with jsdom)
      __KREFT_SSR__: true, // the page knows it is being drawn on the server
      // a page built into its own file: fetched from this server and run in this sandbox
      __kreftLoadScript: async (src) => { const r = await pageFetch(src); if (!r.ok) throw new Error(`could not load ${src} (${r.status})`); run(await r.text(), new URL(src).pathname); },
      __KREFT_SSR_USER__: ssrUser,
    });
    // window events, kept so 'load' and 'DOMContentLoaded' reach the scripts that wait for them
    const winListeners = {};
    win.addEventListener = (t, fn) => { (winListeners[t] || (winListeners[t] = [])).push(fn); };
    win.removeEventListener = (t, fn) => { winListeners[t] = (winListeners[t] || []).filter((f) => f !== fn); };
    win.dispatchEvent = (ev) => { for (const fn of [...(winListeners[ev.type] || [])]) { try { typeof fn === 'function' ? fn.call(win, ev) : fn.handleEvent(ev); } catch (e) { problems.push(String(e && e.message || e)); } } return true; };
    win.window = win; win.self = win; win.globalThis = win; win.top = win; win.parent = win; win.frames = win;
    doc.defaultView = win;
    const ctx = vm.createContext(win, { name: 'kreft-ssr ' + route, codeGeneration: { strings: true, wasm: false } });

    // kreftjs.js sets window.Kreftjs: a page's `import` of a .js module goes through esbuild (as with jsdom), or is skipped
    let K;
    Object.defineProperty(win, 'Kreftjs', {
      configurable: true, enumerable: true, get: () => K,
      set: (v) => { K = v; if (v && typeof v === 'object' && esbuild) v.__import = moduleLoader(win, esbuild); },
    });

    const run = (code, filename) => {
      try {
        if (/(^|\/)(kreftjs|kreft)(\.min)?\.js$/i.test(filename)) {
          if (!script || script.source !== code) script = Object.assign(new vm.Script(code, { filename: 'kreftjs.js' }), { source: code });
          script.runInContext(ctx, { timeout: 2000 });
        } else vm.runInContext(code, ctx, { filename, timeout: 2000 });
      } catch (e) { problems.push(filename + ': ' + String(e && e.message || e).split('\n')[0] + (process.env.KREFT_SSR_DEBUG ? '\n' + (e && e.stack) : '')); }
    };

    try {
      // the scripts of the page, in order (classic ones; modules and JSON blocks are left to the browser)
      for (const s of doc.querySelectorAll('script')) {
        const type = (s.getAttribute('type') || '').toLowerCase();
        if (type && !/^(text|application)\/(javascript|ecmascript)$/.test(type)) continue;
        const src = s.getAttribute('src');
        if (src) {
          const url = new URL(src, doc.baseURI).href;
          if (!sameOrigin(url)) { problems.push('skipped a script from another site: ' + url); continue; }
          const r = await pageFetch(url);
          if (!r.ok) { problems.push(`script ${src}: ${r.status}`); continue; }
          run(await r.text(), new URL(url).pathname);
        } else run(s.textContent, route + ' (inline script)');
      }
      doc.readyState = 'interactive';
      doc.dispatchEvent(new Event('DOMContentLoaded', { bubbles: true }));
      doc.readyState = 'complete';
      win.dispatchEvent(new Event('load'));

      // wait until the page has loaded what it needs (nothing new for a moment)
      const started = Date.now();
      while (Date.now() - started < maxWait && (pending > 0 || Date.now() - last < 60)) await new Promise((r) => setTimeout(r, 10));
      await new Promise((r) => setTimeout(r, 20));

      const Kreftjs = win.Kreftjs;
      const rootInst = Kreftjs && Kreftjs.__devtools && Kreftjs.__devtools.instances().find((i) => !i.parent);
      const container = rootInst && rootInst.hot && rootInst.hot.start().parentNode;
      const router = rootInst && rootInst.appContext && rootInst.appContext.config.globals.$router;
      const { seoTags } = require('../prerender.js');
      return {
        problems,
        data,
        path: router ? router.route.path : route,
        errorStatus: router && router.route.error ? Number(router.route.error.status) || 500 : 0,
        title: doc.title,
        tags: seoTags(doc, origin),
        htmlAttrs: ['lang', 'dir', 'data-kreft-orig-lang', 'data-kreft-orig-dir'].filter((a) => doc.documentElement.hasAttribute(a)).map((a) => [a, doc.documentElement.getAttribute(a)]),
        html: container ? container.innerHTML : null,
        id: container && container.getAttribute('id'),
        routes: router ? router.routes.filter((r) => !/[:*]/.test(r.path) && !r.redirect && r.component).map((r) => r.path) : [],
        shell,
        shellStatus: shellRes.status,
        user: ssrUser,
      };
    } finally {
      for (const t of timers) clearTimeout(t); // nothing of this page keeps running
      timers.clear();
    }
  };
}

// `import x from './chart.js'` in a .kreft file: the module, as CommonJS, from this server (like ../prerender.js)
function moduleLoader(w, esbuild) {
  const cache = new Map();
  function load(url) {
    if (cache.has(url)) return cache.get(url);
    const p = (async () => {
      const res = await w.fetch(url);
      if (!res.ok) throw new Error(`could not load the module ${url} (${res.status})`);
      if (/\.json(?:[?#].*)?$/i.test(url)) {
        const data = await res.json();
        const mod = data && typeof data === 'object' && !Array.isArray(data) ? { ...data, default: data } : { default: data };
        Object.defineProperty(mod, '__esModule', { value: true });
        return mod;
      }
      const code = esbuild.transformSync(await res.text(), { format: 'cjs', loader: 'js', target: 'es2020', logLevel: 'silent' }).code;
      const deps = {};
      for (const m of code.matchAll(/\brequire\((["'])([^"']+)\1\)/g)) deps[m[2]] = await load(new URL(m[2], url).href);
      const module = { exports: {} };
      const require = (spec) => { if (spec in deps) return deps[spec]; throw new Error(`${url} imports "${spec}", which could not be loaded on the server`); };
      vm.runInContext(`(function (module, exports, require) {\n${code}\n})`, vm.isContext(w) ? w : vm.createContext(w))(module, module.exports, require);
      return module.exports;
    })();
    cache.set(url, p);
    return p;
  }
  return load;
}

// JSON that can sit inside <script>: no "</" that could end it early, no HTML comment openers, no line separators
const safeJson = (v) => JSON.stringify(v).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

// the original page with the drawn view inside the app element, the data the browser reuses, and the page's tags
function composeLight(original, page, route) {
  const { parseDocument: parse } = require('./dom.js');
  const { applyTags } = require('../prerender.js');
  const doc = parse(original, 'http://localhost' + route);
  const el = doc.getElementById(page.id);
  if (!el) return null;
  const source = doc.createElement('template');
  source.setAttribute('data-kreft-ssg-source', '');
  source.innerHTML = el.innerHTML; // the app's own in-page view, if it has one
  el.innerHTML = page.html;
  el.setAttribute('data-kreft-ssg', '');
  el.setAttribute('data-kreft-ssr', ''); // drawn for this request (not at build time)
  el.removeAttribute('k-cloak');
  el.parentNode.insertBefore(source, el.nextSibling);
  // the signed-in visitor, for the browser's own `auth` store (the page is sent to them alone: private, no-store)
  if (page.user) {
    const s = doc.createElement('script');
    s.appendChild(doc.createTextNode('window.__KREFT_SSR_USER__ = ' + safeJson(page.user) + ';'));
    doc.head.insertBefore(s, doc.head.firstChild);
  }
  if (page.data && Object.keys(page.data).length) {
    const s = doc.createElement('script');
    s.setAttribute('type', 'application/json');
    s.setAttribute('id', 'kreft-data');
    // inside <script>: no "</" that could end it early, no HTML comment openers
    s.appendChild(doc.createTextNode(safeJson(page.data)));
    el.parentNode.insertBefore(s, source.nextSibling);
  }
  if (page.title) { const t = doc.querySelector('title'); if (t && !t.hasAttribute('data-kreft-orig')) t.setAttribute('data-kreft-orig', t.textContent); doc.title = page.title; } // the app's own title stays known
  if (applyTags) applyTags(doc, page.tags, route === '/');
  for (const [a, v] of page.htmlAttrs) doc.documentElement.setAttribute(a, v);
  if (route !== '/' && !doc.querySelector('base')) {
    const b = doc.createElement('base');
    b.setAttribute('href', '/');
    doc.head.insertBefore(b, doc.head.firstChild);
  }
  return '<!doctype html>\n' + doc.documentElement.outerHTML + '\n';
}

module.exports = { createLightRenderer, composeLight };
