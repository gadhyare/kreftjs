/*
 * .env files and environment management.
 *
 *   # .env  (never sent to the browser, never copied by kreft build)
 *   APP_NAME="My shop"
 *   DATABASE_URL=sqlite:database/app.db
 *   MAIL_PASSWORD=secret
 *   PUBLIC_APP_NAME=${APP_NAME}            ← PUBLIC_ values also reach the browser: env.PUBLIC_APP_NAME
 *
 * Read by kreft dev, kreft serve, kreft build and kreft db. Values already set in the real environment win,
 * so a server can override the file. In server/*.js: process.env.MAIL_PASSWORD (or ctx.env).
 */
const fs = require('fs');
const path = require('path');

const PUBLIC = /^PUBLIC_/;
const KREFT_ENV_KEY = /^(APP_|DATABASE_URL$|DB_|MAIL_|REDIS_|QUEUE_|CACHE_|BROADCAST_|FILESYSTEM_|SESSION_|AUTH_|LOGIN_|TWO_FACTOR_|LOG_|SHIELD$|TRUSTED_PROXIES|FORCE_HTTPS$|CONTENT_SECURITY_POLICY$|HEALTH_PATH$|KREFT_|PORT$|HOST$|PUBLIC_)/;
const fromFile = new Set(); // keys this file set (so a changed file can update them)
const isBadKey = (k) => k === '__proto__' || k === 'constructor' || k === 'prototype';

// Strip outer whitespace and one matching pair of quotes (host panels often save pasted quotes verbatim).
function cleanValue(value) {
  if (typeof value !== 'string') return value;
  const s = value.trim();
  if (s.length >= 2 && ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'")))) {
    return s.slice(1, -1);
  }
  return s;
}

// Clean quoted Kreft settings set by hosting panels and expand ${VAR} inside PUBLIC_* keys.
function normalizeEnv(target = process.env) {
  for (const key of Object.keys(target)) {
    if (isBadKey(key) || !KREFT_ENV_KEY.test(key) || typeof target[key] !== 'string') continue;
    target[key] = cleanValue(target[key]);
  }
  for (const key of Object.keys(target)) {
    if (isBadKey(key) || !PUBLIC.test(key) || typeof target[key] !== 'string') continue;
    if (!target[key].includes('${')) continue;
    target[key] = target[key].replace(/\$\{([A-Za-z_][\w]*)(?::-([^}]*))?\}/g, (_, name, def) => {
      if (isBadKey(name) || !Object.prototype.hasOwnProperty.call(target, name)) return def != null ? def : '';
      const v = target[name];
      if (v != null && v !== '') return v;
      return def != null ? def : '';
    });
  }
  return target;
}

function stripClosingQuote(body, q) {
  const lastNl = body.lastIndexOf('\n');
  const tail = body.slice(lastNl + 1);
  for (let i = 0; i < tail.length; i++) {
    if (tail[i] === '\\') { i++; continue; }
    if (tail[i] === q) {
      const rest = tail.slice(i + 1).trimStart();
      if (rest === '' || rest.startsWith('#')) {
        return body.slice(0, lastNl + 1 + i);
      }
    }
  }
  return null;
}

function parse(text) {
  const out = {};
  const lines = String(text || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^\s*(?:export\s+)?([A-Za-z_][\w.-]*)\s*=\s*(.*)$/);
    if (!m) continue; // blank lines, # comments, anything else
    const key = m[1];
    if (isBadKey(key)) continue;
    let value = m[2];
    const q = value[0];
    if (q === '"' || q === "'" || q === '`') {
      // quoted: may run over several lines; the quote must be closed
      let body = value.slice(1);
      let closed = stripClosingQuote(body, q);
      while (closed === null && i + 1 < lines.length) {
        body += '\n' + lines[++i];
        closed = stripClosingQuote(body, q);
      }
      if (closed !== null) body = closed;
      if (q === '"') body = body.replace(/\\n/g, '\n').replace(/\\r/g, '\r').replace(/\\t/g, '\t').replace(/\\"/g, '"').replace(/\\\\/g, '\\');
      out[key] = { value: body, expand: q !== "'" }; // 'single quotes' are taken as they are
    } else {
      out[key] = { value: value.replace(/\s+#.*$/, '').trim(), expand: true };
    }
  }
  return out;
}

// ${NAME} and defined $NAME expand; an unknown unbraced $word (such as in a password) stays as written
function expand(value, vars) {
  return value.replace(/\\\$/g, '\u0000').replace(/\$\{([A-Za-z_][\w]*)(?::-([^}]*))?\}|\$([A-Za-z_]\w*)/g, (match, a, def, b) => {
    const name = a || b;
    const v = vars[name];
    if (v != null && v !== '') return v;
    if (def != null) return def;
    return a ? '' : match;
  }).replace(/\u0000/g, '$');
}

// reads <dir>/.env (or .env.production in production) into process.env; returns the file's path, or null when there is none
function loadEnv(dir, { production = false } = {}) {
  const isProd = Boolean(production || process.env.APP_ENV === 'production' || process.env.NODE_ENV === 'production');
  let file = path.join(dir, '.env');
  if (!fs.existsSync(file)) {
    const prodFile = path.join(dir, '.env.production');
    if (!isProd || !fs.existsSync(prodFile)) return null;
    file = prodFile;
  }
  let raw;
  try {
    raw = fs.readFileSync(file, 'utf8');
  } catch (e) {
    if (e && (e.code === 'EACCES' || e.code === 'EPERM')) {
      throw new Error(`Cannot read ${file} (permission denied). Make it readable by this process, e.g. chmod 640 ${file}`);
    }
    throw e;
  }
  const parsed = parse(raw);
  const vars = { ...process.env };
  for (const key of fromFile) delete vars[key]; // a reload: the file's old values don't count
  for (const [key, { value, expand: ex }] of Object.entries(parsed)) {
    const v = ex ? expand(value, vars) : value;
    const fromOutside = key in process.env && process.env[key] !== '' && !fromFile.has(key);
    if (!fromOutside) { process.env[key] = v; fromFile.add(key); }
    vars[key] = process.env[key];
  }
  for (const key of [...fromFile]) if (!(key in parsed)) { delete process.env[key]; fromFile.delete(key); } // removed from the file
  return file;
}

// only PUBLIC_ values: what the browser may see
function publicEnv() {
  const out = {};
  Object.keys(process.env).filter((k) => PUBLIC.test(k)).sort().forEach((k) => { out[k] = process.env[k]; });
  return out;
}
// a <script> that gives the page Kreftjs.env (the JSON can't close the tag)
const envScript = (obj) => `window.__KREFT_ENV__ = ${JSON.stringify(obj).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, (c) => '\\u' + c.charCodeAt(0).toString(16))};`;

// --api-url of the app builds (mobile, HarmonyOS, extension): the server the app talks to, kept in .env as PUBLIC_API_URL
// so the next build uses it too. The address must be a full http(s) address.
function setApiUrl(root, url) {
  if (!/^https?:\/\/[^\s]+$/i.test(url)) { console.error('  --api-url must be a full address, like https://api.example.com'); process.exit(1); }
  const file = path.join(root, '.env');
  let txt = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const line = 'PUBLIC_API_URL=' + url;
  txt = /^PUBLIC_API_URL=.*$/m.test(txt) ? txt.replace(/^PUBLIC_API_URL=.*$/m, line) : txt + (txt && !txt.endsWith('\n') ? '\n' : '') + line + '\n';
  fs.writeFileSync(file, txt);
  console.log('  PUBLIC_API_URL=' + url + ' (in .env)');
  // A PUBLIC_API_URL set in the terminal would win over .env when the site is built. The address given on the command line is the one to use.
  if (process.env.PUBLIC_API_URL && process.env.PUBLIC_API_URL !== url) console.log(`  Note: this terminal has PUBLIC_API_URL=${process.env.PUBLIC_API_URL}. The address you gave is used instead.`);
  process.env.PUBLIC_API_URL = url;
}

module.exports = { loadEnv, parse, publicEnv, envScript, cleanValue, normalizeEnv, setApiUrl };
