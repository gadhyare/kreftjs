## About this book

KreftJS is a small reactive framework with its own component language. Laravel is the PHP framework that already knows how to talk to a database, send mail, run queues, guard routes and test an application.

This book is about the seam between them. It shows how to put inside an ordinary Laravel application:

- full pages written as `.kreft` files, returned from Laravel controllers in the same spirit as Inertia, but without Inertia and without a JavaScript build step for each page;
- small reactive islands inside existing Blade or Livewire views;
- and, when it makes more sense, a separate Kreft app that talks to a Laravel API over Sanctum.

The first way is the main road. The other two are covered too, because real projects rarely change all at once.

> **The idea in one sentence.** Laravel keeps the server: routes, middleware, policies, Eloquent, validation, sessions, queues, mail and tests. KreftJS takes over the browser page: state, events, forms, lists, dialogs and navigation. The meeting point is a JSON payload and a `.kreft` file.

![Kreft for Laravel: your .kreft pages, rendered by Laravel](../../docs/images/kreft-laravel.png)

![Laravel keeps the server; Kreft takes the browser page with a .kreft file](../../docs/images/diagrams/laravel-flow.png)

### Table of Contents

- [Part I — Foundations (A–G)](01-foundations.md): Architecture · Bootstrap · Controllers · Database · Endpoints · Forms · Gates
- [Part II — Interaction (H–N)](02-interaction.md): Helpers · Islands · JSON Props · Keeping State · Lists · Modals · Notifications
- [Part III — Depth (O–V)](03-depth.md): Optimistic UI · Pagination · Queues · Requests · Security · Testing · Uploads · Vite
- [Part IV — Ship & Part V — Reference (W–Z, Commands and Pages)](04-ship.md): Wiring · eXports · Yielding · Zero-Build · Commands & Pages Reference (PHP, Rust, Go)
- [Appendices I–V](05-appendix.md): Complete Task Board · A–Z Quick Reference · Troubleshooting · Production Checklist · Laravel for Rust and Laravel for Go

### The example you will build

Every chapter adds one piece to the same application: **Task Board**, a small but complete task manager.

It has:

| Feature | What it demonstrates |
|---|---|
| Sign-in-only dashboard | Laravel middleware and shared page props |
| Task list with search, status, priority and sorting | URL state, partial reloads, Livewire-style pagination |
| Create and edit in a modal | `kreft.modal`, `kreft.form`, validation errors |
| Complete, reopen and delete | optimistic UI, confirmation dialogs, flash messages |
| Owner-only access | policies, `Kreft::can`, server-side authorization |
| Attachment upload and download | file inputs, `FormData`, private storage |
| Deferred statistics | `Kreft::defer`, skeletons, background reloads |
| CSV export | server-side streaming and safe CSV cells |
| Feature tests | normal page responses, JSON partial responses, 403 and 422 |

You do not need to read the whole book to use it. Each letter stands on its own. But the letters are arranged as a route: A builds the mental model, B to G build the backend and the first page, H to N add interaction, O to V add depth, and W to Z assemble, export and ship.

### What you need

- PHP 8.2 or newer.
- Laravel 11 or 12. The examples use conventions common to both; Laravel 12 is assumed when a file path differs.
- Node.js 22.5 or newer, only to run the `kreft` command. Production does not need Node.js.
- A Laravel application with a `users` table and a way to sign in. The examples assume the `auth` middleware works. Laravel Breeze, Jetstream or your own login all work. In Laravel for Rust or Go, `kreft init laravel --auth` writes the sign-in, register, password reset, email verification, dashboard, profile and admin pages as `.kreft` pages (Appendix V).
- Tailwind CSS is used in the examples for styling. If your application does not use Tailwind, the classes can be replaced with your own CSS; none of the behaviour depends on them.

Install the command once:

```bash
npm install -g kreftjs@latest
```

Then, inside the Laravel project:

```bash
kreft init
```

That is the short version. Chapter B explains every file it writes.

### How to read a letter

Each chapter has the same shape:

1. **What it is** — the idea in plain words.
2. **How it works here** — the Laravel-specific detail.
3. **The code** — complete snippets, not fragments with the important line missing.
4. **In the Task Board** — where this piece lives in the example.
5. **Watch out** — the mistakes that cost the most time.

At the end, **Part V** is the command and page reference for PHP, Laravel for Rust and Laravel for Go; **Appendix I** prints the whole application file by file, **Appendix II** is a quick reference for every letter, **Appendix III** lists the errors you are most likely to see, **Appendix IV** is the production checklist, and **Appendix V** shows the same pages served by Laravel for Rust and Laravel for Go.

### Conventions

- Paths are relative to the Laravel project root unless stated otherwise.
- `Kreft` in PHP means `App\Support\Kreft`, the helper installed by `kreft init`.
- `kreft` in JavaScript means `window.kreft`, the browser bridge.
- A `.kreft` page lives in `public/kreft/` and is requested by the browser. It is public code.
- Code blocks marked `php`, `blade`, `html` or `js` are exactly the language of the file named above them.
- The examples use `$request->user()` and the default `User` model. If your application calls it something else, adjust the type hints and relationships.

### A note on versions and truth

This book is written against **KreftJS 0.1.14** and current Laravel conventions. The integration is intentionally small, so the generated files are the best documentation:

- `app/Support/Kreft.php` — what `Kreft::render`, `defer`, `lazy`, `merge`, `can`, `routes` and `location` really do.
- `public/js/kreft-bridge.js` — what `kreft.form`, `kreft.filters`, `kreft.paginate` and the rest really return.
- `public/kreft/AGENTS.md` — the short guide written for AI agents working in your project.

If a future version changes a signature, run `kreft laravel:help` and read those three files. They are the source of truth; this book explains how to use them together.

### A note on security

A `.kreft` file is downloaded by the browser. It can contain layout, text and logic, but it must never contain a secret, a private API key, a database password or data the current user is not allowed to see.

Everything that matters is enforced on the Laravel side: middleware, policies, form requests and validation. The browser can hide a button; only the server can deny an action.

Keep that sentence in mind and the rest of the book is safe to follow.
