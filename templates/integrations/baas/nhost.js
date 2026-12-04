// KreftJS <-> Nhost client (Hasura Auth, GraphQL, Storage) for Web, Mobile Capacitor, and Desktop.
// Configure PUBLIC_NHOST_SUBDOMAIN and PUBLIC_NHOST_REGION in .env.

const env = () => (typeof Kreftjs !== 'undefined' && Kreftjs.env) || {};
const cfg = { subdomain: '', region: '', storageKey: 'kreft:nhost:session' };

const serviceUrl = (service) => {
  const sub = String(cfg.subdomain || env().PUBLIC_NHOST_SUBDOMAIN || '');
  const reg = String(cfg.region || env().PUBLIC_NHOST_REGION || '');
  if (!sub) throw new Error('Set PUBLIC_NHOST_SUBDOMAIN in .env or call nhost.configure({ subdomain, region }).');
  return reg ? `https://${sub}.${service}.${reg}.nhost.run` : `https://${sub}.${service}.nhost.run`;
};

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

async function http(method, url, { body, headers = {} } = {}) {
  const h = { 'Content-Type': 'application/json', ...headers };
  const s = await readSession();
  if (s && s.accessToken && !h.Authorization) h.Authorization = 'Bearer ' + s.accessToken;
  const nativeApi = typeof Kreftjs !== 'undefined' && Kreftjs.native && Kreftjs.native.isNative && Kreftjs.native.isNative() && Kreftjs.native.api;
  if (nativeApi) {
    const res = await nativeApi.request({ method, url, headers: h, body });
    if (!res.ok) throw new Error((res.data && res.data.message) || ('Nhost error ' + res.status));
    return res.data;
  }
  const res = await fetch(url, { method, headers: h, body: body !== undefined ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error((data && data.message) || ('Nhost error ' + res.status));
  return data;
}

export const nhost = {
  configure(opts = {}) { Object.assign(cfg, opts); return nhost; },
  auth: {
    async signUp(email, password) {
      const res = await http('POST', serviceUrl('auth') + '/v1/signup/email-password', { body: { email, password } });
      if (res && res.session) await writeSession(res.session);
      return res;
    },
    async signIn(email, password) {
      const res = await http('POST', serviceUrl('auth') + '/v1/signin/email-password', { body: { email, password } });
      if (res && res.session) await writeSession(res.session);
      return res;
    },
    async signOut() { await writeSession(null); },
    async user() { const s = await readSession(); return s ? s.user : null; },
  },
  graphql(query, variables = {}) {
    return http('POST', serviceUrl('graphql') + '/v1', { body: { query, variables } });
  },
  storage: {
    publicUrl(fileId) { return `${serviceUrl('storage')}/v1/files/${encodeURIComponent(fileId)}`; },
  },
};
export default nhost;
