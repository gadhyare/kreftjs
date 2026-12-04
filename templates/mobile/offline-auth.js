/*
 * offline-auth.js: on-device SQLite authentication and user management for `kreft new --mobile --offline --auth`.
 *
 * Uses Kreftjs.native.db (native @capacitor-community/sqlite on Android/iOS, persistent SQLite fallback in the browser)
 * and Kreftjs.native.secure for the active device session, so /login, /register, /dashboard, /users and /profile work
 * 100% offline with zero backend server. Seeds test@example.com / "password" on first run.
 */
(function (global) {
  'use strict';
  const K = global.Kreftjs;
  if (!K || !K.api || !K.native || !K.native.db) return;

  const SESSION_KEY = 'offline_auth_uid';
  const RESET_KEY = 'offline_reset_email';
  const db = K.native.db;
  const secure = K.native.secure;

  function isSingleUserMode() {
    if (global.__KREFT_EMPTY_APP__ || global.__KREFT_SINGLE_USER__) return true;
    const meta = global.document && global.document.querySelector && global.document.querySelector('meta[name="kreft-single-user"]');
    return Boolean(meta && meta.getAttribute && meta.getAttribute('content') === 'true');
  }

  // Pure-JS SHA-256 so salted password hashing works in every WebView and over HTTP LAN previews (no crypto.subtle needed).
  const K256 = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];
  const rotr = (n, x) => (x >>> n) | (x << (32 - n));

  function sha256(ascii) {
    const utf8 = unescape(encodeURIComponent(String(ascii)));
    const words = [];
    for (let i = 0; i < utf8.length; i++) words[i >> 2] |= utf8.charCodeAt(i) << (24 - (i % 4) * 8);
    const bitLen = utf8.length * 8;
    words[bitLen >> 5] |= 0x80 << (24 - (bitLen % 32));
    words[(((bitLen + 64) >> 9) << 4) + 15] = bitLen;
    let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
    let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
    const w = new Array(64);
    for (let i = 0; i < words.length; i += 16) {
      for (let t = 0; t < 16; t++) w[t] = words[i + t] | 0;
      for (let t = 16; t < 64; t++) {
        const s0 = rotr(7, w[t - 15]) ^ rotr(18, w[t - 15]) ^ (w[t - 15] >>> 3);
        const s1 = rotr(17, w[t - 2]) ^ rotr(19, w[t - 2]) ^ (w[t - 2] >>> 10);
        w[t] = (w[t - 16] + s0 + w[t - 7] + s1) | 0;
      }
      let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
      for (let t = 0; t < 64; t++) {
        const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
        const ch = (e & f) ^ (~e & g);
        const t1 = (h + S1 + ch + K256[t] + w[t]) | 0;
        const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + maj) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      h0 = (h0 + a) | 0; h1 = (h1 + b) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0;
      h4 = (h4 + e) | 0; h5 = (h5 + f) | 0; h6 = (h6 + g) | 0; h7 = (h7 + h) | 0;
    }
    return [h0, h1, h2, h3, h4, h5, h6, h7].map((v) => (v >>> 0).toString(16).padStart(8, '0')).join('');
  }

  function randomHex(bytes) {
    const arr = new Uint8Array(bytes);
    if (global.crypto && global.crypto.getRandomValues) global.crypto.getRandomValues(arr);
    else for (let i = 0; i < bytes; i++) arr[i] = Math.floor(Math.random() * 256);
    return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
  }

  function hashPassword(password, salt) {
    let digest = sha256(salt + ':' + String(password));
    for (let i = 0; i < 64; i++) digest = sha256(salt + ':' + digest + ':' + String(password));
    return digest;
  }

  function sameHash(a, b) {
    if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diff === 0;
  }

  function publicUser(row) {
    if (!row) return null;
    return {
      id: Number(row.id),
      name: row.name,
      email: row.email,
      role: row.role || (row.is_admin ? 'admin' : 'user'),
      is_admin: Boolean(Number(row.is_admin)),
      email_verified_at: row.email_verified_at || null,
      created_at: row.created_at || null,
      two_factor_enabled: false,
    };
  }

  let readyPromise = null;
  function ensureAuthDb() {
    if (readyPromise) return readyPromise;
    readyPromise = db.migrate([
      {
        id: '001_offline_users',
        up: 'CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, name TEXT, email TEXT, password_hash TEXT, salt TEXT, role TEXT, is_admin INTEGER, email_verified_at TEXT, created_at TEXT)',
      },
      {
        id: '002_seed_default_user',
        up: async (conn) => {
          if (global.__KREFT_EMPTY_APP__) return;   // one-person app: the owner makes the only account
          const existing = await conn.query('SELECT COUNT(*) AS count FROM users');
          if (existing[0] && Number(existing[0].count) > 0) return;
          const now = new Date().toISOString();
          const salt = randomHex(16);
          await conn.execute(
            'INSERT INTO users (name, email, password_hash, salt, role, is_admin, email_verified_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            ['Test User', 'test@example.com', hashPassword('password', salt), salt, 'admin', 1, now, now]
          );
        },
      },
    ]).catch((err) => { readyPromise = null; throw err; });
    return readyPromise;
  }

  async function currentUser() {
    let uid = await secure.get(SESSION_KEY);
    if (!uid) {
      const savedAuth = K.storage && K.storage.get('store:auth');
      if (savedAuth && savedAuth.user && savedAuth.user.id) {
        uid = String(savedAuth.user.id);
        await secure.set(SESSION_KEY, uid);
      }
    }
    if (!uid) return null;
    const rows = await db.query('SELECT * FROM users WHERE id = ?', [Number(uid)]);
    return rows[0] || null;
  }

  const reply = (status, body) => ({ status, body });
  const unprocessable = (field, msg) => reply(422, { message: msg, errors: { [field]: [msg] } });

  function parseBody(raw) {
    if (!raw) return {};
    if (typeof raw === 'object') return raw;
    try { return JSON.parse(String(raw)); } catch (_) { return {}; }
  }

  async function handleLogin(body) {
    const email = String(body.email || '').trim().toLowerCase();
    const rows = await db.query('SELECT * FROM users WHERE email = ?', [email]);
    const user = rows[0];
    if (!user || !sameHash(hashPassword(String(body.password || ''), user.salt), user.password_hash)) {
      return unprocessable('email', 'These credentials do not match our records.');
    }
    await secure.set(SESSION_KEY, String(user.id));
    return reply(200, { user: publicUser(user) });
  }

  async function handleRegister(body) {
    const name = String(body.name || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (!name) return unprocessable('name', 'The name field is required.');
    if (!email || !email.includes('@')) return unprocessable('email', 'Enter a valid email address.');
    if (password.length < 8) return unprocessable('password', 'The password must be at least 8 characters.');
    if (body.password_confirmation !== undefined && password !== String(body.password_confirmation)) {
      return unprocessable('password', 'The password confirmation does not match.');
    }
    const taken = await db.query('SELECT id FROM users WHERE email = ?', [email]);
    if (taken.length) return unprocessable('email', 'The email has already been taken.');
    const now = new Date().toISOString();
    const salt = randomHex(16);
    const all = await db.query('SELECT COUNT(*) AS count FROM users');
    const firstUser = !all[0] || Number(all[0].count) === 0;
    if (global.__KREFT_EMPTY_APP__ && !firstUser) return reply(403, { message: 'This app already has its user. Log in instead.' });
    const ins = await db.execute(
      'INSERT INTO users (name, email, password_hash, salt, role, is_admin, email_verified_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [name, email, hashPassword(password, salt), salt, firstUser ? 'admin' : 'user', firstUser ? 1 : 0, now, now]
    );
    await secure.set(SESSION_KEY, String(ins.lastId));
    const created = await db.query('SELECT * FROM users WHERE id = ?', [ins.lastId]);
    return reply(201, { user: publicUser(created[0]) });
  }

  async function handlePasswordReset(path, body) {
    const email = String(body.email || '').trim().toLowerCase();
    if (path === '/api/forgot-password') {
      const rows = await db.query('SELECT id FROM users WHERE email = ?', [email]);
      if (!rows.length) return unprocessable('email', 'We could not find an account with that email on this device.');
      await secure.set(RESET_KEY, email);
      const redirect = '/reset-password/offline?email=' + encodeURIComponent(email);
      return reply(200, { message: 'Account found. Choose a new password.', redirect });
    }
    const password = String(body.password || '');
    if (password.length < 8) return unprocessable('password', 'The password must be at least 8 characters.');
    const rows = await db.query('SELECT * FROM users WHERE email = ?', [email]);
    if (!rows[0]) return unprocessable('email', 'We could not find a user with that email address.');
    const salt = randomHex(16);
    await db.execute('UPDATE users SET password_hash = ?, salt = ? WHERE id = ?', [hashPassword(password, salt), salt, rows[0].id]);
    await secure.remove(RESET_KEY);
    await secure.remove(SESSION_KEY);
    return reply(200, { message: 'Your password has been reset.' });
  }

  async function handleProfile(method, path, body, me) {
    if (path === '/api/profile' && method === 'PATCH') {
      const name = String(body.name || me.name).trim();
      const email = String(body.email || me.email).trim().toLowerCase();
      const clash = await db.query('SELECT id FROM users WHERE email = ?', [email]);
      if (clash[0] && Number(clash[0].id) !== Number(me.id)) return unprocessable('email', 'The email has already been taken.');
      await db.execute('UPDATE users SET name = ?, email = ? WHERE id = ?', [name, email, me.id]);
      const fresh = await db.query('SELECT * FROM users WHERE id = ?', [me.id]);
      return reply(200, publicUser(fresh[0]));
    }
    if (path === '/api/password' && method === 'PUT') {
      if (!sameHash(hashPassword(String(body.current_password || ''), me.salt), me.password_hash)) {
        return unprocessable('current_password', 'The provided password does not match your current password.');
      }
      const salt = randomHex(16);
      await db.execute('UPDATE users SET password_hash = ?, salt = ? WHERE id = ?', [hashPassword(String(body.password || ''), salt), salt, me.id]);
      return reply(200, { message: 'Password updated.' });
    }
    if (path === '/api/profile' && method === 'DELETE') {
      if (!sameHash(hashPassword(String(body.password || ''), me.salt), me.password_hash)) {
        return unprocessable('password', 'The password is incorrect.');
      }
      await db.execute('DELETE FROM users WHERE id = ?', [me.id]);
      await secure.remove(SESSION_KEY);
      return reply(200, { deleted: true });
    }
    return null;
  }

  async function handleAdmin(method, path, query, body, me) {
    const all = await db.query('SELECT * FROM users ORDER BY id DESC');
    if (path === '/api/admin/stats' || path === '/api/dashboard') {
      const weekAgo = Date.now() - 7 * 86400000;
      return reply(200, {
        users: all.length,
        admins: all.filter((u) => Number(u.is_admin)).length,
        unverified: all.filter((u) => !u.email_verified_at).length,
        signedIn: 1,
        newThisWeek: all.filter((u) => u.created_at && new Date(u.created_at).getTime() >= weekAgo).length,
        latest: all.slice(0, 8).map(publicUser),
      });
    }
    if (path === '/api/admin/users' && method === 'GET') {
      const q = String(query.get('q') || '').trim().toLowerCase();
      const filtered = q ? all.filter((u) => String(u.name || '').toLowerCase().includes(q) || String(u.email || '').toLowerCase().includes(q)) : all;
      const page = Math.max(1, Number(query.get('page')) || 1);
      const perPage = 15;
      const lastPage = Math.max(1, Math.ceil(filtered.length / perPage));
      const slice = filtered.slice((page - 1) * perPage, page * perPage).map(publicUser);
      return reply(200, { data: slice, total: filtered.length, current_page: page, last_page: lastPage });
    }
    const idMatch = /^\/api\/admin\/users\/(\d+)$/.exec(path);
    if (!idMatch) return null;
    if (!Number(me.is_admin)) return reply(403, { message: 'Only an administrator can manage users.' });
    const targetId = Number(idMatch[1]);
    if (method === 'PATCH') {
      if (body.role !== undefined) await db.execute('UPDATE users SET role = ? WHERE id = ?', [String(body.role), targetId]);
      if (body.is_admin !== undefined) await db.execute('UPDATE users SET is_admin = ? WHERE id = ?', [body.is_admin ? 1 : 0, targetId]);
      const updated = await db.query('SELECT * FROM users WHERE id = ?', [targetId]);
      return updated[0] ? reply(200, publicUser(updated[0])) : reply(404, { message: 'User not found.' });
    }
    if (method === 'DELETE') {
      if (targetId === Number(me.id)) return reply(422, { message: 'You cannot delete your own active account here.' });
      await db.execute('DELETE FROM users WHERE id = ?', [targetId]);
      return reply(204, null);
    }
    return null;
  }

  async function handleOfflineApi(req) {
    let parsedUrl;
    try { parsedUrl = new URL(req.url, (global.location && global.location.origin) || 'http://localhost'); }
    catch (_) { return undefined; }
    const path = parsedUrl.pathname.replace(/\/+$/, '') || '/';
    if (!path.startsWith('/api/')) return undefined;

    try {
      await ensureAuthDb();
      const method = String(req.method || 'GET').toUpperCase();
      const body = parseBody(req.body);

      if (path === '/api/auth/status' && method === 'GET') {
        const countRows = await db.query('SELECT COUNT(*) AS count FROM users');
        const count = countRows[0] ? Number(countRows[0].count) : 0;
        return reply(200, { hasUser: count > 0, singleUser: isSingleUserMode(), offline: true });
      }
      if (path === '/api/login' && method === 'POST') return handleLogin(body);
      if (path === '/api/register' && method === 'POST') return handleRegister(body);
      if (path === '/api/logout' && method === 'POST') { await secure.remove(SESSION_KEY); return reply(204, null); }
      if (path === '/api/forgot-password' || path === '/api/reset-password') return handlePasswordReset(path, body);

      const me = await currentUser();
      if (!me) return reply(401, { message: 'Unauthenticated.' });

      if (path === '/api/user' && method === 'GET') return reply(200, publicUser(me));
      if (path === '/api/confirm-password' && method === 'POST') {
        return sameHash(hashPassword(String(body.password || ''), me.salt), me.password_hash)
          ? reply(200, { confirmed: true })
          : unprocessable('password', 'The password is incorrect.');
      }
      if (path === '/api/email/verify' || path === '/api/email/verification-notification') {
        const now = me.email_verified_at || new Date().toISOString();
        await db.execute('UPDATE users SET email_verified_at = ? WHERE id = ?', [now, me.id]);
        return reply(200, { message: 'Verified on this device.', user: publicUser({ ...me, email_verified_at: now }) });
      }

      const prof = await handleProfile(method, path, body, me);
      if (prof) return prof;

      const adm = await handleAdmin(method, path, parsedUrl.searchParams, body, me);
      if (adm) return adm;

      if (path.startsWith('/api/user/sessions')) {
        return method === 'GET'
          ? reply(200, [{ id: 1, name: 'This device (Offline SQLite)', ip_address: 'on-device', last_used_at: new Date().toISOString(), current: true }])
          : reply(204, null);
      }
      if (path.startsWith('/api/user/tokens')) {
        if (method === 'GET') return reply(200, { abilities: ['read', 'create', 'update', 'delete'], tokens: [] });
        if (method === 'POST') return reply(201, { id: Date.now(), name: String(body.name || 'Device token'), token: 'offline_' + randomHex(16) });
        return reply(204, null);
      }
      if (path.startsWith('/api/user/two-factor')) {
        return reply(422, { message: 'Two-factor authenticator setup is disabled in offline SQLite mode.' });
      }

      return undefined;
    } catch (err) {
      return reply(500, { message: (err && err.message) || 'Offline auth error.' });
    }
  }

  K.api.setup({ handler: handleOfflineApi });
  // tells the starter's no-server guard that /api is answered here, on the phone
  global.__KREFT_LOCAL_API__ = true;
  ensureAuthDb().catch(() => {});
})(typeof window !== 'undefined' ? window : globalThis);
