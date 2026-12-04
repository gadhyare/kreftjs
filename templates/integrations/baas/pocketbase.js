// KreftJS <-> PocketBase client (Auth, Collections, Files) for Web, Mobile Capacitor, and Desktop.
// Configure PUBLIC_POCKETBASE_URL in .env.

const env = () => (typeof Kreftjs !== 'undefined' && Kreftjs.env) || {};
const cfg = { url: '', storageKey: 'kreft:pocketbase:auth' };

const baseUrl = () => String(cfg.url || env().PUBLIC_POCKETBASE_URL || '').replace(/\/+$/, '');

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
  if (!baseUrl()) throw new Error('Set PUBLIC_POCKETBASE_URL in .env or call pb.configure({ url }).');
  const h = { 'Content-Type': 'application/json', ...headers };
  const auth = await readAuth();
  if (auth && auth.token) h.Authorization = auth.token;
  const url = baseUrl() + path;
  const nativeApi = typeof Kreftjs !== 'undefined' && Kreftjs.native && Kreftjs.native.isNative && Kreftjs.native.isNative() && Kreftjs.native.api;
  if (nativeApi) {
    const res = await nativeApi.request({ method, url, headers: h, body });
    if (!res.ok) throw new Error((res.data && res.data.message) || ('PocketBase error ' + res.status));
    return res.data;
  }
  const res = await fetch(url, { method, headers: h, body: body !== undefined ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch (_) { data = text; }
  if (!res.ok) throw new Error((data && data.message) || ('PocketBase error ' + res.status));
  return data;
}

export const pb = {
  configure(opts = {}) { Object.assign(cfg, opts); return pb; },
  auth: {
    async signUp(email, password, extra = {}) {
      return request('POST', '/api/collections/users/records', { body: { email, password, passwordConfirm: password, ...extra } });
    },
    async signIn(identity, password, collection = 'users') {
      const res = await request('POST', `/api/collections/${encodeURIComponent(collection)}/auth-with-password`, { body: { identity, password } });
      if (res && res.token) await writeAuth(res);
      return res;
    },
    async signOut() { await writeAuth(null); },
    async user() { const a = await readAuth(); return a ? a.record : null; },
  },
  collection(name) {
    const base = `/api/collections/${encodeURIComponent(name)}/records`;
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
  fileUrl(collection, recordId, filename) {
    return `${baseUrl()}/api/files/${encodeURIComponent(collection)}/${encodeURIComponent(recordId)}/${encodeURIComponent(filename)}`;
  },
};
export default pb;
