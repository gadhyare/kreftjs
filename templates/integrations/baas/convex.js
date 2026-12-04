// KreftJS <-> Convex HTTP client (query, mutation, action) for Web, Mobile Capacitor, and Desktop.
// Configure PUBLIC_CONVEX_URL in .env.

const env = () => (typeof Kreftjs !== 'undefined' && Kreftjs.env) || {};
const cfg = { url: '', token: '' };

const baseUrl = () => String(cfg.url || env().PUBLIC_CONVEX_URL || '').replace(/\/+$/, '');

async function call(kind, fnPath, args = {}) {
  if (!baseUrl()) throw new Error('Set PUBLIC_CONVEX_URL in .env or call convex.configure({ url }).');
  const url = `${baseUrl()}/api/${kind}`;
  const headers = { 'Content-Type': 'application/json' };
  if (cfg.token) headers.Authorization = 'Bearer ' + cfg.token;
  const body = { path: fnPath, args, format: 'json' };
  const nativeApi = typeof Kreftjs !== 'undefined' && Kreftjs.native && Kreftjs.native.isNative && Kreftjs.native.isNative() && Kreftjs.native.api;
  let data;
  if (nativeApi) {
    const res = await nativeApi.request({ method: 'POST', url, headers, body });
    data = res.data;
    if (!res.ok) throw new Error((data && data.errorMessage) || ('Convex error ' + res.status));
  } else {
    const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) });
    data = await res.json().catch(() => null);
    if (!res.ok) throw new Error((data && data.errorMessage) || ('Convex error ' + res.status));
  }
  if (data && data.status === 'error') throw new Error(data.errorMessage || 'Convex function error');
  return data && 'value' in data ? data.value : data;
}

export const convex = {
  configure(opts = {}) { Object.assign(cfg, opts); return convex; },
  setToken(token) { cfg.token = token || ''; },
  query(fnPath, args) { return call('query', fnPath, args); },
  mutation(fnPath, args) { return call('mutation', fnPath, args); },
  action(fnPath, args) { return call('action', fnPath, args); },
};
export default convex;
