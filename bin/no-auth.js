/*
 * kreft new my-app --no-auth
 *
 * A new app comes with login, registration, password reset, email verification, a profile and an admin area. This takes
 * all of that out again, so the app starts as a plain site: the home page, the error monitor and the tests
 * (and the Todos example when --db is used), without a users table, sessions or sign-in pages.
 * It runs on a freshly copied template, before the TypeScript step, so every file is still plain .js.
 */
const fs = require('fs');
const path = require('path');

const TO_REMOVE = [
  // frontend: the sign-in pages, the profile, the admin pages and what only they use
  'frontend/pages/auth', 'frontend/pages/Profile.kreft', 'frontend/pages/Users.kreft', 'frontend/pages/Dashboard.kreft',
  'frontend/components/profile', 'frontend/components/StatCard.kreft', 'frontend/layouts/guest.kreft',
  // backend: the auth routes, controllers, middleware, models and the users table
  'backend/routes/auth.js', 'backend/app/Auth',
  'backend/app/Http/Controllers/Auth', 'backend/app/Http/Controllers/Admin', 'backend/app/Http/Controllers/ProfileController.js',
  'backend/app/Http/Middleware', 'backend/app/Http/Requests/Auth',
  'backend/app/Models/User.js', 'backend/app/Models/PersonalAccessToken.js',
  'backend/config/auth.js', 'backend/database/migrations/0001_01_01_000000_create_users_table.js',
  'lang/en/auth.json', 'lang/en/passwords.json',
];

const API = (todos) => `// Your API: every address here starts with /api.
// All API routes live directly in this file. Add your new routes here!
// See them all anytime with: kreft route:list
const { Route } = require('kreftjs/server')
${todos ? `const TodoController = require('../app/Http/Controllers/TodoController')

// The todos table: index, store, show, update, destroy (app/Http/Controllers/TodoController.js)
Route.apiResource('todos', TodoController)

` : ''}// Example public endpoint: GET /api/hello?name=World
Route.get('/hello', (req) => ({ hello: req.input('name', 'world'), app: process.env.APP_NAME }))

// This app was created without sign-in. To add full Laravel-style auth later, run: kreft make:auth
`;

const PROVIDER = `// Runs once when the backend starts (and again after a change).
// A place for gates, event listeners and settings that belong to the whole app.
class AppServiceProvider {
  boot() {
    // Gate.define('view-reports', (user) => user.hasRole('editor'))   → await req.authorize('view-reports')
  }
}

module.exports = AppServiceProvider
`;

const SEEDER = (todos) => `const { Seeder } = require('kreftjs/server')

// kreft db:seed  (kreft dev --seed fills a new database)
class DatabaseSeeder extends Seeder {
  async run() {
${todos ? "    await this.call(require('./TodoSeeder'))\n" : ''}  }
}

module.exports = DatabaseSeeder
`;

const WEB = (todos) => `// Application Web Routes (this app was created without sign-in: --no-auth).

// Home page
Route.view('/', 'pages/Home.kreft').layout('none').name('home').title('Home')
${todos ? "Route.view('/todos', 'pages/Todos.kreft').name('todos').title('Todos')" : ''}
// Error monitor and test suite (tests/): for you while developing. kreft dev shows them;
// a built app leaves them out, so your visitors can never open them.
Route.dev(() => {
  Route.view('/error-monitor', 'pages/ErrorMonitor.kreft').name('error-monitor').title('Error Monitor')
  Route.prefix('/tests').name('tests.').group(() => {
    Route.view('/', 'tests/pages/Test.kreft').name('index').title('Test Suite')
    Route.view('/about', 'tests/pages/About.kreft').name('about').title('About · Tests')
  })
})
`;

const LAYOUT = (todos) => `<!-- The default layout: a slim bar and the page. Every route without .layout(…) uses it (see index.html). -->
state docs = (Kreftjs.env.PUBLIC_DOCS_URL || 'https://kreftjs.com').replace(/\\/+$/, '')   // where "Documentation" links go: PUBLIC_DOCS_URL in .env

<view>
  <header>
    <kreft-link to="/" class="brand"><img class="mark" src="logo-mark.svg" alt="" width="22" height="22">{env.PUBLIC_APP_NAME || 'My app'}</kreft-link>
    <nav>
      <kreft-link to="/" exact-class="here">Home</kreft-link>${todos ? `
      <kreft-link to="/todos" exact-class="here">Todos</kreft-link>` : ''}
      <kreft-link k-if="$router.has('error-monitor')" to="/error-monitor" exact-class="here">Error monitor</kreft-link>
      <kreft-link k-if="$router.has('tests.index')" to="/tests" exact-class="here">Tests</kreft-link>
      <a href={docs + '/docs'} target="_blank" rel="noopener">Docs</a>
      <button type="button" class="theme" @click="theme.toggle()" aria-label="Toggle theme" title="Toggle theme">
        <span k-if="theme.dark">☀</span><span k-else>🌙</span>
      </button>
    </nav>
  </header>
  <main>
    <slot></slot>
  </main>
</view>

<style scoped>
header { position: sticky; top: 0; z-index: 50; display: flex; align-items: center; gap: 14px; height: 60px; padding: 0 var(--container-pad, 28px); background: var(--background); border-bottom: 1px solid var(--border); box-sizing: border-box; }
.brand { display: inline-flex; align-items: center; gap: 8px; font-weight: 700; font-size: 16px; letter-spacing: -0.02em; color: var(--foreground); text-decoration: none; }
.mark { width: 22px; height: 22px; }
nav { display: flex; align-items: center; gap: 4px; margin-inline-start: auto; }
nav a { padding: 6px 10px; font-size: 14px; color: var(--muted); text-decoration: none; border-radius: var(--radius); }
nav a:hover, nav a.here { color: var(--foreground); background: var(--accent); }
.theme { height: 34px; width: 34px; margin-inline-start: 6px; background: var(--card); color: var(--foreground); border: 1px solid var(--border); border-radius: var(--radius); font: inherit; cursor: pointer; }
.theme:hover { background: var(--accent); }
main { width: 100%; max-width: calc(var(--container, 1240px) + var(--container-pad, 28px) * 2); margin: 0 auto; padding: 0 var(--container-pad, 28px) 48px; box-sizing: border-box; }
@media (max-width: 640px) {
  header { padding: 0 16px; }
  nav a:not(.here) { display: none; }
  main { padding: 0 16px 36px; }
}
</style>
`;

function removeAuth(target) {
  const at = (rel) => path.join(target, rel);
  const read = (rel) => fs.readFileSync(at(rel), 'utf8');
  const write = (rel, text) => fs.writeFileSync(at(rel), text);
  const todos = fs.existsSync(at('backend/app/Http/Controllers/TodoController.js'));

  for (const rel of TO_REMOVE) fs.rmSync(at(rel), { recursive: true, force: true });
  fs.mkdirSync(at('backend/app/Http/Middleware'), { recursive: true });
  fs.writeFileSync(at('backend/app/Http/Middleware/.gitkeep'), '');

  write('backend/routes/api.js', API(todos));
  write('backend/app/Providers/AppServiceProvider.js', PROVIDER);
  write('backend/database/seeders/DatabaseSeeder.js', SEEDER(todos));
  write('frontend/routes/web.kreft', WEB(todos));
  write('frontend/layouts/app.kreft', LAYOUT(todos));

  // index.html: no auth store, no guards, no "signed out" handling; the router keeps its pages and layout
  let html = read('frontend/index.html');
  const from = html.indexOf('    // Who is signed in.');
  const to = html.indexOf("    Kreftjs.app('App.kreft')");
  if (from >= 0 && to > from) {
    html = html.slice(0, from) + `    const router = Kreftjs.router({
      routes: ['routes/web.kreft'], // the pages are in routes/web.kreft; add more files: kreft make:routes admin
      layout: 'app',              // every page goes inside layouts/app.kreft…
      errors: 'errors',           // error pages: errors/404.kreft for unknown addresses, abort(403) → errors/403.kreft
    })

` + html.slice(to);
  }
  html = html.replace(/ *\.component\('StatCard'[^\n]*\n/, '');
  write('frontend/index.html', html);

  // the home page loses its Log in / Sign up / Dashboard links. A link shown only for a signed-in (or signed-out)
  // visitor goes, and so does the k-else link right after it ("Log in" after "Dashboard"): left alone, that k-else
  // has no k-if before it and points at a /login page this app does not have.
  const home = 'frontend/pages/Home.kreft';
  const AUTH_LINK = /[ \t]*<kreft-link k-if="!?\$store\.auth\.user"[^>]*>[\s\S]*?<\/kreft-link>[ \t]*\r?\n(?:[ \t]*<kreft-link k-else\b[^>]*>[\s\S]*?<\/kreft-link>[ \t]*\r?\n)?/g;
  if (fs.existsSync(path.join(target, home))) {
    write(home, read(home).replace(AUTH_LINK, ''));
  }

  const readme = read('README.md');
  write('README.md', readme.replace(/\n\n/, '\n\n> Created with `--no-auth`: there is no login, registration, profile or users table. Run `kreft make:auth` anytime to add Laravel-style authentication.\n\n'));
  return { todos };
}

// Copy a template file or directory into the project without overwriting existing files unless force is true.
function copyAuthEntry(src, dest, { force, created, skipped }, root) {
  if (!fs.existsSync(src)) return;
  const st = fs.statSync(src);
  if (st.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    for (const e of fs.readdirSync(src)) copyAuthEntry(path.join(src, e), path.join(dest, e), { force, created, skipped }, root);
    return;
  }
  const rel = path.relative(root, dest).split(path.sep).join('/');
  if (fs.existsSync(dest) && !force) { skipped.push(rel); return; }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
  created.push(rel);
}

// kreft make:auth [--force]: register & scaffold full Laravel-style authentication (login, register, password reset,
// email verification, 2FA, sessions, API tokens, profile, users, middleware, migration) in an existing Kreft project.
function addAuth(target = process.cwd(), { force = false } = {}) {
  const lay = require('./layout.js').layout(target);
  const root = lay.split ? lay.project : path.resolve(target);
  const template = path.join(__dirname, '..', 'templates', 'app');
  const created = [];
  const skipped = [];
  const updated = [];

  for (const rel of TO_REMOVE) {
    copyAuthEntry(path.join(template, rel), path.join(root, rel), { force, created, skipped }, root);
  }
  const gitkeep = path.join(root, 'backend', 'app', 'Http', 'Middleware', '.gitkeep');
  if (fs.existsSync(gitkeep) && fs.existsSync(path.join(root, 'backend', 'app', 'Http', 'Middleware', 'Authenticate.js'))) {
    try { fs.unlinkSync(gitkeep); } catch (_) {}
  }

  // 1. Wire backend/routes/api.js -> require('./auth')
  const apiFile = path.join(root, 'backend', 'routes', 'api.js');
  if (fs.existsSync(apiFile)) {
    const apiSrc = fs.readFileSync(apiFile, 'utf8');
    if (!/require\s*\(\s*['"]\.\/auth['"]\s*\)|from\s+['"]\.\/auth(?:\.js)?['"]/.test(apiSrc)) {
      const next = apiSrc.replace(
        /(\n|^)(const\s+\{\s*Route\b[^\n]*\n)/,
        `$1$2\n// Authentication routes (login, register, password reset, email verification, 2FA, sessions, tokens)\nrequire('./auth')\n`,
      );
      fs.writeFileSync(apiFile, next !== apiSrc ? next : `require('./auth')\n` + apiSrc);
      updated.push('backend/routes/api.js');
    }
  }

  // 2. Wire frontend/routes/web.kreft -> /login, /register, /forgot-password, /reset-password, /verify-email, /dashboard, /profile, /users
  const webFile = path.join(root, 'frontend', 'routes', 'web.kreft');
  if (fs.existsSync(webFile)) {
    const webSrc = fs.readFileSync(webFile, 'utf8');
    if (!/['"]\/register['"]/.test(webSrc) && !/['"]\/login['"]/.test(webSrc)) {
      const authBlock = `\n// Protected Dashboard & management pages (requires signed-in user)
Route.middleware('auth').group(() => {
  Route.view('/dashboard', 'pages/Dashboard.kreft').name('dashboard').title('Dashboard')
  Route.view('/users', 'pages/Users.kreft').name('users').title('Users')
  Route.view('/profile', 'pages/Profile.kreft').name('profile').title('Profile')
})

// Authentication routes (pages/auth/), wrapped in guest layout
Route.layout('guest').group(() => {
  Route.middleware('guest').group(() => {
    Route.view('/login', 'pages/auth/Login.kreft').name('login').title('Log In')
    Route.view('/register', 'pages/auth/Register.kreft').name('register').title('Register')
    Route.view('/forgot-password', 'pages/auth/ForgotPassword.kreft').name('password.request').title('Forgot Password')
  })
  Route.view('/reset-password/:token', 'pages/auth/ResetPassword.kreft').name('password.reset').title('Reset Password')
  Route.view('/verify-email/:id?/:hash?', 'pages/auth/VerifyEmail.kreft').name('verification.notice').title('Verify Email')
  Route.view('/confirm-password', 'pages/auth/ConfirmPassword.kreft').name('password.confirm').title('Confirm Password').middleware('auth')
})\n`;
      fs.writeFileSync(webFile, webSrc.trimEnd() + '\n' + authBlock);
      updated.push('frontend/routes/web.kreft');
    }
  }

  // 3. Wire frontend/index.html -> $store.auth + auth/guest/verified middleware
  const htmlFile = path.join(root, 'frontend', 'index.html');
  if (fs.existsSync(htmlFile)) {
    let html = fs.readFileSync(htmlFile, 'utf8');
    if (!/Kreftjs\.store\(\s*['"]auth['"]/.test(html) && html.includes('const router = Kreftjs.router(')) {
      const tplHtml = fs.readFileSync(path.join(template, 'frontend', 'index.html'), 'utf8');
      const authSnippetStart = tplHtml.indexOf('    // Who is signed in.');
      const authSnippetEnd = tplHtml.indexOf("    Kreftjs.app('App.kreft')");
      const curRouterStart = html.indexOf('    const router = Kreftjs.router(');
      const curAppStart = html.indexOf("    Kreftjs.app('App.kreft')");
      if (authSnippetStart >= 0 && authSnippetEnd > authSnippetStart && curRouterStart >= 0 && curAppStart > curRouterStart) {
        html = html.slice(0, curRouterStart) + tplHtml.slice(authSnippetStart, authSnippetEnd) + html.slice(curAppStart);
        if (!html.includes("'StatCard'")) {
          html = html.replace(/(\.component\('Field'[^\n]*\n)/, "$1      .component('StatCard', 'components/StatCard.kreft')\n");
        }
        fs.writeFileSync(htmlFile, html);
        updated.push('frontend/index.html');
      }
    }
  }

  return { root, created, skipped, updated };
}

function makeAuthCommand(args = []) {
  const force = args.includes('--force') || args.includes('-f');
  const folder = args.find((a) => !a.startsWith('-')) || process.cwd();
  const res = addAuth(folder, { force });
  console.log(`\n  Authentication scaffolded (Laravel-style: login, register, password reset, email verification, 2FA, profile, sessions, tokens):`);
  if (res.created.length) console.log(`    CREATED  ${res.created.length} file${res.created.length === 1 ? '' : 's'} (controllers, routes, pages, middleware, users migration, lang/en)`);
  for (const f of res.updated) console.log(`    UPDATED  ${f}`);
  if (res.skipped.length) console.log(`    KEPT     ${res.skipped.length} existing file${res.skipped.length === 1 ? '' : 's'} (use --force to overwrite)`);
  console.log(`\n  Next:\n    kreft migrate          (create the users, sessions & tokens tables)\n    kreft dev              (open /register or /login)\n`);
  return res;
}

module.exports = { removeAuth, addAuth, makeAuthCommand, TO_REMOVE };
