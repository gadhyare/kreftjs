# Part IV — Ship

The pieces exist. These last four letters assemble the application, export its data, keep a path back to plain Laravel, and put it online.

# W — Wiring: The Complete Task Board

## What it is

This chapter is the map of the finished example. It does not repeat every line; Appendix I prints every file. Read this chapter to see how the files depend on one another and in what order to create them.

## How it works here

### The file tree

```text
app/
  Http/
    Controllers/
      DashboardController.php
      TaskController.php
    Requests/
      StoreTaskRequest.php
      UpdateTaskRequest.php
  Jobs/
    SendTaskDigest.php
  Models/
    Task.php
    User.php                 # add tasks()
  Policies/
    TaskPolicy.php
  Providers/
    AppServiceProvider.php   # share auth
  Support/
    Kreft.php                # generated

database/
  factories/TaskFactory.php
  migrations/2026_11_26_000000_create_tasks_table.php
  seeders/DatabaseSeeder.php

public/
  js/
    kreftjs.js               # generated
    kreft-bridge.js          # generated
  kreft/
    Dashboard.kreft
    Tasks/
      Index.kreft
      Form.kreft
      Show.kreft
      QuickAdd.kreft

resources/
  css/app.css
  views/
    kreft.blade.php          # host page
    components/kreft.blade.php
    tasks/quick-add.blade.php

routes/
  web.php

tests/
  Feature/TaskBoardTest.php
```

### The routes

```php
Route::middleware('auth')->group(function () {
    Route::get('/dashboard', DashboardController::class)->name('dashboard');

    Route::get('/tasks/export', [TaskController::class, 'export'])->name('tasks.export');
    Route::patch('/tasks/{task}/toggle', [TaskController::class, 'toggle'])->name('tasks.toggle');
    Route::get('/tasks/{task}/attachment', [TaskController::class, 'attachment'])->name('tasks.attachment');
    Route::post('/tasks/{task}/digest', [TaskController::class, 'digest'])->name('tasks.digest');
    Route::get('/tasks/{task}/digest/status', [TaskController::class, 'digestStatus'])->name('tasks.digest.status');

    Route::resource('tasks', TaskController::class);
});
```

### The request flow

```text
GET /tasks
  → auth middleware
  → TaskController@index
  → policy-aware query, paginator, deferred stats
  → Kreft::render('Tasks/Index', props, 'Tasks')
  → normal request: resources/views/kreft.blade.php
  → browser fetches /kreft/Tasks/Index.kreft
  → bridge mounts the page

click "New task"
  → kreft.modal('/tasks/create')
  → GET /tasks/create with X-Kreft: true
  → TaskController@create
  → Kreft::render('Tasks/Form', ['task' => null], 'New task')
  → JSON payload mounted in the overlay

submit the form
  → form.post('/tasks')
  → POST /tasks with CSRF + Accept: application/json
  → StoreTaskRequest validates and authorizes
  → Task created; redirect to /tasks with flash
  → form closes the modal and visits /tasks with only: ['tasks', 'stats']
  → new page props, list and stats updated; the form's toast option shows the success message
```

### Build it in this order

1. **B — install.** Run `kreft init laravel`.
2. **D — data.** Create the migration, model, factory and seeder. Run `php artisan migrate:fresh --seed`.
3. **G — access.** Add the policy. Confirm `php artisan route:list` shows the task routes.
4. **C — controller.** Add `index`, `create`, `store`, `show`, `edit`, `update`, `destroy`.
5. **E — routes.** Add the resource and the extra endpoints. Name them.
6. **F — form.** Create `Tasks/Form.kreft` and the two Form Requests.
7. **A/L/P — index.** Create `Tasks/Index.kreft` with filters, a list and pagination.
8. **M/N/O — interaction.** Add the modal, toasts, confirmation and optimistic toggle.
9. **J/Q/U/X — depth.** Add deferred stats, the digest job, the attachment and the export.
10. **T — tests.** Run the feature tests before the browser smoke test.
11. **Z — deploy.** Follow the production checklist.

### The acceptance test

The example is finished when all of these are true:

- [ ] A guest is redirected from `/tasks` to `/login`.
- [ ] A signed-in user sees only their own tasks.
- [ ] Search, status and priority survive a page refresh because they are in the URL.
- [ ] Pagination keeps the filters.
- [ ] "New task" opens a modal, a bad title shows an error under the field, and a good title adds the row.
- [ ] "Edit" opens with the current values, including the due date.
- [ ] The checkbox toggles immediately, and a forced server failure rolls it back.
- [ ] Delete asks for confirmation and shows a success toast.
- [ ] The attachment downloads for the owner and returns `403` for another user.
- [ ] The CSV export contains the filtered rows, not only the current page.
- [ ] The statistics arrive after the list, without blocking it.
- [ ] `php artisan test` passes.

### The one thing to customize first

The example assumes a signed-in Laravel application. If your project has no auth yet, install Laravel Breeze:

```bash
composer require laravel/breeze --dev
php artisan breeze:install blade
npm install
npm run build
php artisan migrate
```

Breeze gives you `/login`, `/register`, `/dashboard`, the `auth` middleware and a Blade layout. The Task Board replaces the dashboard page with its own `DashboardController` page; keep Breeze's login and registration.

If you use another starter kit, keep its auth routes and point the Task Board's `/dashboard` route at `DashboardController`. The rest of the example does not depend on Breeze.

> **In the Task Board.** Appendix I contains this exact tree. The routes, controller, policy, requests, pages and test are all there, in the order they appear in the tree.

> **Watch out.** Do not add `/tasks/export` after `Route::resource`. The `{task}` parameter will match the word `export` and Laravel will try to show a task with ID "export".

# X — eXports: CSV, Excel, JSON, and Print

## What it is

The bridge can export the rows already in the browser, or download a file produced by Laravel. Use the client helpers for a quick "export what I see"; use a server route for the full filtered dataset.

## How it works here

### Client-side helpers

```js
const rows = pg.items

kreft.exportCsv(rows, 'tasks.csv', ['id', 'title', 'status', 'priority', 'due_at'])
kreft.exportExcel(rows, 'tasks.xls', ['id', 'title', 'status', 'priority', 'due_at'])
kreft.exportJson(rows, 'tasks.json')
kreft.exportPdf('Tasks', '#task-table')
```

| Helper | What it produces |
|---|---|
| `exportCsv` | A UTF-8 CSV with a BOM; dangerous leading `=`, `+`, `-`, `@` characters are prefixed with `'` |
| `exportExcel` | An HTML table with an `.xls` name that Excel opens; it is not a real `.xlsx` file |
| `exportJson` | Pretty-printed JSON |
| `exportPdf` | The browser's print dialog, optionally limited to one selector |

These helpers export the rows in memory. That is the current page, not every page in the database.

### A server-side CSV

For the full filtered set, stream from Laravel:

```php
use Illuminate\Support\Facades\Gate;

public function export(Request $request)
{
    Gate::authorize('viewAny', Task::class);

    $search = trim((string) $request->query('search', ''));
    $status = (string) $request->query('status', '');

    $tasks = Task::query()
        ->visibleTo($request->user())
        ->when($search !== '', function ($query) use ($search) {
            $query->where('title', 'like', "%{$search}%");
        })
        ->when(in_array($status, ['todo', 'doing', 'done'], true), function ($query) use ($status) {
            $query->where('status', $status);
        })
        ->orderBy('due_at')
        ->cursor();

    return response()->streamDownload(function () use ($tasks) {
        $out = fopen('php://output', 'w');

        fputcsv($out, ['ID', 'Title', 'Status', 'Priority', 'Due', 'Completed'], ',', '"', '');

        foreach ($tasks as $task) {
            fputcsv($out, [
                $task->id,
                $this->safeCsv($task->title),
                $task->status,
                $task->priority,
                $task->due_at?->toDateString(),
                $task->completed_at?->toDateTimeString(),
            ], ',', '"', '');
        }

        fclose($out);
    }, 'tasks-' . now()->format('Y-m-d') . '.csv', [
        'Content-Type' => 'text/csv; charset=UTF-8',
    ]);
}

private function safeCsv(?string $value): string
{
    $value = (string) $value;

    return preg_match('/^[=+\-@]/', $value) ? "'" . $value : $value;
}
```

`cursor()` keeps memory flat on a large table. `streamDownload` sends the file as it is produced. The empty fifth argument to `fputcsv` avoids PHP 8.4's deprecation warning about the default escape character.

### Trigger the download

```js
action exportCsv() {
  kreft.download('/tasks/export', {
    search: f.values.search,
    status: f.values.status,
    priority: f.values.priority,
  })
}
```

`kreft.download(path, params)` builds a URL with the current filters and sets `window.location.href`. The browser downloads the response because of `Content-Disposition`.

### Why the server export matters

A client-side export is convenient, but it cannot see rows the browser never received. If the user filtered 400 tasks and the page shows 9, a client CSV has 9 rows. The server export applies the same filters to the whole table.

### CSV injection

A cell beginning with `=`, `+`, `-` or `@` can be interpreted as a formula by a spreadsheet. The bridge's client export prefixes those cells with `'`. The server example does the same in `safeCsv`. Do not skip this step for user-controlled text.

### PDF

`kreft.exportPdf` calls `window.print()`. It is a print layout, not a PDF library. For a real server-generated PDF, install a package such as Dompdf or Snappy and return a `response()->streamDownload`. That is outside the zero-dependency integration, so the example uses the browser print path.

### Excel

`exportExcel` produces an HTML table with an `.xls` name. Excel opens it; some spreadsheet tools warn about the format. For a true `.xlsx`, use a server-side writer such as PhpSpreadsheet. The helper is intentionally dependency-free.

> **In the Task Board.** The index has an "Export CSV" button that calls the server route with the current filters. The route is authorized by `viewAny` and scoped by `visibleTo`.

> **Watch out.** Do not trust the filename or the row data in a client export. The server route is the one that must enforce the policy.

> **Watch out.** A streamed CSV with a `200` status cannot show a friendly error page after the first bytes are sent. Authorize and validate before opening the stream.

# Y — Yielding: Coexistence and the Sanctum API Mode

## What it is

You do not have to choose between "all Blade" and "all Kreft". Most successful adoptions are incremental: one page, then one island, then a few more pages. And when the frontend is genuinely separate, Laravel can be the API instead of the host.

## How it works here

### The coexistence matrix

| Situation | Keep Laravel | Add Kreft |
|---|---|---|
| Marketing pages, blog, SEO | Blade | Nothing; server-rendered HTML is better |
| Auth screens | Breeze/Jetstream Blade | Nothing, unless you want a custom flow |
| A dashboard with filters | Controller + policy | A full `.kreft` page |
| One reactive widget in a long Blade page | The Blade page | `<x-kreft>` island |
| A Livewire screen with a complex client widget | Livewire for the page | `<x-kreft>` inside `wire:ignore` |
| A separate mobile-shaped frontend | API + Sanctum | A standalone Kreft app |

### Start with one page

1. Pick a page with repeated interaction: a list with filters, a form with validation, a detail view with actions.
2. Keep its Laravel route, controller, policy and Form Requests.
3. Change the controller's return from `view(...)` to `Kreft::render(...)`.
4. Move the Blade markup into a `.kreft` file, keeping the same data.
5. Keep the old Blade view in the repository until the new page has passed its tests.

This is reversible. If the page does not work out, switch the return back to `view(...)`.

### Start with one island

If a page is mostly server-rendered content, do not rewrite it. Put the interactive part in a `.kreft` file and mount it:

```blade
<x-kreft is="Tasks/QuickAdd" :user="auth()->user()->only(['id', 'name'])" />
```

The island can call the same controller routes as the rest of the application. It does not need its own page shell.

### Livewire events

Kreft → Livewire:

```js
kreft.dispatch('task-created', { id: task.id })
```

```php
#[On('task-created')]
public function refreshTasks(): void
{
    // ...
}
```

Livewire → Kreft: dispatch a browser event from the Livewire component and listen in a small script, or re-render the Blade region so a fresh island mounts. The bridge's `MutationObserver` also mounts islands that Livewire inserts.

### The Sanctum API mode

This is the other direction: a standalone Kreft application, built with `kreft new`, talks to Laravel as an API.

**In the Kreft app:**

```bash
kreft add laravel
```

This writes `lib/laravel.js` and adds `PUBLIC_LARAVEL_URL` to `.env.example`. Set it in `.env`:

```dotenv
PUBLIC_LARAVEL_URL=http://127.0.0.1:8000
```

Use the client:

```js
import { laravel } from '../lib/laravel.js'

await laravel.login({ email, password })
const user = await laravel.user()
const tasks = await laravel.get('/api/tasks')
await laravel.post('/api/tasks', { title: 'From the Kreft app' })
await laravel.logout()
```

**In Laravel:**

```bash
composer require laravel/sanctum
php artisan install:api
php artisan migrate
```

If your Laravel version does not have `install:api`, publish Sanctum's config and migrations manually:

```bash
php artisan vendor:publish --provider="Laravel\Sanctum\SanctumServiceProvider"
```

Configure the SPA domains and cookies in `.env`:

```dotenv
APP_URL=http://localhost:8000
SANCTUM_STATEFUL_DOMAINS=localhost:8000
SESSION_DOMAIN=.localhost
```

Configure CORS with credentials:

```php
// config/cors.php
return [
    'paths' => ['api/*', 'sanctum/csrf-cookie', 'login', 'logout', 'register'],
    'allowed_methods' => ['*'],
    'allowed_origins' => ['http://localhost:8000'],
    'allowed_headers' => ['*'],
    'supports_credentials' => true,
];
```

Add the auth routes your app needs:

```php
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Route;

Route::post('/login', function (Request $request) {
    $credentials = $request->validate([
        'email' => ['required', 'email'],
        'password' => ['required', 'string'],
    ]);

    if (! Auth::attempt($credentials)) {
        return response()->json(['message' => 'Invalid credentials.'], 422);
    }

    $request->session()->regenerate();

    return response()->json(['user' => $request->user()->only(['id', 'name', 'email'])]);
});

Route::post('/logout', function (Request $request) {
    Auth::guard('web')->logout();
    $request->session()->invalidate();
    $request->session()->regenerateToken();

    return response()->json(['ok' => true]);
})->middleware('auth:sanctum');

Route::get('/api/user', fn (Request $request) => $request->user())
    ->middleware('auth:sanctum');
```

`laravel.login` first calls `/sanctum/csrf-cookie`, then posts to `/login` with credentials included. The browser keeps the session cookie. The client reads the `XSRF-TOKEN` cookie for later writes.

### API mode and token mode

Sanctum supports two patterns:

- **SPA cookies** for a browser frontend on a trusted domain. This is what `laravel.js` sets up.
- **API tokens** for mobile apps, third-party clients or server-to-server calls. Create a token with `$user->createToken('name')->plainTextToken` and send `Authorization: Bearer ...`.

Do not mix them casually. A cookie-authenticated SPA should use the CSRF cookie flow; a token client should not rely on browser cookies.

### When not to use API mode

If the frontend and backend are deployed together and the frontend is a browser app, the hosted `.kreft` page mode is simpler: one deployment, one session, no CORS, no Sanctum stateful-domain configuration. API mode earns its complexity when the frontend is genuinely separate.

> **In the Task Board.** The main example is hosted mode. The quick-add island is a coexistence example. The Sanctum section is the escape hatch for a separate frontend, not a requirement.

> **Watch out.** Sanctum SPA authentication depends on cookies and the configured stateful domains. `SANCTUM_STATEFUL_DOMAINS` must include the exact host and port the browser uses.

> **Watch out.** `supports_credentials` must be `true` in CORS and the client must send credentials. One without the other produces a login that appears to succeed and a `/api/user` that returns `401`.

# Z — Zero-Build: Deploy, Cache, and Final Checks

## What it is

A Laravel application with Kreft pages deploys like a Laravel application. There is no Node server, no page bundler and no separate frontend host. The only extra files are static assets in `public/`.

## How it works here

### What must be deployed

- `app/Support/Kreft.php`
- `public/js/kreftjs.js`
- `public/js/kreft-bridge.js`
- `public/kreft/**/*.kreft`
- `resources/views/kreft.blade.php`
- `resources/views/components/kreft.blade.php`
- your normal Laravel application

The `kreft` command is a development tool. Production does not need it, and does not need Node.js.

### The release commands

```bash
composer install --no-dev --optimize-autoloader
npm ci
npm run build

php artisan migrate --force
php artisan optimize
php artisan queue:restart
```

`php artisan optimize` caches the config, routes and views. If you have closure routes elsewhere in the application, `route:cache` may fail; move those closures to controllers or skip route caching.

If you use the public disk for images:

```bash
php artisan storage:link
```

Private attachments stored on the `local` disk do not need a symlink.

### Cache the runtime, not the pages

The host view versions the runtime with `filemtime`:

```blade
<script src="{{ asset('js/kreftjs.js') }}?v={{ filemtime(public_path('js/kreftjs.js')) ?: 1 }}"></script>
<script src="{{ asset('js/kreft-bridge.js') }}?v={{ filemtime(public_path('js/kreft-bridge.js')) ?: 1 }}" defer></script>
```

That gives a new URL when the file changes, so browsers do not keep an old bridge. The `.kreft` pages are fetched by the runtime without a version query. Tell the web server not to cache them for long:

**Nginx:**

```nginx
location ~* \.kreft$ {
    add_header Cache-Control "no-cache";
}
```

**Apache:**

```apache
<FilesMatch "\.kreft$">
    Header set Cache-Control "no-cache"
</FilesMatch>
```

A short `max-age` also works if you can wait for it. A long immutable cache does not: users would keep an old page after a deploy.

### Production settings

```dotenv
APP_ENV=production
APP_DEBUG=false
APP_URL=https://tasks.example.com

SESSION_SECURE_COOKIE=true
SESSION_SAME_SITE=lax

QUEUE_CONNECTION=database
CACHE_STORE=database
```

Use HTTPS. If the application is behind a load balancer or proxy, configure `TrustProxies` so Laravel generates HTTPS URLs and knows the client IP.

### Queue worker and scheduler

The digest job needs a worker:

```bash
php artisan queue:work --tries=3 --timeout=30
```

Run it under Supervisor or systemd. If you use the scheduler, add the cron entry:

```cron
* * * * * cd /path/to/app && php artisan schedule:run >> /dev/null 2>&1
```

### The smoke test after deploy

1. Open `/login`, sign in, and reach `/dashboard`.
2. Open `/tasks`; the list renders and the browser console is clean.
3. Filter and paginate; the URL changes and the list follows.
4. Create a task; the modal closes and a toast appears.
5. Edit the task; the current values are prefilled.
6. Toggle it; the checkbox changes immediately.
7. Upload a small PDF; download it.
8. Export the CSV; open it and confirm the rows.
9. Sign out and confirm `/tasks` redirects to `/login`.
10. Run the feature tests against the deployed configuration if your pipeline allows it.

### Rollback

```bash
php artisan down
# deploy the previous release
php artisan migrate:rollback --step=1   # only if the release added a migration
php artisan optimize:clear
php artisan up
```

Test the rollback on staging. A migration that drops a column is not reversible just because `down()` exists; back up first.

### What "zero build" really means

- No per-page JavaScript bundle.
- No Node process in production.
- No Inertia server-side adapter.
- You may still run Vite for CSS and the rest of the application's JavaScript.
- You still need a normal Laravel deployment: Composer, environment, database, queue, cache, HTTPS.

> **In the Task Board.** The deployed application is a Laravel app with static `.kreft` pages. The release is `composer install`, `npm run build` for CSS, `php artisan migrate --force`, `php artisan optimize`, and a queue worker for the digest job.

> **Watch out.** If the page loads but every action returns `419`, the production host view is missing the CSRF meta tag or the session cookie is not being sent. Check HTTPS, `SESSION_SECURE_COOKIE`, the session domain and the meta tag.

> **Watch out.** If the page loads but the styles are missing, Tailwind did not scan `public/kreft`. Check the `@source` line or the `content` array and rebuild the CSS.

# Part V — Reference: Commands and Pages

Everything `kreft init laravel` adds for the three Laravels, in one place. The rest of the book explains what each
piece is for; this part is the map.

## In this part

- Kreft commands
- The admin command
- Laravel's own commands
- The account and admin pages
- Commands that were already there

# Kreft commands

Run these in the Laravel project folder.

| Command | Works in | What it does |
|---|---|---|
| `kreft init laravel --vendor` | PHP, Rust, Go | Puts `kreftjs.js` and `kreft-bridge.js` in `public/vendor/kreft/` instead of `public/js/`. An app that already has them in `public/js/` is moved, and later runs keep the folder. |
| `kreft init laravel --js` | PHP, Rust, Go | Moves those two files back to `public/js/`. |
| `kreft init laravel --auth` | Rust, Go | Adds login, register, logout, forgot and reset password, email verification, a dashboard and a profile page. If the app has no admin area, it asks whether to add one. |
| `kreft init laravel --auth --admin` | Rust, Go | Adds the admin area too, without asking. |
| `kreft init laravel --auth --no-admin` | Rust, Go | Adds only the account pages, without asking. |
| `kreft init laravel --auth` | PHP | Adds nothing, and points to Laravel's starter kits, which already have these pages. |

The flags can be combined, for example `kreft init laravel --auth --admin --vendor`. `kreft add laravel` takes the
same flags: `--vendor`, `--js`, `--auth`, `--admin` and `--no-admin`.

# The admin command

`--auth --admin` adds a seeder and a command to the app, in Rust and Go:

| Command | What it does |
|---|---|
| `laravel db:seed kreft_admin` | Creates the first administrator from `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env`: a verified account with a hashed password. The email is saved in lowercase, as the register page saves it, and `ADMIN_PASSWORD` must pass the register page's rules (8 characters or more, at most 72 bytes). If that account exists, it becomes an admin with a verified email; its name and password stay as they are. Without the two keys, Go logs a warning and makes no one (so in Go a plain `laravel db:seed` or `migrate:fresh --seed` also makes the administrator when the keys are set); Rust runs it only when named, and stops with an error. |
| `laravel kreft:admin you@example.com` | Lets that user open `/admin`. |
| `laravel kreft:admin you@example.com --remove` | Takes admin access away. |

Put the first administrator's email and password in `.env` (`.env.example` lists the two keys) before `db:seed kreft_admin`:

```
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=choose-a-strong-password
```

# Laravel's own commands

These are Laravel's commands, not Kreft's. `kreft init laravel --auth` lists them when it finishes:

```bash
laravel migrate
laravel queue:work
laravel db:seed kreft_admin
laravel kreft:admin you@example.com
```

- `laravel migrate` adds the `users.is_admin` column when you added the admin area.
- `laravel queue:work` sends the password reset and verification emails.

# The account and admin pages

`--auth` adds these in Rust and Go; in Laravel (PHP), a starter kit has them.

| Address | Page |
|---|---|
| `/login`, `/register` | Sign in, create an account |
| `/forgot-password`, `/reset-password/{token}` | Forgot password, choose a new one |
| `/email/verify` | Asks the user to verify their email, and sends a new link |
| `/dashboard`, `/profile` | Dashboard; name, email, password and deleting the account |
| `/admin`, `/admin/users` | Admin overview, and the user list (only with the admin area) |

For what each page does and how Laravel finds it, see Appendix V.

# Commands that were already there

`kreft init laravel`, `kreft laravel:page <Name>` and `kreft laravel:help` work as before. `kreft help` and
`kreft laravel:help` also list `--vendor` and `--auth`.
