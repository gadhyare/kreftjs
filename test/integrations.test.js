'use strict';
// Experimental Laravel & WordPress integrations test suite.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const CLI = path.join(ROOT, 'bin', 'kreftjs.js');

// The method Laravel routes: the bridge sends PUT, PATCH and DELETE as POST with X-HTTP-Method-Override.
function routedMethod(init) {
  return (init.headers && init.headers['X-HTTP-Method-Override']) || init.method;
}

test('kreft add laravel: generates Sanctum client in a Kreft app and Blade islands inside a Laravel app', async (t) => {
  // 1. Headless SPA mode (inside a Kreft app)
  const kreftDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-laravel-spa-'));
  t.after(() => fs.rmSync(kreftDir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(kreftDir, 'frontend'), { recursive: true });
  fs.writeFileSync(path.join(kreftDir, 'package.json'), JSON.stringify({ name: 'k-app' }));
  fs.writeFileSync(path.join(kreftDir, 'frontend', 'index.html'), '<!doctype html><div id="app"></div>');
  fs.writeFileSync(path.join(kreftDir, '.env.example'), 'APP_NAME=Test\n');

  const r1 = spawnSync(process.execPath, [CLI, 'add', 'laravel'], { cwd: kreftDir, encoding: 'utf8' });
  assert.equal(r1.status, 0, r1.stdout + r1.stderr);
  const clientFile = path.join(kreftDir, 'frontend', 'lib', 'laravel.js');
  assert.ok(fs.existsSync(clientFile));
  const clientSrc = fs.readFileSync(clientFile, 'utf8');
  assert.match(clientSrc, /\/sanctum\/csrf-cookie/);
  assert.match(clientSrc, /X-XSRF-TOKEN/);
  assert.match(fs.readFileSync(path.join(kreftDir, '.env.example'), 'utf8'), /PUBLIC_LARAVEL_URL=/);

  // 2. Blade Islands mode (inside a Laravel project)
  const laravelDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-laravel-blade-'));
  t.after(() => fs.rmSync(laravelDir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(laravelDir, 'artisan'), '#!/usr/bin/env php\n');
  fs.writeFileSync(path.join(laravelDir, 'composer.json'), JSON.stringify({ name: 'laravel/laravel' }));

  const r2 = spawnSync(process.execPath, [CLI, 'init:laravel'], { cwd: laravelDir, encoding: 'utf8' });
  assert.equal(r2.status, 0, r2.stdout + r2.stderr);
  assert.ok(fs.existsSync(path.join(laravelDir, 'public', 'js', 'kreftjs.js')));
  assert.ok(fs.existsSync(path.join(laravelDir, 'public', 'js', 'kreft-bridge.js')));
  assert.ok(fs.existsSync(path.join(laravelDir, 'public', 'kreft', 'Counter.kreft')));
  assert.ok(fs.existsSync(path.join(laravelDir, 'app', 'Support', 'Kreft.php')));
  assert.ok(fs.existsSync(path.join(laravelDir, 'resources', 'views', 'kreft.blade.php')));
  assert.ok(fs.existsSync(path.join(laravelDir, 'resources', 'views', 'components', 'kreft.blade.php')));
  assert.match(fs.readFileSync(path.join(laravelDir, 'app', 'Support', 'Kreft.php'), 'utf8'), /public static function render/);
  const bridge = fs.readFileSync(path.join(laravelDir, 'public', 'js', 'kreft-bridge.js'), 'utf8');
  assert.match(bridge, /X-CSRF-TOKEN/);
  assert.match(bridge, /livewire:navigated/);
  assert.match(bridge, /Promise\.resolve\(window\.Kreftjs\.compile/);
  const blade = fs.readFileSync(path.join(laravelDir, 'resources', 'views', 'components', 'kreft.blade.php'), 'utf8');
  assert.match(blade, /@once/);
  assert.match(blade, /wire:ignore/);
  assert.match(blade, /data-kreft-inline="1"/);
  assert.match(blade, /data-kreft-props/);
  assert.match(blade, /<script type="text\/kreft">/);

  // Verify Kreftjs.compile actually resolves an inline Blade component with props
  const K = require(path.join(ROOT, 'kreftjs.js'));
  const def = await K.compile(`prop users = []\n<view><ul>{for u of users}<li>{u.name}</li>{/for}</ul></view>`, 'blade-inline.kreft');
  assert.ok(def && def.props && def.props.users && typeof def.init === 'function' && def.template);
});

test('kreft add wordpress: generates Headless WP/WooCommerce client and --plugin shortcode plugin safely', (t) => {
  // 1. Headless mode
  const wpHeadless = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-wp-headless-'));
  t.after(() => fs.rmSync(wpHeadless, { recursive: true, force: true }));
  fs.mkdirSync(path.join(wpHeadless, 'frontend'), { recursive: true });
  fs.writeFileSync(path.join(wpHeadless, 'package.json'), JSON.stringify({ name: 'wp-front' }));
  fs.writeFileSync(path.join(wpHeadless, 'frontend', 'index.html'), '<!doctype html><div id="app"></div>');
  fs.writeFileSync(path.join(wpHeadless, '.env.example'), 'APP_NAME=Test\n');

  const r1 = spawnSync(process.execPath, [CLI, 'add', 'wordpress'], { cwd: wpHeadless, encoding: 'utf8' });
  assert.equal(r1.status, 0, r1.stdout + r1.stderr);
  const wpFile = path.join(wpHeadless, 'frontend', 'lib', 'wordpress.js');
  assert.ok(fs.existsSync(wpFile));
  const wpSrc = fs.readFileSync(wpFile, 'utf8');
  assert.match(wpSrc, /\/wp-json\/wp\/v2\/posts/);
  assert.match(wpSrc, /\/wp-json\/wc\/store\/v1\/products/);
  assert.match(wpSrc, /X-WP-Nonce/);
  assert.match(fs.readFileSync(path.join(wpHeadless, '.env.example'), 'utf8'), /PUBLIC_WP_URL=/);

  // 2. WordPress Plugin shortcode mode (--plugin)
  const wpPluginDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-wp-plugin-'));
  t.after(() => fs.rmSync(wpPluginDir, { recursive: true, force: true }));
  const r2 = spawnSync(process.execPath, [CLI, 'add', 'wordpress', '--plugin'], { cwd: wpPluginDir, encoding: 'utf8' });
  assert.equal(r2.status, 0, r2.stdout + r2.stderr);
  const phpFile = path.join(wpPluginDir, 'wp-plugin', 'kreftjs-widgets', 'kreftjs-widgets.php');
  assert.ok(fs.existsSync(phpFile));
  assert.ok(fs.existsSync(path.join(wpPluginDir, 'wp-plugin', 'kreftjs-widgets', 'assets', 'kreftjs.js')));
  assert.ok(fs.existsSync(path.join(wpPluginDir, 'wp-plugin', 'kreftjs-widgets', 'assets', 'kreft-wp-mount.js')));
  assert.ok(fs.existsSync(path.join(wpPluginDir, 'wp-plugin', 'kreftjs-widgets', 'components', 'Counter.kreft')));
  const php = fs.readFileSync(phpFile, 'utf8');
  assert.match(php, /add_shortcode\('kreft'/);
  assert.match(php, /esc_attr/);
  assert.match(php, /wp_create_nonce\('wp_rest'\)/);
});

test('Kreftjs.search helper and search pipe filter lists cleanly in one line', () => {
  const K = require(path.join(ROOT, 'kreftjs.js'));
  const users = [
    { name: 'Ada Lovelace', email: 'ada@example.com' },
    { name: 'Linus Torvalds', email: 'linus@kernel.org' },
    { name: null, email: 'anon@example.com' },
  ];
  assert.equal(K.search(users, 'ada').length, 1);
  assert.equal(K.search(users, 'example', 'email').length, 2);
  assert.equal(K.search(users, 'ada example', 'name,email').length, 1);
  assert.equal(K.search(users, '').length, 3);
  assert.equal(K.pipes.search(users, 'linus', 'name').length, 1);
  assert.deepEqual(K.pipes.sortBy(users, 'name.asc').map((u) => u.name), ['Ada Lovelace', 'Linus Torvalds', null]);
  assert.deepEqual(K.pipes.sortBy(users, 'name.desc').map((u) => u.name), ['Linus Torvalds', 'Ada Lovelace', null]);
  assert.deepEqual(K.pipes.sortBy(users, '-name').map((u) => u.name), ['Linus Torvalds', 'Ada Lovelace', null]);
  // {for u, i of users} without parentheses works alongside {for (u, i) of users}
  const tpl = K.__internal.expandBlocks('{for u, i of users | search:q}<li>{i}: {u.name}</li>{/for}');
  assert.match(tpl, /k-each="u, i of users \| search:q"/);
});

test('kreft add laravel auto-wraps kreft.blade.php in Livewire <x-layouts.app> when present', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-laravel-lw-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, 'artisan'), '#!/usr/bin/env php\n');
  fs.writeFileSync(path.join(dir, 'composer.json'), JSON.stringify({ name: 'laravel/laravel' }));
  fs.mkdirSync(path.join(dir, 'resources', 'views', 'components', 'layouts'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'resources', 'views', 'components', 'layouts', 'app.blade.php'), '<html>{{ $slot }}</html>');

  const r = spawnSync(process.execPath, [CLI, 'add', 'laravel', '--force', dir], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const shell = fs.readFileSync(path.join(dir, 'resources', 'views', 'kreft.blade.php'), 'utf8');
  assert.match(shell, /<x-layouts\.app/);
  assert.match(shell, /wire:ignore/);
  const bridge = fs.readFileSync(path.join(dir, 'public', 'js', 'kreft-bridge.js'), 'utf8');
  assert.match(bridge, /MutationObserver/);
  assert.match(bridge, /livewire:navigated/);
});

test('kreft-bridge.js kreft / KreftBlade helpers (submit, update, delete, confirm, dnd, shuffle, load, reload, refresh, time, pull)', async (t) => {
  const vm = require('vm');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-laravel-helpers-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, 'artisan'), '#!/usr/bin/env php\n');
  fs.writeFileSync(path.join(dir, 'composer.json'), JSON.stringify({ name: 'laravel/laravel' }));

  const r = spawnSync(process.execPath, [CLI, 'add', 'laravel', '--force', dir], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const bridgeCode = fs.readFileSync(path.join(dir, 'public', 'js', 'kreft-bridge.js'), 'utf8');

  const requests = [];
  let confirmAnswer = true;
  let reloaded = false;
  let dispatched = null;
  const listeners = {};
  const ctx = {
    console,
    setInterval,
    clearInterval,
    setTimeout,
    clearTimeout,
    Intl,
    Date,
    Math,
    JSON,
    Promise,
    Set,
    Array,
    Number,
    String,
    Object,
    Error,
    fetch: async (url, init) => {
      requests.push({ url, method: routedMethod(init), headers: init.headers, body: init.body });
      if (url === '/api/fail') {
        return { ok: false, status: 422, text: async () => JSON.stringify({ message: 'Invalid', errors: { name: ['Required'] } }) };
      }
      return { ok: true, status: 200, text: async () => JSON.stringify({ ok: true, items: [1, 2, 3] }) };
    },
    document: {
      readyState: 'complete',
      querySelector: (sel) => (sel === 'meta[name="csrf-token"]' ? { getAttribute: () => 'tok-123' } : null),
      querySelectorAll: () => {
        // Ensure window.kreft is already defined before mountIslands runs!
        assert.ok(ctx.window.kreft && typeof ctx.window.kreft.submit === 'function', 'window.kreft must be defined before mountIslands');
        return [];
      },
      addEventListener: (ev, fn) => { listeners[ev] = fn; },
    },
    window: {
      Kreftjs: { api: { setup: () => {} } },
      Livewire: { dispatch: (ev, payload) => { dispatched = { ev, payload }; } },
      confirm: () => confirmAnswer,
      location: { href: 'http://localhost/', reload: () => { reloaded = true; } },
    },
  };
  ctx.window.window = ctx.window;
  vm.runInNewContext(bridgeCode, ctx);
  const kreft = ctx.window.kreft;
  assert.ok(kreft && kreft === ctx.window.KreftBlade);

  // submit (POST + CSRF + 422 errors)
  const s1 = await kreft.submit('/users', { name: 'Ali' });
  assert.equal(s1.ok, true);
  assert.equal(requests[0].method, 'POST');
  assert.equal(requests[0].headers['X-CSRF-TOKEN'], 'tok-123');

  const sErr = await kreft.submit('/api/fail', {});
  assert.equal(sErr.ok, false);
  assert.equal(sErr.status, 422);
  assert.deepEqual(sErr.errors, { name: ['Required'] });

  // update (PUT & PATCH) + direct put / patch aliases
  await kreft.update('/users/1', { name: 'Sara' });
  assert.equal(requests[2].method, 'PUT');
  await kreft.update('/users/1', { name: 'Sara' }, { patch: true });
  assert.equal(requests[3].method, 'PATCH');
  await kreft.put('/users/1', { name: 'Sara' });
  assert.equal(requests[4].method, 'PUT');
  await kreft.patch('/users/1', { name: 'Sara' });
  assert.equal(requests[5].method, 'PATCH');

  // delete with confirm (cancelled vs confirmed)
  confirmAnswer = false;
  const dCancel = await kreft.delete('/users/1', { confirm: 'Delete?' });
  assert.equal(dCancel.cancelled, true);
  assert.equal(requests.length, 6);
  confirmAnswer = true;
  const dOk = await kreft.delete('/users/1', { confirm: 'Delete?' });
  assert.equal(dOk.ok, true);
  assert.equal(requests[6].method, 'DELETE');

  // load, refresh, reload, dispatch
  const loaded = await kreft.load('/api/users');
  assert.deepEqual(loaded.items, [1, 2, 3]);
  kreft.refresh();
  assert.equal(dispatched.ev, '$refresh');
  kreft.reload();
  assert.equal(reloaded, true);

  // shuffle & reorder & dnd
  const orig = [1, 2, 3, 4, 5];
  const shuf = kreft.shuffle(orig);
  assert.deepEqual(orig, [1, 2, 3, 4, 5]);
  assert.deepEqual(shuf.slice().sort(), [1, 2, 3, 4, 5]);
  assert.deepEqual(kreft.reorder(['a', 'b', 'c'], 0, 2), ['b', 'c', 'a']);

  let items = ['a', 'b', 'c'];
  let dropped = null;
  const drag = kreft.dnd(() => items, (v) => { items = v; }, (next, from, to) => { dropped = { next, from, to }; });
  drag.dragStart(2);
  drag.drop(0);
  assert.deepEqual(items, ['c', 'a', 'b']);
  assert.deepEqual(dropped, { next: ['c', 'a', 'b'], from: 2, to: 0 });

  // time & now & confirm callback
  assert.equal(kreft.time(Date.now()), 'just now');
  assert.ok(kreft.time(Date.now() - 120000).length > 0);
  assert.ok(kreft.now().length > 0);
  assert.equal(kreft.confirm('Sure?', () => 'yes'), 'yes');

  // pull / poll & auto-cleanup on livewire:navigated
  let ticks = 0;
  const stop = kreft.pull(() => { ticks++; }, 20);
  await new Promise((res) => setTimeout(res, 55));
  assert.ok(ticks >= 1);
  listeners['livewire:navigated']();
  const afterNav = ticks;
  await new Promise((res) => setTimeout(res, 45));
  assert.equal(ticks, afterNav);
  stop();
});

test('Laravel Inertia-style pure .kreft SPA mode (Kreft::share, X-Kreft header, kreft.visit, smooth reload, 409 location)', async (t) => {
  const vm = require('vm');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-laravel-inertia-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, 'artisan'), '#!/usr/bin/env php\n');
  fs.writeFileSync(path.join(dir, 'composer.json'), JSON.stringify({ name: 'laravel/laravel' }));

  const r = spawnSync(process.execPath, [CLI, 'add', 'laravel', '--force', dir], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);

  const php = fs.readFileSync(path.join(dir, 'app', 'Support', 'Kreft.php'), 'utf8');
  assert.match(php, /public static function share/);
  assert.match(php, /public static function location/);
  assert.match(php, /header\('X-Kreft'\)/);
  assert.match(php, /X-Kreft-Location/);

  const shell = fs.readFileSync(path.join(dir, 'resources', 'views', 'kreft.blade.php'), 'utf8');
  assert.match(shell, /data-kreft-page="1"/);

  const bridgeCode = fs.readFileSync(path.join(dir, 'public', 'js', 'kreft-bridge.js'), 'utf8');
  const mounted = [];
  let unmounted = 0;
  const pushed = [];
  const replaced = [];
  const pageEl = {
    innerHTML: '',
    attrs: { 'data-kreft': '/kreft/Users.kreft' },
    hasAttribute: (k) => k === 'data-kreft-page',
    getAttribute: (k) => pageEl.attrs[k] || null,
    setAttribute: (k, v) => { pageEl.attrs[k] = v; },
    querySelector: () => null,
  };
  const ctx = {
    console, setInterval, clearInterval, setTimeout, clearTimeout,
    Intl, Date, Math, JSON, Promise, Set, Array, Number, String, Object, Error,
    fetch: async (url, init) => {
      assert.equal(init.headers['X-Kreft'], 'true');
      if (url === '/external') {
        return { status: 409, ok: false, headers: { get: (h) => (h === 'X-Kreft-Location' ? 'https://example.com' : null) } };
      }
      return {
        status: 200,
        ok: true,
        headers: { get: (h) => (h === 'X-Kreft' ? 'true' : null) },
        json: async () => ({ component: 'Posts', src: '/kreft/Posts.kreft', props: { posts: [1, 2] }, title: 'Posts', url: '/posts' }),
      };
    },
    document: {
      readyState: 'complete',
      title: 'Users',
      querySelector: (sel) => (sel === '[data-kreft-page]' ? pageEl : null),
      querySelectorAll: () => [pageEl],
      addEventListener: () => {},
    },
    window: {
      Kreftjs: {
        api: { setup: () => {} },
        app: (src, props) => ({
          mount: () => mounted.push({ src, props }),
          unmount: () => { unmounted++; },
        }),
      },
      history: {
        pushState: (_s, _t, u) => pushed.push(u),
        replaceState: (_s, _t, u) => replaced.push(u),
      },
      location: { href: 'http://localhost/users', origin: 'http://localhost', reload: () => {} },
      scrollTo: () => {},
      addEventListener: () => {},
    },
  };
  ctx.window.window = ctx.window;
  vm.runInNewContext(bridgeCode, ctx);
  const kreft = ctx.window.kreft;

  assert.equal(mounted.length, 1);
  assert.equal(mounted[0].src, '/kreft/Users.kreft');

  // SPA visit swaps component without full reload
  const res = await kreft.visit('/posts');
  assert.equal(res.ok, true);
  assert.equal(unmounted, 1);
  assert.equal(mounted.length, 2);
  assert.equal(mounted[1].src, '/kreft/Posts.kreft');
  assert.deepEqual(JSON.parse(JSON.stringify(mounted[1].props)), { posts: [1, 2] });
  assert.equal(ctx.document.title, 'Posts');
  assert.deepEqual(pushed, ['/posts']);

  // Smooth reload in SPA mode uses replaceState instead of full window.location.reload
  await kreft.reload();
  assert.equal(replaced.length, 1);

  // 409 external redirect updates window.location.href
  const ext = await kreft.visit('/external');
  assert.equal(ext.redirected, true);
  assert.equal(ctx.window.location.href, 'https://example.com');
});

test('kreft.crud collapses CRUD state + actions into a single reactive variable', async (t) => {
  const vm = require('vm');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-laravel-crud-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, 'artisan'), '#!/usr/bin/env php\n');
  fs.writeFileSync(path.join(dir, 'composer.json'), JSON.stringify({ name: 'laravel/laravel' }));
  const r = spawnSync(process.execPath, [CLI, 'add', 'laravel', '--force', dir], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);

  const bridgeCode = fs.readFileSync(path.join(dir, 'public', 'js', 'kreft-bridge.js'), 'utf8');
  const ctx = {
    console, setInterval, clearInterval, setTimeout, clearTimeout,
    Intl, Date, Math, JSON, Promise, Set, Array, Number, String, Object, Error, encodeURIComponent,
    fetch: async (url, init) => {
      const method = routedMethod(init);
      if (method === 'POST') return { ok: true, status: 201, text: async () => JSON.stringify({ id: 3, ...JSON.parse(init.body) }) };
      if (method === 'PUT') return { ok: true, status: 200, text: async () => JSON.stringify({ id: 1, ...JSON.parse(init.body) }) };
      if (method === 'DELETE') return { ok: true, status: 200, text: async () => JSON.stringify({ deleted: true }) };
      return { ok: true, status: 200, text: async () => '[]' };
    },
    document: { readyState: 'complete', querySelector: () => null, querySelectorAll: () => [], addEventListener: () => {} },
    window: { Kreftjs: { api: { setup: () => {} } }, confirm: () => true, location: { href: 'http://localhost/' }, addEventListener: () => {} },
  };
  ctx.window.window = ctx.window;
  vm.runInNewContext(bridgeCode, ctx);

  const crud = ctx.window.kreft.crud('/users', [{ id: 1, name: 'Ali' }, { id: 2, name: 'Sara' }], { form: { name: '', email: '' } });
  crud.form.name = 'Omar';
  crud.form.email = 'omar@example.com';
  await crud.create();
  assert.equal(crud.items.length, 3);
  assert.equal(crud.items[0].name, 'Omar');
  assert.equal(crud.form.name, '');

  crud.startEdit(crud.items[1]); // id 1
  assert.equal(crud.editingId, 1);
  crud.edit.name = 'Ali Updated';
  await crud.save();
  assert.equal(crud.editingId, null);
  assert.equal(crud.items.find((u) => u.id === 1).name, 'Ali Updated');

  await crud.remove(2, 'Delete?');
  assert.equal(crud.items.length, 2);

  crud.dragStart(0);
  crud.drop(1);
  assert.equal(crud.items[1].name, 'Omar');
});

test('Laravel next-gen Inertia features: defer/lazy/merge, prefetch, partial reloads, kreft.form, optimistic UI, modal, auto @vite', async (t) => {
  const vm = require('vm');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-laravel-nextgen-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, 'artisan'), '#!/usr/bin/env php\n');
  fs.writeFileSync(path.join(dir, 'composer.json'), JSON.stringify({ name: 'laravel/laravel' }));
  fs.writeFileSync(path.join(dir, 'vite.config.js'), 'export default {}');
  fs.mkdirSync(path.join(dir, 'resources', 'css'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'resources', 'css', 'app.css'), '@import "tailwindcss";');

  const r = spawnSync(process.execPath, [CLI, 'add', 'laravel', '--force', dir], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);

  // Auto @vite(['resources/css/app.css']) in standalone kreft.blade.php
  const shell = fs.readFileSync(path.join(dir, 'resources', 'views', 'kreft.blade.php'), 'utf8');
  assert.match(shell, /@vite\(\['resources\/css\/app\.css'\]\)/);

  // PHP helper supports defer, lazy, merge, partial headers
  const php = fs.readFileSync(path.join(dir, 'app', 'Support', 'Kreft.php'), 'utf8');
  assert.match(php, /public static function defer/);
  assert.match(php, /public static function lazy/);
  assert.match(php, /public static function merge/);
  assert.match(php, /X-Kreft-Partial-Data/);
  assert.match(php, /X-Kreft-Partial-Except/);

  const bridgeCode = fs.readFileSync(path.join(dir, 'public', 'js', 'kreft-bridge.js'), 'utf8');
  const mounted = [];
  let fetchCount = 0;
  let lastHeaders = null;
  const pageEl = {
    innerHTML: '',
    attrs: { 'data-kreft': '/kreft/Feed.kreft' },
    hasAttribute: (k) => k === 'data-kreft-page',
    getAttribute: (k) => pageEl.attrs[k] || null,
    setAttribute: (k, v) => { pageEl.attrs[k] = v; },
    querySelector: (sel) => (sel === 'script[type="application/json"][data-kreft-props]' ? { textContent: JSON.stringify({ feed: [1, 2], count: 2 }) } : null),
  };
  const bodyChildren = [];
  const makeEl = (tag) => ({
    tag, id: '', style: {}, textContent: '', parentNode: null, children: [],
    appendChild(c) { c.parentNode = this; this.children.push(c); return c; },
    removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); c.parentNode = null; },
    addEventListener() {},
  });
  const ctx = {
    console, setInterval, clearInterval, setTimeout, clearTimeout,
    Intl, Date, Math, JSON, Promise, Set, Map, Array, Number, String, Object, Error, encodeURIComponent,
    fetch: async (url, init) => {
      fetchCount++;
      lastHeaders = init.headers;
      if (url === '/form-fail') {
        return { ok: false, status: 422, text: async () => JSON.stringify({ errors: { email: ['Email taken'] } }) };
      }
      if (url === '/form-ok') {
        return { ok: true, status: 201, text: async () => JSON.stringify({ id: 9 }) };
      }
      if (url === '/modal/user') {
        return { ok: true, status: 200, headers: { get: () => 'true' }, json: async () => ({ src: '/kreft/UserModal.kreft', props: { id: 42 } }) };
      }
      if (url === '/prefetched') {
        return { ok: true, status: 200, headers: { get: (h) => (h === 'X-Kreft' ? 'true' : null) }, json: async () => ({ src: '/kreft/Prefetched.kreft', props: { fast: true }, title: 'Fast', url: '/prefetched' }) };
      }
      if (init.headers['X-Kreft-Partial-Data'] === 'feed') {
        return { ok: true, status: 200, headers: { get: (h) => (h === 'X-Kreft' ? 'true' : null) }, json: async () => ({ src: '/kreft/Feed.kreft', props: { feed: [3, 4] }, merge: ['feed'], url: '/feed' }) };
      }
      return { ok: true, status: 200, text: async () => '{}' };
    },
    document: {
      readyState: 'complete',
      title: 'Feed',
      body: { appendChild: (c) => { c.parentNode = ctx.document.body; bodyChildren.push(c); }, removeChild: (c) => { const i = bodyChildren.indexOf(c); if (i >= 0) bodyChildren.splice(i, 1); } },
      getElementById: () => null,
      createElement: makeEl,
      querySelector: (sel) => (sel === '[data-kreft-page]' ? pageEl : null),
      querySelectorAll: () => [pageEl],
      addEventListener: () => {},
    },
    window: {
      Kreftjs: {
        api: { setup: () => {} },
        app: (src, props) => ({ mount: () => mounted.push({ src, props }), unmount: () => {} }),
      },
      history: { pushState: () => {}, replaceState: () => {} },
      location: { href: 'http://localhost/feed', origin: 'http://localhost' },
      scrollTo: () => {},
      addEventListener: () => {},
    },
  };
  ctx.window.window = ctx.window;
  vm.runInNewContext(bridgeCode, ctx);
  const kreft = ctx.window.kreft;

  // 1. Partial reload + merge (infinite scroll appends [3, 4] to [1, 2])
  await kreft.reload({ only: ['feed'] });
  assert.equal(lastHeaders['X-Kreft-Partial-Data'], 'feed');
  assert.deepEqual(mounted[mounted.length - 1].props.feed, [1, 2, 3, 4]);
  assert.equal(mounted[mounted.length - 1].props.count, 2);

  // 2. Prefetch caches page so visit() makes 0 extra network requests
  const before = fetchCount;
  await kreft.prefetch('/prefetched');
  assert.equal(fetchCount, before + 1);
  await kreft.visit('/prefetched');
  assert.equal(fetchCount, before + 1);
  assert.equal(mounted[mounted.length - 1].src, '/kreft/Prefetched.kreft');

  // 3. kreft.form: dirty tracking, 422 errors, success + reset
  const f = kreft.form({ email: '' }, { reset: true });
  assert.equal(f.isDirty, false);
  f.data.email = 'bad@example.com';
  assert.equal(f.isDirty, true);
  await f.post('/form-fail');
  assert.equal(f.hasErrors, true);
  assert.equal(f.error('email'), 'Email taken');
  await f.post('/form-ok');
  assert.equal(f.wasSuccessful, true);
  assert.equal(f.data.email, '');

  // 4. kreft.optimistic rolls back on failure
  let liked = false;
  await kreft.optimistic(() => { liked = true; }, () => Promise.resolve({ ok: false }), () => { liked = false; });
  assert.equal(liked, false);

  // 5. kreft.modal mounts a route in an overlay modal, kreft.inModal() tracks it, and closes cleanly
  assert.equal(kreft.inModal(), false);
  const m = await kreft.modal('/modal/user');
  assert.equal(m.ok, true);
  assert.equal(kreft.inModal(), true);
  assert.equal(mounted[mounted.length - 1].src, '/kreft/UserModal.kreft');
  m.close();
  assert.equal(kreft.inModal(), false);
  assert.equal(bodyChildren.some((c) => c.id === 'kreft-modal-backdrop'), false);
});

test('kreft.paginate, url/query/params/filters, and export (CSV, Excel, JSON, PDF, download)', async (t) => {
  const vm = require('vm');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-laravel-table-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, 'artisan'), '#!/usr/bin/env php\n');
  fs.writeFileSync(path.join(dir, 'composer.json'), JSON.stringify({ name: 'laravel/laravel' }));
  const r = spawnSync(process.execPath, [CLI, 'add', 'laravel', '--force', dir], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);

  const bridgeCode = fs.readFileSync(path.join(dir, 'public', 'js', 'kreft-bridge.js'), 'utf8');
  const visitedUrls = [];
  let printed = false;
  const ctx = {
    console, setInterval, clearInterval, setTimeout, clearTimeout, URLSearchParams,
    Intl, Date, Math, JSON, Promise, Set, Map, Array, Number, String, Object, Error, encodeURIComponent, decodeURIComponent,
    fetch: async (url) => {
      visitedUrls.push(url);
      return { ok: true, status: 200, headers: { get: (h) => (h === 'X-Kreft' ? 'true' : null) }, json: async () => ({ src: '/kreft/Users.kreft', props: {}, url }) };
    },
    document: {
      readyState: 'complete',
      title: 'Users',
      querySelector: () => ({ innerHTML: '', hasAttribute: () => true, getAttribute: () => '/kreft/Users.kreft', setAttribute: () => {}, querySelector: () => null }),
      querySelectorAll: () => [],
      addEventListener: () => {},
    },
    window: {
      Kreftjs: { api: { setup: () => {} }, app: () => ({ mount: () => {}, unmount: () => {} }) },
      history: { pushState: () => {}, replaceState: () => {} },
      location: { href: 'http://localhost/users/42?search=ada&page=2', pathname: '/users/42', search: '?search=ada&page=2', origin: 'http://localhost' },
      print: () => { printed = true; },
      scrollTo: () => {},
      addEventListener: () => {},
    },
  };
  ctx.window.window = ctx.window;
  vm.runInNewContext(bridgeCode, ctx);
  const kreft = ctx.window.kreft;

  // url, query, params
  assert.equal(kreft.query('search'), 'ada');
  assert.equal(kreft.query('missing', 'all'), 'all');
  assert.deepEqual(JSON.parse(JSON.stringify(kreft.params('/users/:id'))), { id: '42' });
  assert.equal(kreft.url('/users', { search: 'ada', empty: '' }), '/users?search=ada');

  // filters synced with URL & resets page=1
  const f = kreft.filters({ search: '', role: '' }, { only: ['users'] });
  assert.equal(f.values.search, 'ada');
  f.values.role = 'admin';
  await f.apply();
  assert.equal(visitedUrls[0], '/users/42?search=ada&role=admin');

  // paginate Laravel LengthAwarePaginator
  const pg = kreft.paginate({ data: [{ id: 1 }, { id: 2 }], current_page: 2, last_page: 5, per_page: 2, total: 10, from: 3, to: 4 });
  assert.equal(pg.items.length, 2);
  assert.equal(pg.hasPrev, true);
  assert.equal(pg.hasNext, true);
  await pg.next();
  assert.match(visitedUrls[1], /page=3/);

  // export CSV (with formula-injection neutralization), Excel, JSON, PDF, download
  const csv = kreft.exportCsv([{ name: '=SUM(A1)', email: 'ada@example.com' }], 'users.csv');
  assert.match(csv, /'=SUM\(A1\),ada@example\.com/);
  const xls = kreft.exportExcel([{ name: '<b>Ada</b>', email: 'ada@example.com' }], 'users.xls');
  assert.match(xls, /&lt;b&gt;Ada&lt;\/b&gt;/);
  const json = kreft.exportJson([{ id: 1 }], 'users.json');
  assert.match(json, /"id": 1/);
  kreft.exportPdf('Users Report');
  assert.equal(printed, true);
  const dl = kreft.download('/users/export/pdf', { search: 'ada', role: 'admin' });
  assert.equal(dl, '/users/export/pdf?search=ada&role=admin');
});

test('k-model updates state BEFORE @input and @change handlers run on the same element', async (t) => {
  let JSDOM;
  try { ({ JSDOM } = require('jsdom')); } catch (_) { return t.skip('jsdom not installed'); }
  const dom = new JSDOM('<!doctype html><html><body><div id="app"></div></body></html>');
  const prev = { window: global.window, document: global.document, Node: global.Node, Element: global.Element, HTMLElement: global.HTMLElement, Event: global.Event };
  Object.assign(global, { window: dom.window, document: dom.window.document, Node: dom.window.Node, Element: dom.window.Element, HTMLElement: dom.window.HTMLElement, Event: dom.window.Event });
  t.after(() => Object.assign(global, prev));

  const K = require(path.join(ROOT, 'kreftjs.js'));
  const seen = [];
  const def = await K.compile(`
    state q = ''
    state sort = ''
    action onInput() { seen.push('input:' + q) }
    action onChange() { seen.push('change:' + sort) }
    <view>
      <div>
        <input id="q" k-model="q" @input="onInput()" />
        <select id="s" k-model="sort" @change="onChange()">
          <option value="">Latest</option>
          <option value="name">Name</option>
        </select>
      </div>
    </view>
  `, 'FilterOrder.kreft');
  global.seen = seen;
  t.after(() => { delete global.seen; });
  K.app(def).mount(dom.window.document.getElementById('app'));

  const inp = dom.window.document.getElementById('q');
  inp.value = 'Levi';
  inp.dispatchEvent(new dom.window.Event('input', { bubbles: true }));

  const sel = dom.window.document.getElementById('s');
  sel.value = 'name';
  sel.dispatchEvent(new dom.window.Event('change', { bubbles: true }));

  assert.deepEqual(seen, ['input:Levi', 'change:name']);
});

test('kreft.prompt and kreft.confirm open modern DOM dialogs without native window.prompt/window.confirm', async (t) => {
  let JSDOM;
  try { ({ JSDOM } = require('jsdom')); } catch (_) { return t.skip('jsdom not installed'); }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-dialog-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, 'artisan'), '#!/usr/bin/env php\n');
  fs.writeFileSync(path.join(dir, 'composer.json'), JSON.stringify({ name: 'laravel/laravel' }));
  spawnSync(process.execPath, [CLI, 'add', 'laravel', '--force', dir], { cwd: ROOT, encoding: 'utf8' });
  const bridgeCode = fs.readFileSync(path.join(dir, 'public', 'js', 'kreft-bridge.js'), 'utf8');

  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost/users', runScripts: 'outside-only' });
  dom.window.Kreftjs = { api: { setup: () => {} } };
  dom.window.eval(bridgeCode);
  const kreft = dom.window.kreft;

  // Test modern prompt dialog
  const p = kreft.prompt('Edit name', 'Ali');
  const dlg = dom.window.document.querySelector('[data-kreft-dialog]');
  assert.ok(dlg);
  const input = dlg.querySelector('input');
  assert.equal(input.value, 'Ali');
  input.value = '  Sara  ';
  dlg.querySelectorAll('button')[1].click();
  assert.equal(await p, 'Sara');
  assert.equal(dom.window.document.querySelector('[data-kreft-dialog]'), null);

  // Test modern confirm dialog (cancel)
  const c = kreft.confirm('Delete user?');
  const dlg2 = dom.window.document.querySelector('[data-kreft-dialog]');
  assert.ok(dlg2);
  dlg2.querySelectorAll('button')[0].click();
  assert.equal(await c, false);

  // Test multi-field array prompt: [u.name, u.email]
  const pArr = kreft.prompt('Edit user', ['Ali', 'ali@example.com']);
  const dlg3 = dom.window.document.querySelector('[data-kreft-dialog]');
  const arrInputs = dlg3.querySelectorAll('input');
  assert.equal(arrInputs.length, 2);
  arrInputs[0].value = 'Ada';
  arrInputs[1].value = 'ada@example.com';
  dlg3.querySelectorAll('button')[1].click();
  assert.deepEqual(JSON.parse(JSON.stringify(await pArr)), ['Ada', 'ada@example.com']);

  // Test multi-field object prompt: { name, email }
  const pObj = kreft.prompt('Edit user', { name: 'Ali', email: 'ali@example.com' });
  const dlg4 = dom.window.document.querySelector('[data-kreft-dialog]');
  const objInputs = dlg4.querySelectorAll('input');
  assert.equal(objInputs.length, 2);
  assert.equal(objInputs[1].type, 'email');
  objInputs[0].value = 'Omar';
  objInputs[1].value = 'omar@example.com';
  dlg4.querySelectorAll('button')[1].click();
  assert.deepEqual(JSON.parse(JSON.stringify(await pObj)), { name: 'Omar', email: 'omar@example.com' });
});

test('Laravel named routes (kreft.route) & direct controller calls (kreft.call) + redirect/flash handling', async (t) => {
  const vm = require('vm');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-laravel-routes-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, 'artisan'), '#!/usr/bin/env php\n');
  fs.writeFileSync(path.join(dir, 'composer.json'), JSON.stringify({ name: 'laravel/laravel' }));
  const r = spawnSync(process.execPath, [CLI, 'add', 'laravel', '--force', dir], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);

  const php = fs.readFileSync(path.join(dir, 'app', 'Support', 'Kreft.php'), 'utf8');
  assert.match(php, /public static function routes/);
  assert.match(php, /getActionName\(\) === 'Closure'/);
  assert.match(php, /public static function can/);
  const shell = fs.readFileSync(path.join(dir, 'resources', 'views', 'kreft.blade.php'), 'utf8');
  assert.match(shell, /__KREFT_ROUTES__/);

  const bridgeCode = fs.readFileSync(path.join(dir, 'public', 'js', 'kreft-bridge.js'), 'utf8');
  const calls = [];
  const mounted = [];
  const pageEl = {
    innerHTML: '',
    hasAttribute: () => true,
    getAttribute: () => '/kreft/Users.kreft',
    setAttribute: () => {},
    querySelector: () => null,
  };
  const ctx = {
    console, setInterval, clearInterval, setTimeout, clearTimeout, URLSearchParams,
    Intl, Date, Math, JSON, Promise, Set, Map, Array, Number, String, Object, Error, encodeURIComponent, decodeURIComponent,
    fetch: async (url, init) => {
      calls.push({ url, method: routedMethod(init), body: init.body });
      if (routedMethod(init) === 'POST') {
        // Simulate Laravel controller returning redirect()->route('users.index')->with('success', 'User created!')
        return {
          ok: true, status: 200,
          headers: { get: (h) => (h === 'X-Kreft' ? 'true' : null) },
          json: async () => ({ src: '/kreft/Users.kreft', props: { users: [{ id: 1, name: 'Ali' }], flash: { success: 'User created!' } }, url: '/users' }),
        };
      }
      return { ok: true, status: 200, headers: { get: () => null }, text: async () => JSON.stringify({ updated: true }) };
    },
    document: { readyState: 'complete', title: 'Users', querySelector: (s) => (s === '[data-kreft-page]' ? pageEl : null), querySelectorAll: () => [], addEventListener: () => {} },
    window: {
      __KREFT_ROUTES__: {
        'users.index': { uri: '/users', methods: ['GET'] },
        'users.store': { uri: '/users', methods: ['POST'] },
        'users.update': { uri: '/users/{user}', methods: ['PUT', 'PATCH'] },
        'users.destroy': { uri: '/users/{user}', methods: ['DELETE'] },
      },
      Kreftjs: { api: { setup: () => {} }, app: (src, props) => ({ mount: () => mounted.push({ src, props }), unmount: () => {} }) },
      confirm: () => true,
      history: { pushState: () => {}, replaceState: () => {} },
      location: { href: 'http://localhost/users', pathname: '/users', search: '', origin: 'http://localhost' },
      scrollTo: () => {},
      addEventListener: () => {},
    },
  };
  ctx.window.window = ctx.window;
  vm.runInNewContext(bridgeCode, ctx);
  const kreft = ctx.window.kreft;

  assert.equal(kreft.route('users.index'), '/users');
  assert.equal(kreft.route('users.update', 7), '/users/7');
  assert.equal(kreft.route('users.update', { user: 7, tab: 'profile' }), '/users/7?tab=profile');

  // Direct controller call with redirect + flash -> swaps page props seamlessly
  const rStore = await kreft.call('users.store', { name: 'Ali' });
  assert.equal(rStore.ok, true);
  assert.equal(calls[0].method, 'POST');
  assert.equal(calls[0].url, '/users');
  assert.equal(mounted[0].props.users[0].name, 'Ali');

  // Direct PUT and DELETE controller calls by route name
  await kreft.call('users.update', 7, { name: 'Sara' });
  assert.equal(calls[1].method, 'PUT');
  assert.equal(calls[1].url, '/users/7');

  await kreft.call('users.destroy', 7, { confirm: 'Delete?' });
  assert.equal(calls[2].method, 'DELETE');
  assert.equal(calls[2].url, '/users/7');
});

test('kreft.config custom CSS classes & inline styles for toast, confirm, prompt + kreft.shortcut', async (t) => {
  let JSDOM;
  try { ({ JSDOM } = require('jsdom')); } catch (_) { return t.skip('jsdom not installed'); }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-theme-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, 'artisan'), '#!/usr/bin/env php\n');
  fs.writeFileSync(path.join(dir, 'composer.json'), JSON.stringify({ name: 'laravel/laravel' }));
  spawnSync(process.execPath, [CLI, 'add', 'laravel', '--force', dir], { cwd: ROOT, encoding: 'utf8' });
  const bridgeCode = fs.readFileSync(path.join(dir, 'public', 'js', 'kreft-bridge.js'), 'utf8');

  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost/users', runScripts: 'outside-only' });
  dom.window.Kreftjs = { api: { setup: () => {} } };
  dom.window.eval(bridgeCode);
  const kreft = dom.window.kreft;

  kreft.config({
    toast: {
      position: 'bottom-right',
      className: 'rounded-xl px-4 py-3',
      types: { success: { className: 'bg-emerald-600 text-white' } },
    },
    dialog: {
      cardClass: 'my-dialog-card',
      confirmClass: 'my-confirm-btn',
      dangerClass: 'my-danger-btn',
      cancelClass: 'my-cancel-btn',
    },
  });

  // Styled toast with position & per-call inline style
  kreft.toast('Saved!', { type: 'success', style: { letterSpacing: '1px' }, duration: 5000 });
  const host = dom.window.document.getElementById('kreft-toast-host-bottom-right');
  assert.ok(host);
  const toastEl = host.querySelector('.kreft-toast--success');
  assert.ok(toastEl);
  assert.match(toastEl.className, /bg-emerald-600/);
  assert.equal(toastEl.style.letterSpacing, '1px');

  // Styled confirm dialog with global classes + per-call cardStyle
  const c = kreft.confirm('Delete item?', null, { danger: true, cardStyle: { borderWidth: '2px' } });
  const card = dom.window.document.querySelector('.kreft-dialog-card');
  assert.match(card.className, /my-dialog-card/);
  assert.equal(card.style.borderWidth, '2px');
  const confirmBtn = dom.window.document.querySelector('.kreft-dialog-confirm');
  assert.match(confirmBtn.className, /my-danger-btn/);
  confirmBtn.click();
  assert.equal(await c, true);

  // Keyboard shortcut helper (mod+k)
  let fired = 0;
  const stop = kreft.shortcut('mod+k', () => { fired++; });
  dom.window.document.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'k', metaKey: true }));
  assert.equal(fired, 1);
  stop();
  dom.window.document.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'k', metaKey: true }));
  assert.equal(fired, 1);
});

test('Livewire-style pg.render() places clickable SPA pagination anywhere on the page with ellipsis & custom classes', async (t) => {
  let JSDOM;
  try { ({ JSDOM } = require('jsdom')); } catch (_) { return t.skip('jsdom not installed'); }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-pg-links-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, 'artisan'), '#!/usr/bin/env php\n');
  fs.writeFileSync(path.join(dir, 'composer.json'), JSON.stringify({ name: 'laravel/laravel' }));
  spawnSync(process.execPath, [CLI, 'add', 'laravel', '--force', dir], { cwd: ROOT, encoding: 'utf8' });
  const bridgeCode = fs.readFileSync(path.join(dir, 'public', 'js', 'kreft-bridge.js'), 'utf8');

  const dom = new JSDOM('<!doctype html><html><body><div data-kreft-page="1" data-kreft="/kreft/Users.kreft"></div><div id="pager"></div></body></html>', { url: 'http://localhost/users', runScripts: 'outside-only' });
  const visited = [];
  dom.window.Kreftjs = { api: { setup: () => {} }, app: () => ({ mount: () => {}, unmount: () => {} }) };
  dom.window.fetch = async (url, init) => {
    visited.push({ url, only: init.headers['X-Kreft-Partial-Data'] });
    return { ok: true, status: 200, headers: { get: (h) => (h === 'X-Kreft' ? 'true' : null) }, json: async () => ({ src: '/kreft/Users.kreft', props: {}, url }) };
  };
  dom.window.eval(bridgeCode);
  const kreft = dom.window.kreft;

  kreft.config({ pagination: { btnClass: 'tw-btn', activeClass: 'tw-active' } });
  const pg = kreft.paginate({ data: [{ id: 1 }], current_page: 5, last_page: 12, total: 120, from: 41, to: 50 }, { only: ['users'] });
  assert.ok(pg.pages.some((p) => p.ellipsis));
  const html = pg.render();
  assert.match(html, /Showing 41 to 50 of 120 results/);
  assert.match(html, /tw-active/);
  assert.match(html, /data-kreft-page-num="6"/);

  // Clicking Next button triggers smooth SPA partial reload for page 6
  const host = dom.window.document.getElementById('pager');
  host.innerHTML = html;
  const page6Btn = host.querySelector('[data-kreft-page-num="6"]');
  page6Btn.click();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(visited[0].url, '/users?page=6');
  assert.equal(visited[0].only, 'users');
});

test('kreft init auto-detects Laravel/WordPress and kreft laravel:page scaffolds a ready .kreft page', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-init-cli-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, 'artisan'), '#!/usr/bin/env php\n');
  fs.writeFileSync(path.join(dir, 'composer.json'), JSON.stringify({ name: 'laravel/laravel' }));

  const r1 = spawnSync(process.execPath, [CLI, 'init'], { cwd: dir, encoding: 'utf8' });
  assert.equal(r1.status, 0, r1.stdout + r1.stderr);
  assert.ok(fs.existsSync(path.join(dir, 'app', 'Support', 'Kreft.php')));
  assert.ok(fs.existsSync(path.join(dir, 'public', 'js', 'kreft-bridge.js')));

  const r2 = spawnSync(process.execPath, [CLI, 'laravel:page', 'Posts'], { cwd: dir, encoding: 'utf8' });
  assert.equal(r2.status, 0, r2.stdout + r2.stderr);
  const page = fs.readFileSync(path.join(dir, 'public', 'kreft', 'Posts.kreft'), 'utf8');
  assert.match(page, /kreft\.filters/);
  assert.match(page, /kreft\.paginate/);
  assert.match(page, /pg\.render\(\)/);

  const r3 = spawnSync(process.execPath, [CLI, 'laravel:help'], { cwd: dir, encoding: 'utf8' });
  assert.equal(r3.status, 0);
  assert.match(r3.stdout, /kreft init laravel/);

  // Security: path traversal in kreft laravel:page is rejected
  const rBad = spawnSync(process.execPath, [CLI, 'laravel:page', '../../evil'], { cwd: dir, encoding: 'utf8' });
  assert.notEqual(rBad.status, 0);
  assert.equal(fs.existsSync(path.join(dir, 'evil.kreft')), false);
});

test('kreft-bridge.js security: blocks javascript:/data: URLs, ignores __proto__ query keys, cleans up shortcuts on navigation', async (t) => {
  let JSDOM;
  try { ({ JSDOM } = require('jsdom')); } catch (_) { return t.skip('jsdom not installed'); }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-bridge-sec-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, 'artisan'), '#!/usr/bin/env php\n');
  fs.writeFileSync(path.join(dir, 'composer.json'), JSON.stringify({ name: 'laravel/laravel' }));
  spawnSync(process.execPath, [CLI, 'init', 'laravel', '--force', dir], { cwd: ROOT, encoding: 'utf8' });
  const bridgeCode = fs.readFileSync(path.join(dir, 'public', 'js', 'kreft-bridge.js'), 'utf8');

  const dom = new JSDOM('<!doctype html><html><body><div data-kreft-page="1" data-kreft="/kreft/Users.kreft"></div></body></html>', {
    url: 'http://localhost/users?__proto__=polluted&ok=1',
    runScripts: 'outside-only',
  });
  dom.window.Kreftjs = { api: { setup: () => {} }, app: () => ({ mount: () => {}, unmount: () => {} }) };
  dom.window.eval(bridgeCode);
  const kreft = dom.window.kreft;

  // Blocks javascript: and data: URLs in visit() and download()
  const badVisit = await kreft.visit('javascript:alert(1)');
  assert.equal(badVisit.blocked, true);
  assert.equal(kreft.download('javascript:alert(1)'), null);
  assert.equal(kreft.download('data:text/html,<script>alert(1)</script>'), null);

  // Drops __proto__ from kreft.query()
  const q = kreft.query();
  assert.equal(q.ok, '1');
  assert.equal(Object.prototype.hasOwnProperty.call(q, '__proto__'), false);

  // Shortcuts are cleaned up on livewire:navigated
  let hits = 0;
  kreft.shortcut('mod+k', () => { hits++; });
  dom.window.document.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'k', metaKey: true }));
  assert.equal(hits, 1);
  dom.window.document.dispatchEvent(new dom.window.Event('livewire:navigated'));
  dom.window.document.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'k', metaKey: true }));
  assert.equal(hits, 1);
});

// <x-kreft> takes `is` (the file in public/kreft/) and every other attribute as a prop, or the component written
// inside the tag. The docs once showed component="…" :props="[…]", which the shipped component never read.
test('the docs write <x-kreft> the way the shipped Blade component reads it', () => {
  const component = fs.readFileSync(path.join(ROOT, 'templates/integrations/laravel/resources/views/components/kreft.blade.php'), 'utf8');
  assert.match(component, /@props\(\['is' => null\]\)/);
  assert.match(component, /data-kreft-inline="1"/, 'the component written inside the tag');
  for (const file of ['docs/LARAVEL.md', 'docs/LARAVEL_AR.md', 'docs/README.md', 'book/ar/28-laravel-wordpress.md']) {
    const doc = fs.readFileSync(path.join(ROOT, file), 'utf8');
    assert.doesNotMatch(doc, /<x-kreft component=|<x-kreft[^>]*:props="\[/, file + ' has no component=/:props= form');
    assert.match(doc, /<x-kreft is="Counter" :start="5" \/>/, file + ' shows is= and a prop');
    assert.match(doc, /<x-kreft :start="5">\n  prop start = 0\n/, file + ' shows the inline form');
  }
});
