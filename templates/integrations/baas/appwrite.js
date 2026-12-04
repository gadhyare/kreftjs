// KreftJS <-> Appwrite client (Auth, Databases, Storage) for Web, Mobile Capacitor, and Desktop.
// Configure PUBLIC_APPWRITE_ENDPOINT and PUBLIC_APPWRITE_PROJECT_ID in .env.

const env = () => (typeof Kreftjs !== 'undefined' && Kreftjs.env) || {};
const cfg = { endpoint: '', projectId: '' };

const endpoint = () => String(cfg.endpoint || env().PUBLIC_APPWRITE_ENDPOINT || '').replace(/\/+$/, '');
const projectId = () => String(cfg.projectId || env().PUBLIC_APPWRITE_PROJECT_ID || '');

async function request(method, path, { body, headers = {} } = {}) {
  if (!endpoint()) throw new Error('Set PUBLIC_APPWRITE_ENDPOINT in .env or call appwrite.configure({ endpoint, projectId }).');
  const url = endpoint() + path;
  const h = { 'X-Appwrite-Project': projectId(), 'Content-Type': 'application/json', ...headers };
  const nativeApi = typeof Kreftjs !== 'undefined' && Kreftjs.native && Kreftjs.native.isNative && Kreftjs.native.isNative() && Kreftjs.native.api;
  if (nativeApi) {
    const res = await nativeApi.request({ method, url, headers: h, body });
    if (!res.ok) throw new Error((res.data && res.data.message) || ('Appwrite error ' + res.status));
    return res.data;
  }
  const res = await fetch(url, { method, headers: h, credentials: 'include', body: body !== undefined ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch (_) { data = text; }
  if (!res.ok) throw new Error((data && data.message) || ('Appwrite error ' + res.status));
  return data;
}

export const appwrite = {
  configure(opts = {}) { Object.assign(cfg, opts); return appwrite; },
  auth: {
    signUp(email, password, name = '', userId = 'unique()') {
      return request('POST', '/account', { body: { userId, email, password, name } });
    },
    signIn(email, password) {
      return request('POST', '/account/sessions/email', { body: { email, password } });
    },
    signOut() { return request('DELETE', '/account/sessions/current'); },
    user() { return request('GET', '/account'); },
  },
  db(databaseId, collectionId) {
    const base = `/databases/${encodeURIComponent(databaseId)}/collections/${encodeURIComponent(collectionId)}/documents`;
    return {
      list() { return request('GET', base); },
      get(id) { return request('GET', base + '/' + encodeURIComponent(id)); },
      create(data, documentId = 'unique()') { return request('POST', base, { body: { documentId, data } }); },
      update(id, data) { return request('PATCH', base + '/' + encodeURIComponent(id), { body: { data } }); },
      delete(id) { return request('DELETE', base + '/' + encodeURIComponent(id)); },
    };
  },
  storage: {
    viewUrl(bucketId, fileId) {
      return `${endpoint()}/storage/buckets/${encodeURIComponent(bucketId)}/files/${encodeURIComponent(fileId)}/view?project=${encodeURIComponent(projectId())}`;
    },
  },
};
export default appwrite;
