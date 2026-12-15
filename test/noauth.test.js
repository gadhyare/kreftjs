// kreftjs new --no-auth: a project without login, register, profile and users; --auth keeps them
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const CLI = path.join(__dirname, '..', 'bin', 'kreftjs.js');
const make = (name, ...flags) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-noauth-'));
  const r = spawnSync(process.execPath, [CLI, 'new', name, '--js', ...flags], { cwd: dir, encoding: 'utf8', input: '' });
  assert.strictEqual(r.status, 0, r.stderr);
  return { dir, app: path.join(dir, name) };
};
const read = (app, rel) => fs.readFileSync(path.join(app, rel), 'utf8');
const has = (app, rel) => fs.existsSync(path.join(app, rel));

test('new --no-auth: no sign-in pages, routes, models or users table', () => {
  const { dir, app } = make('plain', '--no-auth');
  try {
    for (const rel of ['frontend/pages/auth', 'frontend/pages/Profile.kreft', 'frontend/pages/Dashboard.kreft', 'frontend/layouts/guest.kreft',
      'backend/routes/auth.js', 'backend/app/Models/User.js', 'backend/app/Http/Controllers/Auth', 'backend/config/auth.js']) {
      assert.ok(!has(app, rel), rel + ' should be gone');
    }
    assert.ok(!fs.readdirSync(path.join(app, 'backend/database/migrations')).some((f) => /users/.test(f)));
    for (const rel of ['frontend/index.html', 'frontend/routes/web.kreft', 'frontend/layouts/app.kreft', 'frontend/pages/Home.kreft', 'backend/routes/api.js']) {
      assert.ok(!/\$store\.auth|auth\.user|require\('\.\/auth'\)|middleware\('auth'/.test(read(app, rel)), rel + ' still mentions auth');
    }
    assert.ok(has(app, 'frontend/pages/Home.kreft'));
    // The Dashboard link had a k-else "Log in" after it: removing only the first left a k-else with no k-if
    // (a warning on every visit) and a link to a /login page the app does not have.
    const home = read(app, 'frontend/pages/Home.kreft');
    assert.doesNotMatch(home, /to="\/(?:login|register|dashboard)"/, 'no link to a sign-in page');
    assert.doesNotMatch(home, /<kreft-link k-else/, 'no k-else left without its k-if');
    assert.ok(!has(app, 'frontend/docs/Docs.kreft'), 'the manual is not copied into new projects');
    assert.ok(!has(app, 'frontend/pages/Welcome.kreft'), 'there is no welcome tour');
    assert.ok(!/\/docs|\/welcome/.test(read(app, 'frontend/routes/web.kreft')), 'no internal docs/welcome routes');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('new --no-auth --db sqlite: the Todos example stays and is open', () => {
  const { dir, app } = make('todos', '--no-auth', '--db', 'sqlite');
  try {
    assert.ok(has(app, 'frontend/pages/Todos.kreft'));
    assert.ok(/apiResource\('todos'/.test(read(app, 'backend/routes/api.js')));
    assert.ok(!/middleware\('auth'/.test(read(app, 'backend/routes/api.js')));
    assert.ok(/\/todos/.test(read(app, 'frontend/routes/web.kreft')));
    assert.ok(/TodoSeeder/.test(read(app, 'backend/database/seeders/DatabaseSeeder.js')));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('new (and --auth) keeps the sign-in pages', () => {
  const { dir, app } = make('full', '--auth');
  try {
    for (const rel of ['frontend/pages/auth/Login.kreft', 'backend/routes/auth.js', 'backend/app/Models/User.js']) assert.ok(has(app, rel), rel);
    assert.ok(/\$store\.auth/.test(read(app, 'frontend/pages/Home.kreft')));
    const guest = read(app, 'frontend/layouts/guest.kreft');
    assert.match(guest, /class="passport"/, 'auth pages use the blueprint sheet');
    assert.doesNotMatch(guest, /DeepSeek/i, 'the DeepSeek credit is gone');
    assert.match(guest, /class="auth-nav"/, 'the auth pages have the top navbar');
    assert.match(guest, /theme\.toggle\(\)/, 'the dark/light toggle');
    assert.doesNotMatch(read(app, 'frontend/pages/Home.kreft'), /DeepSeek/i, 'the home page has no DeepSeek credit');
    assert.match(read(app, 'frontend/pages/Home.kreft'), /https:\/\/kreftjs\.com/, 'docs point to the site');
    // Default language in lang/ is English only (no ar/ or ar.json)
    assert.ok(has(app, 'lang/en.json') && has(app, 'lang/en/auth.json'), 'lang/en exists by default');
    assert.ok(!has(app, 'lang/ar') && !has(app, 'lang/ar.json'), 'lang/ar is removed by default');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('kreft make:auth scaffolds and wires Laravel-style auth into a --no-auth project', () => {
  const { dir, app } = make('reauth', '--no-auth');
  try {
    assert.ok(!has(app, 'backend/routes/auth.js'));
    assert.ok(!has(app, 'frontend/pages/auth/Register.kreft'));
    const r = spawnSync(process.execPath, [CLI, 'make:auth'], { cwd: app, encoding: 'utf8' });
    assert.strictEqual(r.status, 0, r.stdout + r.stderr);
    for (const rel of [
      'backend/routes/auth.js', 'backend/app/Models/User.js',
      'backend/app/Http/Controllers/Auth/RegisteredUserController.js',
      'backend/database/migrations/0001_01_01_000000_create_users_table.js',
      'frontend/pages/auth/Login.kreft', 'frontend/pages/auth/Register.kreft',
      'frontend/pages/Dashboard.kreft', 'frontend/layouts/guest.kreft',
      'lang/en/auth.json', 'lang/en/passwords.json',
    ]) assert.ok(has(app, rel), rel + ' should be created');
    assert.ok(!has(app, 'lang/ar'), 'make:auth keeps default language en only');
    assert.match(read(app, 'backend/routes/api.js'), /require\('\.\/auth'\)/);
    assert.match(read(app, 'frontend/routes/web.kreft'), /\/register/);
    assert.match(read(app, 'frontend/index.html'), /Kreftjs\.store\('auth'/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('new --desktop prioritizes Tauri over Electron', () => {
  const { dir, app } = make('desk', '--desktop');
  try {
    assert.ok(has(app, 'src-tauri/tauri.conf.json'), '--desktop initializes Tauri by default');
    assert.ok(!has(app, 'electron/main.js'), '--desktop does not initialize Electron');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
