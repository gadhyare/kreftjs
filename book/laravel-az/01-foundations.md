# Part I — Foundations

The first seven letters build the floor: how the two frameworks meet, how to install the bridge, how a controller returns a page, where the data comes from, how routes are named, how forms send data, and who is allowed to do what.

# A — Architecture: How KreftJS Fits Inside Laravel

## What it is

KreftJS is not a Laravel replacement and it is not a PHP package. It is a browser runtime plus a small PHP helper. Laravel continues to own the request, the database and the rules. KreftJS owns what happens after the page arrives.

There are three ways to connect them. They can live in the same project, but they solve different problems.

| Way | Command | Where the page runs | Best for |
|---|---|---|---|
| **Kreft pages in Laravel** | `kreft init laravel` inside Laravel | Laravel serves a shell; the browser renders `public/kreft/*.kreft` | Interactive CRUD, dashboards, admin screens |
| **Kreft islands in Blade** | `kreft init laravel` inside Laravel | Inside one `<div>` in an existing Blade or Livewire view | Adding one reactive widget without rewriting the page |
| **Laravel API for a Kreft app** | `kreft add laravel` inside a Kreft project | A separate Kreft frontend calls Laravel over Sanctum | A decoupled frontend, a mobile-shaped UI, a separate team |

This book's main road is the first one. Chapter Y covers the third.

## How it works here

A full-page request has two phases.

1. **The Laravel request.** The browser asks for `/tasks`. Laravel matches the route, runs the middleware, calls the controller, queries the database and calls `Kreft::render('Tasks/Index', $props, 'Tasks')`.
2. **The shell.** For a normal browser request, `Kreft::render` returns the `kreft` Blade view. That view contains an empty `div` with `data-kreft-page`, a `data-kreft` attribute naming the page, and the props as JSON. It also loads the KreftJS runtime and the Laravel bridge.
3. **The page.** The runtime fetches `/kreft/Tasks/Index.kreft`, compiles it in the browser and mounts it into the `div`. The page now has reactive state.
4. **The next visit.** A link marked `kreft-link` is intercepted. The bridge sends the same URL with `X-Kreft: true`. Laravel runs the route and controller again, but `Kreft::render` now returns JSON instead of the shell. The bridge swaps the page without a full browser reload.
5. **A write.** A form posts with the CSRF token. Laravel validates, writes, and redirects with a flash message. The bridge either applies the returned page payload or reloads the current page, then shows the flash as a toast.

The important consequence: **the controller is the same for the first load and every later visit**. There is no separate API controller to keep in sync.

### The smallest possible example

`routes/web.php`:

```php
use App\Support\Kreft;
use Illuminate\Support\Facades\Route;

Route::get('/hello/{name}', function (string $name) {
    return Kreft::render('Hello', ['name' => $name], 'Hello');
});
```

`public/kreft/Hello.kreft`:

```html
prop name = 'world'

<view>
  <h1>Hello, {name}!</h1>
</view>
```

Open `/hello/Ada`. The first response is the shell; the browser then fetches `Hello.kreft` and renders the heading. There is no Node server in production and no per-page bundle.

## What stays, what changes

| Laravel keeps | KreftJS takes over |
|---|---|
| Routing and route names | Page rendering inside the shell |
| Middleware, sessions, CSRF | Client-side state, events and lists |
| Eloquent and migrations | Forms, modals, toasts and pagination UI |
| Policies and Gates | SPA navigation between pages |
| Validation and Form Requests | Partial reloads of page props |
| Queues, mail, cache, storage | Optimistic updates and client-side exports |
| PHPUnit/Pest feature tests | Browser behaviour in `.kreft` files |

## What it does not do

- **It does not render `.kreft` on the server.** The Laravel host returns a shell and JSON props; the page is rendered in the browser. For SEO-critical public pages, keep Blade, use a server-rendered page, or prerender the HTML.
- **It does not put PHP in `.kreft` files.** A `.kreft` file cannot query the database. It receives props and calls routes.
- **It does not remove the need for a build tool completely.** It removes the need to bundle each page. You may still use Vite for CSS and for the rest of your JavaScript.
- **It does not make public files private.** Anything in `public/kreft/` is downloadable. Secrets and unauthorized data must never be placed there.

> **In the Task Board.** The dashboard and the task pages are full `.kreft` pages. The small "quick add" form is an island inside a Blade view. The application uses both modes without a second server.

> **Watch out.** Do not create a second controller that returns JSON for the browser and a Blade controller for the first load. Return `Kreft::render` from one controller; it already negotiates HTML and JSON from the `X-Kreft` header.

# B — Bootstrap: Install KreftJS in a Laravel App

## What it is

`kreft init` attaches a small runtime to an existing Laravel project. It does not create a new project, does not run `composer require`, and does not replace your `package.json`.

## How it works here

Install the command once, then run it inside the Laravel root:

```bash
npm install -g kreftjs@latest

cd /path/to/my-laravel-app
kreft init
```

The command auto-detects Laravel when it finds both `artisan` and `composer.json`. If you want to be explicit, or if the folder is unusual:

```bash
kreft init laravel
```

To refresh every generated file after an upgrade:

```bash
kreft init laravel --force
```

### What it writes

| File | Purpose |
|---|---|
| `app/Support/Kreft.php` | The PHP helper: `render`, `share`, `defer`, `lazy`, `merge`, `can`, `routes`, `location` |
| `public/js/kreftjs.js` | The browser runtime; a static file, no build step |
| `public/js/kreft-bridge.js` | `window.kreft`: navigation, forms, filters, pagination, dialogs, exports |
| `resources/views/kreft.blade.php` | The host view: CSRF meta, route table, runtime scripts, page `div` |
| `resources/views/components/kreft.blade.php` | The `<x-kreft>` Blade/Livewire island component |
| `public/kreft/Counter.kreft` | A starter component |
| `public/kreft/AGENTS.md` | A short guide for AI agents working in the project |

The command also creates the folders it needs. It does not modify your routes, your models or your database.

### Verify it in two minutes

Add a temporary route:

```php
use App\Support\Kreft;
use Illuminate\Support\Facades\Route;

Route::get('/kreft-test', function () {
    return Kreft::render('Counter', ['start' => 3], 'Counter');
});
```

Start Laravel and open `/kreft-test`:

```bash
php artisan serve
```

You should see a working counter. If you see a blank page, open the browser console and the Network tab:

- `404` for `/js/kreftjs.js` means `public/js/` was not deployed or was ignored.
- `404` for `/kreft/Counter.kreft` means the page is not in `public/kreft/`.
- `419` means the CSRF meta tag is missing from the host view.
- `Unknown Laravel route` means the route table was not printed in the layout.

### Scaffold a page

```bash
kreft laravel:page Tasks/Index
```

This writes `public/kreft/Tasks/Index.kreft` with a search box, a filter object and a paginator. It is a starting point, not a finished page. Pass `--force` to overwrite an existing file.

The command prints the controller line to return it:

```php
return Kreft::render('Tasks/Index', ['tasks' => $tasks], 'Tasks');
```

### Keep the generated files in version control

Commit:

- `app/Support/Kreft.php`
- `public/js/kreftjs.js`
- `public/js/kreft-bridge.js`
- `public/kreft/**/*.kreft`
- `resources/views/kreft.blade.php`
- `resources/views/components/kreft.blade.php`

Do not commit `node_modules/` or a `dist/` folder that your Laravel deployment does not use.

> **In the Task Board.** Run `kreft init laravel` once, then `kreft laravel:page Tasks/Index`. Replace the generated placeholder with the page in Appendix I.

> **Watch out.** Running `kreft init` inside a Kreft project (not a Laravel project) installs the Sanctum API client instead. If you are not sure which mode you are in, run the explicit command: `kreft init laravel` in Laravel, `kreft add laravel` in a Kreft app.

> **Watch out.** `--force` overwrites the generated host view and component. If you customized them heavily, keep your own layout in a separate Blade file and include the Kreft scripts there, or reapply your changes after an update.

# C — Controllers: One Method, One `.kreft` Page

## What it is

`Kreft::render()` is the whole server-side API for a full page. It takes a component name, an array of props and an optional title.

```php
use App\Support\Kreft;

return Kreft::render('Tasks/Index', [
    'tasks' => $tasks,
    'stats' => $stats,
], 'Tasks');
```

## How it works here

### The name becomes a path

| You pass | The browser fetches |
|---|---|
| `Tasks/Index` | `/kreft/Tasks/Index.kreft` |
| `Tasks/Form` | `/kreft/Tasks/Form.kreft` |
| `kreft/Tasks/Index.kreft` | `/kreft/Tasks/Index.kreft` |

The helper rejects a path containing `..` or a URL scheme. A component name is not a URL; it is a path inside `public/kreft/`.

### HTML or JSON, automatically

`Kreft::render` looks at the `X-Kreft` request header.

| Request | Response |
|---|---|
| Normal browser GET | `view('kreft')` with `src`, `props` and `title` |
| `X-Kreft: true` | JSON: `component`, `src`, `props`, `title`, `url`, `deferred`, `merge` |
| `X-Kreft: true` + `X-Kreft-Partial-Data: tasks` | JSON with only the named props |
| `X-Kreft: true` + `X-Kreft-Partial-Except: stats` | JSON without the named props |

The JSON response also carries `X-Kreft: true` and `Vary: X-Kreft`, so a cache cannot serve the JSON to a normal browser by mistake.

### A real index method

```php
<?php

namespace App\Http\Controllers;

use App\Models\Task;
use App\Support\Kreft;
use Illuminate\Http\Request;

class TaskController extends Controller
{
    public function index(Request $request)
    {
        $user = $request->user();
        $search = trim((string) $request->query('search', ''));

        $tasks = Task::query()
            ->visibleTo($user)
            ->when($search !== '', function ($query) use ($search) {
                $query->where(function ($query) use ($search) {
                    $query->where('title', 'like', "%{$search}%")
                        ->orWhere('notes', 'like', "%{$search}%");
                });
            })
            ->latest()
            ->paginate(9)
            ->withQueryString();

        return Kreft::render('Tasks/Index', [
            'tasks' => $tasks,
            'stats' => Kreft::defer(fn () => [
                'total' => Task::visibleTo($user)->count(),
                'done' => Task::visibleTo($user)->where('status', 'done')->count(),
                'overdue' => Task::visibleTo($user)
                    ->whereNotNull('due_at')
                    ->whereDate('due_at', '<', today())
                    ->where('status', '!=', 'done')
                    ->count(),
            ]),
            'can' => Kreft::can(['create' => Task::class]),
        ], 'Tasks');
    }
}
```

The `.kreft` page receives `tasks`, `stats` and `can` as props. It does not know how they were queried.

### Redirects and flash messages

Use ordinary Laravel redirects:

```php
return redirect()
    ->route('tasks.index')
    ->with('success', 'Task created.');
```

`Kreft::render` automatically adds a `flash` prop when the session has `success`, `error` or `status`. The bridge turns it into a toast. You do not need a custom JSON response.

When you need a hard navigation from an action that may be called by the bridge, use:

```php
return Kreft::location(route('tasks.index'));
```

For a normal request it redirects. For an `X-Kreft` request it returns `409` with an `X-Kreft-Location` header, and the bridge performs a full navigation. Use it for logout, external redirects, or pages that must not be mounted inside the current document.

### Shared props

Share data that every page needs in `AppServiceProvider::boot()`:

```php
use App\Support\Kreft;

public function boot(): void
{
    Kreft::share('auth', fn () => [
        'user' => auth()->user()?->only(['id', 'name', 'email']),
    ]);
}
```

A closure is evaluated at render time, so it sees the current user. Keep shared data small and safe; it is sent to every page.

### The other helper methods

| Method | Use it for |
|---|---|
| `Kreft::defer(fn () => ...)` | A prop that is loaded after the first paint (see J) |
| `Kreft::lazy(fn () => ...)` | A prop that is loaded only when explicitly requested (see J) |
| `Kreft::merge($items)` | Append array items on partial reloads (see J) |
| `Kreft::can([...])` | Evaluate Gates and policies for the page (see G) |
| `Kreft::routes()` | Export named routes for `kreft.route` and `kreft.call` (see E) |
| `Kreft::location($url)` | Safe hard navigation from a bridge request |
| `Kreft::share($key, $value)` | Data shared by every rendered page |
| `Kreft::flushShared()` | Clear shared data, mostly in tests |

> **In the Task Board.** `TaskController` returns every page with `Kreft::render`. The only method that does not return a page is `toggle`, which returns JSON for optimistic UI, and `export`, which streams a CSV.

> **Watch out.** Do not return `view('tasks.index')` for a `.kreft` page. That returns a Blade view, not the page payload. Use `Kreft::render`.

> **Watch out.** Do not pass an Eloquent model with every column to a page just because it is convenient. Select the columns the page needs, and never pass password hashes, tokens or private paths.

# D — Database: Migrations, Models, and Paginated Data

## What it is

The Task Board needs one table and one model. Laravel does the database work; the `.kreft` page only receives an array of tasks.

## How it works here

### The migration

`database/migrations/2026_11_26_000000_create_tasks_table.php`:

```php
<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('tasks', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('title', 160);
            $table->text('notes')->nullable();
            $table->string('status', 20)->default('todo');
            $table->string('priority', 20)->default('normal');
            $table->date('due_at')->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->string('attachment_path')->nullable();
            $table->string('attachment_name')->nullable();
            $table->timestamps();

            $table->index(['user_id', 'status', 'due_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('tasks');
    }
};
```

Run it:

```bash
php artisan migrate
```

### The model

`app/Models/Task.php`:

```php
<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Task extends Model
{
    use HasFactory;

    protected $fillable = [
        'user_id',
        'title',
        'notes',
        'status',
        'priority',
        'due_at',
        'completed_at',
        'attachment_path',
        'attachment_name',
    ];

    protected function casts(): array
    {
        return [
            'due_at' => 'date',
            'completed_at' => 'datetime',
        ];
    }

    public function owner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function scopeVisibleTo(Builder $query, User $user): Builder
    {
        return $query->where('user_id', $user->id);
    }
}
```

Add the inverse relation to `app/Models/User.php`:

```php
use Illuminate\Database\Eloquent\Relations\HasMany;

public function tasks(): HasMany
{
    return $this->hasMany(Task::class);
}
```

### A factory for realistic data

`database/factories/TaskFactory.php`:

```php
<?php

namespace Database\Factories;

use App\Models\Task;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

class TaskFactory extends Factory
{
    protected $model = Task::class;

    public function definition(): array
    {
        return [
            'user_id' => User::factory(),
            'title' => fake()->sentence(4),
            'notes' => fake()->optional()->paragraph(),
            'status' => fake()->randomElement(['todo', 'doing', 'done']),
            'priority' => fake()->randomElement(['low', 'normal', 'high']),
            'due_at' => fake()->optional()->dateTimeBetween('-3 days', '+14 days'),
            'completed_at' => null,
        ];
    }
}
```

### A seeder for local work

`database/seeders/DatabaseSeeder.php`:

```php
<?php

namespace Database\Seeders;

use App\Models\Task;
use App\Models\User;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $user = User::factory()->create([
            'name' => 'Test User',
            'email' => 'test@example.com',
            'password' => bcrypt('password'),
        ]);

        Task::factory()
            ->count(24)
            ->create(['user_id' => $user->id]);
    }
}
```

```bash
php artisan migrate:fresh --seed
```

The local login is `test@example.com` with `password`. Never seed a known password in production.

### Paginate, then pass the paginator

```php
$tasks = Task::query()
    ->visibleTo($request->user())
    ->latest()
    ->paginate(9)
    ->withQueryString();
```

`paginate(9)` gives the page a Laravel paginator. The bridge's `kreft.paginate` reads its JSON shape: `data`, `current_page`, `last_page`, `per_page`, `total`, `from` and `to`. `withQueryString()` keeps the search and filter parameters on every page link.

### Select only what the page needs

When a page needs users, do not pass the whole model:

```php
$owners = User::query()
    ->select('id', 'name')
    ->orderBy('name')
    ->get();
```

A full `User` model may include `password`, `remember_token`, `email_verified_at` and other fields. The browser receives every prop. Treat a prop as a public response.

> **In the Task Board.** The migration, model and factory above are the whole data layer. The controller does the filtering; the page receives one paginator and never queries the database itself.

> **Watch out.** `Task::factory()->for($user)` guesses a relationship named `user`. This model names it `owner`, so use `->for($user, 'owner')` or set `user_id` explicitly.

> **Watch out.** A paginator is serialized to JSON with all its items. If each item contains a large relationship, the page payload grows quickly. Select columns and eager-load only what the page displays.

# E — Endpoints: Named Routes and Controller Calls

## What it is

Laravel already has a route table. KreftJS needs two things from it:

1. A way to build a URL in a `.kreft` page: `kreft.route('tasks.show', task.id)`.
2. A way to call a controller route by name, with the right HTTP method and CSRF token: `kreft.call('tasks.store', data)`.

## How it works here

### Define named routes

`routes/web.php`:

```php
<?php

use App\Http\Controllers\DashboardController;
use App\Http\Controllers\TaskController;
use Illuminate\Support\Facades\Route;

Route::middleware('auth')->group(function () {
    Route::get('/dashboard', DashboardController::class)->name('dashboard');

    Route::get('/tasks/export', [TaskController::class, 'export'])->name('tasks.export');
    Route::patch('/tasks/{task}/toggle', [TaskController::class, 'toggle'])->name('tasks.toggle');
    Route::get('/tasks/{task}/attachment', [TaskController::class, 'attachment'])->name('tasks.attachment');

    Route::resource('tasks', TaskController::class);
});
```

Put `/tasks/export` **before** `Route::resource`. A resource creates `/tasks/{task}` for `show`; if the export route comes later, Laravel may match `export` as a task ID.

The resource creates these names:

| Name | Method | URI | Controller method |
|---|---|---|---|
| `tasks.index` | GET | `/tasks` | `index` |
| `tasks.create` | GET | `/tasks/create` | `create` |
| `tasks.store` | POST | `/tasks` | `store` |
| `tasks.show` | GET | `/tasks/{task}` | `show` |
| `tasks.edit` | GET | `/tasks/{task}/edit` | `edit` |
| `tasks.update` | PUT/PATCH | `/tasks/{task}` | `update` |
| `tasks.destroy` | DELETE | `/tasks/{task}` | `destroy` |

### Export the route table

The generated host view already contains:

```blade
<script>
  window.__KREFT_ROUTES__ = {!! json_encode(\App\Support\Kreft::routes(), JSON_HEX_TAG | JSON_UNESCAPED_UNICODE) !!};
</script>
```

`Kreft::routes()` exports named routes that point to controller methods. It skips closures and common vendor route prefixes (`sanctum.`, `livewire.`, `telescope.`, `horizon.` and others). The browser gets the URI pattern and the HTTP methods; it does not get controller code.

If you use a custom Blade layout for an island, add the same script to that layout. Without it, `kreft.route` and `kreft.call` throw `Unknown Laravel route`.

### Build a URL

```html
<a href={kreft.route('tasks.show', task.id)} kreft-link kreft-prefetch>
  {task.title}
</a>
```

```js
kreft.route('tasks.index')                  // "/tasks"
kreft.route('tasks.show', 7)                // "/tasks/7"
kreft.route('tasks.update', 7)              // "/tasks/7"
kreft.route('tasks.update', { task: 7, tab: 'notes' }) // "/tasks/7?tab=notes"
```

Route parameters are URL-encoded. Extra keys become query parameters.

### Call a controller

```js
// POST /tasks, JSON body
const created = await kreft.call('tasks.store', {
  title: 'Write the final chapter',
  status: 'todo',
  priority: 'high',
})

// PUT /tasks/7
const updated = await kreft.call('tasks.update', 7, {
  title: 'Write the final chapter',
  status: 'doing',
  priority: 'high',
})

// DELETE /tasks/7, with a confirmation dialog
const removed = await kreft.call('tasks.destroy', 7, {
  confirm: 'Delete this task?',
})

if (!updated.ok) {
  // updated.errors contains Laravel's 422 field errors, when present
  console.log(updated.errors)
}
```

`kreft.call` picks the first non-HEAD method from the route definition. For `tasks.update` that is `PUT`; for `tasks.destroy` it is `DELETE`. It adds the CSRF token and `Accept: application/json`, so a `FormRequest` failure comes back as `422` JSON instead of an HTML redirect.

The return value is always:

```js
{ ok: true|false, status: 200, data: ..., errors: null|{ field: ['message'] }, cancelled?: true }
```

### When to use `call`, and when to use a raw request

| Use | When |
|---|---|
| `kreft.call(name, ...)` | You have a named route and want the method and CSRF handling done for you |
| `kreft.post/put/patch/delete(url, ...)` | You have a URL, not a name, or the endpoint returns a plain JSON response |
| `kreft.visit(url, ...)` | You want SPA navigation to a page |
| `<a href="..." kreft-link>` | The user is following a link |

`kreft.call` on a route that returns `Kreft::render` can update the current page with the returned page payload. That is useful for a "save and stay" form. For a normal redirect-after-save flow, the redirect plus `kreft.reload` is simpler and easier to reason about.

> **In the Task Board.** The index page uses `kreft.route` for task links and `kreft.call` in the quick-add island. The modal form posts to plain URLs because it needs `FormData` for file uploads.

> **Watch out.** A route defined with a closure is not exported. If `kreft.route('dashboard')` says the route is unknown, check whether the route points to a controller. The Task Board uses `DashboardController` for exactly this reason.

# F — Forms: Reactive Input, Validation, and 422 Errors

## What it is

`kreft.form(initial)` is the Laravel bridge's form object. It keeps values, validation errors and a processing flag in one reactive object. It posts with the CSRF token and fills `form.errors` from Laravel's `422` response.

Do not confuse it with the standalone Kreft `form()` helper. They have different APIs. In a Laravel page, use `kreft.form`.

## How it works here

### The shape of the object

| Member | Meaning |
|---|---|
| `form.data` | The values; bind them with `k-model` |
| `form.errors` | `{ field: ['message'] }` from Laravel |
| `form.processing` | `true` while a request is in flight |
| `form.error(field)` | The first message for a field, or `''` |
| `form.hasErrors` | `true` when any error exists |
| `form.isDirty` | `true` when `data` differs from the initial values |
| `form.reset(...fields)` | Reset everything, or only the named fields |
| `form.clearErrors(...fields)` | Clear all errors, or only the named fields |
| `form.post/put/patch/delete(url, opts)` | Send the form |
| `form.submit(method, url, opts)` | Send with an explicit method |

`form.post` sends JSON when there is no file. When the form contains a `File`, `FileList` or `Blob`, it builds `FormData` and adds `_method` for `PUT`/`PATCH`, so Laravel's method spoofing works.

### The validation rules

`app/Http/Requests/StoreTaskRequest.php`:

```php
<?php

namespace App\Http\Requests;

use App\Models\Task;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreTaskRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('create', Task::class);
    }

    public function rules(): array
    {
        return [
            'title' => ['required', 'string', 'min:3', 'max:160'],
            'notes' => ['nullable', 'string', 'max:5000'],
            'status' => ['required', Rule::in(['todo', 'doing', 'done'])],
            'priority' => ['required', Rule::in(['low', 'normal', 'high'])],
            'due_at' => ['nullable', 'date', 'after_or_equal:today'],
            'attachment' => ['nullable', 'file', 'mimes:pdf,png,jpg,jpeg', 'max:5120'],
        ];
    }
}
```

`app/Http/Requests/UpdateTaskRequest.php` is the same, with one different authorization line:

```php
public function authorize(): bool
{
    return $this->user()->can('update', $this->route('task'));
}
```

A failed validation throws `ValidationException`. Because the bridge sends `Accept: application/json`, Laravel returns:

```json
{
  "message": "The title field is required.",
  "errors": {
    "title": ["The title field is required."]
  }
}
```

`kreft.form` copies `errors` into `form.errors`. Nothing else is required.

### The form page

`public/kreft/Tasks/Form.kreft`:

```html
prop task = null

state form = kreft.form({
  title: task ? task.title : '',
  notes: task ? (task.notes || '') : '',
  status: task ? task.status : 'todo',
  priority: task ? task.priority : 'normal',
  due_at: task && task.due_at ? String(task.due_at).slice(0, 10) : '',
  attachment: null,
})

action pickFile(event) {
  const files = event.target.files
  form.data.attachment = files && files.length ? files[0] : null
}

action save() {
  const editing = !!task
  const url = editing ? '/tasks/' + task.id : '/tasks'

  const result = editing
    ? await form.put(url, { toast: 'Task updated.' })
    : await form.post(url, { toast: 'Task created.' })

  if (!result.ok) return

  const wasModal = !!document.getElementById('kreft-modal-backdrop')
  if (wasModal) kreft.closeModal()
  kreft.visit('/tasks', { only: ['tasks', 'stats'] })
}

action cancel() {
  const wasModal = !!document.getElementById('kreft-modal-backdrop')
  if (wasModal) kreft.closeModal()
  else kreft.visit('/tasks')
}

<view>
  <form @submit.prevent={save} class="space-y-4">
    <div>
      <label class="mb-1 block text-sm font-medium" for="title">Title</label>
      <input
        id="title"
        k-model="form.data.title"
        class="w-full rounded-lg border border-slate-300 px-3 py-2"
        placeholder="What needs to be done?"
      >
      <p k-if="form.error('title')" class="mt-1 text-sm text-red-600">
        {form.error('title')}
      </p>
    </div>

    <div>
      <label class="mb-1 block text-sm font-medium" for="notes">Notes</label>
      <textarea
        id="notes"
        k-model="form.data.notes"
        rows="4"
        class="w-full rounded-lg border border-slate-300 px-3 py-2"
      ></textarea>
      <p k-if="form.error('notes')" class="mt-1 text-sm text-red-600">
        {form.error('notes')}
      </p>
    </div>

    <div class="grid gap-4 sm:grid-cols-2">
      <div>
        <label class="mb-1 block text-sm font-medium" for="status">Status</label>
        <select id="status" k-model="form.data.status" class="w-full rounded-lg border border-slate-300 px-3 py-2">
          <option value="todo">To do</option>
          <option value="doing">Doing</option>
          <option value="done">Done</option>
        </select>
        <p k-if="form.error('status')" class="mt-1 text-sm text-red-600">
          {form.error('status')}
        </p>
      </div>

      <div>
        <label class="mb-1 block text-sm font-medium" for="priority">Priority</label>
        <select id="priority" k-model="form.data.priority" class="w-full rounded-lg border border-slate-300 px-3 py-2">
          <option value="low">Low</option>
          <option value="normal">Normal</option>
          <option value="high">High</option>
        </select>
        <p k-if="form.error('priority')" class="mt-1 text-sm text-red-600">
          {form.error('priority')}
        </p>
      </div>
    </div>

    <div>
      <label class="mb-1 block text-sm font-medium" for="due_at">Due date</label>
      <input
        id="due_at"
        type="date"
        k-model="form.data.due_at"
        class="w-full rounded-lg border border-slate-300 px-3 py-2"
      >
      <p k-if="form.error('due_at')" class="mt-1 text-sm text-red-600">
        {form.error('due_at')}
      </p>
    </div>

    <div>
      <label class="mb-1 block text-sm font-medium" for="attachment">Attachment</label>
      <input id="attachment" type="file" @change={pickFile} class="block w-full text-sm">
      <p k-if="task && task.attachment_name" class="mt-1 text-sm text-slate-500">
        Current file: {task.attachment_name}. Choose a new file to replace it.
      </p>
      <p k-if="form.error('attachment')" class="mt-1 text-sm text-red-600">
        {form.error('attachment')}
      </p>
    </div>

    <div class="flex items-center justify-end gap-2 pt-2">
      <button type="button" @click={cancel} class="rounded-lg px-3 py-2 text-sm text-slate-600">
        Cancel
      </button>
      <button
        type="submit"
        disabled={form.processing}
        class="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
      >
        {form.processing ? 'Saving…' : (task ? 'Save changes' : 'Create task')}
      </button>
    </div>
  </form>
</view>
```

### Why `kreft.visit` after saving

The controller redirects to `/tasks`. The bridge follows the redirect, but the form page should not stay on screen. Closing the modal and asking for a fresh index page is explicit and works whether the form was opened as a modal or as a full page.

The `toast` option shows the success message after the redirect. The `only: ['tasks', 'stats']` partial reload then refreshes the list and the counters. Because the target page is different from the form page, the bridge mounts the full index with the returned props.

> **In the Task Board.** The same form handles create and edit. `task` is `null` for create and an array for edit. The controller passes only safe fields, never the full model.

> **Watch out.** `form.errors` is empty before the first submit. If you want to show errors as the user types, use `form.error(field)` after a submit; do not expect client-side validation from the server's rules. Validate on the server; optionally add client-side checks for fast feedback.

> **Watch out.** Do not set `Content-Type: multipart/form-data` by hand. The bridge builds `FormData` and lets the browser set the boundary.

# G — Gates: Policies That Protect Every Button

## What it is

Laravel policies decide who may view, create, update or delete a model. KreftJS can ask Laravel for those decisions and hide buttons, but the server must still enforce them on every request.

## How it works here

### The policy

`app/Policies/TaskPolicy.php`:

```php
<?php

namespace App\Policies;

use App\Models\Task;
use App\Models\User;

class TaskPolicy
{
    public function viewAny(User $user): bool
    {
        return true;
    }

    public function view(User $user, Task $task): bool
    {
        return $task->user_id === $user->id;
    }

    public function create(User $user): bool
    {
        return true;
    }

    public function update(User $user, Task $task): bool
    {
        return $task->user_id === $user->id;
    }

    public function delete(User $user, Task $task): bool
    {
        return $task->user_id === $user->id;
    }
}
```

Laravel discovers `App\Models\Task` → `App\Policies\TaskPolicy` by convention. If your project uses a different namespace, register it explicitly:

```php
use App\Models\Task;
use App\Policies\TaskPolicy;
use Illuminate\Support\Facades\Gate;

Gate::policy(Task::class, TaskPolicy::class);
```

### Authorize in the controller

```php
use Illuminate\Support\Facades\Gate;

public function show(Task $task)
{
    Gate::authorize('view', $task);

    return Kreft::render('Tasks/Show', [
        'task' => $task->only(['id', 'title', 'notes', 'status', 'priority', 'due_at', 'attachment_name']),
    ], $task->title);
}

public function update(UpdateTaskRequest $request, Task $task)
{
    $task->update($request->validated());

    return redirect()->route('tasks.show', $task)->with('success', 'Task updated.');
}

public function destroy(Task $task)
{
    Gate::authorize('delete', $task);
    $task->delete();

    return redirect()->route('tasks.index')->with('success', 'Task deleted.');
}
```

`Gate::authorize` throws `403` when the policy says no. The bridge receives a `403` JSON response (because it sends `Accept: application/json`), so the page can show an error instead of pretending the action worked.

### Ask for the decisions once

```php
'can' => Kreft::can([
    'create' => Task::class,
    'update' => ['update', $task],
    'delete' => ['delete', $task],
]),
```

The result is a plain array:

```php
['create' => true, 'update' => false, 'delete' => false]
```

For a `create` ability, pass the class. For an ability on one model, pass `[ability, $model]`.

### Use the decisions in the page

```html
prop can = {}

<button k-if="can.create" @click={openCreate}>New task</button>
<button k-if="can.update" @click={openEdit(task.id)}>Edit</button>
<button k-if="can.delete" @click={remove(task)}>Delete</button>
```

`k-if` removes the element from the DOM, not just hides it. That is better for clarity and for keyboard users, but it is still only a UI decision.

### Authorize in a Form Request

```php
public function authorize(): bool
{
    return $this->user()->can('update', $this->route('task'));
}
```

A Form Request runs before the controller method. If it returns `false`, Laravel returns `403` and the controller never runs.

> **In the Task Board.** The index receives `can.create`; row buttons are shown because every listed task belongs to the current user. The show, edit, update and delete endpoints still call the policy. A user who edits the URL by hand gets `403`, not another user's task.

> **Watch out.** Hiding a button is not authorization. Always call `Gate::authorize`, use a policy in the Form Request, or check a gate in the controller.

> **Watch out.** `Kreft::can` returns `[]` if Laravel's `Gate` facade is unavailable. In a normal Laravel app it is available; in a unit test without the framework, do not rely on it.
