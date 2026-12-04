'use strict';
// Cross-platform BaaS integrations (Supabase, Firebase, Appwrite, PocketBase, Nhost, Convex, Directus)
// across Web, Mobile (Capacitor), and Desktop (Tauri/Electron).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { spawnSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const CLI = path.join(ROOT, 'bin', 'kreftjs.js');
const { BAAS_PROVIDERS } = require('../bin/integrations/baas.js');

function makeApp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-baas-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dir, 'frontend'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'baas-app' }));
  fs.writeFileSync(path.join(dir, 'frontend', 'index.html'), '<!doctype html><div id="app"></div>');
  fs.writeFileSync(path.join(dir, '.env.example'), 'APP_NAME=Test\n');
  return dir;
}

test('kreft add <provider> scaffolds every BaaS client, updates .env.example, and keeps edits without --force', (t) => {
  const dir = makeApp(t);
  for (const [key, spec] of Object.entries(BAAS_PROVIDERS)) {
    const r = spawnSync(process.execPath, [CLI, 'add', key], { cwd: dir, encoding: 'utf8' });
    assert.equal(r.status, 0, key + ': ' + r.stdout + r.stderr);
    const dest = path.join(dir, 'frontend', 'lib', spec.file);
    assert.ok(fs.existsSync(dest), `${spec.file} created`);
    const env = fs.readFileSync(path.join(dir, '.env.example'), 'utf8');
    assert.ok(env.includes(spec.envKey + '='), `${spec.envKey} added to .env.example`);

    // Second run without --force preserves developer edits
    fs.appendFileSync(dest, '\n// custom edit\n');
    const r2 = spawnSync(process.execPath, [CLI, 'add', key], { cwd: dir, encoding: 'utf8' });
    assert.equal(r2.status, 0);
    assert.ok(fs.readFileSync(dest, 'utf8').includes('// custom edit'), `${spec.file} preserved without --force`);
  }
});

test('BaaS clients work on Web/Desktop (fetch) and Mobile (Kreftjs.native.api + secure storage)', async (t) => {
  const dir = makeApp(t);
  for (const key of ['supabase', 'firebase', 'appwrite', 'pocketbase', 'nhost', 'convex', 'directus']) {
    const r = spawnSync(process.execPath, [CLI, 'add', key], { cwd: dir, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stdout + r.stderr);
  }

  const calls = [];
  const secureMem = new Map();
  const prevFetch = global.fetch;
  const prevKreft = global.Kreftjs;
  t.after(() => { global.fetch = prevFetch; global.Kreftjs = prevKreft; });

  // 1. Web / Desktop mode (fetch)
  global.Kreftjs = { env: {} };
  global.fetch = async (url, init = {}) => {
    calls.push({ transport: 'fetch', method: init.method || 'GET', url, headers: init.headers, body: init.body });
    if (url.includes('/auth/v1/token')) return { ok: true, status: 200, text: async () => JSON.stringify({ access_token: 'sb-tok', user: { id: 'u1' } }), json: async () => ({ access_token: 'sb-tok' }) };
    if (url.includes('identitytoolkit.googleapis.com')) return { ok: true, status: 200, json: async () => ({ idToken: 'fb-tok', localId: 'f1' }) };
    if (url.includes('firestore.googleapis.com')) return { ok: true, status: 200, json: async () => ({ documents: [{ name: 'projects/p/databases/(default)/documents/todos/1', fields: { title: { stringValue: 'Ship' }, done: { booleanValue: false } } }] }) };
    if (url.includes('/api/query')) return { ok: true, status: 200, json: async () => ({ status: 'success', value: [{ id: 1 }] }) };
    return { ok: true, status: 200, text: async () => JSON.stringify({ data: [{ id: 1 }], items: [{ id: 1 }] }), json: async () => ({ data: [{ id: 1 }] }) };
  };

  const { supabase } = await import(pathToFileURL(path.join(dir, 'frontend', 'lib', 'supabase.js')).href);
  supabase.configure({ url: 'https://demo.supabase.co', key: 'anon-1' });
  const sbLogin = await supabase.auth.signIn('a@b.com', 'secret');
  assert.equal(sbLogin.access_token, 'sb-tok');
  await supabase.from('todos').select('*');
  assert.ok(calls.some((c) => c.url.includes('demo.supabase.co/rest/v1/todos?select=*')));

  const { firebase } = await import(pathToFileURL(path.join(dir, 'frontend', 'lib', 'firebase.js')).href);
  firebase.configure({ apiKey: 'k1', projectId: 'my-proj' });
  const fbLogin = await firebase.auth.signIn('a@b.com', 'secret');
  assert.equal(fbLogin.idToken, 'fb-tok');
  const docs = await firebase.collection('todos').list();
  assert.deepEqual(docs, [{ id: '1', title: 'Ship', done: false }]);

  const { convex } = await import(pathToFileURL(path.join(dir, 'frontend', 'lib', 'convex.js')).href);
  convex.configure({ url: 'https://demo.convex.cloud' });
  assert.deepEqual(await convex.query('tasks:list', {}), [{ id: 1 }]);

  // 2. Mobile Capacitor mode (Kreftjs.native.api + Kreftjs.native.secure)
  global.Kreftjs = {
    env: {},
    native: {
      isNative: () => true,
      secure: {
        get: async (k) => (secureMem.has(k) ? secureMem.get(k) : null),
        set: async (k, v) => { secureMem.set(k, v); return true; },
        remove: async (k) => { secureMem.delete(k); return true; },
      },
      api: {
        request: async (opts) => {
          calls.push({ transport: 'native', ...opts });
          if (opts.url.includes('auth-with-password')) return { ok: true, status: 200, data: { token: 'pb-tok', record: { id: 'p1' } } };
          return { ok: true, status: 200, data: { items: [{ id: 'r1' }], data: [{ id: 'd1' }] } };
        },
      },
    },
  };

  const { pb } = await import(pathToFileURL(path.join(dir, 'frontend', 'lib', 'pocketbase.js')).href);
  pb.configure({ url: 'https://pb.example.com' });
  await pb.auth.signIn('a@b.com', 'secret');
  assert.ok(secureMem.has('kreft:pocketbase:auth'), 'mobile stores session in Kreftjs.native.secure');
  await pb.collection('posts').list();
  assert.ok(calls.some((c) => c.transport === 'native' && c.headers.Authorization === 'pb-tok'), 'mobile sends requests through Kreftjs.native.api');

  const { appwrite } = await import(pathToFileURL(path.join(dir, 'frontend', 'lib', 'appwrite.js')).href);
  appwrite.configure({ endpoint: 'https://cloud.appwrite.io/v1', projectId: 'aw1' });
  await appwrite.db('main', 'todos').list();
  assert.ok(calls.some((c) => c.transport === 'native' && c.headers['X-Appwrite-Project'] === 'aw1'));

  const { nhost } = await import(pathToFileURL(path.join(dir, 'frontend', 'lib', 'nhost.js')).href);
  nhost.configure({ subdomain: 'demo', region: 'eu-central-1' });
  await nhost.graphql('{ todos { id } }');
  assert.ok(calls.some((c) => c.transport === 'native' && c.url === 'https://demo.graphql.eu-central-1.nhost.run/v1'));

  const { directus } = await import(pathToFileURL(path.join(dir, 'frontend', 'lib', 'directus.js')).href);
  directus.configure({ url: 'https://cms.example.com' });
  const dItems = await directus.items('posts').list();
  assert.deepEqual(dItems, [{ id: 'd1' }]);
});

test('DaisyUI support: kreft new --ui daisyui and kreft add daisyui wire DaisyUI 5 + Tailwind 4 once', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-daisy-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  const r1 = spawnSync(process.execPath, [CLI, 'new', 'a1', '--js', '--no-auth', '--ui', 'daisyui'], { cwd: dir, encoding: 'utf8' });
  assert.equal(r1.status, 0, r1.stdout + r1.stderr);
  const html1 = fs.readFileSync(path.join(dir, 'a1', 'frontend', 'index.html'), 'utf8');
  assert.match(html1, /cdn\.jsdelivr\.net\/npm\/daisyui@5/);
  assert.match(html1, /cdn\.jsdelivr\.net\/npm\/@tailwindcss\/browser@4/);

  const r2 = spawnSync(process.execPath, [CLI, 'new', 'a2', '--js', '--no-auth'], { cwd: dir, encoding: 'utf8' });
  assert.equal(r2.status, 0, r2.stdout + r2.stderr);
  const a2 = path.join(dir, 'a2');
  const add1 = spawnSync(process.execPath, [CLI, 'add', 'daisyui'], { cwd: a2, encoding: 'utf8' });
  assert.equal(add1.status, 0, add1.stdout + add1.stderr);
  const html2 = fs.readFileSync(path.join(a2, 'frontend', 'index.html'), 'utf8');
  assert.match(html2, /cdn\.jsdelivr\.net\/npm\/daisyui@5/);
  const add2 = spawnSync(process.execPath, [CLI, 'add', 'daisyui'], { cwd: a2, encoding: 'utf8' });
  assert.equal(add2.status, 0);
  assert.equal((fs.readFileSync(path.join(a2, 'frontend', 'index.html'), 'utf8').match(/daisyui@5/g) || []).length, 1);

  const uiCss = fs.readFileSync(path.join(dir, 'a1', 'frontend', 'ui.css'), 'utf8');
  assert.match(uiCss, /@layer base \{[\s\S]*p \{ margin: 0 0 16px; color: var\(--foreground\); \}/, 'ui.css base rules are in @layer base so DaisyUI/Tailwind text-* utilities win');
});
