// KreftJS <-> Supabase client (works on Web, Mobile Capacitor, and Desktop Tauri/Electron).
// Configure PUBLIC_SUPABASE_URL and PUBLIC_SUPABASE_ANON_KEY in .env.

const env = () => (typeof Kreftjs !== 'undefined' && Kreftjs.env) || {};
const cfg = { url: '', key: '', storageKey: 'kreft:supabase:session' };

function baseUrl() { return String(cfg.url || env().PUBLIC_SUPABASE_URL || '').replace(/\/+$/, ''); }
function anonKey() { return String(cfg.key || env().PUBLIC_SUPABASE_ANON_KEY || ''); }

async function readSession() {
  try {
    const raw = (typeof Kreftjs !== 'undefined' && Kreftjs.native && Kreftjs.native.secure)
      ? await Kreftjs.native.secure.get(cfg.storageKey)
      : (typeof localStorage !== 'undefined' ? localStorage.getItem(cfg.storageKey) : null);
    return raw ? JSON.parse(raw) : null;
  } catch (_) { return null; }
}

async function writeSession(session) {
  const val = session ? JSON.stringify(session) : null;
  try {
    if (typeof Kreftjs !== 'undefined' && Kreftjs.native && Kreftjs.native.secure) {
      if (val) await Kreftjs.native.secure.set(cfg.storageKey, val);
      else await Kreftjs.native.secure.remove(cfg.storageKey);
      return;
    }
    if (typeof localStorage !== 'undefined') {
      if (val) localStorage.setItem(cfg.storageKey, val);
      else localStorage.removeItem(cfg.storageKey);
    }
  } catch (_) {}
}

async function request(method, path, { body, headers = {}, auth = true } = {}) {
  const url = baseUrl() + path;
  if (!baseUrl()) throw new Error('Set PUBLIC_SUPABASE_URL in .env or call supabase.configure({ url, key }).');
  const h = { apikey: anonKey(), 'Content-Type': 'application/json', ...headers };
  if (auth) {
    const session = await readSession();
    const token = (session && session.access_token) || anonKey();
    if (token) h.Authorization = 'Bearer ' + token;
  }
  const nativeApi = typeof Kreftjs !== 'undefined' && Kreftjs.native && Kreftjs.native.isNative && Kreftjs.native.isNative() && Kreftjs.native.api;
  if (nativeApi) {
    const res = await nativeApi.request({ method, url, headers: h, body });
    if (!res.ok) throw new Error((res.data && (res.data.msg || res.data.message || res.data.error_description)) || ('Supabase error ' + res.status));
    return res.data;
  }
  const res = await fetch(url, { method, headers: h, body: body !== undefined ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch (_) { data = text; }
  if (!res.ok) throw new Error((data && (data.msg || data.message || data.error_description)) || ('Supabase error ' + res.status));
  return data;
}

function queryString(params = {}) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null) q.set(k, String(v));
  const s = q.toString();
  return s ? '?' + s : '';
}

export const supabase = {
  configure(opts = {}) { Object.assign(cfg, opts); return supabase; },
  auth: {
    async signUp(email, password, data) {
      const res = await request('POST', '/auth/v1/signup', { body: { email, password, data }, auth: false });
      if (res && res.access_token) await writeSession(res);
      return res;
    },
    async signIn(email, password) {
      const res = await request('POST', '/auth/v1/token?grant_type=password', { body: { email, password }, auth: false });
      if (res && res.access_token) await writeSession(res);
      return res;
    },
    async signOut() {
      try { await request('POST', '/auth/v1/logout'); } catch (_) {}
      await writeSession(null);
    },
    async session() { return readSession(); },
    async user() { return request('GET', '/auth/v1/user'); },
  },
  from(table) {
    const t = '/rest/v1/' + encodeURIComponent(table);
    return {
      select(columns = '*', filter = {}) { return request('GET', t + queryString({ select: columns, ...filter })); },
      insert(row) { return request('POST', t, { body: row, headers: { Prefer: 'return=representation' } }); },
      update(patch, filter = {}) { return request('PATCH', t + queryString(filter), { body: patch, headers: { Prefer: 'return=representation' } }); },
      delete(filter = {}) { return request('DELETE', t + queryString(filter), { headers: { Prefer: 'return=representation' } }); },
    };
  },
  storage: {
    publicUrl(bucket, filePath) {
      return `${baseUrl()}/storage/v1/object/public/${encodeURIComponent(bucket)}/${String(filePath).replace(/^\/+/, '')}`;
    },
    async upload(bucket, filePath, blob, contentType = 'application/octet-stream') {
      const url = `${baseUrl()}/storage/v1/object/${encodeURIComponent(bucket)}/${String(filePath).replace(/^\/+/, '')}`;
      const session = await readSession();
      const token = (session && session.access_token) || anonKey();
      const res = await fetch(url, { method: 'POST', headers: { apikey: anonKey(), Authorization: 'Bearer ' + token, 'Content-Type': contentType }, body: blob });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error((data && data.message) || ('Supabase storage error ' + res.status));
      return data;
    },
  },
  functions: {
    invoke(name, body) { return request('POST', '/functions/v1/' + encodeURIComponent(name), { body: body || {} }); },
  },
};
export default supabase;
