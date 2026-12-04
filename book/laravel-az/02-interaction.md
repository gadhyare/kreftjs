# Part II — Interaction

The page exists and the data arrives. Now it has to feel alive: helpers, islands, deferred data, navigation, filters, modals and messages.

# H — Helpers: The `window.kreft` Toolbox

## What it is

`public/js/kreft-bridge.js` exposes one global object:

```js
window.kreft        // the documented name
window.KreftBlade   // the same object, kept for older code
```

Inside a `.kreft` page, `kreft` is available directly. It is loaded only in Laravel integration pages; a standalone Kreft app uses the framework's own APIs instead.

## How it works here

### The map

| Group | Helpers |
|---|---|
| Navigation | `visit`, `prefetch`, `reload`, `refresh`, `modal`, `closeModal` |
| HTTP | `call`, `get`, `post`, `put`, `patch`, `delete`, `submit`, `load` |
| Forms and CRUD | `form`, `crud`, `optimistic` |
| URL | `route`, `url`, `query`, `params`, `setQuery`, `filters` |
| Lists | `paginate`, `dnd`, `shuffle`, `reorder` |
| Dialogs | `toast`, `confirm`, `prompt`, `config` |
| Exports | `exportCsv`, `exportExcel`, `exportJson`, `exportPdf`, `download` |
| Utilities | `time`, `now`, `poll`, `shortcut`, `copy`, `debounce`, `dispatch`, `mount` |

The chapters that follow cover the ones that change how an application is built. This chapter covers the shape they share.

### Configuration

Put this after the bridge has loaded. In the host view, a `DOMContentLoaded` listener is enough, because the bridge is loaded with `defer`:

```html
<script>
  document.addEventListener('DOMContentLoaded', function () {
    if (!window.kreft) return

    kreft.config({
      toast: {
        position: 'bottom-right',
        duration: 3500,
        types: {
          success: { className: 'shadow-lg' },
          error: { className: 'shadow-lg' },
        },
      },
      pagination: {
        prevLabel: 'Previous',
        nextLabel: 'Next',
        showInfo: true,
      },
      progress: {
        color: '#0f766e',
      },
    })
  })
</script>
```

`config` accepts `toast`, `dialog`, `confirm` (an alias for dialog), `pagination` and `progress`. Unknown keys are ignored. It returns the current configuration, which is useful in tests.

### A few helpers in one place

```js
// A message that disappears by itself.
kreft.toast('Task saved.', 'success')
kreft.toast('Could not save.', { type: 'error', position: 'top-center', duration: 5000 })

// A yes/no question. The second argument is an optional callback.
const ok = await kreft.confirm('Delete this task?', null, {
  danger: true,
  confirmText: 'Delete',
})

// A one-field prompt. Returns a string or null.
const title = await kreft.prompt('Rename task', task.title)

// A multi-field prompt. Returns an object or null.
const values = await kreft.prompt('Edit task', { title: task.title, notes: task.notes })

// Relative time, e.g. "2 hours ago".
const when = kreft.time(task.due_at)

// Copy text. Returns a Promise.
await kreft.copy(task.title)

// A keyboard shortcut that is removed when the page changes.
kreft.shortcut('mod+k', () => document.querySelector('#search')?.focus())

// Ask a Livewire component to refresh, when Livewire is present.
kreft.dispatch('task-saved', { id: task.id })
```

### `kreft.dispatch` is a bridge, not a dependency

`dispatch` forwards to `window.Livewire.dispatch` when Livewire exists. If your page has no Livewire, it does nothing. That is deliberate: the Laravel integration should not force Livewire into a project that does not use it.

### `mount` for HTML you added yourself

The bridge mounts islands on page load, after Livewire navigation, and when a `MutationObserver` sees a new `[data-kreft]` element. If you insert HTML in a way the observer cannot see, call:

```js
kreft.mount(document.querySelector('#my-panel'))
```

`mount` is idempotent: an element already mounted is skipped.

> **In the Task Board.** The host view configures the toast position and pagination labels once. The index page uses `toast`, `confirm`, `time`, `download` and `shortcut`; the form page uses `modal` and `closeModal`.

> **Watch out.** `kreft` does not exist until the bridge has run. If you write a script in the `<head>` without `defer`, guard it: `if (window.kreft) { ... }`, or wait for `DOMContentLoaded`.

> **Watch out.** `kreft.confirm(message, onConfirm, options)` treats the second argument as a callback. To pass options without a callback, use `kreft.confirm(message, null, options)`. Passing `{ danger: true }` as the second argument does nothing useful.

# I — Islands: `<x-kreft>` Inside Blade and Livewire

## What it is

A full `.kreft` page replaces the page body. An island replaces one element inside an existing Blade or Livewire view. The island is still a normal `.kreft` component; it receives props from the Blade attributes and uses the same `kreft` bridge.

## How it works here

The generated component is `resources/views/components/kreft.blade.php`. In this version its API is:

```blade
<x-kreft is="Tasks/QuickAdd" :user="$user" />
```

- `is` is the component path, relative to `public/kreft/`.
- Every other attribute becomes a prop. `:user="$user"` passes a PHP array or model as JSON.
- `class`, `id` and `style` are applied to the wrapper `div`, not passed as props.
- The wrapper has `wire:ignore`, so Livewire does not re-render the island's DOM.

Some older examples in the wild spell this as `component="..." :props="[...]"`. The shipped component in this version reads `is` and takes the remaining attributes as props. Use the file in your project as the source of truth.

### The island component

`public/kreft/Tasks/QuickAdd.kreft`:

```html
prop user = {}

state title = ''
state errors = {}

action add() {
  if (!title.trim()) return

  const result = await kreft.call('tasks.store', {
    title: title.trim(),
    status: 'todo',
    priority: 'normal',
  })

  if (!result.ok) {
    errors = result.errors || {}
    return
  }

  title = ''
  errors = {}
  kreft.toast('Task added.', 'success')
}

<view>
  <form @submit.prevent={add} class="flex flex-col gap-2 sm:flex-row">
    <div class="flex-1">
      <label class="sr-only" for="quick-title">Quick task</label>
      <input
        id="quick-title"
        k-model="title"
        class="w-full rounded-lg border border-slate-300 px-3 py-2"
        placeholder="Add a task for {user.name}…"
      >
      <p k-if="errors.title" class="mt-1 text-sm text-red-600">{errors.title[0]}</p>
    </div>
    <button
      type="submit"
      disabled={!title.trim()}
      class="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
    >
      Add
    </button>
  </form>
</view>
```

### The Blade view

```blade
<script>
  window.__KREFT_ROUTES__ = {!! json_encode(\App\Support\Kreft::routes(), JSON_HEX_TAG | JSON_UNESCAPED_UNICODE) !!};
</script>

<div class="mx-auto max-w-xl p-6">
  <h1 class="mb-4 text-xl font-semibold">Quick add</h1>

  <x-kreft is="Tasks/QuickAdd" :user="auth()->user()->only(['id', 'name'])" />
</div>
```

The route table is needed because the island calls `kreft.call('tasks.store', ...)`. The full-page host view includes it; a custom Blade layout does not, unless you add it.

### Inline islands

For a tiny component you do not want to put in `public/kreft/`, write the Kreft code in the slot:

```blade
<x-kreft>
  state count = 0
  <view>
    <button type="button" @click="count++">Clicked {count} times</button>
  </view>
</x-kreft>
```

The component stores the slot code in a `<script type="text/kreft">` tag and compiles it in the browser. Keep inline islands small; a real page belongs in its own file, where it can be read, tested and versioned.

### Livewire and dynamic content

- `wire:ignore` keeps Livewire from overwriting the island.
- The bridge listens for `livewire:navigated` and remounts islands.
- A `MutationObserver` mounts islands that Livewire inserts later, such as inside a modal or a tab.
- If you need to tell Livewire that something changed, call `kreft.dispatch('event-name', payload)`; listen for it with `#[On('event-name')]` in the Livewire component.
- For the reverse direction, dispatch a browser event from Livewire and listen with `window.addEventListener` in a small script, or let Livewire re-render the surrounding Blade and insert a fresh island.

### Props are JSON

Props are serialized with `json_encode`. That means:

- Strings, numbers, booleans, arrays and `Arrayable` objects become JSON.
- An Eloquent model becomes all its visible attributes, including hidden ones? No: `json_encode` respects `$hidden`, but it still includes everything not hidden. Do not pass a whole `User` model if the page only needs a name.
- Dates become ISO strings. In the island, `new Date(user.created_at)` or a preformatted string is safer than assuming a `Date` object.
- A prop named `user` in Blade must be `user` in the component. HTML attribute names are case-insensitive; prefer one-word props such as `user`, `task`, `items`, and pass a nested array for the rest.

> **In the Task Board.** The quick-add island is embedded in a Blade view and uses the same `tasks.store` route as the full form. The island does not need a full page shell, a modal or a form page.

> **Watch out.** An island does not receive props from `Kreft::render`. It only receives the attributes on `<x-kreft>`. If the island needs the current user, pass a safe array explicitly.

> **Watch out.** Tailwind scans files listed in its content configuration. A `.kreft` file in `public/kreft` is not scanned by default. Add `public/kreft/**/*.kreft` (Tailwind v3) or `@source "../../public/kreft";` (Tailwind v4). Otherwise the island works but looks unstyled.

# J — JSON: Deferred, Lazy, and Merged Props

## What it is

Not every prop should be calculated on the first request. Some are expensive, some are below the fold, and some are appended to an existing list. `Kreft::defer`, `Kreft::lazy` and `Kreft::merge` mark those props so the bridge knows when to load them.

## How it works here

### The three markers

| Marker | First page load | When it is evaluated later | Good for |
|---|---|---|---|
| `Kreft::defer(fn () => ...)` | Prop is `null`; listed in `deferred` | Automatically, immediately after mount, with a partial request | Stats, counts, slow aggregates |
| `Kreft::lazy(fn () => ...)` | Prop is omitted | Only when a partial request asks for that key | Audit logs, activity feeds, details |
| `Kreft::merge(fn () => ...)` | Prop is evaluated as an array | On partial reloads; arrays are concatenated | Infinite scroll, "load more" |

```php
return Kreft::render('Tasks/Index', [
    'tasks' => $tasks,
    'stats' => Kreft::defer(fn () => [
        'total' => Task::visibleTo($user)->count(),
        'done' => Task::visibleTo($user)->where('status', 'done')->count(),
    ]),
    'activity' => Kreft::lazy(fn () => Task::visibleTo($user)
        ->latest('updated_at')
        ->limit(10)
        ->get(['id', 'title', 'updated_at'])),
    'feed' => Kreft::merge(fn () => Task::visibleTo($user)
        ->latest()
        ->forPage((int) request('feed_page', 1), 10)
        ->get(['id', 'title', 'created_at'])),
], 'Tasks');
```

### What the browser receives

For a normal request, `Kreft::render` adds a `__deferred` key to the props:

```json
{
  "tasks": { "data": [], "current_page": 1, "last_page": 1 },
  "stats": null,
  "__deferred": ["stats"]
}
```

The bridge removes `__deferred`, mounts the page, then immediately requests the same URL with `only: ['stats']`. The second response has the real stats.

For a lazy prop, no marker is sent. Nothing loads it until you ask:

```js
action loadActivity() {
  kreft.reload({ only: ['activity'] })
}
```

### Partial requests

A partial request is a normal visit with one or both headers:

| Header | Meaning |
|---|---|
| `X-Kreft-Partial-Data: tasks,stats` | Return only these props |
| `X-Kreft-Partial-Except: stats` | Return everything except these props |

The bridge sets them from:

```js
kreft.visit('/tasks?status=todo', { only: ['tasks'] })
kreft.reload({ only: ['tasks', 'stats'] })
kreft.setQuery({ status: 'done' }, { only: ['tasks'] })
```

`Kreft::render` filters the props before evaluating them, so a lazy prop that is not requested is never computed.

### Handling a deferred prop in the page

```html
prop stats = null

<view>
  <div k-if="stats" class="grid gap-4 sm:grid-cols-3">
    <div class="rounded-xl bg-white p-4">
      <p class="text-sm text-slate-500">Total</p>
      <p class="text-2xl font-semibold">{stats.total}</p>
    </div>
    <div class="rounded-xl bg-white p-4">
      <p class="text-sm text-slate-500">Done</p>
      <p class="text-2xl font-semibold">{stats.done}</p>
    </div>
  </div>

  <div k-else class="grid gap-4 sm:grid-cols-3">
    <div class="h-24 animate-pulse rounded-xl bg-slate-200"></div>
    <div class="h-24 animate-pulse rounded-xl bg-slate-200"></div>
  </div>
</view>
```

The skeleton is not decoration. Without it, the page renders `null.total` or an empty gap while the deferred request is in flight.

### Merging arrays

`Kreft::merge` expects an array. On a partial reload, the bridge concatenates the previous array with the incoming one:

```js
action loadMore() {
  const next = Number(kreft.query('feed_page', 1)) + 1
  kreft.setQuery({ feed_page: next }, { only: ['feed'] })
}
```

```html
{for item of feed key item.id}
  <li>{item.title}</li>
{/for}
<button @click={loadMore}>Load more</button>
```

If the prop is not an array on both sides, the bridge replaces it instead of appending. Keep the shape stable.

### Why `Vary` matters

`Kreft::render` adds `Vary: X-Kreft` to the JSON response. A cache that ignores this header could serve the JSON payload to a normal browser, which would display a blank page. If you put a CDN in front of Laravel, respect `Vary` or bypass the cache for requests with `X-Kreft`.

> **In the Task Board.** `stats` is deferred, so the task list paints immediately and the three counters arrive a moment later. `activity` is lazy and loads only when the user opens the activity panel. `feed` is merged for a "load more" list.

> **Watch out.** Do not defer the main list. A page that shows nothing until a second request feels slower than a page that renders the list and loads the counters later.

> **Watch out.** A lazy prop is not present on the first render. If the page reads `activity.length` unconditionally, it throws. Give it a default or guard it with `k-if`.

# K — Keeping State: SPA Navigation Without a Router File

## What it is

KreftJS does not need a client-side router in Laravel. Laravel's routes are the router. The bridge intercepts same-origin links, requests the next page as JSON, and swaps the component while keeping the browser history correct.

## How it works here

### Mark a link

```html
<a href="/tasks" kreft-link kreft-prefetch>All tasks</a>
<a href={kreft.route('tasks.show', task.id)} kreft-link kreft-prefetch>{task.title}</a>
```

- `kreft-link` intercepts the click.
- `kreft-prefetch` fetches the page when the pointer enters the link, so the click feels instant.
- External links, `target="_blank"` and `download` links are left alone.
- A link without `kreft-link` performs a normal browser navigation. That is a valid fallback.

### Navigate from code

```js
await kreft.visit('/tasks?status=todo', {
  only: ['tasks'],
  preserveScroll: true,
})
```

| Option | Effect |
|---|---|
| `only` | Partial request for these props |
| `except` | Partial request without these props |
| `replace` | Replace the current history entry instead of pushing a new one |
| `preserveScroll` | Keep the scroll position |
| `noCache` | Skip the 30-second prefetch cache |
| `silent` | Do not show the top progress bar |
| `method` / `data` | Send a non-GET request through the same page pipeline |

`kreft.setQuery({ status: 'done' }, { only: ['tasks'] })` is a thin wrapper around `visit` that updates the query string, replaces the history entry and preserves scroll. It is the right tool for filters.

### Reload the current page

```js
await kreft.reload({ only: ['tasks'] })
await kreft.reload()                  // full page payload, same URL
await kreft.reload({ hard: true })    // window.location.reload()
```

`reload` uses the current URL. With `only`, it is a partial reload; without, it re-fetches the page payload and remounts the component. Component state that is not represented in props is lost on a remount, which is usually what you want after a save.

### Prefetch

```js
await kreft.prefetch('/tasks/7')
```

The bridge keeps prefetched pages for 30 seconds. Hovering a `kreft-prefetch` link calls this for you. Do not prefetch a destructive action; only GET pages are cached.

### What is preserved

- **Scroll:** kept when `preserveScroll` is true; otherwise the bridge scrolls to the top.
- **Focus:** the bridge captures the focused input's id, name, placeholder or index and restores it after the swap.
- **History:** `pushState` for a normal visit, `replaceState` for `replace`, and `popstate` handling for Back and Forward.
- **Title:** `Kreft::render`'s third argument updates `document.title`.

### The host element

The page is mounted inside:

```html
<div wire:ignore data-kreft-page="1" data-kreft="{{ $src }}">
  <script type="application/json" data-kreft-props>...</script>
</div>
```

`data-kreft-page` tells the bridge this is the main page, not an island. Without it, `visit` falls back to a full browser navigation.

> **In the Task Board.** The header links use `kreft-link` and `kreft-prefetch`. The task title links to the show page. Filters use `setQuery` through `kreft.filters`. After a save, the form closes and visits `/tasks` with a partial request.

> **Watch out.** A full page reload is not a bug. If a link has no `kreft-link`, or the host `div` is missing `data-kreft-page`, the browser navigates normally. Check those two things before debugging the bridge.

> **Watch out.** Component state is not preserved across page visits. If a draft must survive navigation, store it in `saved`, in the URL, or on the server.

# L — Lists: Filters, Search, and URL State

## What it is

`kreft.filters(defaults, options)` keeps filter values in the URL query string and triggers a debounced partial reload. The URL is the source of truth, so a filtered list can be bookmarked, shared and restored by the Back button.

## How it works here

### The filter object

```js
state f = kreft.filters(
  { search: '', status: '', priority: '', sort: 'due_at', dir: 'desc' },
  { only: ['tasks'], debounce: 250 },
)
```

`f` has:

| Member | Meaning |
|---|---|
| `f.values` | Current values, initialized from the query string when present |
| `f.apply()` | Push all values into the URL and reload `only` props immediately |
| `f.applyDebounced()` | Wait for the debounce time, then apply |
| `f.reset()` | Restore defaults and clear the page parameter |
| `f.toQuery()` | The current values as a query string |

### The controls

```html
<div class="flex flex-wrap items-center gap-2">
  <input
    k-model="f.values.search"
    @input="f.applyDebounced()"
    class="rounded-lg border border-slate-300 px-3 py-2"
    placeholder="Search tasks…"
  >

  <select k-model="f.values.status" @change="f.apply()" class="rounded-lg border border-slate-300 px-3 py-2">
    <option value="">All statuses</option>
    <option value="todo">To do</option>
    <option value="doing">Doing</option>
    <option value="done">Done</option>
  </select>

  <select k-model="f.values.priority" @change="f.apply()" class="rounded-lg border border-slate-300 px-3 py-2">
    <option value="">All priorities</option>
    <option value="low">Low</option>
    <option value="normal">Normal</option>
    <option value="high">High</option>
  </select>

  <select k-model="f.values.sort" @change="f.apply()" class="rounded-lg border border-slate-300 px-3 py-2">
    <option value="due_at">Due date</option>
    <option value="title">Title</option>
    <option value="priority">Priority</option>
    <option value="created_at">Created</option>
  </select>

  <button type="button" @click="f.reset()" class="rounded-lg px-3 py-2 text-sm text-slate-600">
    Reset
  </button>
</div>
```

Use `@input` with `applyDebounced` for text, and `@change` with `apply` for selects. Applying on every keystroke without debounce creates a request per character and makes the list jump.

### The controller side

```php
public function index(Request $request)
{
    $user = $request->user();

    $search = trim((string) $request->query('search', ''));
    $status = (string) $request->query('status', '');
    $priority = (string) $request->query('priority', '');
    $sort = (string) $request->query('sort', 'due_at');
    $direction = $request->query('dir') === 'asc' ? 'asc' : 'desc';

    $allowedSorts = ['due_at', 'title', 'priority', 'created_at'];
    if (!in_array($sort, $allowedSorts, true)) {
        $sort = 'due_at';
    }

    $tasks = Task::query()
        ->visibleTo($user)
        ->when($search !== '', function ($query) use ($search) {
            $query->where(function ($query) use ($search) {
                $query->where('title', 'like', "%{$search}%")
                    ->orWhere('notes', 'like', "%{$search}%");
            });
        })
        ->when(in_array($status, ['todo', 'doing', 'done'], true), function ($query) use ($status) {
            $query->where('status', $status);
        })
        ->when(in_array($priority, ['low', 'normal', 'high'], true), function ($query) use ($priority) {
            $query->where('priority', $priority);
        })
        ->orderBy($sort, $direction)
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
```

Never pass `sort` or `direction` straight into `orderBy`. The whitelist above is the difference between a sort control and an SQL injection.

### URL helpers

```js
kreft.query('search')                 // current value or null
kreft.query()                         // all query parameters as an object
kreft.params('/tasks/:id')            // { id: '7' } from the current path
kreft.url('/tasks', { status: 'done' }) // '/tasks?status=done'
kreft.setQuery({ status: 'done' }, { only: ['tasks'] })
```

`kreft.filters` is built on these. Use the lower-level helpers when you need a link or a one-off change.

### What the URL looks like

```text
/tasks?search=book&status=todo&priority=high&sort=due_at&dir=asc
```

Because the controller uses `withQueryString()`, pagination links keep those values. Because `f.apply()` clears the `page` parameter, changing a filter starts at page 1 instead of an empty page 7.

> **In the Task Board.** The index page uses five filters: search, status, priority, sort and direction. All five live in the URL. The stats prop is not in `only`, so typing in the search box does not recompute the counters.

> **Watch out.** If the `only` array does not include the prop that the filter changes, the page will appear not to update. `only: ['tasks']` is correct when the controller returns `tasks`; it is wrong if the list is called `rows`.

> **Watch out.** A `LIKE` search on a large table without an index can be slow. For a real application, add a full-text index or a dedicated search service; this example is intentionally small.

# M — Modals: Create and Edit Without Leaving the Page

## What it is

`kreft.modal(url, options)` fetches a Kreft page as JSON and mounts it in a centered overlay. The URL is a normal Laravel route that returns `Kreft::render`. There is no separate modal templating language.

## How it works here

### Open a modal

```js
action openCreate() {
  kreft.modal('/tasks/create', { maxWidth: '680px' })
}

action openEdit(id) {
  kreft.modal('/tasks/' + id + '/edit', { maxWidth: '680px' })
}
```

`kreft.modal` sends:

```http
GET /tasks/7/edit
X-Kreft: true
Accept: application/json
X-Requested-With: XMLHttpRequest
```

The controller returns:

```php
use Illuminate\Support\Facades\Gate;

public function edit(Task $task)
{
    Gate::authorize('update', $task);

    return Kreft::render('Tasks/Form', [
        'task' => $task->only([
            'id', 'title', 'notes', 'status', 'priority', 'due_at', 'attachment_name',
        ]),
    ], 'Edit task');
}
```

The response is the same JSON payload as a normal SPA visit. `kreft.modal` takes `page.src` and `page.props`, mounts the component in an overlay and returns `{ ok, page, close }`.

### Close it

```js
kreft.closeModal()
```

The overlay closes when:

- you call `kreft.closeModal()`;
- the user presses Escape;
- the user clicks the backdrop.

Clicking inside the card does not close it. There is no focus trap in this version; for a critical dialog, test keyboard navigation and consider a native `<dialog>` or a dedicated accessible component.

### The form knows where it is

The same `Tasks/Form.kreft` works as a modal and as a direct page:

```js
const wasModal = !!document.getElementById('kreft-modal-backdrop')
if (wasModal) kreft.closeModal()
kreft.visit('/tasks', { only: ['tasks', 'stats'] })
```

If the user opened `/tasks/create` directly, there is no backdrop; `kreft.visit` replaces the form page with the index. If the form was opened from the index, the index is still behind the overlay; the visit refreshes it.

### Modal or page?

| Use a modal | Use a page |
|---|---|
| A short create/edit form | A long form with many sections |
| The user should keep the list context | The form is a destination that should be bookmarked |
| A quick confirmation or a small detail | A page that needs its own title and history entry |
| On a phone, a bottom sheet or full-screen sheet | A multi-step wizard |

The modal does not push a history entry. Refreshing the browser closes it and returns to the underlying page. That is usually fine for a create/edit dialog; if the form must survive a refresh, make it a page.

### The route still needs authorization

`kreft.modal` is only a fetch. The `edit` route must call `authorize`, and the `update` route must validate and authorize again. A user who guesses `/tasks/7/edit` gets the same `403` as a user who calls the API directly.

> **In the Task Board.** Create and edit both open `Tasks/Form` in a modal from the index. The form saves, closes the modal and asks for a partial reload of the list and the stats.

> **Watch out.** A modal route must return `Kreft::render`. If it returns `view('tasks.form')`, the response is HTML, `kreft.modal` tries to parse it as JSON and the overlay never opens.

> **Watch out.** Do not open a modal for a destructive action and assume the dialog is the authorization. The delete endpoint still needs a policy check and a CSRF-protected request.

# N — Notifications: Toasts, Confirms, Prompts, and Flash

## What it is

The bridge has three small dialogs and one toast system. They are deliberately plain: no dependency, no CSS framework requirement, and they clean themselves up.

## How it works here

### Flash messages from Laravel

This is the most important path, because it survives a redirect:

```php
return redirect()
    ->route('tasks.index')
    ->with('success', 'Task created.');
```

`Kreft::render` adds a `flash` prop when the session contains `success`, `error` or `status`:

```json
{
  "flash": {
    "success": "Task created."
  }
}
```

The bridge shows it as a toast after the page payload is applied:

- `success` → green success toast;
- `error` → red error toast;
- `status` → dark info toast.

You do not need to call `kreft.toast` in the page for a redirect flow that is handled by `kreft.call` or `kreft.visit`. A `kreft.form` post uses a plain JSON request, so its redirect is followed as HTML; pass the `toast` option to the form send when you want a message there.

### Toasts from JavaScript

```js
kreft.toast('Saved.', 'success')
kreft.toast('Could not save.', 'error')
kreft.toast('Heads up.', { type: 'warning', position: 'top-center', duration: 5000 })
```

Positions: `top-left`, `top-center`, `top-right`, `bottom-left`, `bottom-center`, `bottom-right`. Types: `success`, `error`, `warning`, `info`.

`kreft.toast` returns a function that dismisses the toast early:

```js
const dismiss = kreft.toast('Uploading…', { type: 'info', duration: 10000 })
// later
dismiss()
```

### Confirm

```js
const ok = await kreft.confirm('Delete “Write the book”?', null, {
  danger: true,
  confirmText: 'Delete',
  cancelText: 'Keep',
})

if (!ok) return
```

`kreft.confirm` resolves to `true` or `false`. The second argument is an optional callback; if you pass one, it runs only when the user confirms:

```js
await kreft.confirm('Archive this task?', async () => {
  await kreft.patch('/tasks/7/archive')
})
```

For a delete that needs a request, the simpler form is:

```js
const result = await kreft.delete('/tasks/7', {
  confirm: 'Delete this task?',
  toast: 'Task deleted.',
})
```

`kreft.delete` (and `call`, `put`, `patch`) accept a `confirm` option and a `toast` option. Use those when the request is the only thing that happens.

### Prompt

```js
const title = await kreft.prompt('Rename task', 'Old title')
if (title === null) return
// title is a trimmed string

const values = await kreft.prompt('Edit task', { title: 'Old', notes: '…' })
if (values === null) return
// values is { title: '…', notes: '…' }

const pair = await kreft.prompt('Edit user', ['Ada', 'ada@example.com'], {
  labels: ['Name', 'Email'],
})
// pair is ['Ada', 'ada@example.com']
```

The return shape follows the default value:

| Default | Result |
|---|---|
| A string or number | A trimmed string, or `null` |
| An array of strings | An array of trimmed strings, or `null` |
| An object | An object of trimmed strings, or `null` |

### Styling

```js
kreft.config({
  toast: {
    position: 'bottom-right',
    duration: 3500,
    className: 'my-toast',
    types: {
      success: { className: 'my-toast-success' },
      error: { className: 'my-toast-error' },
    },
  },
  dialog: {
    cardClass: 'my-dialog',
    confirmClass: 'my-confirm',
    dangerClass: 'my-danger',
  },
  pagination: {
    btnClass: 'my-page-button',
    activeClass: 'my-page-button-active',
  },
})
```

If you provide a class, the bridge uses your class and does not apply the default inline style for that part. This is intentional: it lets Tailwind or a design system take over.

### `Kreft::location` for a full navigation

```php
return Kreft::location(route('tasks.index'));
```

For a normal request this is a redirect. For a bridge request it returns `409` and the bridge performs a hard navigation. Use it when a toast is not enough and the browser must leave the current document, such as logout.

> **In the Task Board.** Create, update and delete use flash messages from the controller. Delete also uses a confirmation dialog. The form shows field errors inline, not as a toast, because a toast disappears before the user can fix the field.

> **Watch out.** `kreft.confirm(message, { danger: true })` is a common mistake: the options object is treated as the callback. Use `kreft.confirm(message, null, { danger: true })`.

> **Watch out.** A toast is not a validation summary. If a form fails, keep the errors next to the fields and keep the dialog open.
