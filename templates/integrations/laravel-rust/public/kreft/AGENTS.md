# Kreft pages in Laravel for Rust: guide for developers and AI agents

## Setup

- Add or refresh Kreft in this app: `kreft init laravel` (`--force` overwrites the Kreft files).
- Put `kreftjs.js` and `kreft-bridge.js` in `public/vendor/kreft/`: `kreft init laravel --vendor` (`--js` moves them back to `public/js/`).
- Flags can be combined, e.g. `kreft init laravel --auth --admin --vendor`; `kreft add laravel` accepts `--vendor`, `--js`, `--auth`, `--admin` and `--no-admin`.
- Make a page with search and pagination: `kreft laravel:page Users`.
- Quick reference: `kreft laravel:help`.

`kreft init laravel` put these files in the app:

| File                            | What it is                                                             |
| ------------------------------- | ---------------------------------------------------------------------- |
| `src/kreft.rs`                  | the server helper (`kreft::page`, `kreft::location`); yours to change |
| `resources/views/kreft.html`    | the HTML page a first visit gets                                       |
| `public/js/kreftjs.js`          | the Kreft runtime                                                      |
| `public/js/kreft-bridge.js`     | swaps pages without a reload, sends CSRF, shows flash toasts           |
| `public/kreft/*.kreft`          | your pages                                                             |

## Accounts and admin

`kreft init laravel --auth` adds log in, register, password reset, email verification, `/dashboard` and `/profile`:
the server code is `src/kreft_accounts.rs` and the pages are in `public/kreft/auth/`. Add `--admin` to include the admin area without asking (`--no-admin` skips it):
`src/kreft_admin.rs`, with its pages in `public/kreft/admin/`. Afterwards run `laravel migrate` and `laravel queue:work`, then make the first administrator: set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env` and run `laravel db:seed kreft_admin` (the seeder is `database/seeders/kreft_admin.rs`; it runs only when named and stops with an error without the keys; the email is saved in lowercase, the password must pass the register page's rules, and an account that exists keeps its name and password), or let a registered user in with `laravel kreft:admin you@example.com` (`--remove` revokes admin access).
Every one of these files is yours to change. A signed-in page of your own goes inside
`<app-shell user={user} here="reports" title="Reports">` (import AppShell from `./auth/AppShell.kreft`), and its link
goes in the sidebar in `public/kreft/auth/AppShell.kreft`. Colors for light and dark mode are at the top of
`public/kreft/auth/kreft-auth.css`.

## Returning a page from a handler

```rust
use laravel::http::Response;
use laravel::prelude::*;

use crate::kreft;

pub async fn index(request: Request) -> laravel::Result<Response> {
    kreft::page("Users")                                   // public/kreft/Users.kreft
        .title("Users")
        .prop("users", User::query().get().await?)
        .defer("stats", async || Ok(stats::summary().await?)) // loaded right after the page shows
        .lazy("logs", async || Ok(logs::recent().await?))     // loaded only on kreft.reload({ only: ['logs'] })
        .merge("feed", posts)                                 // appended to the list the page has
        .render(&request)
        .await
}
```

- Props for every page (the signed-in user, the app name) go in `shared()` at the top of `src/kreft.rs`.
- After a form, return `Redirect::back().with("success", "Saved.")`: the page updates and shows a toast
  (`success`, `error` and `status` are read).
- To leave the single-page app (another site, a download): `kreft::location(&request, "/export.csv")`.
- Validation works as usual: a failed `Valid<T>` answers `422` with `errors`, which `kreft.form()` shows per field.
- `PUT`, `PATCH` and `DELETE` from a page reach your `route.put(…)` / `route.patch(…)` / `route.delete(…)` routes.

## Calling routes by name

Laravel for Rust cannot list its routes from code. Write the ones your pages call in `ROUTES` in `src/kreft.rs`:

```rust
const ROUTES: &[KreftRoute] = &[
    KreftRoute {
        name: "posts::update",
        uri: "/posts/{post}",
        methods: &["PUT", "PATCH"],
    },
];
```

Then in a page: `kreft.call('posts::update', post.id, { title })` or `kreft.route('posts::update', post.id)`.

## In a `.kreft` page

- Links: `<a href="/posts" kreft-link kreft-prefetch>` · `kreft.visit(url)` · `kreft.reload({ only: ['users'] })`
- Filters and pages: `state f = kreft.filters({ search: '' }, { only: ['users'] })` ·
  `derive pg = kreft.paginate(users, { only: ['users'] })` and `<div k-html="pg.render()"></div>`
- Forms: `kreft.form(data)` · `kreft.crud('/users', users)` · `kreft.toast('Saved')` · `await kreft.confirm('Delete?')`

## Styles

To use Tailwind classes in `.kreft` pages, add `resources/css/app.css` to `input` in `vite.config.ts`, and
`@source "../../public/kreft";` to `resources/css/app.css`. `kreft init laravel` already links the CSS from
`resources/views/kreft.html` when the app has it.

## Security

- Everything in `public/kreft/` and every prop is sent to the browser. Pick the fields you send; never send a whole
  row that holds a password hash or a token.
- Check who may do what on the server (middleware, policies, `#[validate(...)]`), never only in the page.
