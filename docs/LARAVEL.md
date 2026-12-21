# KreftJS for Laravel (PHP, Rust & Go)

> **Version:** `kreftjs 0.1.20` · Complete integration guide for **Laravel (PHP)**, **Laravel for Rust** (`laravel-rust`), and **Laravel for Go** (`go.laravel.com`).

### Table of Contents

1. [Overview: One `.kreft` Page, Three Laravels](#1-overview-one-kreft-page-three-laravels)
2. [Quick Start](#2-quick-start)
3. [Kreft Commands (Run in the Laravel Project Folder)](#3-kreft-commands-run-in-the-laravel-project-folder)
4. [App Command and Existing Laravel Commands After `--auth`](#4-app-command-and-existing-laravel-commands-after---auth)
5. [Pages That `--auth` Adds (Rust and Go)](#5-pages-that---auth-adds-rust-and-go)
6. [Commands That Already Existed (Unchanged)](#6-commands-that-already-existed-unchanged)
7. [Laravel (PHP)](#7-laravel-php)
8. [Laravel for Rust](#8-laravel-for-rust)
9. [Laravel for Go](#9-laravel-for-go)
10. [Side-by-Side Comparison: PHP vs. Rust vs. Go](#10-side-by-side-comparison-php-vs-rust-vs-go)
11. [Browser Bridge (`window.kreft`) and Page Protocol](#11-browser-bridge-windowkreft-and-page-protocol)
12. [Security, Production and Troubleshooting](#12-security-production-and-troubleshooting)

---

## 1. Overview: One `.kreft` Page, Three Laravels

Kreft works with all three Laravels: **PHP Laravel**, **Laravel for Rust** (`laravel-rust`), and **Laravel for Go** (`go.laravel.com`).

You write each page once as a `.kreft` file in `public/kreft/`, and it runs on any of the three without a JavaScript build step or Node.js process in production:

- **Laravel keeps the server:** routes, handlers/controllers, middleware, policies, validation, sessions, migrations, queues, mail, and tests.
- **KreftJS runs the browser page:** reactivity, `.kreft` templates, SPA navigation, forms, 422 validation errors, filters, pagination, dialogs, and flash toasts.
- **The bridge stays identical:** `kreftjs.js` and `kreft-bridge.js` speak the exact same [Kreft Page Protocol](PAGE_PROTOCOL.md) whether the server response comes from PHP, Rust, or Go.

![Kreft for Laravel: your .kreft pages, rendered by Laravel](images/kreft-laravel.png)

![Laravel keeps the server; Kreft takes the browser page with a .kreft file](images/diagrams/laravel-flow.png)

---

## 2. Quick Start

Install the `kreft` CLI globally once (requires Node.js 22.5 or newer during development; production needs no Node.js):

```bash
npm install -g kreftjs@latest
kreft --version     # 0.1.20
```

Inside your Laravel (PHP, Rust, or Go) project folder, run:

```bash
kreft init                  # auto-detects PHP Laravel, Laravel for Rust, or Laravel for Go
kreft init laravel          # explicit Laravel setup (--force overwrites Kreft's files)
```

Detection rules:

- **PHP Laravel:** finds `artisan` (or `composer.json` with `laravel/framework`).
- **Laravel for Rust:** finds `Cargo.toml` depending on `laravel-rust`.
- **Laravel for Go:** finds `go.mod` requiring `go.laravel.com`.

---

## 3. Kreft Commands (Run in the Laravel Project Folder)

| Command | Works in | What it does |
|---|---|---|
| `kreft init laravel --vendor` | PHP, Rust, Go | Puts `kreftjs.js` and `kreft-bridge.js` in `public/vendor/kreft/` instead of `public/js/`. An app that already has them in `public/js/` is moved, and later runs keep the folder. |
| `kreft init laravel --js` | PHP, Rust, Go | Moves those two files back to `public/js/`. |
| `kreft init laravel --auth` | Rust, Go | Adds login, register, logout, forgot and reset password, email verification, a dashboard and a profile page. If the app has no admin area, it asks whether to add one. |
| `kreft init laravel --auth --admin` | Rust, Go | Adds the admin area too, without asking. |
| `kreft init laravel --auth --no-admin` | Rust, Go | Adds only the account pages, without asking. |
| `kreft init laravel --auth` | PHP | Adds nothing, and points to Laravel's starter kits, which already have these pages. |

The flags can be combined, for example `kreft init laravel --auth --admin --vendor`. `kreft add laravel` accepts the same flags: `--vendor`, `--js`, `--auth`, `--admin` and `--no-admin`.

> [!NOTE]
> When `--vendor` is active, Kreft updates the HTML shell (`resources/views/kreft.blade.php` or `resources/views/kreft.html`), the `<x-kreft>` component (PHP), `assetVersion` / `asset_version` (Go / Rust), and `.prettierignore` to point to `public/vendor/kreft/`. An existing `public/js/` folder containing your own scripts is left untouched; only Kreft's two files are moved.

---

## 4. App Command and Existing Laravel Commands After `--auth`

### App commands (added by `--auth` with the admin area, Rust and Go)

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

### Existing Laravel commands to run after `--auth`

These are Laravel's own commands, not new ones. `kreft init laravel --auth` lists them when it finishes:

```bash
laravel migrate
```

```bash
laravel queue:work
```

```bash
laravel db:seed kreft_admin
```

```bash
laravel kreft:admin you@example.com
```

- `laravel migrate` adds the `users.is_admin` column when you added the admin area.
- `laravel queue:work` sends the password reset and verification emails (with `MAIL_MAILER=log`, emails are written to the app log).

---

## 5. Pages That `--auth` Adds (Rust and Go)

| Address | Page |
|---|---|
| `/login`, `/register` | Sign in, create an account |
| `/forgot-password`, `/reset-password/{token}` | Forgot password, choose a new one |
| `/email/verify` | Asks the user to verify their email, and sends a new link |
| `/dashboard`, `/profile` | Dashboard; name, email, password and deleting the account |
| `/admin`, `/admin/users` | Admin overview, and the user list (only with the admin area) |

### Files written by `--auth`

- **Browser pages (`public/kreft/auth/` and `public/kreft/admin/`):**
  - `auth/Login.kreft`, `auth/Register.kreft`, `auth/ForgotPassword.kreft`, `auth/ResetPassword.kreft`, `auth/VerifyEmail.kreft`, `auth/Dashboard.kreft`, `auth/Profile.kreft`
  - `admin/Overview.kreft`, `admin/Users.kreft` (when the admin area is added)
  - Shared shells and styles: `auth/AuthShell.kreft` (split guest layout), `auth/AppShell.kreft` (sidebar + top bar), `auth/AppLogo.kreft` (runtime badge for Go or Rust), and `auth/kreft-auth.css` (automatic light and dark mode via system preference).
- **Server handlers and wiring:**
  - **Go:** `kreft/accounts/accounts.go` and `kreft/admin/admin.go`, routes in `routes/web.go`, `User` fields/methods, and a migration, the `kreft_admin` seeder (`database/seeders/kreft_admin.go`) and the `kreft:admin` command when the admin area is added.
  - **Rust:** `src/kreft_accounts.rs` and `src/kreft_admin.rs`, routes in `src/routes/web.rs`, `User` fields/methods, and a migration, the `kreft_admin` seeder (`database/seeders/kreft_admin.rs`) and the `kreft:admin` command when the admin area is added.
- **Markers that Laravel relies on:**
  - **Go:** route names `login`, `dashboard`, `password.reset`, `verification.notice`, and `verification.verify`.
  - **Rust:** `#[laravel::auth::page(...)]` attributes (`login`, `home`, `reset_password`, `verification_notice`, `verify_email`).
  - Keep these markers intact so guests, reset links, and verification emails continue to resolve to the right pages.

After a login, registration, logout, or password reset, the next page performs a full reload so it receives the session's fresh CSRF token. Only users with `is_admin = true` can open `/admin` and `/admin/users`, and an admin cannot remove their own admin flag or delete their own account there.

---

## 6. Commands That Already Existed (Unchanged)

`kreft init laravel`, `kreft laravel:page <Name>` and `kreft laravel:help` work as before. `kreft help` and `kreft laravel:help` now also list `--vendor` and `--auth`.

```bash
kreft laravel:page Users        # scaffolds public/kreft/Users.kreft with search & pagination
kreft laravel:page Posts/Index  # scaffolds public/kreft/Posts/Index.kreft
kreft laravel:help              # prints quick reference for PHP, Rust & Go
```

---

## 7. Laravel (PHP)

`kreft init laravel` installs:

| File | Purpose |
|---|---|
| `app/Support/Kreft.php` | Server helper: `Kreft::render`, `share`, `defer`, `lazy`, `merge`, `can`, `routes`, `location` |
| `resources/views/kreft.blade.php` | Host HTML shell (loads `@vite(['resources/css/app.css'])`, wraps `<x-layouts.app>` / `<x-app-layout>`) |
| `resources/views/components/kreft.blade.php` | `<x-kreft>` Blade/Livewire island component |
| `public/js/kreftjs.js` (or `public/vendor/kreft/kreftjs.js`) | Kreft browser runtime |
| `public/js/kreft-bridge.js` (or `public/vendor/kreft/kreft-bridge.js`) | `window.kreft` SPA bridge |
| `public/kreft/Counter.kreft` & `public/kreft/AGENTS.md` | Starter component and AI agent guide |

### Full-page `.kreft` SPA mode

```php
use App\Models\User;
use App\Support\Kreft;
use Illuminate\Http\Request;

class UserController extends Controller
{
    public function index(Request $request)
    {
        $users = User::select('id', 'name', 'email', 'created_at')
            ->when($request->search, fn ($q, $s) => $q->where('name', 'like', "%{$s}%"))
            ->latest()
            ->paginate(15)
            ->withQueryString();

        return Kreft::render('Users', [
            'users' => $users,
            'stats' => Kreft::defer(fn () => ['total' => User::count()]),
            'logs'  => Kreft::lazy(fn () => AuditLog::latest()->take(20)->get()),
            'can'   => Kreft::can(['create' => User::class]),
        ], 'Users');
    }
}
```

### Blade & Livewire islands (`<x-kreft>`)

A Kreft component inside an existing Blade or Livewire view:

```blade
<x-kreft is="Counter" :start="5" />
<x-kreft is="Posts/Index" :posts="$posts" class="mt-6" />
```

`is` names the file in `public/kreft/`: `is="Counter"` loads `public/kreft/Counter.kreft`, and `is="Posts/Index"` loads
`public/kreft/Posts/Index.kreft`. Every other attribute is a prop of the component (declare it with `prop start = 0`);
put `:` before it to pass a PHP value. `class`, `id` and `style` go on the island's wrapper instead.

Leave `is` out to write the component inside the tag:

```blade
<x-kreft :start="5">
  prop start = 0
  state count = Number(start) || 0

  <view>
    <button type="button" @click="count++">Count: {count}</button>
  </view>
</x-kreft>
```

Blade runs first, on the server: its `{{ }}` and `@if` are filled in before the page is sent. Kreft's single `{ }`,
`{if}` and `k-if` are left for the browser. The island carries `wire:ignore`, so Livewire leaves it alone when it updates
the view around it.

### Tailwind CSS v4 scanning

In `resources/css/app.css`, add `@source "../../public/kreft";` so Tailwind compiles utility classes used inside `.kreft` pages.

---

## 8. Laravel for Rust

`kreft init` (or `kreft init laravel`) detects `laravel-rust` in `Cargo.toml` and installs:

- `src/kreft.rs` (the Rust side of the page protocol) and adds `pub mod kreft;` to `src/lib.rs` in the alphabetical spot `cargo fmt --check` expects.
- `resources/views/kreft.html`, `public/kreft/Counter.kreft`, `public/kreft/AGENTS.md`, and the runtime files (`public/js/` or `public/vendor/kreft/` with `--vendor`), adding them to `.prettierignore` so `npm run check` leaves them untouched.

```rust
use laravel::http::Response;
use laravel::prelude::*;

use crate::kreft;

pub async fn index(request: Request) -> laravel::Result<Response> {
    kreft::page("Users")
        .title("Users")
        .prop("users", User::query().get().await?)
        .defer("stats", async || Ok(stats::summary().await?))
        .lazy("logs", async || Ok(logs::recent().await?))
        .render(&request)
        .await
}
```

### Named routes (`ROUTES` in `src/kreft.rs`)

Because Laravel for Rust cannot list its routes dynamically at runtime, list the named routes your `.kreft` pages call in `ROUTES` inside `src/kreft.rs`:

```rust
const ROUTES: &[KreftRoute] = &[
    KreftRoute {
        name: "posts::update",
        uri: "/posts/{post}",
        methods: &["PUT", "PATCH"],
    },
];
```

- Shared props live in `shared()` at the top of `src/kreft.rs`.
- `Redirect::back().with("success", "Saved.")` updates page props and displays a flash toast.
- `kreft::location(&request, url)` triggers a full browser navigation (downloads or external URLs).
- `cargo fmt --check`, `cargo clippy -- -D warnings`, `cargo test`, and `npm run check` continue to pass.

---

## 9. Laravel for Go

`kreft init` (or `kreft init laravel`) detects `go.laravel.com` in `go.mod` and installs:

- `kreft/kreft.go` and `kreft/kreft_test.go`, and registers `kreft.Register(app)` in `services.New` (with its import formatted for `gofmt`).
- `resources/views/kreft.html`, `public/kreft/Counter.kreft`, `public/kreft/AGENTS.md`, and the runtime files (`public/js/` or `public/vendor/kreft/` with `--vendor`), adding them to `.prettierignore`.

```go
package handlers

import (
	"app/kreft"
	"go.laravel.com/web"
)

func Index(r *web.Request) *web.Response {
	return kreft.Page("Users").
		Title("Users").
		Prop("users", users).
		Defer("stats", func() (any, error) { return stats.Summary(r) }).
		Lazy("logs", func() (any, error) { return logs.Recent(r) }).
		Render(r)
}
```

- Shared props live in `shared` at the top of `kreft/kreft.go`.
- Every route with `.Name("posts.update")` is exported automatically via `kreft.Register(app)` for `kreft.call('posts.update', ...)`.
- `web.Back().With("success", "Saved.")` updates the page and shows a toast.
- `kreft.Location(r, url)` performs a full navigation.
- `gofmt`, `go vet`, `go test ./...`, and `npm run check` continue to pass.

---

## 10. Side-by-Side Comparison: PHP vs. Rust vs. Go

| Capability | PHP Laravel | Laravel for Rust | Laravel for Go |
|---|---|---|---|
| **Server helper** | `app/Support/Kreft.php` | `src/kreft.rs` | `kreft/kreft.go` |
| **Render a page** | `Kreft::render('Users', $props)` | `kreft::page("Users").prop(...).render(&request).await` | `kreft.Page("Users").Prop(...).Render(r)` |
| **Shared props** | `Kreft::share(...)` | `shared()` in `src/kreft.rs` | `shared` in `kreft/kreft.go` |
| **Deferred / Lazy / Merge** | `Kreft::defer` / `lazy` / `merge` | `.defer(...)` / `.lazy(...)` / `.merge(...)` | `.Defer(...)` / `.Lazy(...)` / `.Merge(...)` |
| **Flash toast** | `back()->with('success', '...')` | `Redirect::back().with("success", "...")` | `web.Back().With("success", "...")` |
| **Full redirect** | `Kreft::location($url)` | `kreft::location(&request, url)` | `kreft.Location(r, url)` |
| **Named routes (`kreft.call`)** | Automatic via `Kreft::routes()` | Listed in `ROUTES` in `src/kreft.rs` | Automatic for `.Name(...)` via `kreft.Register(app)` |
| **Auth pages (`--auth`)** | Uses Laravel starter kits (Breeze / Jetstream) | Installs `.kreft` pages + `src/kreft_accounts.rs` (+ `kreft_admin.rs`) | Installs `.kreft` pages + `kreft/accounts/` (+ `kreft/admin/`) |
| **Inline islands** | `<x-kreft is="..." />` | `<div data-kreft="/kreft/...">` | `<div data-kreft="/kreft/...">` |
| **Runtime folder (`--vendor` / `--js`)** | `public/vendor/kreft/` or `public/js/` | `public/vendor/kreft/` or `public/js/` | `public/vendor/kreft/` or `public/js/` |

---

## 11. Browser Bridge (`window.kreft`) and Page Protocol

Every `.kreft` page in PHP, Rust, and Go uses the same `window.kreft` API from `kreft-bridge.js`:

- **Navigation & reloads:** `<a href="/posts" kreft-link kreft-prefetch>`, `kreft.visit(url, { only })`, `kreft.reload({ only })`, `kreft.modal(url)`.
- **Named routes & actions:** `kreft.route(name, params)` and `kreft.call(name, params, data, opts)`.
- **Forms & CRUD:** `kreft.form(initial)` (auto-maps `422` `errors`, manages `processing`, uses `FormData` for files) and `kreft.crud(baseUrl, items, opts)`.
- **Filters & pagination:** `kreft.filters(initial, { only, debounce })` and `kreft.paginate(paginator, { only })` (`<div k-html="pg.render()"></div>`).
- **Dialogs & toasts:** `kreft.toast(msg, { type, position })`, `await kreft.confirm(msg, opts)`, `await kreft.prompt(title, fields, opts)`, `kreft.config(...)`.
- **Method spoofing & expired sessions:** same-origin `PUT`, `PATCH`, and `DELETE` requests are sent as `POST` with `X-HTTP-Method-Override` so `302` redirects follow cleanly as `GET`; a `401` on a page visit loads the URL in full so the server redirects to `/login` and back after signing in.

For full header and payload details, see [PAGE_PROTOCOL.md](PAGE_PROTOCOL.md).

---

## 12. Security, Production and Troubleshooting

- **Everything in `public/kreft/` and every prop is public:** never put secrets, private tokens, or unredacted user fields (like password hashes) in `.kreft` files or page props. Enforce auth, policies, and validation on the server.
- **Rebuild after `kreft init` (Rust & Go):** Rust compiles `src/kreft.rs` and Go embeds `resources/views/`; restart `npm run dev` or rebuild the binary after installing or updating.
- **Vite CSS entry:** add `resources/css/app.css` to `input` in `vite.config.ts` (and `@source "../../public/kreft";` inside `resources/css/app.css`) so Tailwind classes in `.kreft` pages are included in production builds.
- **`DATABASE_URL` passwords with `#`:** encode `#` as `%23` in `.env` so the remainder of the line is not parsed as a comment.
- **Run `laravel migrate` and `laravel queue:work`:** required after `--auth --admin` so `users.is_admin` exists and password reset / email verification mails are dispatched.
