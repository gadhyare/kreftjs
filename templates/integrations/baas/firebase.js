// KreftJS <-> Firebase client (Auth, Firestore, Realtime DB, Storage) for Web, Mobile Capacitor, and Desktop.
// Configure PUBLIC_FIREBASE_API_KEY and PUBLIC_FIREBASE_PROJECT_ID in .env.

const env = () => (typeof Kreftjs !== 'undefined' && Kreftjs.env) || {};
const cfg = { apiKey: '', projectId: '', databaseUrl: '', storageBucket: '', storageKey: 'kreft:firebase:session' };

const apiKey = () => String(cfg.apiKey || env().PUBLIC_FIREBASE_API_KEY || '');
const projectId = () => String(cfg.projectId || env().PUBLIC_FIREBASE_PROJECT_ID || '');
const databaseUrl = () => String(cfg.databaseUrl || env().PUBLIC_FIREBASE_DATABASE_URL || '').replace(/\/+$/, '');
const storageBucket = () => String(cfg.storageBucket || env().PUBLIC_FIREBASE_STORAGE_BUCKET || (projectId() ? projectId() + '.appspot.com' : ''));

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
  const nativeApi = typeof Kreftjs !== 'undefined' && Kreftjs.native && Kreftjs.native.isNative && Kreftjs.native.isNative() && Kreftjs.native.api;
  if (nativeApi) {
    const res = await nativeApi.request({ method, url, headers: h, body });
    if (!res.ok) throw new Error((res.data && res.data.error && res.data.error.message) || ('Firebase error ' + res.status));
    return res.data;
  }
  const res = await fetch(url, { method, headers: h, body: body !== undefined ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error((data && data.error && data.error.message) || ('Firebase error ' + res.status));
  return data;
}

function toFsValue(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(toFsValue) } };
  if (typeof v === 'object') return { mapValue: { fields: toFsFields(v) } };
  return { stringValue: String(v) };
}
function toFsFields(obj = {}) {
  const out = {};
  for (const [k, v] of Object.entries(obj)) out[k] = toFsValue(v);
  return out;
}
function fromFsValue(v) {
  if (!v || typeof v !== 'object') return null;
  if ('stringValue' in v) return v.stringValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('nullValue' in v) return null;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(fromFsValue);
  if ('mapValue' in v) return fromFsFields(v.mapValue.fields || {});
  return null;
}
function fromFsFields(fields = {}) {
  const out = {};
  for (const [k, v] of Object.entries(fields)) out[k] = fromFsValue(v);
  return out;
}
function fromDoc(doc) {
  if (!doc || !doc.name) return null;
  return { id: doc.name.split('/').pop(), ...fromFsFields(doc.fields || {}) };
}

async function authHeaders() {
  const session = await readSession();
  return session && session.idToken ? { Authorization: 'Bearer ' + session.idToken } : {};
}

export const firebase = {
  configure(opts = {}) { Object.assign(cfg, opts); return firebase; },
  auth: {
    async signUp(email, password) {
      const url = `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${encodeURIComponent(apiKey())}`;
      const res = await http('POST', url, { body: { email, password, returnSecureToken: true } });
      await writeSession(res);
      return res;
    },
    async signIn(email, password) {
      const url = `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(apiKey())}`;
      const res = await http('POST', url, { body: { email, password, returnSecureToken: true } });
      await writeSession(res);
      return res;
    },
    async signOut() { await writeSession(null); },
    async session() { return readSession(); },
  },
  collection(name) {
    const base = () => `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId())}/databases/(default)/documents/${encodeURIComponent(name)}`;
    return {
      async list() {
        const res = await http('GET', base(), { headers: await authHeaders() });
        return ((res && res.documents) || []).map(fromDoc);
      },
      async get(id) {
        const res = await http('GET', base() + '/' + encodeURIComponent(id), { headers: await authHeaders() });
        return fromDoc(res);
      },
      async add(data) {
        const res = await http('POST', base(), { body: { fields: toFsFields(data) }, headers: await authHeaders() });
        return fromDoc(res);
      },
      async set(id, data) {
        const res = await http('PATCH', base() + '/' + encodeURIComponent(id), { body: { fields: toFsFields(data) }, headers: await authHeaders() });
        return fromDoc(res);
      },
      async delete(id) {
        await http('DELETE', base() + '/' + encodeURIComponent(id), { headers: await authHeaders() });
        return true;
      },
    };
  },
  rtdb: {
    async get(p) {
      const s = await readSession();
      const q = s && s.idToken ? `?auth=${encodeURIComponent(s.idToken)}` : '';
      return http('GET', `${databaseUrl()}/${String(p).replace(/^\/+/, '')}.json${q}`);
    },
    async set(p, data) {
      const s = await readSession();
      const q = s && s.idToken ? `?auth=${encodeURIComponent(s.idToken)}` : '';
      return http('PUT', `${databaseUrl()}/${String(p).replace(/^\/+/, '')}.json${q}`, { body: data });
    },
    async remove(p) {
      const s = await readSession();
      const q = s && s.idToken ? `?auth=${encodeURIComponent(s.idToken)}` : '';
      return http('DELETE', `${databaseUrl()}/${String(p).replace(/^\/+/, '')}.json${q}`);
    },
  },
  storage: {
    publicUrl(filePath) {
      return `https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(storageBucket())}/o/${encodeURIComponent(filePath)}?alt=media`;
    },
  },
};
export default firebase;
