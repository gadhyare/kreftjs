# The Kreft page protocol

This is how a server sends `.kreft` pages to the browser, so they behave like a single-page app (Inertia-style): the
first visit gets HTML, later visits get JSON, and the page is swapped without a full reload.

The browser half is `kreft-bridge.js` and is the same for every server. The server half is small and is written once
per backend. Today there are three, all installed by `kreft init laravel`: the Laravel PHP helper `App\Support\Kreft`,
the Laravel for Rust module `src/kreft.rs` and the Laravel for Go package `kreft`. This document exists so that a
helper for another backend can be written from it and stay compatible.

The source of truth is the code. When this document and the code disagree, the code wins and this document is fixed:

| Half           | File                                                                     |
| -------------- | ------------------------------------------------------------------------ |
| browser        | `templates/integrations/laravel/public/js/kreft-bridge.js`               |
| server (PHP)   | `templates/integrations/laravel/app/Support/Kreft.php`                   |
| HTML shell     | `templates/integrations/laravel/resources/views/kreft.blade.php`         |
| server (Rust)  | `templates/integrations/laravel-rust/src/kreft.rs`                       |
| HTML shell (Rust) | `templates/integrations/laravel-rust/resources/views/kreft.html`      |
| server (Go)    | `templates/integrations/laravel-go/kreft/kreft.go`                       |
| HTML shell (Go) | `templates/integrations/laravel-go/resources/views/kreft.html`          |
| island (Blade) | `templates/integrations/laravel/resources/views/components/kreft.blade.php` |

The words **must**, **should** and **may** mean what they mean in RFC 2119.

## 1. The two kinds of request

Every request for a page is one of two kinds, told apart by one header:

| Request          | How to tell                       | The server answers with           |
| ---------------- | --------------------------------- | --------------------------------- |
| a **first visit** | no `X-Kreft` header               | the HTML shell (section 2)        |
| a **Kreft visit** | `X-Kreft: true`                   | a page object in JSON (section 3) |

The same URL and the same controller serve both. A response that can be either **must** send `Vary: X-Kreft`, so a
cache never gives JSON to a browser that asked for HTML.

## 2. The first visit: the HTML shell

The server renders an ordinary HTML page that contains:

1. In `<head>`:
   - `<meta name="csrf-token" content="TOKEN">`: the bridge sends `TOKEN` back as `X-CSRF-TOKEN` (section 6).
   - `<title>`: the page title.
   - Optionally, `<script>window.__KREFT_ROUTES__ = ROUTES;</script>`: the named-route table (section 7).
   - `<script src="/js/kreftjs.js"></script>` (the Kreft runtime), then
     `<script src="/js/kreft-bridge.js" defer></script>`, or both in `/vendor/kreft/` when the app was set up with
     `kreft init laravel --vendor`. Both are static files; the PHP helper adds
     `?v=<file modification time>` so a new copy is not hidden by the browser cache.
2. In `<body>`, exactly one page element:

   ```html
   <div data-kreft-page="1" data-kreft="/kreft/Users.kreft"><script type="application/json" data-kreft-props>PROPS</script></div>
   ```

   - `data-kreft` is the page's `src` (section 4).
   - `PROPS` is a JSON object: the resolved props (section 5). If some props were deferred, it also holds
     `"__deferred": ["key", …]`, the list of deferred keys (the JSON page object carries the same list as `deferred`).
   - The JSON **must** be safe inside a `<script>` element: escape `<` and `>` as `<` and `>` (PHP's
     `JSON_HEX_TAG`). Without it, a prop holding `</script>` ends the element early and injects HTML.

When the bridge loads, it reads `PROPS`, mounts the `.kreft` file named by `data-kreft` into the element, and, if
`__deferred` is not empty, asks for those props at once (section 5.3).

The PHP helper puts the page element inside the app's own layout when it finds one; a port may do the same. The
`wire:ignore` attribute it adds is for Livewire only.

## 3. The Kreft visit: the page object

### 3.1 What the bridge sends

| Header                   | Value                                 | Sent                                   |
| ------------------------ | ------------------------------------- | -------------------------------------- |
| `X-Kreft`                | `true`                                | always                                 |
| `Accept`                 | `application/json`                    | always                                 |
| `X-Requested-With`       | `XMLHttpRequest`                      | always                                 |
| `X-CSRF-TOKEN`           | the token from the `csrf-token` meta  | on visits and calls; not on prefetch or `kreft.modal()` |
| `X-Kreft-Partial-Data`   | comma-separated prop keys, `a,b`      | only on a partial reload with `only`   |
| `X-Kreft-Partial-Except` | comma-separated prop keys, `c`        | only on a partial reload with `except` |
| `Content-Type`           | `application/json`                    | when the body is JSON                  |
| `X-HTTP-Method-Override` | `PUT`, `PATCH` or `DELETE`            | when that method goes to this site (see below) |

The method is the visit's method (`GET` for links, back/forward, filters and pagination; any method for
`kreft.visit(url, { method, data })` and `kreft.call()`). Cookies are sent (`credentials: 'same-origin'`).

A `PUT`, `PATCH` or `DELETE` to the page's own site is sent as **`POST` with `X-HTTP-Method-Override`** holding the
real method. This applies to visits, `kreft.call()`, `kreft.update()`, `kreft.delete()`, `kreft.form()` and
`kreft.crud()`. The reason is redirects (section 8.2): after a `302`, `fetch()` sends a `PUT` again to the new URL,
but turns a `POST` into a `GET`. The server **must** route a `POST` with this header as the method it names; Laravel
does so out of the box. A request to another site keeps its real method, since that server may not read the header.

A body is JSON, except when `kreft.form()` sends a file. Then it is `multipart/form-data` built the way HTML forms are:
a list becomes repeated `key[]` fields, `true` and `false` become `1` and `0`, and empty values are left out. Because
browsers cannot send files with `PUT` or `PATCH` this way, the request is sent as `POST` with a `_method` field holding
the real method (`_method=PUT`). The server **must** honour `_method` on a `POST`.

### 3.2 What the server answers

Status `200`, headers `X-Kreft: true`, `Vary: X-Kreft` and `Content-Type: application/json`, and this body:

```json
{
  "component": "Users",
  "src": "/kreft/Users.kreft",
  "props": { "users": { "data": [] }, "stats": null },
  "title": "Users",
  "url": "/users?search=ann",
  "deferred": ["stats"],
  "merge": []
}
```

| Field       | Meaning                                                                                   | Used by the bridge |
| ----------- | ----------------------------------------------------------------------------------------- | ------------------ |
| `component` | the name the controller passed, as given                                                 | no (for people and logs) |
| `src`       | the `.kreft` file to mount (section 4)                                                    | yes                |
| `props`     | the resolved props (section 5)                                                            | yes                |
| `title`     | the page title; the bridge sets `document.title`                                           | yes                |
| `url`       | the request's path and query string; the bridge writes it to the address bar              | yes                |
| `deferred`  | keys that were left out and must be asked for (section 5.3); `[]` when none               | yes                |
| `merge`     | keys whose lists are appended to, not replaced (section 5.4); `[]` when none              | yes                |

**The `X-Kreft: true` response header is required.** The bridge looks for it to know it got a page: a response
without it is treated as "not a page" (section 8).

## 4. Page names and `src`

The controller names a page (`Kreft::render('Users', …)`). The server turns the name into `src`:

- A name that ends in `.kreft` is a path from the public root: `admin/Users.kreft` → `/admin/Users.kreft`.
- Any other name is a file in `/kreft/`: `Users` → `/kreft/Users.kreft`, `admin/Users` → `/kreft/admin/Users.kreft`.
- Backslashes become `/`.
- The server **must** refuse a name that contains `..` or starts with a URL scheme (`https:`, `javascript:`, …), with
  an error that shows the name. `src` is fetched by the browser, so it must never point anywhere else.

The `.kreft` files are served as static files (the PHP setup keeps them in `public/kreft/`).

## 5. Props

### 5.1 Where props come from

1. **Shared props**, set once for every page (`Kreft::share('auth', …)`).
2. **Page props**, passed to the render call. A page prop with the same key replaces the shared one.
3. **Flash**: when no prop is called `flash`, the server adds one from the session's flash messages `success`, `error`
   and `status`, keeping only those that are set: `"flash": { "success": "Saved." }`. When none are set there is no
   `flash` key. The bridge shows `flash.success`, else `flash.error`, else `flash.status`, as a toast.

### 5.2 Kinds of prop

A prop is one of four kinds. The first two are evaluated only when they are sent, so a heavy query costs nothing on a
request that does not need it.

| Kind      | PHP                         | First visit and full Kreft visit | Partial reload                                  |
| --------- | --------------------------- | -------------------------------- | ----------------------------------------------- |
| plain     | a value or a closure        | sent (a closure is called)       | sent when it passes the filter (5.3)            |
| `defer`   | `Kreft::defer(fn () => …)`  | sent as `null`, key added to `deferred` | evaluated and sent when it passes the filter |
| `lazy`    | `Kreft::lazy(fn () => …)`   | **left out** (no key at all)      | evaluated and sent **only** when named in `only` |
| `merge`   | `Kreft::merge($value)`      | sent, key added to `merge`        | sent, key added to `merge`, when it passes the filter |

### 5.3 Partial reloads and deferred props

A request is **partial** when it has `X-Kreft: true` and at least one of `X-Kreft-Partial-Data` (`only`) or
`X-Kreft-Partial-Except` (`except`). Split each header on `,` and trim the keys. Then, for every prop:

- with `only`, a key that is not listed is left out;
- with `except`, a listed key is left out;
- both may be given; a key must pass both.

The PHP helper applies the two filters whenever the headers are present; the bridge only ever sends them together
with `X-Kreft: true`.

Deferred props use this: the first response sends `null` and lists the key in `deferred`; the bridge then makes a
silent partial `GET` of the same URL with `only` set to those keys, and the server evaluates them.

On a partial response the bridge keeps the props it already has and replaces only the keys it received, as long as
`src` is unchanged. A partial response therefore sends only the props that passed the filter.

### 5.4 Merge props

When the response lists a key in `merge`, the page's `src` is unchanged, and both the old and the new value are
arrays, the bridge appends the new items to the old ones (infinite scroll). Otherwise the new value replaces the old.

### 5.5 Shapes the bridge's helpers read

These are ordinary props, but some helpers in the bridge expect a shape:

- **Pagination** (`kreft.paginate(prop)`): an object with `data` (the items), `current_page`, `last_page`, `per_page`,
  `total`, `from` and `to`; or a plain array. Laravel's paginator JSON has these keys. The page number is the `page`
  query parameter unless the page says otherwise.
- **Abilities** (`Kreft::can([...])`): an object of booleans, `{ "create": true, "delete": false }`. How the server
  decides each one is up to the backend.

## 6. CSRF

The bridge reads the `<meta name="csrf-token">` content and sends it as `X-CSRF-TOKEN` on visits, calls, `kreft.form`,
`kreft.crud` and every `Kreftjs.api` request. The server's CSRF check **must** accept that header. A missing or wrong
token on a request that changes data should be answered with `419` (Laravel's status); the bridge returns it to the
page as a failed result.

## 7. Named routes

`window.__KREFT_ROUTES__` lets a page write `kreft.route('users.update', id)` and `kreft.call('users.update', id, data)`
instead of hard-coding URLs:

```json
{
  "users.index":  { "uri": "/users",        "methods": ["GET"] },
  "users.update": { "uri": "/users/{user}", "methods": ["PUT", "PATCH"] }
}
```

- The key is the route's name. The bridge does not read meaning into it, so any unique string works.
- `uri` starts with `/`. Parameters are `{name}`; an optional one is `{name?}`. The bridge fills them in order from a
  value or a list, or by name from an object, and puts what is left in the query string.
- `methods` leaves out `HEAD`. `kreft.call()` uses the first method in the list.
- The table is public (it is in the page source), so it **should** leave out routes a visitor has no use for. The PHP
  helper leaves out closures and the framework's own routes (`sanctum.`, `livewire.`, `telescope.`, …).

The table is optional: without it, `kreft.route()` and `kreft.call()` throw `Unknown Laravel route: "name"`, and
everything else works.

## 8. Responses that are not pages

### 8.1 Leaving the single-page app

To send the browser to a page that is not a Kreft page (another site, a download, a page with its own scripts), the
server answers a Kreft visit with status **`409`** and the header **`X-Kreft-Location: URL`**, and no body. The bridge
then loads `URL` as a full page. A request without `X-Kreft` gets an ordinary redirect instead.

The bridge follows this answer on visits (links, back and forward, filters, pagination, `kreft.visit()`) and on
`kreft.call()` for every method. A `409` whose `X-Kreft-Location` is missing or unsafe is handed to the page as a
failed result.

`URL` must be a path that starts with `/` or an `http(s)` URL, with no line breaks; the server refuses anything else
(PHP: `Kreft::location()`).

### 8.2 Redirects

`fetch()` follows redirects by itself and keeps the `X-Kreft` header, so after a form is saved the controller can
redirect to a page, and the page object of that page comes back.

`fetch()` turns the method into `GET` after a `303`, and after a `301` or `302` only when the request was a `POST`;
otherwise it repeats the request on the new URL. Laravel answers `return back()` with a `302`, so a real `PUT` would
be sent again to the previous page (a second write, or a `405`). This is why the bridge sends `PUT`, `PATCH` and
`DELETE` as `POST` with `X-HTTP-Method-Override` (section 3.1): any redirect status then ends in a `GET`, and the
server needs nothing special.

When a `GET` visit ends on a response that is not a page (no `X-Kreft` header) but is successful, the bridge loads
that URL as a full page.

A visit answered with **`401`** is loaded as a full page too: the URL it asked for after a `GET`, the page it is on
after any other method. Laravel answers a guest's JSON request with `401` rather than a redirect, and a visit asks for
JSON, so after a session expires a link would otherwise do nothing. The full load is an ordinary browser request, which
the server sends to its login page (and back afterwards). `kreft.form()`, `kreft.call()` and `Kreftjs.api` requests
are not visits: they get the `401` back as a failed result.

### 8.3 Errors and validation

Any other response is handed to the page as `{ ok, status, data, errors }`, where `data` is the parsed JSON (or the
text) and `errors` is `data.errors` when the request failed. Validation errors **should** be status `422` with:

```json
{ "message": "The title field is required.", "errors": { "title": ["The title field is required."] } }
```

`kreft.form()` and `kreft.crud()` read `errors` by field name, and show `message` when there is no `errors`.

## 9. Islands inside server pages

Apart from whole pages, a server template can drop a component into any page (PHP: `<x-kreft is="Counter" :start="5" />`):

```html
<div data-kreft="/kreft/Counter.kreft"><script type="application/json" data-kreft-props>{"start":5}</script></div>
```

or, with the component written inline:

```html
<div data-kreft-inline="1"><script type="application/json" data-kreft-props>{}</script><script type="text/kreft">…</script></div>
```

The same escaping rule as section 2 applies to the props, and `</script>` inside the inline code **must** be written
`<\/script>`. Islands do not take part in navigation; the bridge mounts them when the page loads and when they are added
to the page later.

## 10. Checklist for a new backend

A helper for a new backend is compatible when it:

- [ ] answers the same URL with the HTML shell (section 2) or the page object (section 3), chosen by `X-Kreft`, and
      sends `Vary: X-Kreft`;
- [ ] sends `X-Kreft: true` on every page object;
- [ ] escapes `<` and `>` in props written into HTML;
- [ ] turns page names into `src` and refuses `..` and URL schemes (section 4);
- [ ] merges shared props, page props and session flash (section 5.1);
- [ ] supports plain, `defer`, `lazy` and `merge` props and the `only` / `except` filters, evaluating a prop only
      when it is sent (sections 5.2 to 5.4);
- [ ] routes a `POST` as the method in `X-HTTP-Method-Override`, and in a `_method` field of a
      `multipart/form-data` body (section 3.1);
- [ ] accepts `X-CSRF-TOKEN` and puts the token in `<meta name="csrf-token">` (section 6);
- [ ] can export the route table, with `{name}` parameters (section 7);
- [ ] answers "leave the app" with `409` and `X-Kreft-Location`, refusing unsafe URLs (section 8.1);
- [ ] returns validation errors as `422` with `message` and `errors` (section 8.3).

## Appendix: Laravel Rust and Laravel Go

Both helpers now exist (`src/kreft.rs` and the Go package `kreft`, above). They were checked in a browser against
`laravel-rust` 0.2.0 and `go.laravel.com` 0.2.0. The notes below were written before them; the points after the table
say what the helpers do.

Notes for writing their helpers, from the official 0.x beta documentation as read on 6 December 2026
([Laravel Rust](https://laravel.com/rust/docs), [Laravel Go](https://laravel.com/go/docs)). Both are betas and may
change before 1.0; check again before relying on a detail.

| Protocol need              | Laravel Rust                                         | Laravel Go                                           |
| -------------------------- | ---------------------------------------------------- | ---------------------------------------------------- |
| read a request header      | `request.header("x-kreft")`                         | `r.Header.Get("X-Kreft")`                            |
| JSON with headers          | `Json(page).with_header("x-kreft", "true")`         | `web.JSON(page).WithHeader("X-Kreft", "true")`       |
| HTML shell                 | a MiniJinja view, `view("kreft", data! { … })`      | a Go template view, `web.View("kreft", …)`           |
| CSRF                       | `XSRF-TOKEN` cookie; docs tell `fetch` users to send `X-CSRF-TOKEN` from a meta tag | same |
| flash                      | `Redirect::back().with("status", …)`                | `web.Back().With("status", …)`                       |
| validation errors          | `422`, `{ message, errors }`                         | `422`, `{ message, errors }`                         |
| paginator JSON             | Laravel's keys (`data`, `current_page`, …)          | Laravel's keys (`data`, `current_page`, …)           |
| abilities                  | policies (`user.can(…)`); no gates                   | policies (`auth.Can(r, …)`); no gates                |
| route names                | none: routes are referred to by handler (`users::show`) | `.Name("users.show")`                            |
| route list                 | `laravel route:list --json` (no API found)          | `App.Routes()`, reached through `services.New`       |

Points that need care:

- **Route table.** Laravel Rust has no way to list routes from code, only the `route:list --json` command. The
  handler path (`users::show`) can serve as the key, since the bridge accepts any string; the Rust helper reads a
  `ROUTES` list that the app writes in `src/kreft.rs`. Laravel Go has `App.Routes()`, but a handler cannot reach the
  app (its scope is internal). `services.New` receives it, so `kreft init` adds `kreft.Register(app)` there, and the
  Go helper lists every named route.
- **Parameter syntax.** Both use `{id}` and `{id?}` like PHP Laravel, but also `{post:slug}` (binding by column) and
  wildcards (Rust `{*path}`, Go `{path...}`). The helper should export these as plain `{post}` and `{path}`; the Go
  helper does.
- **Method override.** Both route a `POST` by the `X-HTTP-Method-Override` header and by a `_method` field, also in a
  `multipart/form-data` body (their `SpoofMethods` middleware, on by default), so neither helper needs anything for
  section 3.1.
- **Sanctum client mode.** The other Laravel integration, the API client `lib/laravel.js` that `kreft init` installs
  in a standalone Kreft app, calls `/sanctum/csrf-cookie`, `/login`, `/logout`, `/register` and `/api/user`. Neither
  Laravel Rust nor Laravel Go provides these routes: the app writes its own login routes, and there is no
  `csrf-cookie` route (the `XSRF-TOKEN` cookie is set by the CSRF middleware). That client needs configurable paths
  before it works with them.
