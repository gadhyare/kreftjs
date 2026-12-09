/*
 * Whole pages for crawlers and link previews: the server answers them with the page already drawn.
 *
 * A search engine or a chat app that does not run JavaScript would see an empty <div id="app">. For those
 * visitors the server opens the page in a simulated browser (the same one `kreft build --prerender` uses),
 * waits until its data has loaded, and answers with the result. Everyone else gets the normal page.
 *
 *   KREFT_SSR=bots   (default) crawlers and link-preview bots only
 *   KREFT_SSR=all    every visitor (the browser then starts Kreft on top of the drawn page)
 *   KREFT_SSR=off    never
 *   KREFT_SSR_TTL    seconds a drawn page is kept (default 300)
 *
 * Two engines: light (default, bin/ssr/light.js: a small built-in DOM in a fresh sandbox per page, no dependency) and
 * jsdom (KREFT_SSR_ENGINE=jsdom, needs npm i -D jsdom). When a page fails or is too slow, the normal page is sent.
 *
 *   KREFT_SSR_CONCURRENCY  pages drawn at the same time (light: 8, jsdom: 2)
 *
 * A signed-in visitor (the session cookie, a cookie named in KREFT_SSR_COOKIES, or an Authorization header) gets the page drawn with their own data: their headers go
 * with the page's requests to this server, and that page is never cached or shared with anyone else.
 * The JSON answers of the page's GET requests to /api go into the page (<script id="kreft-data">); the browser uses
 * them instead of asking again.
 * If the app answers with its 404 page (errors/404.kreft), the response status is 404 too.
 *
 * The simulated browser asks this same server, so its requests carry a secret User-Agent (new on every start):
 * the server never draws them again, and lets them through the HTTPS redirect.
 */
const crypto = require('crypto');
const fs = require('fs');
const { forgetOldest } = require('./backend/forget-oldest.js');

const BOT = /bot\b|crawl|spider|slurp|facebookexternalhit|facebot|embedly|whatsapp|telegram|twitterbot|linkedinbot|pinterest|discord|slack|skype|vkshare|w3c_validator|lighthouse|bingpreview|google-inspectiontool|duckduckgo|yandex|baidu|applebot|petalbot|semrush|ahrefs|mj12/i;
const ENGINE = () => (String(process.env.KREFT_SSR_ENGINE || 'light').toLowerCase() === 'jsdom' ? 'jsdom' : 'light');
const MAX_ACTIVE_FOR = (engine) => Number(process.env.KREFT_SSR_CONCURRENCY) || (engine === 'jsdom' ? 2 : 8); // pages drawn at the same time
const MAX_WAITING = 20;      // requests waiting for their turn; more than that get the normal page
const WAIT_MS = 15000;       // the longest a request waits for its turn
const DRAW_MS = 15000;       // the longest one page may take
const FAILED_MS = 30000;     // a page that failed is not tried again for this long
const MAX_CACHED = 200;

// the cookies that mean "signed in": the app's session cookie (SESSION_COOKIE, kreft_session by default), and any
// other login cookie named in KREFT_SSR_COOKIES (comma-separated). Any other cookie (analytics, a theme, one made up by
// anyone) is not a login: that visitor gets the shared guest page, so a made-up cookie cannot skip the cache.
function loginCookies() {
  return [process.env.SESSION_COOKIE || 'kreft_session', ...String(process.env.KREFT_SSR_COOKIES || '').split(',')].map((s) => s.trim()).filter(Boolean);
}
function signedIn(h) {
  if (h.authorization) return true;
  const names = loginCookies();
  return String(h.cookie || '').split(';').some((part) => {
    const i = part.indexOf('=');
    return i > 0 && part.slice(i + 1).trim() !== '' && names.includes(part.slice(0, i).trim());
  });
}

// '/posts/café 1' → '/posts/caf%C3%A9%201' (the address the server saw was already decoded)
const encodePath = (p) => p.split('/').map((s) => encodeURIComponent(s)).join('/');
const decode = (p) => { try { return decodeURIComponent(p); } catch (_) { return p; } };
const trimSlash = (p) => (p.length > 1 ? p.replace(/\/+$/, '') : p);

function create({ root, origin, log = () => { }, cached = true, signal = null }) {
  const mode = String(process.env.KREFT_SSR || 'bots').toLowerCase();
  const ttl = cached ? (Number(process.env.KREFT_SSR_TTL) || 300) * 1000 : 0; // kreftjs dev: always the latest files
  const userAgent = 'kreft-ssr/' + crypto.randomBytes(16).toString('hex');
  const cache = new Map();    // address → { at, html, status }
  const failed = new Map();   // address → when it failed
  const inflight = new Map(); // address → the promise of the page being drawn (a second request waits for it)
  const waiting = [];
  let active = 0, jsdom, unavailable = false, light = null;
  const engine = ENGINE();
  const MAX_ACTIVE = MAX_ACTIVE_FOR(engine);

  function load() {
    if (engine === 'light') return true; // built in
    if (jsdom || unavailable) return jsdom;
    try { jsdom = require('./prerender.js').loadJsdom(root); } catch (_) {
      unavailable = true;
      if (mode !== 'off') log('  SSR for crawlers needs jsdom: kreft add -D jsdom (crawlers get the normal page until then)');
    }
    return jsdom;
  }

  // the simulated browser itself (its requests are never drawn, and are let through the HTTPS redirect)
  const isInternal = (req) => req.headers['user-agent'] === userAgent;

  // should this request get a drawn page?
  function wants(req) {
    if (mode === 'off' || req.method !== 'GET' || isInternal(req)) return false;
    return mode === 'all' || BOT.test(String(req.headers['user-agent'] || ''));
  }

  function acquire() {
    if (active < MAX_ACTIVE) { active++; return Promise.resolve(true); }
    if (waiting.length >= MAX_WAITING) return Promise.resolve(false);
    return new Promise((ok) => {
      const w = { ok, timer: setTimeout(() => { waiting.splice(waiting.indexOf(w), 1); ok(false); }, WAIT_MS) };
      waiting.push(w);
    });
  }
  function release() {
    const next = waiting.shift();
    if (next) { clearTimeout(next.timer); next.ok(true); } // the slot passes on
    else active--;
  }

  async function draw(urlPath, search, visitor) {
    const base = origin();
    if (!base) return null;
    if (engine === 'light') {
      const { createLightRenderer, composeLight } = require('./ssr/light.js');
      if (!light) light = createLightRenderer({ origin: base, basePath: '/', maxWait: 5000, userAgent, root });
      const page = await light(encodePath(urlPath) + search, { headers: visitor || {} });
      if (page.shellStatus !== 200 || !page.html || !page.id) return null;
      if (!page.errorStatus && trimSlash(decode(page.path)) !== trimSlash(urlPath)) return null; // the router sent it elsewhere
      const html = composeLight(page.shell, page, urlPath);
      return html ? { html, status: page.errorStatus || 200 } : null;
    }
    const jsdomModule = load();
    const { JSDOM } = jsdomModule;
    const { createRenderer, compose } = require('./prerender.js');
    const render = createRenderer({ jsdom: jsdomModule, origin: base, basePath: '/', maxWait: 5000, userAgent, external: false });
    const encoded = encodePath(urlPath) + search;
    const [page, res] = await Promise.all([
      render(encoded),
      fetch(base + encoded, { headers: { 'User-Agent': userAgent, Accept: 'text/html' } }),
    ]);
    if (res.status !== 200 || !page.html || !page.id) return null; // not a page of the app (or a 404 from seo.js: the plain shell is enough)
    if (!page.errorStatus && trimSlash(decode(page.path)) !== trimSlash(urlPath)) return null; // the router sent it elsewhere
    const doc = compose(JSDOM, await res.text(), page, urlPath);
    return { html: '<!doctype html>\n' + doc.documentElement.outerHTML + '\n', status: page.errorStatus || 200 };
  }

  // { html, status, personal } for a page address, or null (send the normal page)
  // `kreft view:clear` (or optimize:clear) touches the signal file: the next request, in every server process, starts with an
  // empty page cache. Looked at once a second at most, so a busy site does not read the disk on every request.
  const mtimeOf = (f) => { try { return fs.statSync(f).mtimeMs; } catch (_) { return 0; } };
  let signalSeen = signal ? mtimeOf(signal) : 0, signalCheckedAt = 0;
  function followSignal() {
    if (!signal || Date.now() - signalCheckedAt < 1000) return;
    signalCheckedAt = Date.now();
    const m = mtimeOf(signal);
    if (m !== signalSeen) { signalSeen = m; if (cache.size || failed.size) log(`  Pages cleared (kreft view:clear): ${cache.size} cached page${cache.size === 1 ? '' : 's'}`); cache.clear(); failed.clear(); }
  }

  async function render(urlPath, search = '', req = null) {
    if (!load()) return null;
    followSignal();
    const h = (req && req.headers) || {};
    // a signed-in visitor: drawn for them alone, never from or into the shared cache
    if (engine === 'light' && signedIn(h)) {
      const visitor = { cookie: h.cookie, authorization: h.authorization, 'accept-language': h['accept-language'] };
      if (!(await acquire())) return null;
      let timer;
      try {
        const out = await Promise.race([
          draw(urlPath, search, visitor),
          new Promise((_, no) => { timer = setTimeout(() => no(new Error('took longer than ' + DRAW_MS / 1000 + ' s')), DRAW_MS); }),
        ]);
        return out ? { ...out, personal: true } : null;
      } catch (e) {
        log('  SSR ' + urlPath + search + ': ' + String(e && e.message || e).split('\n')[0]);
        return null;
      } finally { clearTimeout(timer); release(); }
    }
    const key = urlPath + search;
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < ttl) return hit;
    if (failed.has(key) && Date.now() - failed.get(key) < FAILED_MS) return hit || null;
    // stale while revalidate (like ISR): an expired page is sent at once, and drawn again in the background for the next visitor
    const stale = hit && ttl > 0 && process.env.KREFT_SSR_STALE !== 'off';
    if (inflight.has(key)) return stale ? hit : inflight.get(key);

    const job = (async () => {
      if (!(await acquire())) return hit || null; // too many waiting: the normal page
      let timer;
      try {
        const out = await Promise.race([
          draw(urlPath, search),
          new Promise((_, no) => { timer = setTimeout(() => no(new Error('took longer than ' + DRAW_MS / 1000 + ' s')), DRAW_MS); }),
        ]);
        if (!out) { failed.set(key, Date.now()); return null; }
        const entry = { at: Date.now(), ...out };
        cache.delete(key);
        cache.set(key, entry);
        if (cache.size > MAX_CACHED) forgetOldest(cache);
        return entry;
      } catch (e) {
        failed.set(key, Date.now());
        log('  SSR ' + key + ': ' + String(e && e.message || e).split('\n')[0]);
        return hit || null;
      } finally {
        clearTimeout(timer);
        release();
        if (failed.size > MAX_CACHED) forgetOldest(failed);
      }
    })();
    inflight.set(key, job);
    const done = job.finally(() => inflight.delete(key));
    if (stale) { done.catch(() => {}); return hit; }
    return done;
  }

  const instance = { wants, render, isInternal, engine, clear: () => { cache.clear(); failed.clear(); } };
  instances.add({ cache, failed });
  return instance;
}

// Pages to draw again (on-demand revalidation): revalidate('/posts/hello'), revalidate('/posts/*'), revalidate('*').
// The next visitor gets a freshly drawn page. Call it from backend code after a change (revalidatePage in kreftjs/server).
// It acts on this server process; with several processes each keeps its own cache for KREFT_SSR_TTL seconds at most.
const instances = new Set();
function revalidate(target = '*') {
  const t = String(target);
  const all = t === '*' || t === '/*';
  const prefix = !all && t.endsWith('/*') ? t.slice(0, -1) : null;
  let n = 0;
  for (const { cache, failed } of instances) {
    for (const key of [...cache.keys()]) {
      const p = key.split('?')[0];
      if (all || (prefix ? p.startsWith(prefix) || p === prefix.slice(0, -1) : trimSlash(p) === trimSlash(t))) { cache.delete(key); failed.delete(key); n++; }
    }
  }
  return n;
}

module.exports = { create, BOT, encodePath, revalidate, signedIn };
