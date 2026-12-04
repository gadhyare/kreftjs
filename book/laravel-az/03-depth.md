# Part III — Depth

The basic loop works. These chapters add the things that separate a demo from an application: instant feedback, real pagination, background work, correct error handling, security, tests, uploads and styling.

# O — Optimistic UI: Instant Feedback, Safe Rollback

## What it is

Optimistic UI changes the screen before the server answers. If the request fails, it puts the old value back. It makes a checkbox feel instant on a slow connection.

## How it works here

`kreft.optimistic(apply, requestFn, rollback, errorMessage)`:

1. Calls `apply()` immediately.
2. Calls `requestFn()`.
3. If the result has `ok === false`, calls `rollback(result)` and shows `errorMessage` as an error toast.
4. Returns the request result.

### The page

```html
prop task = {}

action toggle() {
  const before = task.status

  await kreft.optimistic(
    () => {
      task.status = task.status === 'done' ? 'todo' : 'done'
    },
    () => kreft.patch('/tasks/' + task.id + '/toggle'),
    () => {
      task.status = before
    },
    'Could not update the task.'
  )
}

<view>
  <button @click={toggle} class="flex items-center gap-2">
    <span
      class="inline-block h-4 w-4 rounded border {task.status === 'done' ? 'bg-emerald-600' : 'bg-white'}"
    ></span>
    <span :class="{ 'line-through': task.status === 'done' }">{task.title}</span>
  </button>
</view>
```

The `:class` object form adds the class only when the expression is true. The important part is that the expression reads the same `task.status` that `apply` changed, so the view updates at once.

### The server endpoint

```php
use Illuminate\Support\Facades\Gate;

public function toggle(Request $request, Task $task)
{
    Gate::authorize('update', $task);

    $done = $task->status !== 'done';

    $task->update([
        'status' => $done ? 'done' : 'todo',
        'completed_at' => $done ? now() : null,
    ]);

    return response()->json([
        'id' => $task->id,
        'status' => $task->status,
        'completed_at' => $task->completed_at?->toISOString(),
    ]);
}
```

The endpoint returns JSON, not a redirect. `kreft.patch` resolves to `{ ok, status, data, errors }`. A `403` or `422` makes `ok` false, so the rollback runs.

### Where optimism is appropriate

| Good | Risky |
|---|---|
| Toggling a checkbox | Taking a payment |
| Reordering a personal list | Deleting an account |
| Marking a notification read | Sending an email that cannot be unsent |
| A "like" button | Any action with side effects you cannot undo |

For risky actions, show a confirmation and wait for the server before changing the screen.

### What this does not solve

- **Conflicts.** If another tab changes the same task, the last request wins. Add a version column and a `409` conflict response if that matters.
- **Retries.** The helper does not retry. A failed request rolls back and stops.
- **Offline.** There is no queue. A request made offline fails and rolls back.
- **Ordering.** Two rapid toggles can race. Disable the control while a request is in flight if the action is not idempotent:

```html
state saving = false

action toggle() {
  if (saving) return
  const before = task.status
  saving = true
  try {
    await kreft.optimistic(
      () => { task.status = task.status === 'done' ? 'todo' : 'done' },
      () => kreft.patch('/tasks/' + task.id + '/toggle'),
      () => { task.status = before },
      'Could not update the task.'
    )
  } finally {
    saving = false
  }
}
```

> **In the Task Board.** The checkbox in the list and the status button on the show page toggle optimistically. The endpoint is authorized by the same policy as the edit form.

> **Watch out.** If the server returns a full HTML page instead of JSON, `kreft.patch` may still report success. Return JSON from a toggle endpoint; do not use a redirect.

# P — Pagination: Livewire-Style Pages from Laravel

## What it is

`kreft.paginate(paginator, options)` turns Laravel's paginator into a reactive pagination object. It renders buttons that look like Livewire's, but the page is still a normal Laravel paginator request.

## How it works here

### The object

```js
derive pg = kreft.paginate(tasks, { only: ['tasks'] })
```

| Member | Meaning |
|---|---|
| `pg.items` | The current page's items |
| `pg.currentPage` | Current page number |
| `pg.lastPage` | Last page number |
| `pg.perPage` | Items per page |
| `pg.total` | Total rows |
| `pg.from` / `pg.to` | The range shown |
| `pg.hasPrev` / `pg.hasNext` | Booleans |
| `pg.links` | Laravel's own link array, if present |
| `pg.pages` | The page numbers the renderer would show |
| `pg.render()` | HTML for a full pagination bar |
| `pg.go(page)` | Visit a page |
| `pg.next()` / `pg.prev()` | Visit the next/previous page, or resolve `{ ok: false }` at the edge |

### Render the bar

```html
<div k-html="pg.render()"></div>
```

The generated HTML is a `<nav>` with previous/next buttons and page numbers. Its buttons carry `data-kreft-page-num`; the bridge's document-level click listener turns a click into a partial visit with `only` set from the `paginate` options. That is why `only` is required if you want a partial reload.

### A custom bar

If the default markup does not fit your design, use the data:

```html
<div class="flex items-center justify-between gap-3 pt-4">
  <p class="text-sm text-slate-500">
    Showing {pg.from}–{pg.to} of {pg.total}
  </p>

  <div class="flex items-center gap-1">
    <button
      type="button"
      @click="pg.prev()"
      disabled={!pg.hasPrev}
      class="rounded-lg border px-3 py-1.5 text-sm disabled:opacity-40"
    >
      Previous
    </button>

    {for page, i of pg.pages key i}
      <button
        type="button"
        @click="pg.go(page.page)"
        disabled={page.disabled || page.active}
        class="rounded-lg border px-3 py-1.5 text-sm {page.active ? 'bg-slate-900 text-white' : ''}"
      >
        {page.ellipsis ? '…' : page.label}
      </button>
    {/for}

    <button
      type="button"
      @click="pg.next()"
      disabled={!pg.hasNext}
      class="rounded-lg border px-3 py-1.5 text-sm disabled:opacity-40"
    >
      Next
    </button>
  </div>
</div>
```

`pg.pages` includes ellipsis entries with `page: null` and `disabled: true`. The loop above skips their click by disabling them.

### The controller contract

```php
$tasks = Task::query()
    ->visibleTo($request->user())
    ->latest()
    ->paginate(9)
    ->withQueryString();

return Kreft::render('Tasks/Index', ['tasks' => $tasks], 'Tasks');
```

The paginator's JSON shape is what `kreft.paginate` reads. `withQueryString()` keeps filters on page links. Without it, page 2 loses `?search=book` and shows unfiltered results.

### Changing a filter resets the page

`kreft.filters` clears `page` when it applies a filter. If you write your own filter code, do the same:

```js
kreft.setQuery({ status: 'done', page: null }, { only: ['tasks'] })
```

Otherwise a user on page 5 who selects "Done" may land on an empty page 5.

### Infinite scroll with merged props

For a feed, `Kreft::merge` is often a better fit than page buttons:

```php
'feed' => Kreft::merge(fn () => Task::visibleTo($user)
    ->latest()
    ->forPage((int) request('feed_page', 1), 10)
    ->get(['id', 'title', 'created_at'])),
```

```js
action loadMore() {
  const next = Number(kreft.query('feed_page', 1)) + 1
  kreft.setQuery({ feed_page: next }, { only: ['feed'] })
}
```

The bridge appends the new array to the old one. Keep `feed` separate from the paginated `tasks` prop so the two lists do not overwrite each other.

> **In the Task Board.** The index uses `pg.render()` under the list and `pg.pages` is available for a custom design. The filter object passes `only: ['tasks']`, so changing pages does not recompute the deferred stats.

> **Watch out.** The `only` option on `kreft.paginate` must match the prop name in the controller. `only: ['tasks']` with a prop named `items` produces a request with no list, and the page appears unchanged.

> **Watch out.** `pg.render()` returns HTML. Use `k-html`, not `{pg.render()}`. The latter would display the markup as text.

# Q — Queues: Background Work and Progress Polling

## What it is

Laravel queues let a request return before slow work finishes. A Kreft page can dispatch a job, then poll a small status endpoint and show progress.

## How it works here

### The job

`app/Jobs/SendTaskDigest.php`:

```php
<?php

namespace App\Jobs;

use App\Models\Task;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Mail;

class SendTaskDigest implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;
    public int $timeout = 30;

    public function __construct(public Task $task)
    {
    }

    public function handle(): void
    {
        $key = "task-digest:{$this->task->id}";

        Cache::put($key, ['status' => 'running'], now()->addMinutes(10));

        // Simulate a slow report; replace with real work.
        sleep(2);

        Mail::raw(
            "Task: {$this->task->title}\nStatus: {$this->task->status}",
            fn ($message) => $message
                ->to($this->task->owner->email)
                ->subject('Your task digest')
        );

        Cache::put($key, ['status' => 'sent', 'at' => now()->toISOString()], now()->addMinutes(10));
    }

    public function failed(\Throwable $exception): void
    {
        Cache::put(
            "task-digest:{$this->task->id}",
            ['status' => 'failed', 'message' => $exception->getMessage()],
            now()->addMinutes(10)
        );
    }
}
```

`sleep(2)` is only there to make the progress visible. Replace it with the real report or export.

### Dispatch it

```php
use App\Jobs\SendTaskDigest;
use Illuminate\Support\Facades\Gate;

public function digest(Request $request, Task $task)
{
    Gate::authorize('view', $task);

    SendTaskDigest::dispatch($task)->afterCommit();

    return response()->json(['queued' => true]);
}

public function digestStatus(Request $request, Task $task)
{
    Gate::authorize('view', $task);

    return response()->json(
        Cache::get("task-digest:{$task->id}", ['status' => 'unknown'])
    );
}
```

`afterCommit()` waits until the surrounding database transaction commits. Without it, a worker can pick up the job before the row is visible.

### Poll it from the page

```html
prop task = {}

state jobStatus = 'idle'
state stopPolling = null

action sendDigest() {
  const response = await kreft.call('tasks.digest', task.id)
  if (!response.ok) return

  jobStatus = 'queued'
  kreft.toast('Digest queued.', 'success')

  if (stopPolling) stopPolling()
  stopPolling = kreft.poll('/tasks/' + task.id + '/digest/status', 1500, function (data) {
    jobStatus = data.status
    if (data.status === 'sent' || data.status === 'failed') {
      if (stopPolling) stopPolling()
      stopPolling = null
    }
  })
}

on destroy {
  if (stopPolling) stopPolling()
}
```

`kreft.poll(url, ms, callback)` calls `load(url)` on an interval, passes the JSON to the callback and returns a stop function. The bridge also stops all active polls when the page changes, so polls do not leak across navigation.

### Run a worker

```bash
php artisan queue:work --tries=3 --timeout=30
```

For production, keep the worker alive with Supervisor, systemd or your host's process manager. A queue without a worker looks exactly like a job that never runs.

> **In the Task Board.** The show page has a "Email me a digest" button. It dispatches a job, shows a status line and polls until the job reports `sent` or `failed`.

> **Watch out.** The default `QUEUE_CONNECTION=sync` runs the job inside the request. That is fine for a local demo, but it defeats the purpose. Use `database` or Redis in production.

> **Watch out.** A job serializes models. If the task is deleted before the worker runs, the job may fail with a `ModelNotFoundException`. Use `deleteWhenMissingModels()` or catch the exception, depending on the desired behaviour.

# R — Requests: CSRF, Redirects, and Error Shapes

## What it is

The bridge speaks ordinary HTTP. Most problems are not Kreft problems; they are request or response shape problems. This chapter is the contract.

## How it works here

### The headers

Every bridge request that can change data sends:

```http
X-CSRF-TOKEN: <meta name="csrf-token">
Accept: application/json
X-Requested-With: XMLHttpRequest
```

A page visit also sends `X-Kreft: true`. A partial visit adds `X-Kreft-Partial-Data` or `X-Kreft-Partial-Except`.

The CSRF token comes from the host view:

```blade
<meta name="csrf-token" content="{{ csrf_token() }}">
```

The bridge also registers the token with `Kreftjs.api.setup()` for components that use the core API client.

### The status codes

| Status | What it means | What the page should do |
|---|---|---|
| `200` | Success | Apply the JSON page or data |
| `302` | Redirect after a write | Fetch follows it; the final response is the next page |
| `401` | Not signed in | Navigate to the login page |
| `403` | Policy denied | Show an error; do not pretend it worked |
| `404` | Missing page or model | Show a not-found page |
| `409` | `Kreft::location` redirect | Follow `X-Kreft-Location` |
| `419` | CSRF token expired | Refresh the page and sign in again if needed |
| `422` | Validation failed | Fill `form.errors` |
| `500` | Server error | Show a generic error; log the details |

### Redirect after save

```php
public function store(StoreTaskRequest $request)
{
    Task::create([
        ...$request->validated(),
        'user_id' => $request->user()->id,
    ]);

    return redirect()
        ->route('tasks.index')
        ->with('success', 'Task created.');
}
```

The form uses `form.post`. The fetch follows the redirect. The final response is the index page payload (JSON when `X-Kreft` survives the redirect, HTML otherwise). Then the form action closes the modal and visits `/tasks` explicitly, which makes the outcome deterministic.

### Validation must be a Form Request or a throwing validator

```php
// Good: throws ValidationException, Laravel returns 422 JSON.
$validated = $request->validate([
    'title' => ['required', 'string', 'min:3'],
]);
```

```php
// Avoid: returns a redirect instead of the 422 shape the form expects.
$validator = Validator::make($request->all(), [...]);
if ($validator->fails()) {
    return back()->withErrors($validator)->withInput();
}
```

A `FormRequest` is the cleanest option. It also gives the request its own `authorize()` method.

### `Kreft::location` and `409`

```php
return Kreft::location(route('tasks.index'));
```

| Request | Response |
|---|---|
| Normal | `302` to the URL |
| `X-Kreft: true` | `409` with `X-Kreft-Location: /tasks` |

The bridge sees the `409`, reads the header and sets `window.location.href`. This avoids mounting a page after logout or after an external redirect.

### Partial requests and `Vary`

`Kreft::render` uses `Vary: X-Kreft` because the same URL returns HTML or JSON. If you put a cache in front of Laravel, make sure it honours that header. A CDN that caches the JSON response and serves it to a browser produces a blank page.

### `FormData` and method spoofing

When a form contains a file, the bridge sends `POST` with `_method=PUT` (or `PATCH`). Laravel's method spoofing reads `_method` and routes the request to the update method. Do not set `Content-Type` manually; the browser must add the multipart boundary.

> **In the Task Board.** Store and update use Form Requests, so a bad title produces `422` and the modal stays open with the error under the field. Delete uses a redirect with a flash message. Logout, if your app has it, is a good place for `Kreft::location`.

> **Watch out.** A `302` followed by a `200` HTML response is still `ok: true` in `fetch`. If a form "succeeds" but the page does not update, check whether the controller returned the page payload or an HTML redirect.

> **Watch out.** A `419` after a long break is almost always an expired session or a missing CSRF meta tag, not a Kreft bug. Refresh the page and check the meta tag first.

# S — Security: Public Files, Private Data

## What it is

The Laravel integration adds a public JavaScript runtime, public `.kreft` files and a JSON page payload. That changes where secrets can live. The rule is simple: **the browser is public; Laravel is the guard.**

## How it works here

### The public surface

| Path | Public? | What may be in it |
|---|---|---|
| `public/js/kreftjs.js` | Yes | Runtime code only |
| `public/js/kreft-bridge.js` | Yes | Bridge code only |
| `public/kreft/**/*.kreft` | Yes | Layout and client logic; no secrets, no private data |
| Page props | Sent to the browser | Only data the current user may see |
| `app/Support/Kreft.php` | No | Server helper |
| `.env` | No | Secrets |

A `.kreft` file must never contain an API key, a database password, an admin token, or a query that returns another user's data. It cannot query the database anyway, but it can contain hard-coded secrets if someone puts them there.

### Authorize every route

```php
Route::middleware('auth')->group(function () {
    Route::resource('tasks', TaskController::class);
});
```

Middleware gets the user to the door. Policies decide which row they may touch:

```php
use Illuminate\Support\Facades\Gate;

Gate::authorize('update', $task);
```

Do this in the controller, in the Form Request, or both. The Form Request is earlier and keeps the controller small.

### Validate every write

```php
'title' => ['required', 'string', 'min:3', 'max:160'],
'status' => ['required', Rule::in(['todo', 'doing', 'done'])],
```

Never trust a prop, a hidden field or a query parameter because the page looked right. The browser can send anything.

### Select safe columns

```php
$user->only(['id', 'name', 'email']);
```

Do not pass a whole model to `Kreft::render` or to `<x-kreft>`. Hidden attributes are not a security boundary; they are a serialization convenience. A future change to `$hidden` can expose a field.

### XSS

Kreft escapes text interpolations:

```html
<p>{task.notes}</p>   <!-- escaped -->
```

`k-html` inserts HTML and is cleaned of scripts and event handlers, but it is still dangerous with untrusted input:

```html
<div k-html="task.notes"></div>   <!-- only if notes are trusted HTML -->
```

For user-authored notes, use `{task.notes}` and `white-space: pre-wrap`; do not use `k-html`. The same rule applies to any HTML returned by a helper.

### CSRF

Keep the CSRF meta tag in the host view. Do not disable `VerifyCsrfToken` for `.kreft` routes. The bridge adds the token to its own requests; a raw `fetch` you write yourself must add it too.

### File uploads

- Validate type and size on the server.
- Store on a private disk.
- Serve through a controller that authorizes the request.
- Do not trust the original filename for the storage path.
- Do not allow executable file types.

Chapter U has the complete flow.

### Rate limiting

```php
Route::middleware(['auth', 'throttle:60,1'])->group(function () {
    Route::resource('tasks', TaskController::class);
});
```

A reactive UI can send requests faster than a human clicks. Rate limiting protects the database and the mail queue.

### The route table is public

`Kreft::routes()` sends named controller routes to the browser, including their URI patterns and methods. That is normally fine: route names are not secrets. But if you have a hidden admin path that relies on obscurity, know that it appears in the payload. Protect it with middleware and policies, not with a secret URL.

### Content Security Policy

The bridge creates dialogs, toasts and the progress bar with inline styles. A strict CSP without `style-src 'unsafe-inline'` will block them. Options:

- allow inline styles for the page (a weaker CSP);
- provide your own classes with `kreft.config` and add a nonce-based style policy if your setup supports it;
- avoid the built-in dialogs for pages with a very strict CSP.

The runtime itself is a normal same-origin script; serve it with a long cache and a version query.

> **In the Task Board.** Every task route is behind `auth`. Every row is filtered by `visibleTo`. The policy denies another user's task. The attachment is on the private disk and downloaded through an authorized route. Props use `only()`.

> **Watch out.** A hidden button is not a security control. Test the endpoint directly with a user who should not have access.

> **Watch out.** `public/kreft` is served by the web server before Laravel sees the request. Do not put a PHP file, a `.env` fragment or a private export in that folder.

# T — Testing: Feature Tests for Pages and JSON

## What it is

The Laravel integration is testable with ordinary Laravel feature tests. You do not need a browser to verify routing, authorization, validation, props and JSON negotiation. Use a browser test for the parts that only exist after JavaScript runs.

## How it works here

### The test file

`tests/Feature/TaskBoardTest.php`:

```php
<?php

namespace Tests\Feature;

use App\Models\Task;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class TaskBoardTest extends TestCase
{
    use RefreshDatabase;

    public function test_guests_are_redirected_to_login(): void
    {
        $this->get('/tasks')->assertRedirect('/login');
    }

    public function test_index_returns_the_kreft_shell_with_props(): void
    {
        $user = User::factory()->create();
        $task = Task::factory()->create(['user_id' => $user->id]);

        $this->actingAs($user)
            ->get('/tasks')
            ->assertOk()
            ->assertViewIs('kreft')
            ->assertViewHas('props', function (array $props) use ($task) {
                return $props['tasks']->total() === 1
                    && $props['tasks']->first()->is($task)
                    && $props['can']['create'] === true
                    && $props['stats'] === null;
            });
    }

    public function test_partial_request_returns_json(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user)
            ->get('/tasks', ['X-Kreft' => 'true'])
            ->assertOk()
            ->assertHeader('X-Kreft', 'true')
            ->assertJsonPath('component', 'Tasks/Index')
            ->assertJsonStructure(['props' => ['tasks' => ['data']]]);
    }

    public function test_title_is_required(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user)
            ->postJson('/tasks', [
                'title' => '',
                'status' => 'todo',
                'priority' => 'normal',
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors('title');
    }

    public function test_a_user_cannot_view_another_users_task(): void
    {
        $owner = User::factory()->create();
        $other = User::factory()->create();
        $task = Task::factory()->create(['user_id' => $owner->id]);

        $this->actingAs($other)
            ->get("/tasks/{$task->id}")
            ->assertForbidden();
    }

    public function test_a_user_can_create_a_task(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user)
            ->post('/tasks', [
                'title' => 'Write the final chapter',
                'status' => 'todo',
                'priority' => 'high',
            ])
            ->assertRedirect('/tasks');

        $this->assertDatabaseHas('tasks', [
            'title' => 'Write the final chapter',
            'user_id' => $user->id,
        ]);
    }

    public function test_toggle_returns_json(): void
    {
        $user = User::factory()->create();
        $task = Task::factory()->create([
            'user_id' => $user->id,
            'status' => 'todo',
        ]);

        $this->actingAs($user)
            ->patchJson("/tasks/{$task->id}/toggle")
            ->assertOk()
            ->assertJsonPath('status', 'done');

        $this->assertDatabaseHas('tasks', [
            'id' => $task->id,
            'status' => 'done',
        ]);
    }
}
```

Run it:

```bash
php artisan test --filter=TaskBoardTest
```

### What each test protects

| Test | Protects |
|---|---|
| Guest redirect | The `auth` middleware is still on the route |
| Shell and props | `Kreft::render` returns the right view and safe props |
| Partial JSON | The `X-Kreft` negotiation still works |
| Validation | The Form Request is wired to the route |
| Other user's task | The policy is enforced on read |
| Create | The write path and mass assignment |
| Toggle | The JSON endpoint used by optimistic UI |

### Testing an upload

```php
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

public function test_a_task_can_have_an_attachment(): void
{
    Storage::fake('local');

    $user = User::factory()->create();

    $this->actingAs($user)
        ->post('/tasks', [
            'title' => 'With a file',
            'status' => 'todo',
            'priority' => 'normal',
            'attachment' => UploadedFile::fake()->create('notes.pdf', 100, 'application/pdf'),
        ])
        ->assertRedirect('/tasks');

    $task = Task::firstWhere('title', 'With a file');
    $this->assertNotNull($task->attachment_path);
    Storage::disk('local')->assertExists($task->attachment_path);
}
```

### Testing the browser part

Laravel feature tests do not run `.kreft` files. For that layer:

- open the page in a browser and use the console;
- add a browser test (Laravel Dusk, Playwright or Cypress) for the critical flows;
- keep the server contract covered by feature tests, so a browser failure is clearly a client problem.

A pragmatic smoke list:

1. The page mounts and the console has no errors.
2. Search changes the URL and the list.
3. Create shows validation errors, then succeeds.
4. Edit opens with the current values.
5. Delete asks for confirmation and removes the row.
6. A toggle survives a refresh.
7. The attachment downloads for the owner and returns `403` for another user.

> **In the Task Board.** The test file above is included in Appendix I. It covers the routes that matter and leaves the visual layer to a browser smoke test.

> **Watch out.** The `assertViewHas('props', ...)` callback receives the value of the `props` key, which is the array of page props. It does not receive the whole view data array.

> **Watch out.** A test that only asserts `200` will not catch a policy hole. Assert `403` for the wrong user and `422` for bad input.

# U — Uploads: Files Through `kreft.form`

## What it is

A file input produces a `File`. `kreft.form` notices it, switches to `FormData`, adds `_method` for `PUT`/`PATCH`, and sends the request with the CSRF token. Laravel validates and stores the file.

## How it works here

### The page

The form page in Chapter F already has the input:

```html
<input id="attachment" type="file" @change={pickFile} class="block w-full text-sm">
```

```js
action pickFile(event) {
  const files = event.target.files
  form.data.attachment = files && files.length ? files[0] : null
}
```

Do not bind a file input with `k-model`; the browser does not allow setting its value. Use `@change` and store the `File` yourself.

### The rules

```php
'attachment' => ['nullable', 'file', 'mimes:pdf,png,jpg,jpeg', 'max:5120'],
```

`max:5120` is kilobytes, so 5 MB. Add `dimensions` for images if the UI depends on a shape. Do not rely on the file extension alone.

### The controller

```php
public function store(StoreTaskRequest $request)
{
    $data = $request->safe()->except('attachment');
    $data['user_id'] = $request->user()->id;

    if ($request->hasFile('attachment')) {
        $data['attachment_path'] = $request->file('attachment')->store('tasks', 'local');
        $data['attachment_name'] = $request->file('attachment')->getClientOriginalName();
    }

    Task::create($data);

    return redirect()->route('tasks.index')->with('success', 'Task created.');
}

public function update(UpdateTaskRequest $request, Task $task)
{
    $data = $request->safe()->except('attachment');

    if ($request->hasFile('attachment')) {
        if ($task->attachment_path) {
            Storage::disk('local')->delete($task->attachment_path);
        }

        $data['attachment_path'] = $request->file('attachment')->store('tasks', 'local');
        $data['attachment_name'] = $request->file('attachment')->getClientOriginalName();
    }

    $task->update($data);

    return redirect()->route('tasks.show', $task)->with('success', 'Task updated.');
}
```

`store('tasks', 'local')` writes under the `local` disk's root and returns a relative path. In a default Laravel 11/12 app that is `storage/app/private/tasks/...`. Check `config/filesystems.php` if your app uses a different root.

### The download route

```php
use Illuminate\Support\Facades\Gate;

public function attachment(Task $task)
{
    Gate::authorize('view', $task);

    abort_unless($task->attachment_path, 404);

    return Storage::disk('local')->download(
        $task->attachment_path,
        $task->attachment_name ?: basename($task->attachment_path)
    );
}
```

```php
Route::get('/tasks/{task}/attachment', [TaskController::class, 'attachment'])
    ->name('tasks.attachment');
```

In the page:

```html
<a
  k-if="task.attachment_name"
  href={kreft.route('tasks.attachment', task.id)}
  class="text-sm text-teal-700 underline"
>
  Download {task.attachment_name}
</a>
```

A normal link is correct here. The response has `Content-Disposition: attachment`; the browser downloads it. The link goes through Laravel, so the policy runs.

### Replacing a file

The update method deletes the old file only after a new one is stored. If the delete fails, the new file is still saved; if the store fails, the old file remains. That is a reasonable default. For critical files, store first, update the row in a transaction, then delete the old file after commit.

### What not to do

- Do not store uploads in `public/` unless they are meant to be public.
- Do not use the original filename as the path; Laravel generates a random name.
- Do not allow `.php`, `.phtml`, `.phar` or executable files.
- Do not trust `mime` from the browser; Laravel inspects the file.
- Do not return the storage path to the page; a signed or authorized route is enough.

> **In the Task Board.** A task can have one attachment. The form uploads it, the show page downloads it through an authorized route, and replacing it removes the old file.

> **Watch out.** If `form.put` with a file returns a `419`, the CSRF meta tag is missing or the session expired. The bridge is not failing to send the token; the page never had it.

> **Watch out.** `Storage::fake('local')` in a test replaces the disk. Assert with `Storage::disk('local')->assertExists(...)`, not with a real file on disk.

# V — Vite: CSS, Tailwind, and the Host Layout

## What it is

KreftJS does not need Vite to compile `.kreft` pages. The runtime is a static file. Vite is still useful for the application's CSS, fonts, images and any other JavaScript. The host view is where the two meet.

## How it works here

### What `kreft init` writes

The generated `resources/views/kreft.blade.php` is a complete HTML document:

- a CSRF meta tag;
- the route table;
- the runtime and bridge scripts, versioned with `filemtime`;
- the page `div` with props.

If the project has `resources/views/components/layouts/app.blade.php`, the generated shell wraps the page in `<x-layouts.app>`. If it has a Breeze-style `resources/views/layouts/app.blade.php` and `app/View/Components/AppLayout.php`, it wraps in `<x-app-layout>`. Otherwise it writes a bare document and adds `@vite(['resources/css/app.css'])` when it detects Vite.

That detection happens once, at `kreft init` time. If you add Vite later, add the `@vite` line yourself.

### The head of a custom host view

```blade
<meta name="csrf-token" content="{{ csrf_token() }}">

<script>
  window.__KREFT_ROUTES__ = {!! json_encode(\App\Support\Kreft::routes(), JSON_HEX_TAG | JSON_UNESCAPED_UNICODE) !!};
</script>

@vite(['resources/css/app.css'])

<script src="{{ asset('js/kreftjs.js') }}?v={{ filemtime(public_path('js/kreftjs.js')) ?: 1 }}"></script>
<script src="{{ asset('js/kreft-bridge.js') }}?v={{ filemtime(public_path('js/kreft-bridge.js')) ?: 1 }}" defer></script>
```

Use `filemtime(...)` without an `@`. A literal `@filemtime` is not a Blade directive; it ends up in the URL and defeats cache busting.

### Tailwind v4

In `resources/css/app.css`:

```css
@import "tailwindcss";
@plugin "daisyui";            /* optional: short semantic classes (btn, btn-primary, card, badge, input, modal) */

@source "../../public/kreft";
```

`@source` tells Tailwind to scan the `.kreft` files for class names. Without it, classes used only in a `.kreft` page are purged from the production build.

### DaisyUI (short semantic classes)

With DaisyUI 5 (`npm install -D daisyui` in Laravel + `@plugin "daisyui";` in `app.css`, or `kreft add daisyui` in a standalone Kreft app), `.kreft` views stay short and readable:

```html
<div class="card bg-base-100 shadow p-5">
  <h2 class="card-title">Tasks <span class="badge badge-primary">{tasks.length}</span></h2>
  <input class="input input-bordered w-full my-3" k-model="title" placeholder="New task">
  <button class="btn btn-primary" @click={add}>Add</button>
</div>
```

### Tailwind v3

In `tailwind.config.js`:

```js
export default {
  content: [
    './resources/**/*.blade.php',
    './resources/**/*.js',
    './public/kreft/**/*.kreft',
  ],
  // ...
}
```

### Scoped styles in a page

A `.kreft` file can carry its own CSS:

```html
<style scoped>
  .task-card {
    border: 1px solid #e2e8f0;
    border-radius: 12px;
  }
</style>
```

`scoped` keeps the rule inside the component. Use it for a page-specific detail; use Tailwind or the application's CSS for the design system.

### Layouts and the `wire:ignore` wrapper

The page `div` has `wire:ignore` so Livewire does not re-render the mounted component. If you use a Blade layout, keep that attribute and keep `data-kreft-page="1"`. Removing either one breaks SPA navigation.

### Vite in development and production

```bash
npm run dev     # Vite dev server, HMR for CSS and your JS
npm run build   # production assets and manifest
```

Laravel's `@vite` reads the manifest in production. If the manifest is missing, the page throws a Vite manifest exception; run `npm run build` during deployment.

KreftJS itself is not in the manifest. It is served from `public/js/`. That is why a Laravel deployment does not need a Node runtime and why the `.kreft` pages do not need a per-page build.

### CSP

Vite's dev server injects inline scripts and uses a websocket. Production assets are normal files. If you use a strict CSP, test both modes separately; a policy that works in production may break `npm run dev`.

> **In the Task Board.** The host view uses `@vite(['resources/css/app.css'])`, Tailwind scans `public/kreft`, and the runtime is a static file. The page classes work in both development and production.

> **Watch out.** `kreft init laravel --force` overwrites `resources/views/kreft.blade.php`. If you replaced it with a custom shell, keep a copy or move the shell into your own layout file and include the Kreft scripts there.

> **Watch out.** If the page is unstyled, check Tailwind's content paths before changing the page. A class that does not exist in the generated CSS is invisible in the browser even when the markup is correct.
