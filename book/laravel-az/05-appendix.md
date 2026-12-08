# Appendix I — The Complete Task Board, File by File

This appendix is the finished application. Create the files in this order. The code assumes Laravel Breeze for authentication and Tailwind for styling; both are replaceable.

## 1. The migration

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

## 2. The model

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

## 3. The user relation

Add to `app/Models/User.php`:

```php
use Illuminate\Database\Eloquent\Relations\HasMany;

public function tasks(): HasMany
{
    return $this->hasMany(Task::class);
}
```

## 4. The policy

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

## 5. The store request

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

## 6. The update request

`app/Http/Requests/UpdateTaskRequest.php`:

```php
<?php

namespace App\Http\Requests;

use App\Models\Task;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateTaskRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('update', $this->route('task'));
    }

    public function rules(): array
    {
        return [
            'title' => ['required', 'string', 'min:3', 'max:160'],
            'notes' => ['nullable', 'string', 'max:5000'],
            'status' => ['required', Rule::in(['todo', 'doing', 'done'])],
            'priority' => ['required', Rule::in(['low', 'normal', 'high'])],
            'due_at' => ['nullable', 'date'],
            'attachment' => ['nullable', 'file', 'mimes:pdf,png,jpg,jpeg', 'max:5120'],
        ];
    }
}
```

`after_or_equal:today` is deliberately left out of the update rules. An existing task may be overdue; editing its title should not force the user to change the due date.

## 7. The controller

`app/Http/Controllers/TaskController.php`:

```php
<?php

namespace App\Http\Controllers;

use App\Http\Requests\StoreTaskRequest;
use App\Http\Requests\UpdateTaskRequest;
use App\Jobs\SendTaskDigest;
use App\Models\Task;
use App\Support\Kreft;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;

class TaskController extends Controller
{
    public function index(Request $request)
    {
        Gate::authorize('viewAny', Task::class);

        $user = $request->user();
        $search = $this->queryString($request, 'search');
        $status = $this->queryString($request, 'status');
        $priority = $this->queryString($request, 'priority');
        $sort = $this->queryString($request, 'sort', 'due_at');
        $direction = $this->queryString($request, 'dir', 'desc') === 'asc' ? 'asc' : 'desc';

        $allowedSorts = ['due_at', 'title', 'priority', 'created_at'];
        if (! in_array($sort, $allowedSorts, true)) {
            $sort = 'due_at';
        }

        $tasks = Task::query()
            ->visibleTo($user)
            ->when($search !== '', function (Builder $query) use ($search) {
                $query->where(function (Builder $query) use ($search) {
                    $query->where('title', 'like', "%{$search}%")
                        ->orWhere('notes', 'like', "%{$search}%");
                });
            })
            ->when(in_array($status, ['todo', 'doing', 'done'], true), function (Builder $query) use ($status) {
                $query->where('status', $status);
            })
            ->when(in_array($priority, ['low', 'normal', 'high'], true), function (Builder $query) use ($priority) {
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

    public function create()
    {
        Gate::authorize('create', Task::class);

        return Kreft::render('Tasks/Form', ['task' => null], 'New task');
    }

    public function store(StoreTaskRequest $request)
    {
        $data = $request->safe()->except('attachment');
        $data['user_id'] = $request->user()->id;

        if ($data['status'] === 'done') {
            $data['completed_at'] = now();
        }

        if ($request->hasFile('attachment')) {
            $data['attachment_path'] = $request->file('attachment')->store('tasks', 'local');
            $data['attachment_name'] = $request->file('attachment')->getClientOriginalName();
        }

        Task::create($data);

        return redirect()
            ->route('tasks.index')
            ->with('success', 'Task created.');
    }

    public function show(Task $task)
    {
        Gate::authorize('view', $task);

        $task->load('owner:id,name');

        return Kreft::render('Tasks/Show', [
            'task' => array_merge(
                $task->only([
                    'id',
                    'title',
                    'notes',
                    'status',
                    'priority',
                    'due_at',
                    'completed_at',
                    'attachment_name',
                ]),
                ['owner_name' => $task->owner->name]
            ),
        ], $task->title);
    }

    public function edit(Task $task)
    {
        Gate::authorize('update', $task);

        return Kreft::render('Tasks/Form', [
            'task' => $task->only([
                'id',
                'title',
                'notes',
                'status',
                'priority',
                'due_at',
                'attachment_name',
            ]),
        ], 'Edit task');
    }

    public function update(UpdateTaskRequest $request, Task $task)
    {
        $data = $request->safe()->except('attachment');
        $status = $data['status'];

        $data['completed_at'] = $status === 'done'
            ? ($task->completed_at ?? now())
            : null;

        if ($request->hasFile('attachment')) {
            if ($task->attachment_path) {
                Storage::disk('local')->delete($task->attachment_path);
            }

            $data['attachment_path'] = $request->file('attachment')->store('tasks', 'local');
            $data['attachment_name'] = $request->file('attachment')->getClientOriginalName();
        }

        $task->update($data);

        return redirect()
            ->route('tasks.show', $task)
            ->with('success', 'Task updated.');
    }

    public function destroy(Task $task)
    {
        Gate::authorize('delete', $task);

        if ($task->attachment_path) {
            Storage::disk('local')->delete($task->attachment_path);
        }

        $task->delete();

        return redirect()
            ->route('tasks.index')
            ->with('success', 'Task deleted.');
    }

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

    public function attachment(Task $task)
    {
        Gate::authorize('view', $task);

        abort_unless($task->attachment_path, 404);

        return Storage::disk('local')->download(
            $task->attachment_path,
            $task->attachment_name ?: basename($task->attachment_path)
        );
    }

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

    public function export(Request $request)
    {
        Gate::authorize('viewAny', Task::class);

        $search = $this->queryString($request, 'search');
        $status = $this->queryString($request, 'status');

        $tasks = Task::query()
            ->visibleTo($request->user())
            ->when($search !== '', function (Builder $query) use ($search) {
                $query->where('title', 'like', "%{$search}%");
            })
            ->when(in_array($status, ['todo', 'doing', 'done'], true), function (Builder $query) use ($status) {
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

    private function queryString(Request $request, string $key, string $default = ''): string
    {
        $value = $request->query($key, $default);

        return is_string($value) ? $value : $default;
    }

    private function safeCsv(?string $value): string
    {
        $value = (string) $value;

        return preg_match('/^[=+\-@]/', $value) ? "'" . $value : $value;
    }
}
```

## 8. The dashboard controller

`app/Http/Controllers/DashboardController.php`:

```php
<?php

namespace App\Http\Controllers;

use App\Support\Kreft;
use Illuminate\Http\Request;

class DashboardController extends Controller
{
    public function __invoke(Request $request)
    {
        $user = $request->user();

        return Kreft::render('Dashboard', [
            'tasks' => $user->tasks()
                ->latest()
                ->limit(5)
                ->get(['id', 'title', 'status', 'due_at']),
            'stats' => Kreft::defer(fn () => [
                'total' => $user->tasks()->count(),
                'done' => $user->tasks()->where('status', 'done')->count(),
                'overdue' => $user->tasks()
                    ->whereNotNull('due_at')
                    ->whereDate('due_at', '<', today())
                    ->where('status', '!=', 'done')
                    ->count(),
            ]),
        ], 'Dashboard');
    }
}
```

## 9. The routes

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
    Route::post('/tasks/{task}/digest', [TaskController::class, 'digest'])->name('tasks.digest');
    Route::get('/tasks/{task}/digest/status', [TaskController::class, 'digestStatus'])->name('tasks.digest.status');

    Route::resource('tasks', TaskController::class);
});
```

## 10. Shared auth prop

`app/Providers/AppServiceProvider.php`:

```php
<?php

namespace App\Providers;

use App\Support\Kreft;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        //
    }

    public function boot(): void
    {
        Kreft::share('auth', fn () => [
            'user' => auth()->user()?->only(['id', 'name', 'email']),
        ]);
    }
}
```

## 11. The host view

`resources/views/kreft.blade.php`:

```blade
<!doctype html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="csrf-token" content="{{ csrf_token() }}">
  <title>{{ $title ?? config('app.name', 'Laravel') }}</title>

  <script>
    window.__KREFT_ROUTES__ = {!! json_encode(\App\Support\Kreft::routes(), JSON_HEX_TAG | JSON_UNESCAPED_UNICODE) !!};
  </script>

  @vite(['resources/css/app.css'])

  <script src="{{ asset('js/kreftjs.js') }}?v={{ filemtime(public_path('js/kreftjs.js')) ?: 1 }}"></script>
  <script src="{{ asset('js/kreft-bridge.js') }}?v={{ filemtime(public_path('js/kreft-bridge.js')) ?: 1 }}" defer></script>
</head>
<body class="min-h-screen bg-slate-50 text-slate-900">
  <header class="border-b border-slate-200 bg-white">
    <nav class="mx-auto flex max-w-6xl items-center gap-4 p-4">
      <a href="/dashboard" class="font-semibold" kreft-link kreft-prefetch>Task Board</a>
      <a href="/tasks" class="text-slate-600" kreft-link kreft-prefetch>Tasks</a>

      <span class="ml-auto text-sm text-slate-500">{{ auth()->user()?->name }}</span>

      @if (Route::has('logout'))
        <form method="POST" action="{{ route('logout') }}">
          @csrf
          <button type="submit" class="text-sm text-slate-600">Log out</button>
        </form>
      @endif
    </nav>
  </header>

  <main class="mx-auto max-w-6xl p-4 sm:p-6">
    <div wire:ignore data-kreft-page="1" data-kreft="{{ $src }}">
      <script type="application/json" data-kreft-props>{!! json_encode($props, JSON_HEX_TAG | JSON_UNESCAPED_UNICODE) !!}</script>
    </div>
  </main>

  <script>
    document.addEventListener('DOMContentLoaded', function () {
      if (!window.kreft) return

      kreft.config({
        toast: { position: 'bottom-right', duration: 3500 },
        pagination: { prevLabel: 'Previous', nextLabel: 'Next' },
        progress: { color: '#0f766e' },
      })
    })
  </script>
</body>
</html>
```

## 12. The index page

`public/kreft/Tasks/Index.kreft`:

```html
prop tasks = {}
prop stats = null
prop can = {}

state f = kreft.filters(
  { search: '', status: '', priority: '', sort: 'due_at', dir: 'desc' },
  { only: ['tasks'], debounce: 250 },
)

derive pg = kreft.paginate(tasks, { only: ['tasks'] })

action openCreate() {
  kreft.modal('/tasks/create', { maxWidth: '680px' })
}

action openEdit(id) {
  kreft.modal('/tasks/' + id + '/edit', { maxWidth: '680px' })
}

action flipDirection() {
  f.values.dir = f.values.dir === 'asc' ? 'desc' : 'asc'
  f.apply()
}

action toggle(task) {
  const before = task.status

  await kreft.optimistic(
    () => { task.status = task.status === 'done' ? 'todo' : 'done' },
    () => kreft.patch('/tasks/' + task.id + '/toggle'),
    () => { task.status = before },
    'Could not update the task.'
  )
}

action remove(task) {
  const result = await kreft.delete('/tasks/' + task.id, {
    confirm: 'Delete "' + task.title + '"?',
    toast: 'Task deleted.',
  })

  if (result.ok) {
    kreft.reload({ only: ['tasks', 'stats'] })
  }
}

action exportCsv() {
  kreft.download('/tasks/export', {
    search: f.values.search,
    status: f.values.status,
    priority: f.values.priority,
  })
}

<view>
  <div class="space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-2xl font-semibold">Tasks</h1>
        <p class="text-sm text-slate-500">Everything you need to do, in one place.</p>
      </div>

      <div class="flex items-center gap-2">
        <button
          type="button"
          @click={exportCsv}
          class="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        >
          Export CSV
        </button>
        <button
          k-if="can.create"
          type="button"
          @click={openCreate}
          class="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white"
        >
          New task
        </button>
      </div>
    </div>

    <div k-if="stats" class="grid gap-3 sm:grid-cols-3">
      <div class="rounded-xl border border-slate-200 bg-white p-4">
        <p class="text-sm text-slate-500">Total</p>
        <p class="text-2xl font-semibold">{stats.total}</p>
      </div>
      <div class="rounded-xl border border-slate-200 bg-white p-4">
        <p class="text-sm text-slate-500">Done</p>
        <p class="text-2xl font-semibold">{stats.done}</p>
      </div>
      <div class="rounded-xl border border-slate-200 bg-white p-4">
        <p class="text-sm text-slate-500">Overdue</p>
        <p class="text-2xl font-semibold">{stats.overdue}</p>
      </div>
    </div>

    <div k-else class="grid gap-3 sm:grid-cols-3">
      <div class="h-24 animate-pulse rounded-xl bg-slate-200"></div>
      <div class="h-24 animate-pulse rounded-xl bg-slate-200"></div>
      <div class="h-24 animate-pulse rounded-xl bg-slate-200"></div>
    </div>

    <div class="flex flex-wrap items-center gap-2">
      <input
        k-model="f.values.search"
        @input="f.applyDebounced()"
        class="min-w-48 flex-1 rounded-lg border border-slate-300 px-3 py-2"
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

      <button type="button" @click={flipDirection} class="rounded-lg border border-slate-300 px-3 py-2 text-sm">
        {f.values.dir === 'asc' ? 'Ascending' : 'Descending'}
      </button>

      <button type="button" @click="f.reset()" class="rounded-lg px-3 py-2 text-sm text-slate-600">
        Reset
      </button>
    </div>

    <div k-if="!pg.items.length" class="rounded-xl border border-dashed border-slate-300 p-8 text-center">
      <p class="font-medium">No tasks match these filters.</p>
      <p class="mt-1 text-sm text-slate-500">Create one, or reset the filters.</p>
    </div>

    <ul k-else class="space-y-2">
      {for task of pg.items key task.id}
        <li class="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3">
          <input
            type="checkbox"
            checked={task.status === 'done'}
            @change={toggle(task)}
            class="h-4 w-4 rounded border-slate-300"
          >

          <a
            href={kreft.route('tasks.show', task.id)}
            kreft-link
            kreft-prefetch
            class="font-medium {task.status === 'done' ? 'text-slate-400 line-through' : ''}"
          >
            {task.title}
          </a>

          <span class="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
            {task.priority}
          </span>

          <span class="text-xs text-slate-500">
            {task.due_at ? kreft.time(task.due_at) : 'No due date'}
          </span>

          <div class="ml-auto flex items-center gap-2">
            <button type="button" @click={openEdit(task.id)} class="text-sm text-slate-600">Edit</button>
            <button type="button" @click={remove(task)} class="text-sm text-red-600">Delete</button>
          </div>
        </li>
      {/for}
    </ul>

    <div k-html="pg.render()"></div>
  </div>
</view>
```

## 13. The form page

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
      <p k-if="form.error('title')" class="mt-1 text-sm text-red-600">{form.error('title')}</p>
    </div>

    <div>
      <label class="mb-1 block text-sm font-medium" for="notes">Notes</label>
      <textarea
        id="notes"
        k-model="form.data.notes"
        rows="4"
        class="w-full rounded-lg border border-slate-300 px-3 py-2"
      ></textarea>
      <p k-if="form.error('notes')" class="mt-1 text-sm text-red-600">{form.error('notes')}</p>
    </div>

    <div class="grid gap-4 sm:grid-cols-2">
      <div>
        <label class="mb-1 block text-sm font-medium" for="status">Status</label>
        <select id="status" k-model="form.data.status" class="w-full rounded-lg border border-slate-300 px-3 py-2">
          <option value="todo">To do</option>
          <option value="doing">Doing</option>
          <option value="done">Done</option>
        </select>
        <p k-if="form.error('status')" class="mt-1 text-sm text-red-600">{form.error('status')}</p>
      </div>

      <div>
        <label class="mb-1 block text-sm font-medium" for="priority">Priority</label>
        <select id="priority" k-model="form.data.priority" class="w-full rounded-lg border border-slate-300 px-3 py-2">
          <option value="low">Low</option>
          <option value="normal">Normal</option>
          <option value="high">High</option>
        </select>
        <p k-if="form.error('priority')" class="mt-1 text-sm text-red-600">{form.error('priority')}</p>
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
      <p k-if="form.error('due_at')" class="mt-1 text-sm text-red-600">{form.error('due_at')}</p>
    </div>

    <div>
      <label class="mb-1 block text-sm font-medium" for="attachment">Attachment</label>
      <input id="attachment" type="file" @change={pickFile} class="block w-full text-sm">
      <p k-if="task && task.attachment_name" class="mt-1 text-sm text-slate-500">
        Current file: {task.attachment_name}. Choose a new file to replace it.
      </p>
      <p k-if="form.error('attachment')" class="mt-1 text-sm text-red-600">{form.error('attachment')}</p>
    </div>

    <div class="flex items-center justify-end gap-2 pt-2">
      <button type="button" @click={cancel} class="rounded-lg px-3 py-2 text-sm text-slate-600">Cancel</button>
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

## 14. The show page

`public/kreft/Tasks/Show.kreft`:

```html
prop task = {}

state status = task.status
state jobStatus = 'idle'
state busy = false

let stopPolling = null

derive done = status === 'done'

action toggle() {
  if (busy) return

  const before = status
  busy = true

  kreft.optimistic(
    () => { status = done ? 'todo' : 'done' },
    () => kreft.patch('/tasks/' + task.id + '/toggle'),
    () => { status = before },
    'Could not update the task.'
  ).finally(() => { busy = false })
}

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

<view>
  <div class="space-y-6">
    <a href={kreft.route('tasks.index')} kreft-link class="text-sm text-slate-600">← All tasks</a>

    <div class="rounded-xl border border-slate-200 bg-white p-6">
      <div class="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p class="text-sm text-slate-500">{task.owner_name}</p>
          <h1 class="text-2xl font-semibold {done ? 'text-slate-400 line-through' : ''}">{task.title}</h1>
        </div>

        <button
          type="button"
          @click={toggle}
          disabled={busy}
          class="rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-50"
        >
          {done ? 'Reopen' : 'Mark done'}
        </button>
      </div>

      <dl class="mt-6 grid gap-4 sm:grid-cols-3">
        <div>
          <dt class="text-xs uppercase tracking-wide text-slate-500">Status</dt>
          <dd class="mt-1 font-medium">{status}</dd>
        </div>
        <div>
          <dt class="text-xs uppercase tracking-wide text-slate-500">Priority</dt>
          <dd class="mt-1 font-medium">{task.priority}</dd>
        </div>
        <div>
          <dt class="text-xs uppercase tracking-wide text-slate-500">Due</dt>
          <dd class="mt-1 font-medium">{task.due_at ? kreft.time(task.due_at) : 'No due date'}</dd>
        </div>
      </dl>

      <div k-if="task.notes" class="mt-6 border-t border-slate-100 pt-4">
        <p class="whitespace-pre-wrap text-sm text-slate-700">{task.notes}</p>
      </div>

      <div k-if="task.attachment_name" class="mt-6 border-t border-slate-100 pt-4">
        <a href={kreft.route('tasks.attachment', task.id)} class="text-sm text-teal-700 underline">
          Download {task.attachment_name}
        </a>
      </div>
    </div>

    <div class="flex flex-wrap items-center gap-3">
      <button
        type="button"
        @click={sendDigest}
        disabled={jobStatus === 'queued' || jobStatus === 'running'}
        class="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
      >
        Email me a digest
      </button>

      <span k-if="jobStatus !== 'idle'" class="text-sm text-slate-500">
        Digest: {jobStatus}
      </span>
    </div>
  </div>
</view>
```

## 15. The dashboard page

`public/kreft/Dashboard.kreft`:

```html
prop tasks = []
prop stats = null
prop auth = {}

<view>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-semibold">Welcome, {auth.user ? auth.user.name : 'there'}</h1>
      <p class="text-sm text-slate-500">A quick look at your board.</p>
    </div>

    <div k-if="stats" class="grid gap-3 sm:grid-cols-3">
      <div class="rounded-xl border border-slate-200 bg-white p-4">
        <p class="text-sm text-slate-500">Total</p>
        <p class="text-2xl font-semibold">{stats.total}</p>
      </div>
      <div class="rounded-xl border border-slate-200 bg-white p-4">
        <p class="text-sm text-slate-500">Done</p>
        <p class="text-2xl font-semibold">{stats.done}</p>
      </div>
      <div class="rounded-xl border border-slate-200 bg-white p-4">
        <p class="text-sm text-slate-500">Overdue</p>
        <p class="text-2xl font-semibold">{stats.overdue}</p>
      </div>
    </div>

    <div class="rounded-xl border border-slate-200 bg-white">
      <div class="flex items-center justify-between border-b border-slate-100 p-4">
        <h2 class="font-medium">Recent tasks</h2>
        <a href="/tasks" kreft-link kreft-prefetch class="text-sm text-teal-700">View all</a>
      </div>

      <ul class="divide-y divide-slate-100">
        {for task of tasks key task.id}
          <li class="flex items-center gap-3 p-4">
            <span class="text-sm {task.status === 'done' ? 'text-slate-400 line-through' : ''}">{task.title}</span>
            <span class="ml-auto text-xs text-slate-500">{task.status}</span>
          </li>
        {empty}
          <li class="p-4 text-sm text-slate-500">No tasks yet.</li>
        {/for}
      </ul>
    </div>
  </div>
</view>
```

## 16. The quick-add island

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

## 17. The Blade view for the island

`resources/views/tasks/quick-add.blade.php`:

```blade
<script>
  window.__KREFT_ROUTES__ = {!! json_encode(\App\Support\Kreft::routes(), JSON_HEX_TAG | JSON_UNESCAPED_UNICODE) !!};
</script>

<div class="mx-auto max-w-xl p-6">
  <h1 class="mb-4 text-xl font-semibold">Quick add</h1>

  <x-kreft is="Tasks/QuickAdd" :user="auth()->user()->only(['id', 'name'])" />
</div>
```

Add a route if you want to open it directly:

```php
Route::get('/quick-add', fn () => view('tasks.quick-add'))
    ->middleware('auth')
    ->name('tasks.quick-add');
```

A closure route is fine here; it is not called through `kreft.route`.

## 18. The factory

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

## 19. The seeder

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

## 20. The feature test

`tests/Feature/TaskBoardTest.php`:

```php
<?php

namespace Tests\Feature;

use App\Models\Task;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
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
}
```

## 21. The CSS entry

`resources/css/app.css`:

```css
@import "tailwindcss";

@source "../../public/kreft";
```

## 22. The job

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

## 23. The final commands

```bash
php artisan migrate:fresh --seed
php artisan queue:work
php artisan serve
```

Sign in as `test@example.com` with `password`. Open `/tasks`. If Tailwind is installed, the page should look like a finished task board.

# Appendix II — A–Z Quick Reference

| Letter | Topic | The one thing to remember |
|---|---|---|
| A | Architecture | Laravel owns the request; KreftJS renders the page. One controller negotiates HTML and JSON. |
| B | Bootstrap | `kreft init laravel` inside Laravel; commit `public/js` and `public/kreft`. |
| C | Controllers | `Kreft::render('Tasks/Index', $props, 'Tasks')`; do not return a Blade view. |
| D | Database | Paginate in Laravel, pass the paginator, select safe columns. |
| E | Endpoints | `kreft.route('tasks.show', id)` and `kreft.call('tasks.store', data)`; closure routes are not exported. |
| F | Forms | `kreft.form(initial)`, bind `form.data`, show `form.error(field)`, send with `form.post/put`. |
| G | Gates | `Kreft::can([...])` hides UI; `Gate::authorize` protects the server. |
| H | Helpers | `window.kreft` is the toolbox; `window.KreftBlade` is an alias. |
| I | Islands | `<x-kreft is="Tasks/QuickAdd" :user="$user" />`; add the route table to custom layouts. |
| J | JSON | `defer` loads after paint, `lazy` loads on request, `merge` appends arrays. |
| K | Keep state | `kreft-link` + `kreft-prefetch` for SPA navigation; `kreft.visit` for code. |
| L | Lists | `kreft.filters(defaults, { only, debounce })`; URL is the source of truth. |
| M | Modals | `kreft.modal(url)` fetches a `Kreft::render` JSON page; close with `kreft.closeModal()`. |
| N | Notifications | Flash from Laravel becomes a toast; `confirm` and `prompt` for dialogs. |
| O | Optimistic UI | Change first, roll back on `ok === false`; do not use it for payments. |
| P | Pagination | `derive pg = kreft.paginate(tasks, { only: ['tasks'] })`; render with `k-html="pg.render()"`. |
| Q | Queues | Dispatch a job after commit; poll a small status endpoint with `kreft.poll`. |
| R | Requests | CSRF + `Accept: application/json` + `X-Kreft`; `422` fills `form.errors`. |
| S | Security | Public `.kreft`, private data; authorize every route and validate every write. |
| T | Testing | Feature tests for HTML, JSON, 403 and 422; browser tests for the client layer. |
| U | Uploads | `File` → `FormData` + `_method`; store on a private disk and download through a policy. |
| V | Vite | Vite for CSS, not for `.kreft`; add `public/kreft` to Tailwind's content. |
| W | Wiring | Build data → policy → controller → routes → pages → tests. |
| X | eXports | Client export = current rows; server export = full filtered set. |
| Y | Yielding | Coexist with Blade/Livewire; Sanctum API mode for a truly separate frontend. |
| Z | Zero-build | No Node in production; cache-bust JS, no-cache `.kreft`, queue worker, HTTPS. |

# Appendix III — Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| Blank page, console `404 /js/kreftjs.js` | Static assets not deployed | Deploy `public/js/kreftjs.js` and `kreft-bridge.js` |
| `404 /kreft/Tasks/Index.kreft` | Wrong component path or missing file | Check `public/kreft/Tasks/Index.kreft`; the name becomes that path |
| `419 Page Expired` | Missing CSRF meta tag or expired session | Add `<meta name="csrf-token">`; refresh after session expiry |
| `Unknown Laravel route` | Route table missing, or route is a closure | Print `Kreft::routes()` in the layout; use a controller route |
| Modal does not open | Modal URL returned HTML, not Kreft JSON | Return `Kreft::render(...)` from the modal route |
| Validation errors do not appear | Controller returns a redirect instead of throwing | Use a FormRequest or `$request->validate()` |
| Styles missing | Tailwind did not scan `public/kreft` | Add `@source` (v4) or a content path (v3); rebuild |
| Page looks stale after deploy | `.kreft` cached by the browser/proxy | Send `Cache-Control: no-cache` for `*.kreft` |
| Flash message does not show | Partial reload omitted `flash` | Include `flash` in `only`, or do a full visit |
| `403` on an action that looks allowed | Policy or FormRequest denies it | Check ownership; test with `Gate::authorize` |
| `CORS` error in API mode | Missing credentials/origin | Set `supports_credentials`, stateful domains and client credentials |
| Login succeeds but `/api/user` is `401` | Cookie not sent or session domain wrong | Check `SESSION_DOMAIN`, `SANCTUM_STATEFUL_DOMAINS`, HTTPS |
| Infinite reload loop | `data-kreft-page` missing, or a deferred prop never resolves | Keep the host `div`; check the deferred endpoint |
| `pg.render()` shows as text | Used `{pg.render()}` | Use `<div k-html="pg.render()"></div>` |
| Modal cannot close | Opened as a full page, not a modal | Check `#kreft-modal-backdrop`; use `kreft.visit` for full pages |
| File upload returns `419` | CSRF token missing | Keep the meta tag; do not disable CSRF |
| `filters` do not update | `only` prop name is wrong | Match `only` to the controller's prop name |
| `Kreft::can` returns `[]` | Gate facade unavailable | Use a full Laravel app; do not call it in a bare unit test |

# Appendix IV — Production Checklist

## Configuration

- [ ] `APP_ENV=production`
- [ ] `APP_DEBUG=false`
- [ ] `APP_URL` uses `https://`
- [ ] `SESSION_SECURE_COOKIE=true`
- [ ] `SESSION_DOMAIN` is correct for subdomains
- [ ] `QUEUE_CONNECTION` is not `sync`
- [ ] `CACHE_STORE` is not `array`
- [ ] Trusted proxies are configured behind a load balancer
- [ ] Database backups run and are tested

## Build and deploy

- [ ] `composer install --no-dev --optimize-autoloader`
- [ ] `npm ci && npm run build`
- [ ] `php artisan migrate --force`
- [ ] `php artisan optimize`
- [ ] `php artisan queue:restart`
- [ ] `public/js/kreftjs.js` is deployed
- [ ] `public/js/kreft-bridge.js` is deployed
- [ ] `public/kreft/**/*.kreft` is deployed
- [ ] `resources/views/kreft.blade.php` is deployed
- [ ] `resources/views/components/kreft.blade.php` is deployed
- [ ] Queue worker is supervised
- [ ] Scheduler cron is installed, if used
- [ ] `storage/` and `bootstrap/cache/` are writable
- [ ] `php artisan storage:link`, if the public disk is used

## Caching

- [ ] JS is versioned with `filemtime`
- [ ] `.kreft` responses send `Cache-Control: no-cache` or a short max-age
- [ ] CDN honours `Vary: X-Kreft`
- [ ] `config:cache`, `route:cache` and `view:cache` succeeded
- [ ] No closure routes break `route:cache`

## Security

- [ ] Every task route is behind `auth`
- [ ] Every model action is authorized
- [ ] Every write is validated
- [ ] Props use `only()` or explicit arrays
- [ ] No secrets in `public/`
- [ ] Uploads are validated and stored privately
- [ ] Rate limiting is on the write routes
- [ ] CSRF is enabled
- [ ] Security headers are set at the web server or in middleware
- [ ] A user cannot read another user's task by changing the URL

## Smoke test

- [ ] `/login` works over HTTPS
- [ ] `/dashboard` renders
- [ ] `/tasks` renders and the console is clean
- [ ] Search, filters and pagination survive a refresh
- [ ] Create, edit and delete work
- [ ] Optimistic toggle rolls back on failure
- [ ] Attachment upload and download work
- [ ] CSV export contains the filtered rows
- [ ] Digest job reaches `sent`
- [ ] Sign-out redirects and protects `/tasks`
- [ ] `php artisan test` passes

## Rollback

- [ ] Previous release is tagged or archived
- [ ] Database backup exists before migrating
- [ ] `php artisan down` / `up` procedure is documented
- [ ] A rollback was tested on staging
- [ ] The queue is restarted after a rollback

# Appendix V — Laravel for Rust and Laravel for Go

## What it is

Laravel now comes in two more languages: **Laravel for Rust** (the `laravel-rust` crate) and **Laravel for Go** (the `go.laravel.com` module). Both keep Laravel's shape: routes, handlers, middleware, sessions, validation, migrations, queues. Both ship with Inertia and React.

KreftJS works with both the same way it works with PHP Laravel. The browser half does not change at all: the same `public/js/kreft-bridge.js` (or `public/vendor/kreft/kreft-bridge.js` with `--vendor`), the same `.kreft` pages in `public/kreft/`, the same `kreft.visit`, `kreft.call`, `kreft.form`, `kreft.filters` and `kreft.paginate`. Only the small server helper changes language. Every page in this book can be served by a Rust or a Go handler without editing the page. The account and dashboard pages are already written: `kreft init laravel --auth` installs them (see [Accounts and the dashboard pages](#accounts-and-the-dashboard-pages) below).

## How it works here

Run the same command inside the project:

```bash
kreft init
```

Kreft looks at the project and installs the helper for its language:

| The project has | Kreft sees | The helper it installs | Registered by |
|---|---|---|---|
| `artisan` and `composer.json` | Laravel (PHP) | `app/Support/Kreft.php` | Composer's autoloader |
| `laravel-rust` in `Cargo.toml` | Laravel for Rust | `src/kreft.rs` | `pub mod kreft;` added to `src/lib.rs` |
| `go.laravel.com` in `go.mod` | Laravel for Go | `kreft/kreft.go` and `kreft/kreft_test.go` | `kreft.Register(app)` added to `services.New` |

All three also install `resources/views/kreft` (Blade, MiniJinja or Go template), `public/js/kreftjs.js`, `public/js/kreft-bridge.js`, `public/kreft/Counter.kreft` and `public/kreft/AGENTS.md`. In Rust and Go, the two runtime files are listed in `.prettierignore` so the app's `npm run check` leaves them as they are, and the module line is placed where `cargo fmt` and `gofmt` expect it, so the app's CI keeps passing.

### The same calls in three languages

| Task Board needs | PHP | Rust | Go |
|---|---|---|---|
| Return a page | `Kreft::render('Tasks/Index', $props, 'Tasks')` | `kreft::page("Tasks/Index").title("Tasks").prop(…).render(&request).await` | `kreft.Page("Tasks/Index").Title("Tasks").Prop(…).Render(r)` |
| Props for every page | `Kreft::share('auth', …)` | `shared()` at the top of `src/kreft.rs` | `shared` at the top of `kreft/kreft.go` |
| Load after paint | `Kreft::defer(fn () => …)` | `.defer("stats", async \|\| Ok(…))` | `.Defer("stats", func() (any, error) { … })` |
| Load on request | `Kreft::lazy(fn () => …)` | `.lazy("logs", async \|\| Ok(…))` | `.Lazy("logs", func() (any, error) { … })` |
| Append a list | `Kreft::merge($items)` | `.merge("feed", items)` | `.Merge("feed", items)` |
| Leave the single-page app | `Kreft::location($url)` | `kreft::location(&request, url)` | `kreft.Location(r, url)` |
| Flash a toast | `back()->with('success', 'Saved.')` | `Redirect::back().with("success", "Saved.")` | `web.Back().With("success", "Saved.")` |
| Validation errors (`422`) | `$request->validate([...])` | `Valid<T>` | `r.Validate[T]()` then `web.Fail(err)` |
| Named routes for `kreft.call` | every named controller route | the `ROUTES` list in `src/kreft.rs` | every route with `.Name("…")` |
| `PUT`, `PATCH`, `DELETE` | `Route::put(…)` | `route.put(…)` | `route.Put(…)` |
| Islands in server views | `<x-kreft is="…" />` | write the `<div data-kreft="…">` by hand | write the `<div data-kreft="…">` by hand |

## The code

The Task Board index from Chapter C, as a Rust handler:

```rust
use laravel::http::Response;
use laravel::prelude::*;

use crate::kreft;

pub async fn index(request: Request) -> laravel::Result<Response> {
    let tasks = Task::query().order_by(Task::created_at.desc()).paginate(10).await?;

    kreft::page("Tasks/Index")
        .title("Tasks")
        .prop("tasks", tasks)
        .defer("stats", async || Ok(task_stats().await?))
        .render(&request)
        .await
}

pub async fn update(Valid(form): Valid<UpdateTask>) -> laravel::Result<Redirect> {
    // save the task with form...
    Ok(Redirect::back().with("success", "Task saved."))
}
```

The same page as a Go handler:

```go
package tasks

import (
	"go.laravel.com/web"

	"app/kreft"
)

func Index(r *web.Request) *web.Response {
	tasks, err := loadTasks(r)
	if err != nil {
		return web.Fail(err)
	}
	return kreft.Page("Tasks/Index").
		Title("Tasks").
		Prop("tasks", tasks).
		Defer("stats", func() (any, error) { return taskStats(r) }).
		Render(r)
}

func Update(r *web.Request) *web.Response {
	form, err := r.Validate[UpdateTask]()
	if err != nil {
		return web.Fail(err)
	}
	// save the task with form...
	_ = form
	return web.Back().With("success", "Task saved.")
}
```

And the routes. In Go, the names are what `kreft.call('tasks.update', id, data)` uses:

```go
route.Get("/tasks", tasks.Index).Name("tasks.index")
route.Put("/tasks/{task}", tasks.Update).Name("tasks.update")
```

In Rust, list the routes your pages call in `src/kreft.rs`, because Laravel for Rust cannot list its routes from code:

```rust
const ROUTES: &[KreftRoute] = &[
    KreftRoute {
        name: "tasks::update",
        uri: "/tasks/{task}",
        methods: &["PUT"],
    },
];
```

## Accounts and the dashboard pages

A new Laravel for Rust or Go app has a `users` table but no sign-in pages; Laravel (PHP) gets them from Breeze,
Jetstream or its own login. `kreft init laravel --auth` writes Laravel's starter-kit pages into the Rust or Go app as
`.kreft` pages, with the server code behind them:

```bash
kreft init laravel --auth
```

Every page below then exists at the URL a Laravel starter kit uses:

| Page | URL | `.kreft` page | What it does |
|---|---|---|---|
| Sign in | `/login` | `auth/Login.kreft` | Email, password and "Remember me". A wrong password comes back as a field error; five wrong passwords a minute are allowed. |
| Register | `/register` | `auth/Register.kreft` | Name, email, password and confirmation. Signs the new user in and emails a verification link. |
| Forgot password | `/forgot-password` | `auth/ForgotPassword.kreft` | Emails a reset link. The answer is the same whether the address has an account. |
| Reset password | `/reset-password/{token}` | `auth/ResetPassword.kreft` | The page the emailed link opens: the email comes from the link, the new password from the form. |
| Verify email | `/email/verify` | `auth/VerifyEmail.kreft` | The notice, "Send a new link" and "Log out"; the link, `/email/verify/{id}/{hash}`, marks the address verified. |
| Dashboard | `/dashboard` | `auth/Dashboard.kreft` | The page after signing in. Striped placeholders mark where your app's content goes. |
| Profile | `/profile` | `auth/Profile.kreft` | Name and email (`PATCH /profile`), password (`PUT /password`), delete the account (`DELETE /profile`). |
| Admin overview | `/admin` | `admin/Overview.kreft` | Users, new this week, not verified and admins, and the newest users. Both load after the page shows. |
| Admin users | `/admin/users` | `admin/Users.kreft` | Every user, 20 a page: search by name or email, make or remove an admin, verify, delete. |

Laravel supplies the server half. Both ports have a session guard, the "remember me" cookie that lasts 400 days,
password reset emails and email verification, with `Authenticate` and `RedirectIfAuthenticated` around your routes.
Their own guides say the pages and forms are the application's: [Laravel for Go](https://laravel.com/go/docs/authentication)
and [Laravel for Rust](https://laravel.com/rust/docs/authentication). `--auth` writes those pages and marks them the
way each port finds them: Go names the routes `login`, `dashboard`, `password.reset`, `verification.notice` and
`verification.verify`; Rust marks the handlers with `#[laravel::auth::page(…)]`, using `login`, `home`,
`reset_password`, `verification_notice` and `verify_email`. Rename or move one and guests, reset links or
verification links stop finding it.

Kreft's code lives in `kreft/accounts/accounts.go` and `kreft/admin/admin.go` in Go, or `src/kreft_accounts.rs` and
`src/kreft_admin.rs` in Rust. The pages are in `public/kreft/auth/` and `public/kreft/admin/`, with one stylesheet,
`kreft-auth.css`. After a login, a registration, a logout or a password reset the next page loads in full, so it
carries the session's new CSRF token.

- **Admin area**: when the app has no admin area, Kreft asks whether to add one (`--admin` or `--no-admin` answer
  ahead; with no terminal the answer is no). Only users whose new `is_admin` column is true get in, and an admin
  cannot remove their own admin rights or delete themself there. `laravel db:seed kreft_admin` makes the first one
  from `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env`; `kreft:admin` makes a user who registered one.
- **The look**: the pages for guests are a split screen, a dark panel with the app's logo and a line about the app
  beside the form (change `pitch` and `line` in `AuthShell.kreft`). The signed-in pages have a sidebar, like Laravel's
  starter kits: `AppShell.kreft` holds the sidebar (Dashboard, Profile, and Admin for admins), the top bar and its
  button that folds the sidebar away (on a phone it opens it). The logo, `AppLogo.kreft`, is the Kreft mark, "Laravel"
  and a Go or Rust tag. Light and dark mode follow the system setting; the colors are at the top of `kreft-auth.css`.
  To add a page of your own, put its content in `<app-shell user={user} here="reports" title="Reports">` and its link
  in `AppShell.kreft`.
- **Your files**: `routes/web.go` (or `src/routes/web.rs`) gets the routes, the `User` model gets what email links need
  (and `is_admin`), and the admin area adds a migration, the `kreft_admin` seeder and the `kreft:admin` command. A
  file that is not in the shape a new app has is left alone, and the line to add is printed. Running it again changes nothing; adding `--admin`
  later adds the admin area to the accounts you have.
- **Laravel (PHP)**: `--auth` points you to the starter kit instead, because its routes and controllers already exist.
  If you want the same account screens in a PHP app, copy `public/kreft/auth/` (with `kreft-auth.css`) and return a
  page from your controller with `Kreft::render('auth/Login', [...])`; pass `user` to the signed-in pages and `token`
  and `email` to the reset page, and the starter kit's routes answer the forms. The admin pages need routes and
  policies of your own in PHP.

Then:

```bash
laravel migrate                     # adds users.is_admin when the admin area is added
laravel queue:work                  # sends the reset and verification emails
laravel db:seed kreft_admin         # the first administrator, from ADMIN_EMAIL and ADMIN_PASSWORD in .env
laravel kreft:admin you@example.com # lets a user who registered open /admin; --remove takes it away
```

`queue:work` sends the reset and verification emails (with `MAIL_MAILER=log` they are written to the log),
`db:seed kreft_admin` creates a verified administrator with the password in `.env` (an account that exists keeps
its name and password), and `kreft:admin` lets a user who registered open `/admin`. The app's own checks (`go vet`, `gofmt`, `cargo fmt --check`,
`cargo clippy -- -D warnings`, the app's tests and `npm run check`) still pass.

## In the Task Board

`public/kreft/Tasks/Index.kreft` and every other page from Appendix I work unchanged. Only three things differ:

1. The route names the pages call. Go keeps the PHP names (`tasks.update`). In Rust, use the names you wrote in `ROUTES`.
2. Ability flags from `Kreft::can` become a plain prop: compute the booleans with the app's policies and pass them, for example `.prop("can", json!({ "create": true }))` in Rust or `Prop("can", map[string]bool{"create": true})` in Go.
3. The quick-add island (Appendix I, section 16) has no `<x-kreft>` component. Write its `<div data-kreft="/kreft/Tasks/QuickAdd.kreft">` into the view by hand, with its props in a `<script type="application/json" data-kreft-props>` inside.

## Watch out

- **Rebuild after `kreft init`.** Rust compiles `src/kreft.rs` into the app, and Go builds `resources/views` into the binary. Restart `npm run dev` (or let it restart) before you open a page.
- **Add the CSS entry for production.** `resources/views/kreft` links `resources/css/app.css` through Vite. Add that file to `input` in `vite.config.ts` before `npm run build`, and add `@source "../../public/kreft";` to it for Tailwind classes in pages.
- **Rust route names are yours.** A route missing from `ROUTES` gives `Unknown Laravel route` in the browser console.
- **Special characters in `DATABASE_URL`.** In `.env`, write a `#` in a password as `%23`. Unencoded, the rest of the line is read as a comment and the app cannot reach the database.
- **`--auth` is for Rust and Go.** In Laravel (PHP) it prints where the starter kit's pages are; the pages in `public/kreft/auth/` belong to the Rust and Go app (this appendix).
- **Keep the page markers.** Laravel finds the login, dashboard, reset and verification pages by the Go route names or the Rust `#[laravel::auth::page(…)]` attributes above. Rename or move one, and guests, reset emails or verification emails point at a 404.
- **Migrate and queue first.** `laravel migrate` adds `users.is_admin` before `/admin` works, and `laravel queue:work` is what sends the reset and verification emails; without it they wait in the queue.
- **The helpers are yours.** `src/kreft.rs` and `kreft/kreft.go` come with their own tests (`cargo test`, `go test ./...`). `kreft init --force` replaces them, so keep your changes to `shared` in mind when you refresh.
