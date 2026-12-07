// Laravel integration (`kreft add laravel` / `kreft init:laravel`)
// Supports both pure .kreft Inertia-style pages + Blade/Livewire islands inside Laravel (PHP),
// .kreft pages inside Laravel for Rust (laravel-rust.js) and Laravel for Go (laravel-go.js),
// and a Sanctum API client when run inside a standalone KreftJS app.
'use strict';

const fs = require('fs');
const path = require('path');
const { readTemplate, writeSafe, copyTemplate, appendEnvExample } = require('./shared.js');
const { chosenFolder, installRuntime, useFolder } = require('./laravel-assets.js');
const { hasAdminArea, wantsAdmin } = require('./laravel-auth.js');
const { isLaravelRustApp, initLaravelRust, rustPageUsage } = require('./laravel-rust.js');
const { isLaravelGoApp, initLaravelGo, goPageUsage } = require('./laravel-go.js');

function buildLaravelShell(root) {
  const hasLivewireLayout = fs.existsSync(path.join(root, 'resources', 'views', 'components', 'layouts', 'app.blade.php'));
  const hasAppLayout = fs.existsSync(path.join(root, 'resources', 'views', 'layouts', 'app.blade.php'))
    && fs.existsSync(path.join(root, 'app', 'View', 'Components', 'AppLayout.php'));
  const hasViteCss = fs.existsSync(path.join(root, 'resources', 'css', 'app.css'))
    && ['vite.config.js', 'vite.config.ts', 'vite.config.mjs'].some((f) => fs.existsSync(path.join(root, f)));

  const mountTag = `@once
  <script>window.__KREFT_ROUTES__={!! json_encode(\\App\\Support\\Kreft::routes(), JSON_HEX_TAG | JSON_UNESCAPED_UNICODE) !!};</script>
  <script src="{{ asset('js/kreftjs.js') }}?v={{ @filemtime(public_path('js/kreftjs.js')) ?: 1 }}"></script>
  <script src="{{ asset('js/kreft-bridge.js') }}?v={{ @filemtime(public_path('js/kreft-bridge.js')) ?: 1 }}" defer></script>
@endonce
<div wire:ignore data-kreft-page="1" data-kreft="{{ $src }}"><script type="application/json" data-kreft-props>{!! json_encode($props, JSON_HEX_TAG | JSON_UNESCAPED_UNICODE) !!}</script></div>`;

  if (hasLivewireLayout) {
    return `<x-layouts.app :title="$title ?? config('app.name', 'Laravel')">\n${mountTag}\n</x-layouts.app>\n`;
  }
  if (hasAppLayout) {
    return `<x-app-layout>\n${mountTag}\n</x-app-layout>\n`;
  }
  const baseShell = readTemplate('laravel', 'resources', 'views', 'kreft.blade.php');
  return hasViteCss
    ? baseShell.replace('</head>', "  @vite(['resources/css/app.css'])\n</head>")
    : baseShell;
}

// --auth (Laravel for Go and Rust): the account pages, and the admin area when --admin is given or the answer is yes.
async function authOptions(root, args, port) {
  if (!args.includes('--auth')) return null;
  const appHasAdmin = hasAdminArea(root, port === 'go'
    ? { folders: ['kreft/admin', 'handlers/admin'], routeFiles: ['routes/web.go'] }
    : { folders: ['src/kreft_admin.rs', 'src/http/handlers/admin.rs', 'src/http/handlers/admin'], routeFiles: ['src/routes/web.rs'] });
  const kreftAdmin = fs.existsSync(path.join(root, port === 'go' ? 'kreft/admin' : 'src/kreft_admin.rs'));
  return { admin: kreftAdmin || await wantsAdmin(args, appHasAdmin) };
}

async function initLaravel(args = []) {
  const force = args.includes('--force') || args.includes('-f');
  const forceBlade = args.includes('--blade');
  const folder = args.find((a) => !a.startsWith('-')) || process.cwd();
  const root = path.resolve(folder);
  const isLaravelApp = forceBlade || (fs.existsSync(path.join(root, 'artisan')) && fs.existsSync(path.join(root, 'composer.json')));
  const runtimeFolder = chosenFolder(root, args); // public/js (default) or public/vendor/kreft (--vendor)
  if (!isLaravelApp && isLaravelRustApp(root)) return initLaravelRust(root, { force, folder: runtimeFolder, auth: await authOptions(root, args, 'rust') });
  if (!isLaravelApp && isLaravelGoApp(root)) return initLaravelGo(root, { force, folder: runtimeFolder, auth: await authOptions(root, args, 'go') });
  if (isLaravelApp && args.includes('--auth')) {
    console.log('\n  --auth is for Laravel for Go and Rust. In Laravel (PHP), log in, register and the dashboard come from a starter kit:'
      + '\n  `laravel new my-app --livewire` (or --react, --vue, --svelte). Kreft pages work next to it.');
  }
  const created = [];
  const skipped = [];
  const updated = [];
  const removed = [];
  const ctx = { force, created, skipped, updated, removed };

  if (isLaravelApp) {
    installRuntime(root, runtimeFolder, ctx);
    copyTemplate(['laravel', 'public', 'kreft', 'Counter.kreft'], path.join(root, 'public', 'kreft', 'Counter.kreft'), ctx, root);
    copyTemplate(['laravel', 'public', 'kreft', 'AGENTS.md'], path.join(root, 'public', 'kreft', 'AGENTS.md'), ctx, root);
    copyTemplate(['laravel', 'app', 'Support', 'Kreft.php'], path.join(root, 'app', 'Support', 'Kreft.php'), ctx, root);
    writeSafe(path.join(root, 'resources', 'views', 'kreft.blade.php'), buildLaravelShell(root), ctx, root);
    copyTemplate(['laravel', 'resources', 'views', 'components', 'kreft.blade.php'], path.join(root, 'resources', 'views', 'components', 'kreft.blade.php'), ctx, root);
    useFolder(root, runtimeFolder, ctx);

    console.log('\n  KreftJS configured for Laravel:');
    for (const f of created) console.log(`    CREATED  ${f}`);
    for (const f of updated) console.log(`    UPDATED  ${f}  (loads the runtime from public/${runtimeFolder}/)`);
    for (const f of removed) console.log(`    REMOVED  ${f}  (the runtime moved)`);
    for (const f of skipped) console.log(`    KEPT     ${f}`);
    console.log(`\n  Return a .kreft page directly from any Controller (no Blade view needed!):\n    use App\\Support\\Kreft;\n    return Kreft::render('Users', ['users' => User::get()]);\n\n  Or embed inside any existing Blade/Livewire view:\n    <x-kreft is="Counter" :start="5" />\n`);
    return { mode: 'laravel-blade', root, folder: runtimeFolder, created, skipped, updated, removed };
  }

  const lay = require('../layout.js').layout(root);
  const front = lay.frontend || root;
  const projectRoot = lay.project || root;
  copyTemplate(['laravel', 'client', 'laravel.js'], path.join(front, 'lib', 'laravel.js'), ctx, projectRoot);
  const envUpdated = appendEnvExample(projectRoot, 'PUBLIC_LARAVEL_URL', '# Laravel API base URL (Sanctum)\nPUBLIC_LARAVEL_URL=http://127.0.0.1:8000');

  console.log('\n  KreftJS ↔ Laravel (Sanctum API) configured:');
  for (const f of created) console.log(`    CREATED  ${f}`);
  if (envUpdated) console.log('    UPDATED  .env.example  (PUBLIC_LARAVEL_URL)');
  for (const f of skipped) console.log(`    KEPT     ${f}`);
  console.log(`\n  Usage:\n    import { laravel } from './lib/laravel.js'\n    await laravel.login({ email, password })\n    const user = await laravel.user()\n`);
  return { mode: 'laravel-api', root: projectRoot, created, skipped, envUpdated };
}

function makeLaravelPage(args = []) {
  const force = args.includes('--force') || args.includes('-f');
  const positional = args.filter((a) => !a.startsWith('-'));
  const rawName = positional[0];
  const root = path.resolve(positional[1] || process.cwd());
  if (!rawName) {
    console.error('  Usage: kreft laravel:page <Name>   (example: kreft laravel:page Users)');
    process.exitCode = 1;
    return null;
  }
  const cleanName = rawName.replace(/\.kreft$/i, '').replace(/\\/g, '/').replace(/^\/+/, '');
  const kreftDir = path.resolve(root, 'public', 'kreft');
  const dest = path.resolve(kreftDir, `${cleanName}.kreft`);
  if (cleanName.includes('..') || !dest.startsWith(kreftDir + path.sep)) {
    console.error(`  Invalid page name "${rawName}": path must stay inside public/kreft/.`);
    process.exitCode = 1;
    return null;
  }
  const baseName = path.basename(cleanName);
  const propKey = baseName.charAt(0).toLowerCase() + baseName.slice(1);
  const content = `prop ${propKey} = {}
state f = kreft.filters({ search: '', sort: '' }, { only: ['${propKey}'], debounce: 150 })
derive pg = kreft.paginate(${propKey}, { only: ['${propKey}'] })

<view>
  <div class="p-6 max-w-5xl mx-auto">
    <div class="flex items-center justify-between gap-3 mb-4">
      <h1 class="text-2xl font-bold">${baseName}</h1>
      <input k-model="f.values.search" @input="f.applyDebounced()" placeholder="Search..." class="border rounded-lg px-3 py-1.5 text-sm" />
    </div>

    <div class="space-y-2">
      {for item of pg.items}
        <div class="p-3 border rounded-lg">{item.name || item.title || item.id}</div>
      {empty}
        <p class="text-sm text-slate-500">No items found.</p>
      {/for}
    </div>

    <div k-html="pg.render()"></div>
  </div>
</view>
`;
  const created = [];
  const skipped = [];
  writeSafe(dest, content, { force, created, skipped }, root);
  for (const f of created) console.log(`  CREATED  ${f}`);
  for (const f of skipped) console.log(`  KEPT     ${f}  (pass --force to overwrite)`);
  if (isLaravelRustApp(root)) {
    console.log(rustPageUsage(cleanName, baseName, propKey));
    return { dest, created, skipped };
  }
  if (isLaravelGoApp(root)) {
    console.log(goPageUsage(cleanName, baseName, propKey));
    return { dest, created, skipped };
  }
  console.log(`\n  Return it from your Laravel Controller:\n    use App\\Support\\Kreft;\n    return Kreft::render('${cleanName}', ['${propKey}' => /* query */->paginate(10)->withQueryString()], '${baseName}');\n`);
  return { dest, created, skipped };
}

function laravelHelp() {
  console.log(`
  KreftJS for Laravel (pure .kreft Inertia-style SPA + Blade/Livewire islands)

  Setup inside an existing Laravel project:
    kreft init                  Auto-detect Laravel and install KreftJS files
    kreft init laravel          Install/refresh KreftJS in Laravel (--force to overwrite)
    kreft init laravel --vendor The runtime files in public/vendor/kreft/ instead of public/js/ (--js: back)
    kreft init laravel --auth   Laravel for Go and Rust: account pages, and an admin dashboard if you want one
    kreft laravel:page Users    Scaffold public/kreft/Users.kreft with filters & pagination

  In a Laravel Controller:
    return Kreft::render('Users', [
        'users' => User::latest()->paginate(10)->withQueryString(),
        'stats' => Kreft::defer(fn () => Analytics::heavy()),
        'can'   => Kreft::can(['create' => User::class]),
    ], 'Users');

  In public/kreft/Users.kreft:
    kreft.route('users.update', id)        Resolve named Laravel Controller routes
    kreft.call('users.update', id, data)   Call Controller route by name (auto method + CSRF + flash toast)
    kreft.filters({ search: '' }, { only: ['users'] })   URL-synced debounced filters
    kreft.paginate(users, { only: ['users'] })           pg.items + <div k-html="pg.render()"></div>
    kreft.form(data) / kreft.crud('/users', users)       Reactive forms & 1-line CRUD
    kreft.prompt(...) / kreft.confirm(...) / kreft.toast(...) / kreft.modal('/url') / kreft.config({...})

  Laravel for Rust (kreft init laravel in a Cargo project that uses laravel-rust):
    kreft::page("Users")
        .prop("users", users)
        .defer("stats", async || Ok(stats().await?))
        .render(&request).await
    kreft::location(&request, "/export.csv")   Leave the single-page app
    Shared props and the route table for kreft.call() live in src/kreft.rs (see public/kreft/AGENTS.md).

  Laravel for Go (kreft init laravel in a Go module that requires go.laravel.com):
    kreft.Page("Users").
        Prop("users", users).
        Defer("stats", func() (any, error) { return stats(r) }).
        Render(r)
    kreft.Location(r, "/export.csv")             Leave the single-page app
    Named routes (.Name("posts.update")) reach kreft.call() through kreft.Register(app) in services.New.
`);
}

module.exports = { initLaravel, makeLaravelPage, laravelHelp };
