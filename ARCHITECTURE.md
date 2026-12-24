# How Kreft is built

A map for contributors: what each part does, and where to look when you want to change something.

## The big picture

Kreft has three parts that work together:

```text
  .kreft files ──► the compiler ──► components ──► the runtime draws the page      (browser: kreftjs.js)
                        ▲
  the `kreft` command ──┴── dev server, build, new, check, deploy …               (Node.js: bin/)
                        │
  routes/api.js ──► the backend: routes, controllers, models, migrations          (Node.js: bin/backend/)
```

- **The runtime** (`kreftjs.js`) runs in the browser. It compiles `.kreft` files, keeps state, draws and updates the
  page, and routes between pages. It has no dependencies.
- **The command** (`bin/kreftjs.js`) is what `kreft dev`, `kreft build`, `kreft new` and the other commands run.
- **The backend** (`bin/backend/`) is the server side of an app: an API with routes, controllers, models and a
  database, in the style of Laravel. Apps load it through `server.js` (`require('kreftjs/server')`).

## The runtime: `kreftjs.js`

One file, so it can be loaded with a single `<script>` tag. It is long, so it is divided into sections, each starting
with a comment like `/* ---------- k-if / k-elif / k-else ---------- */`. Search for `/* ----------` to list them.

The main sections, in order:

| Section                                  | What it does                                                        |
| ---------------------------------------- | ------------------------------------------------------------------- |
| reactivity (top of the file)             | `state`, `derive`, `watch`, effects: what re-runs when a value changes |
| SEO                                      | page titles and meta tags                                           |
| pipes, prop types                        | `{ price \| currency }`, `prop size: 'sm' \| 'lg'`                 |
| `{ expr }` interpolation, bindings, events | text, attributes, classes, styles and `@click`                    |
| `k-model`, directives, refs              | form inputs, `app.directive()`, `k-ref`                             |
| blocks, `k-if`, `k-each`, `k-match`      | parts of the page that come and go or repeat                        |
| `<slot>`, `k-animate`, keep              | content from the parent, enter/leave animations, kept pages         |
| `<kreft-view>`, `<kreft-wait>`, portals  | the current page, loading states, rendering elsewhere               |
| a small scanner, the TypeScript stripper | reading source safely (strings, comments, brackets), `lang="ts"`    |
| the compiler                             | `.kreft` source → component definition                              |
| route files                              | `routes/web.kreft`: `Route.view(…)`, groups, middleware             |
| validation                               | the rules used by forms and by the backend (`required\|email\|url`) |

**Generated from it** (do not edit by hand): `kreftjs.mjs` and the named exports in `kreftjs.d.ts`, written by
`node bin/esm.js`. A copy of the runtime lives in `templates/app/frontend/kreftjs.js` for new apps.

## The command: `bin/`

`bin/kreftjs.js` reads the command line and hands each command to its module. Every module starts with a comment
that says what it does; read that first.

| Area             | Files                                                                                     |
| ---------------- | ----------------------------------------------------------------------------------------- |
| dev server       | `kreftjs.js` (serving, hot reload), `cli/` (`help.js`, `vscode.js`, `mock-api.js`), `env.js` (`.env`), `layout.js` (where a project's parts are), `project-check.js` (which folders may be served), `share.js` (`--share`), `workers.js` (`kreft serve --workers`: several copies on one port) |
| new projects     | `kreftjs.js` (`kreft new`), `no-auth.js`, `home-variants.js`, `templates/app/`             |
| build            | `build.js`, `prerender.js`, `pwa.js`, `deploy.js`, `esm.js`                               |
| checking         | `check.js` (`kreft check`), `map.js` (`kreft map`), `production.js` (production settings) |
| pages for bots   | `ssr.js`, `ssr/`                                                                          |
| backend commands | `artisan.js`, `artisan-more.js` (migrate, make:*, cache:clear …)                           |
| database         | `db.js` (SQLite, MySQL, PostgreSQL), `sqlite-statements.js` (keeps SQLite's prepared statements), `db-api.js`, `kreftjs-config.js`                      |
| npm packages     | `deps.js` (packages in the browser), `add.js`, `update.js`, `security/` (install review)  |
| other platforms  | `electron.js`, `tauri.js`, `desktop/` (`tauri-env.js`, `tauri-adapter.js`, `config.js`, `validate.js`), `mobile.js`, `mobile-ui.js`, `harmony.js`, `release.js` |
| integrations     | `integrations.js`, `integrations/` (`laravel.js`, `laravel-rust.js`, `laravel-go.js`, `laravel-ports.js`, `laravel-assets.js` (where the runtime goes in `public/`), `minified.js` (the minified runtime and bridge it copies, written by `scripts/minify-runtime.js` when the package is packed), `laravel-auth.js`, `laravel-go-auth.js` and `laravel-rust-auth.js` (`--auth`: accounts and the admin area), `laravel-go-source.js` and `laravel-rust-source.js` (careful edits to the app's own files), `wordpress.js`, `shared.js`) and `templates/integrations/` |
| editors          | `editors.js` and the plugins in `editors/`                                                |
| helpers          | `terminal.js` (colours, output), `safe-json.js`, `win-spawn.js`, `guard.js`               |

## The backend: `bin/backend/`

`index.js` starts the API: it reads the request body, finds the route, runs middleware and the controller, and
turns errors into safe answers. The other files are the pieces an app uses:

| Piece                         | Files                                                     |
| ----------------------------- | --------------------------------------------------------- |
| routes, requests, responses   | `http.js`, `actions.js` (server actions)                  |
| database                      | `query.js`, `model.js`, `model-extras.js` (optimistic locking, ULID/UUID, morphMap, auditing, N+1 guard), `schema.js`, `migrator.js`, `factory.js`, `fake.js` |
| validation, forms, permissions | `form.js`, `gate.js`                                     |
| security                      | `html.js` (escaping, `cleanHtml`), `shield.js` (floods), `rate-limit.js` (the `throttle` counts, in memory or Redis), `support.js` (hashing, signed URLs) |
| background work               | `queue.js`, `schedule.js`, `events.js`, `command.js`      |
| messages and real time        | `mail.js`, `notifications.js`, `broadcast.js`, `websocket.js` |
| files and caching             | `storage.js`, `stream.js`, `cache.js`, `redis.js`, `forget-oldest.js` (bounded maps drop their oldest key) |
| errors                        | `error-page.js` (the developer error page, development only) |
| app structure                 | `app.js`, `namespace.js`, `config.js`, `typescript.js`    |

## Other folders

| Folder            | What is in it                                                                 |
| ----------------- | ----------------------------------------------------------------------------- |
| `templates/app/`          | the project `kreft new` creates. Its `AGENTS.md` teaches AI agents the framework |
| `templates/integrations/` | real PHP, Blade, Rust (`laravel-rust/`), Go (`laravel-go/`), JS and `.kreft` template files copied by `kreft add laravel` / `kreft add wordpress`. How the Laravel helper and `kreft-bridge.js` talk is written down in [docs/PAGE_PROTOCOL.md](docs/PAGE_PROTOCOL.md) |
| `tools/`          | the hot reload client, DevTools, the Vite plugin                              |
| `editors/`        | `.kreft` support for VS Code, Sublime, Zed, JetBrains and Vim                 |
| `docs/`           | the manual (`README.md`) and its viewer                                       |
| `demo/`           | the website kreftjs.com, itself a Kreft app                                   |
| `test/`           | the tests, run with `npm test`                                                |
| `bench/`          | measurements: speed, size and how many tokens an AI agent needs               |

## Following a change through

**A new `.kreft` attribute** (say `k-focus`): add it in the runtime section that handles attributes, add the types in
`kreftjs.d.ts`, colour it in the editor grammars, document it in `docs/README.md` and `templates/app/AGENTS.md`, test it
in `test/`, then copy the runtime and run `node bin/esm.js`.

**A new command** (say `kreft routes:list`): add a small module in `bin/` (or a function in `artisan.js` /
`artisan-more.js` for backend commands), add it to the table of commands near the top of `bin/kreftjs.js`, add a line
to the help,
document it, test it.

**A backend feature**: add it to the right file in `bin/backend/`, export it from `server.js`, add types in `server.d.ts`,
document and test it.

## Deep-dive architecture guides & slides (English & Arabic)

For a line-by-line walkthrough of the runtime (`kreftjs.js`), CLI & AOT build pipeline (`bin/`), and backend Enterprise ORM (`bin/backend/`), see:

- **English**: [docs/ARCHITECTURE_EN.md](docs/ARCHITECTURE_EN.md) · [Word](docs/kreftjs-architecture-en.docx) · [Slides HTML](docs/kreftjs-slides-en.html) · [Slides PDF](docs/kreftjs-slides-en.pdf)
- **Arabic**: [docs/ARCHITECTURE_AR.md](docs/ARCHITECTURE_AR.md) · [Per-file code walkthrough](docs/code-ar/README.md) · [Word](docs/kreftjs-architecture-ar.docx) · [Slides HTML](docs/kreftjs-slides-ar.html) · [Slides PDF](docs/kreftjs-slides-ar.pdf)
