// KreftJS <-> Directus client (Auth, Items CRUD, Files) for Web, Mobile Capacitor, and Desktop.
// Configure PUBLIC_DIRECTUS_URL in .env.

const env = () => (typeof Kreftjs !== 'undefined' && Kreftjs.env) || {};
const cfg = { url: '', storageKey: 'kreft:directus:auth' };

const baseUrl = () => String(cfg.url || env().PUBLIC_DIRECTUS_URL || '').replace(/\/+$/, '');

async function readAuth() {
  try {
    const raw = (typeof Kreftjs !== 'undefined' && Kreftjs.native && Kreftjs.native.secure)
      ? await Kreftjs.native.secure.get(cfg.storageKey)
      : (typeof localStorage !== 'undefined' ? localStorage.getItem(cfg.storageKey) : null);
    return raw ? JSON.parse(raw) : null;
  } catch (_) { return null; }
}

async function writeAuth(data) {
  const val = data ? JSON.stringify(data) : null;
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

async function request(method, path, { body, headers = {} } = {}) {
  if (!baseUrl()) throw new Error('Set PUBLIC_DIRECTUS_URL in .env or call directus.configure({ url }).');
  const h = { 'Content-Type': 'application/json', ...headers };
  const auth = await readAuth();
  if (auth && auth.access_token) h.Authorization = 'Bearer ' + auth.access_token;
  const url = baseUrl() + path;
  const nativeApi = typeof Kreftjs !== 'undefined' && Kreftjs.native && Kreftjs.native.isNative && Kreftjs.native.isNative() && Kreftjs.native.api;
  if (nativeApi) {
    const res = await nativeApi.request({ method, url, headers: h, body });
    if (!res.ok) throw new Error((res.data && res.data.errors && res.data.errors[0] && res.data.errors[0].message) || ('Directus error ' + res.status));
    return res.data && 'data' in res.data ? res.data.data : res.data;
  }
  const res = await fetch(url, { method, headers: h, body: body !== undefined ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch (_) { data = text; }
  if (!res.ok) throw new Error((data && data.errors && data.errors[0] && data.errors[0].message) || ('Directus error ' + res.status));
  return data && 'data' in data ? data.data : data;
}

export const directus = {
  configure(opts = {}) { Object.assign(cfg, opts); return directus; },
  auth: {
    async signIn(email, password) {
      const data = await request('POST', '/auth/login', { body: { email, password } });
      if (data && data.access_token) await writeAuth(data);
      return data;
    },
    async signOut() { await writeAuth(null); },
    user() { return request('GET', '/users/me'); },
  },
  items(collection) {
    const base = '/items/' + encodeURIComponent(collection);
    return {
      list(params = {}) {
        const q = new URLSearchParams(params).toString();
        return request('GET', base + (q ? '?' + q : ''));
      },
      get(id) { return request('GET', base + '/' + encodeURIComponent(id)); },
      create(data) { return request('POST', base, { body: data }); },
      update(id, data) { return request('PATCH', base + '/' + encodeURIComponent(id), { body: data }); },
      delete(id) { return request('DELETE', base + '/' + encodeURIComponent(id)); },
    };
  },
  fileUrl(id) { return `${baseUrl()}/assets/${encodeURIComponent(id)}`; },
};
export default directus;
