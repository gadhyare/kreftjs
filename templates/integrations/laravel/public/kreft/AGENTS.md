# KreftJS in Laravel — Developer & AI Agent Guide

## Setup & Scaffolding
- Attach / update KreftJS in this Laravel project: `kreft init` (or `kreft init laravel --force`)
- Put runtime files (`kreftjs.js`, `kreft-bridge.js`) in `public/vendor/kreft/`: `kreft init laravel --vendor` (`--js` moves them back to `public/js/`)
- `kreft init laravel --auth` in PHP points to Laravel's starter kits (Breeze / Jetstream); `kreft add laravel` accepts `--vendor` and `--js`
- Scaffold a new `.kreft` page with filters & pagination: `kreft laravel:page Users`
- Quick CLI reference: `kreft laravel:help`

## 1. Pure `.kreft` SPA Mode (Inertia-style, zero per-page Blade views, zero build step)
Put pages in `public/kreft/<Name>.kreft` and return them from any Laravel Controller:
```php
use App\Support\Kreft;

return Kreft::render('Users', [
    'users' => User::select('id', 'name', 'email', 'created_at')->latest()->paginate(10)->withQueryString(),
    'stats' => Kreft::defer(fn () => Analytics::summary()),        // loaded automatically in background
    'logs'  => Kreft::lazy(fn () => AuditLog::latest()->get()),    // loaded only on kreft.reload({ only: ['logs'] })
    'feed'  => Kreft::merge(fn () => Post::paginate(10)->items()), // appends on pagination / infinite scroll
    'can'   => Kreft::can(['create' => User::class]),              // Laravel Gates & Policies
], 'Users');
```
- Share global props in `AppServiceProvider::boot()` or middleware: `Kreft::share('auth', fn () => ['user' => auth()->user()]);`
- Native `return redirect()->route('users.index')->with('success', 'Saved!');` automatically updates page props AND displays a toast.
- Layout root shell is `resources/views/kreft.blade.php` (auto-wraps `<x-layouts.app>` or `<x-app-layout>`, or includes `@vite(['resources/css/app.css'])`). For Tailwind v4, add `@source "../../public/kreft";` in `resources/css/app.css`.

## 2. Blade / Livewire Islands Mode
Embed any `.kreft` file or inline Kreft component inside an existing Blade/Livewire view:
```blade
<x-kreft is="Counter" :start="5" />
```

## 3. Built-in `kreft` Helpers (zero boilerplate, auto CSRF & 422 errors)
- **Named Controller Routes** (like Ziggy, Controller routes only): `kreft.route('users.update', id)` · `kreft.call('users.update', id, data)`
- **SPA Navigation & Prefetch**: `<a href="/posts" kreft-link kreft-prefetch>` · `kreft.visit(url, { only })` · `kreft.reload({ only })` · `kreft.modal('/users/create')`
- **Filters & Livewire-style Pagination**:
  - `state f = kreft.filters({ search: '', sort: '' }, { only: ['users'], debounce: 150 })`
  - `derive pg = kreft.paginate(users, { only: ['users'] })` → place `<div k-html="pg.render()"></div>` anywhere on the page
  - `kreft.url(...)` · `kreft.query('search')` · `kreft.params('/users/:id')` · `kreft.setQuery({ sort: 'name' })`
- **Forms, CRUD & Optimistic UI**: `kreft.form(data)` (auto `FormData` + `_method` spoofing for file uploads) · `kreft.crud('/users', users, { form })` · `kreft.optimistic(apply, req, rollback)`
- **Modern Dialogs & Styling**: `await kreft.prompt('Edit', { name, email })` · `await kreft.confirm('Delete?', null, { danger: true })` · `kreft.toast('Saved!', { type: 'success', position: 'bottom-right' })` · `kreft.config({ toast, dialog, pagination, progress })`
- **Lists, Exports & Utilities**: `{for u of list | search:q | sortBy:'name.asc'}` · `kreft.shuffle(list)` · `kreft.dnd(...)` · `kreft.exportCsv/exportExcel/exportJson/exportPdf` · `kreft.download(url, params)` · `kreft.time(date)` · `kreft.pull(url, ms, fn)` · `kreft.shortcut('mod+k', fn)`

## Security Rules
- `public/kreft/*.kreft` is public browser code: always protect Laravel routes with `middleware(['auth'])`, Policies/Gates, and `$request->validate(...)`.
- Select only safe columns (`User::select('id', 'name', 'email', 'created_at')`) when passing models to `Kreft::render()`.
