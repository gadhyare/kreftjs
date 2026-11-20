# Changelog

## 0.0.82-beta

- Fewer tokens for AI agents:
  - `kreft map --json` is about 40% smaller: one line of text per entry (`GET /api/posts PostController@index mw=auth L12`), file paths from `frontend/` or `backend/`, API routes grouped by their route file. In a 58-page app with 148 API routes it went from 14,500 tokens to 8,500. Page titles and API route names are left out; `kreft map --json=full` gives the old map, an object per entry, for scripts.
  - `kreft map api` (or `pages`, `components`, `layouts`, `errors`, `actions`, `models`, `tables`, `settings`, `commands`, several at once) gives only those parts: the API alone is 2,800 tokens. A folder named like a part is `./api`.
  - A `.ignore` file leaves Kreft's own files (`frontend/kreftjs.js`, `frontend/kreftjs.d.ts`, `backend/server.d.ts`, about 115,000 tokens) out of searches. ripgrep and the AI agents that search with it read it; the browser, the build and git do not. In a real app a search for `route` gave 8,000 tokens of results, 6,000 of them from `kreftjs.js`. `kreft new` writes it; `kreft update` adds it to older apps, keeping lines already there.
  - `kreft update` keeps its backups in `.kreft/backup/` instead of `frontend/kreftjs.js.bak` (another 80,000 tokens in every search, and a file the browser could be sent). A `.bak` left by an older update is moved there as `.older`.
  - New apps' AGENTS.md says how to ask for one part of the map, and that `kreftjs.js` is the framework.
- Release 0.0.82-beta.

## 0.0.81-beta

- Fixed: `$router.replace({ query: { … } })`, `$router.push({ query })` and `<kreft-link :to="{ query }">` with no `path` and no `name` went to the home page `/`. They now stay on the current page and change only the query (or the hash), as in Vue Router, so a search box or a filter no longer has to pass `path: $route.path`.
- Security: the error monitor and the `tests/` pages of a new app are only for the developer now. They sit inside the new `Route.dev(() => { … })` group, so `kreft dev` shows them and a built app leaves them out (visitors get a 404 for `/error-monitor` and `/tests`). The side menu hides their links with the new `$router.has(name)`. In an existing app, wrap those routes in `routes/web.kreft` in `Route.dev(() => { … })`.
- Security: in production every page now carries a `Content-Security-Policy`. The default, `frame-ancestors 'self'; base-uri 'self'; object-src 'none'`, breaks no app. Set `CONTENT_SECURITY_POLICY` in `.env` for a stricter one.
- New: `kreft serve --share` and `kreft dev --share` open the app to phones and computers on the same Wi-Fi. The terminal lists this computer's network addresses and draws a QR code to scan. A production server lets those addresses through over `http://` (there is no certificate for them); the real domain is still sent to `https://`. The banner's Network line now shows the real address instead of `http://0.0.0.0`.
- Fixed: an option `kreft dev` or `kreft serve` does not know (a typo, or one from a newer Kreft) was taken for the folder to serve ("Nothing to serve in …/--share"). It is now named as an unknown option and ignored.
- Security: `kreft dev` and `kreft serve` started in folders that are not a site: the home folder (its hidden `.kreft` settings folder was taken for a `.kreft` page), any folder below a `kreftjs.config.json`, a project's `backend/` (`kreft dev backend`), or any folder when `DATABASE_URL` was set. Now only what is in the folder itself counts (an `index.html`, `.kreft` pages, its own `kreftjs.config.json`), or a project made by `kreft new`, or `--db` / `--api` / `--server` / `--backend`. A folder inside a project says which project to start instead. `--force` still serves any folder.
- Release 0.0.81-beta.

## 0.0.80-beta

- Every new app now opens with a top navigation bar on the first page and on every sign-in page: the project name, Home, a **Docs** link to https://kreftjs.com/docs, Log in / Sign up (or Dashboard when signed in), and a square sun/moon button that switches dark and light mode.
- The first page no longer carries a DeepSeek credit.
- Release 0.0.80-beta.

## 0.0.56-beta

- New projects no longer ship the welcome tour or a copy of the Kreft manual: `pages/Welcome.kreft`, `layouts/docs.kreft` and the `/welcome` and `/docs` routes are gone. Every Documentation link now opens **https://kreftjs.com/docs**, so the manual has one home and a new app stays small.
- The sign-in pages use the same blueprint sheet as a new project's first page: the project title block, a Detail A card showing `Hello, world.`, the component/route/state/runtime table, grid paper with wave contours, and the same flat square controls. Login, register, password reset, email verification and confirmation all share it, on phones too.
- DeepSeek pair mark: the first page and the auth title block carry a small `DS` credit, and the live waves use DeepSeek blue.

## 0.0.55-beta

- Fixed: an app built for a desktop, phone or TV shell also ran when its files were opened in an ordinary web browser. Now only a web build runs in a browser. A build for Electron, Tauri, iOS / Android (Capacitor), HarmonyOS or TV starts only inside its shell; in a browser the app is not mounted and the page says it is a desktop, phone, HarmonyOS or TV app (in Arabic when `<html lang>` is Arabic). `electron:build`, `tauri:build`, `mobile:build` and `harmony:build` record the target themselves, and `kreft build --target web|electron|tauri|desktop|mobile|harmony|tv` says it by hand (`web` is the default, so websites are unchanged). The target is written into the built `kreftjs.js`, the file that mounts the app, so no build can leave the check out; `--prerender` is refused for these targets. New: `Kreftjs.target` and `Kreftjs.shell`.
- During development the app still runs in a browser: `electron:dev`, `tauri:dev` and `mobile:dev` (or `kreft dev --target electron`) show it with a bar saying it is a development preview and the built app will not start in a browser. Inside the shell there is no bar.
- A new project opens on a new start page (`frontend/pages/Home.kreft`), drawn as a blueprint sheet in the style of kreftjs.com: the project name and Kreft version in the title block, a table of what the page is made of, a drawing of the page with labeled parts over lines that bend away from the pointer, and a live "Hello, world." card whose button counts clicks. It is still one small `.kreft` file that teaches the language: change `state name = 'world'` and save. Light and dark, phone width, and no moving lines for people who asked for less motion. The links to Log in, Sign up, the tour and the docs are under the sheet (`--no-auth` removes the sign-in ones).

## 0.0.54-beta

- `watch … after` has a longest wait: `watch draft after 1 second, at most 5 seconds { save() }` runs one second after the changes stop, and never later than five seconds after the first change, so a value that keeps changing (someone typing a long text) is still saved on the way. `kreft check` shows how to write an unclear limit, and VS Code colours `at most`.
- Fixed: a `watch … after` still waiting when its component went away (the visitor opened another page) was dropped, so the last change of a draft saved that way was lost. It now runs at that moment. It still never runs while a page is drawn on the server.

## 0.0.53-beta

- Fixed: a visitor who had opened a built app before could get an empty page after an update (in the console, `Cannot read properties of undefined (reading 'map')`). A module a page imports (`import { x } from './markdown.js'`) had no content hash, so the browser kept its old copy beside the new page. `kreft build` now gives these modules a `?v=` hash too, so an update always reaches the browser. Seen on the kreftjs.com docs.
- Clearing caches, as in Laravel: `kreft view:clear` clears the pages the server drew (every running server empties its page cache within a second, also another process), `kreft optimize:clear` clears the cache and those pages at once, and `config:clear`, `route:clear` and `event:clear` say there is nothing to clear (Kreft caches none of them), so a deploy script written for Laravel still runs. `kreft cache:clear` with the cache in files or Redis no longer needs a database, and with no database set it still empties `backend/storage/cache`.

## 0.0.52-beta

- Fixed: what a component shares (`shared` / `share`) did not reach what is put in its `<slot>`, so a page inside its layout could not `receive` the layout's settings (it showed the raw `{ … }` and warned "Nothing was shared"). Slot content now sees what the component with the `<slot>` shares, as in Vue, while keeping its own scope. Found by building a demo app.
- `npm run book` (for people working on Kreft) makes the two books from their Markdown: the Arabic one from `book/ar/` in the order of its index, the English one from the manual, with the version on the cover. A chapter left out of the index stops it. The Arabic book has a new chapter on AI agents, and both books have the new words (`{if}`, `every` / `after`, `watch … after`, `shared`).

## 0.0.51-beta

- `bench/tokens/`: the same five apps in Kreft, React, Vue and Svelte, and a script that counts their code tokens. Kreft takes the fewest in every app: 561 in all, against 848 (Vue), 851 (Svelte) and 1,077 (React). A test keeps the Kreft versions working and the shortest.
- The Arabic book's mobile chapter pointed to the old chapter number for desktop apps; the mobile-docs test now finds the chapter by its name, so renumbering the book does not break it.
- `kreft map` (`--json` for AI agents): the whole project in one answer: pages with their middleware, components with their props and events, layouts, API routes with their handlers and `file:line`, server actions, models, tables with their columns, setting names and commands. About 16 times smaller than the source files an agent would otherwise read (2,800 tokens instead of 46,000 in a new app). It reads the project as text, runs none of its code and never reads `.env`. New apps' AGENTS.md starts with it.
- Security: `kreft build` (and the new `kreft check`) ran each prop's default value on your computer to learn its type, so a `.kreft` file with `prop x = process.mainModule.require('child_process')…` ran that code when someone built or checked the project (for example an AI agent asked to check a cloned repository). The type is now read from the text (a number, true/false, a text or a function) and nothing is run.
- `{if}` and `{for}` inside a tag's attributes (`class="{if on}x{/if}"`) now stop with a message that shows what to write instead; they used to put a broken `<template>` inside the tag without a word.
- `every` / `after` / `watch … after`: `every second`, `every minute` and `every hour` work as said; a name and its unit need a space (`delay ms`); a slow `every` skips a turn instead of overlapping itself; a time that is not a number does not run, `every` waits at least 10 ms, and a wait longer than about 24.8 days is capped instead of firing at once.
- New words that read like English:
  - `{if user} … {elif other} … {else} … {/if}` in templates, written like `{for}` (the same as `k-if` / `k-elif` / `k-else`).
  - `every 30 seconds { … }` and `after 2 seconds { … }`: timers that start when the component is on the screen and stop by themselves when it goes (an `every` also rests while a kept component is put away). Never while a page is drawn on the server or prerendered. Units: `ms`, `seconds`, `minutes`, `hours`; the time can be a name or an expression.
  - `watch query after 300ms { … }`: runs once the value has stopped changing for that long (for search boxes), with the value from before the changes as `old`.
  - Clear messages for every mistake (`{else} must be inside an {if}`, `{elif} after {else}`, `Write it like: every 30 seconds { … }`), and `kreft check` points at the line in the file. VS Code, Sublime and Vim colour the new words; AGENTS.md teaches them.
- Built for AI agents: every new app gets an `AGENTS.md` (the commands, where things are, the whole `.kreft` language with an example, and the rules that keep the user's data safe) and a `CLAUDE.md` that loads it, so Claude Code, Cursor, Copilot and other agents write Kreft right from the start. TypeScript apps get the TypeScript version.
- `kreft check` (`--json` for agents and editors): finds the mistakes a build or the browser would hit, without building, in well under a second, each with its file, line and a fix. It also catches broken expressions in templates (`{ count + }`, `k-if="x >"`) that `kreft build` let through and only the browser reported. Exit code 1 when there is a problem.
- Fixed: a new app's README told you to run `npm test`, which new apps do not have; it now shows `npx kreft check`.
- `kreft build` no longer prepares the expressions inside a `k-skip` element, which the browser never runs.
- The kreftjs.com Sharing page no longer logs a warning in the browser console (its `&#123; … &#125;` text was read as an expression).
- `shared`, a new `.kreft` keyword that reads like English: `shared settings = { theme: 'dark', lang: 'en' }` is state this component uses like any `state` and also shares with everything inside it (`receive settings`), the same as `state settings = { … }` followed by `share settings = settings`. A change in the component or in any receiver shows everywhere, also when the whole value is replaced (`settings = { … }`, on either side): receivers get a live reference to the state. A variable named `shared` is still code. VS Code, Sublime and Vim colour the new word, and the kreftjs.com Sharing page uses it.

## 0.0.50-beta

- `kreft build` no longer deletes the app's settings and data when it writes `deploy/` again. Before, every build removed the whole folder, so on a server that builds in place the settings, the database and customer uploads were lost. Now the new code replaces the old (files that are gone from the project are removed), and `.env` / `.env.*` (not `.env.example`), every database file (`*.db`, `*.sqlite` with `-wal`, `-shm`, `-journal`), all of `backend/storage/` (uploads, sessions, cache, logs, queued jobs), `node_modules/`, `public/.well-known/` and the `public/storage` link are kept as they are. The build lists them after `Kept:`.
- Fixed: on a host that builds the project (the new 0.0.49-beta setup), the database and uploads could be deleted. The project's `server.js` started `deploy/server.js`, so a SQLite database (`DATABASE_URL=sqlite:backend/database/app.db`) and uploaded files were saved inside `deploy/`, and `kreft build` deletes and writes `deploy/` again: the next build or redeploy erased them. `server.js` now runs `kreft serve dist` from the project folder (the same as `npm run serve`): the data stays in the project's `backend/`, which a build never touches, and `.env` in the project folder is read. It also checks the Node.js version and says what to do when `dist/` or the kreftjs package is missing. Apps made with 0.0.49-beta: copy `server.js` from a new app (`kreft new`), or set `"start": "kreft serve dist"`.

## 0.0.49-beta

- New apps deploy on Node.js hosts that build the project themselves (Hostinger's *Node.js app* with uploaded files, and similar importers that run `npm install`, `npm run build`, `npm start`). Before, a new app's `package.json` had no dependencies, so the host's build stopped with `sh: kreft: command not found`, and `npm start` was `kreft dev --seed`, the development server with the demo login. Now `kreft new` writes `"dependencies": { "kreftjs": "<this version>" }`, `"engines": { "node": ">=22.5" }`, `npm start` = `node server.js`, and a `server.js` in the project that starts the production server (or says to build first; see 0.0.50-beta). `npm run dev` is unchanged, and the next steps after `kreft new` now say `npm install`. An app made before this version: add `kreftjs` to its dependencies, set `"start": "kreft serve dist"` (not `node deploy/server.js`: see 0.0.50-beta), and run `npm install` to update `package-lock.json` (the manual's deploy chapter has the steps).

## 0.0.48-beta

- Security: with `KREFT_SSR=all` (new apps), any request with a `Cookie` header, even a made-up one, was drawn again for that visitor instead of being answered from the guest cache: about 100 times the work of a cached page, from anyone, without logging in, in the same process as `/api`. Now only a login counts as signed in: the session cookie (`kreft_session`, or `SESSION_COOKIE`), a cookie named in the new `KREFT_SSR_COOKIES`, or an `Authorization` header. Other cookies (analytics, a theme) get the shared guest page, which also makes pages faster for those visitors. Found by a security review of 0.0.47-beta; update if you use `KREFT_SSR=all`.
- The manual has four sections, like the kreftjs.com docs: `/docs` is a start page with a card each for Web, Desktop, Mobile and TV, and `/docs/web`, `/docs/desktop`, `/docs/mobile`, `/docs/tv` show that section's chapters with their own menu. Search covers all of them, and old `/docs#heading` links open the right section. New apps get the same viewer (`/docs/:section`). A new TV apps chapter says what is planned; TV apps are still not available.

## 0.0.47-beta

- Fixes from building a real app (a blog: model, file pages, a server action, build, deploy) before this release:
  - With file-based routing on, a page that a route file already shows is no longer added again by its file name (a new app turning on `'pages/'` got `/home` and `/auth/login` as second addresses of its pages).
  - `kreft sitemap` reads route files the way the browser does: a `prefix` is added (`/tests/about`, not `/about`), and pages inside a `middleware('auth')` group are left out (`guest` pages stay in).
  - `k-for="post in posts"` over a `load` value no longer leaves the page blank with "Cannot read properties of undefined (reading 'query')": the page is drawn and a warning says to write `posts.data`. A `<kreft-link>` or `go()` with no address warns instead of breaking the page.
  - `$router.push(to)` (the same as `go`) and, in the backend, `req.param(name)` (the same as `req.route`), for developers coming from Vue Router, Next and Express.
  - The server banner says PRODUCTION under `node server.js` / `kreft serve` and shows the real start-up time; the "Press h for help" line, which did nothing, is gone.

- Cached server-drawn pages refresh like Next.js ISR: a page older than `KREFT_SSR_TTL` is still sent at once and drawn again in the background for the next visitor (`KREFT_SSR_STALE=off` to wait instead), and `revalidatePage('/posts/hello')` (or `'/posts/*'`, `'*'`) from backend code has a page drawn fresh on the next request.

- `kreft build` splits the app by page, like Next.js and Nuxt: each page of `pages/` becomes its own file (`pages/Users.js?v=<hash>`, kept a year by the browser), loaded the first time it is visited; `app.js` keeps the shell, layouts and shared components (132 KB → 67 KB in a new app). Pages drawn on the server load their file the same way. `--no-split` keeps one `app.js`.

- Server actions: functions in `backend/app/Actions/` wrapped in `action({ rules, public, authorize, middleware }, fn)` are called from pages with `Kreftjs.actions.posts.create(input)` (or `Kreftjs.action('posts/create')`), and work with `form.$submit`. Each is a POST route through the normal middleware; signed-in users only unless `public: true`; only `action()` exports are reachable. `kreft make:action`.

- File-based routing, like Next.js and Nuxt: `Kreftjs.router({ routes: ['routes/web.kreft', 'pages/'] })` makes a route of every page in `frontend/pages/` by its file name (`About.kreft` → `/about`, `posts/[slug].kreft` → `/posts/:slug`, `[[id]]` optional, `[...rest]` catch-all, `(group)` folders, `_parts` skipped). A page sets its route with `title 'Users'` and `middleware auth, admin` lines at the top (next to `layout`). `kreft dev` lists the pages at `/__kreft/pages.json`, `kreft build` puts the list into `app.js`, and `kreft sitemap` includes them.
- Fixed: with `<kreft-view k-animate.after="…">` (new apps have it), moving to another page could hang on the old page in a tab that gets no animation frames (a background tab, a frozen webview): the next page now mounts after 100 ms at the latest.
- Fixed: a page without a `title` now shows the app's own title, not the previous page's.

- Pages drawn on the server for every visitor, like Next.js and Nuxt, with no extra package: a small built-in server DOM (`bin/ssr/dom.js`) and a renderer (`bin/ssr/light.js`) that draws each page in its own sandbox. `KREFT_SSR=all` (the default in new apps) draws every page; the data the page loads with `api.get` is loaded on the server, sent inside the page (`<script id="kreft-data">`), and reused by the browser instead of asking again. A signed-in visitor gets the page drawn with their own data (their cookie or token goes to your server only; new apps' `auth` store starts from `window.__KREFT_SSR_USER__`), sent `private, no-store` and never cached. Guest pages are cached. 8 pages are drawn at once (`KREFT_SSR_CONCURRENCY`); jsdom remains available with `KREFT_SSR_ENGINE=jsdom`.
- Production deploys that run without manual fixing: `deploy/server.js` (the start file cPanel/Passenger, GoDaddy, Hostinger, pm2 and Docker find by themselves; `npm start` and `main` point at it), a start-up check in `kreft serve` that lists every missing or wrong setting (APP_KEY, APP_URL, DATABASE_URL and its `mysql2`/`pg` driver, Node.js 22.5+, writable storage) and exits 1, `KREFT_MIGRATE_ON_START=true`, a `GET /up` health check (`HEALTH_PATH`), `deploy/.htaccess` that serves `public/` and refuses `backend/`, `.env` and the server files when the whole folder lands in `public_html`, `deploy/Dockerfile` + `.dockerignore`, `deploy/ecosystem.config.cjs` (pm2: web, queue worker, scheduler), the `kreft deploy:check` command, and host-by-host steps in `deploy/README.md`. `HOST` is now also read from `.env`.
- `deploy/package.json` lists the database driver your `DATABASE_URL` needs (`mysql2` for MySQL / MariaDB, `pg` for PostgreSQL, at the version your project uses). On a Node.js host (GoDaddy, Hostinger, a VPS) the app stopped at start with "install its driver" when the driver was only installed on your computer.
- The message for a missing database driver names the package to install: `npm install mysql2`, not `kreft add mysql2/promise`.

## 0.0.46-beta

- `kreft build` in a project with a backend also writes `deploy/`: the whole app ready to upload to a Node.js host, in the same folders as the project (like a Laravel app) instead of one file: `public/` (the built site), `backend/` (app, routes, config, migrations… as they are, with empty `storage/` folders), `lang/`, a `package.json` (`npm start` = `kreft serve public`, `npm run migrate`, your packages + kreftjs), `.env.example` and a README. Your `.env`, `node_modules`, the local database, storage contents, keys and hidden files never go in. `dist/` is still written as before; `--no-deploy` skips the new folder, and the desktop and phone builds skip it by themselves.
- `kreft serve` also takes `PORT` from `.env` (it only read the environment before).

- `kreft build` no longer ships the Kreft manual with your app. `kreft new` puts it in `frontend/docs/` for you to read while developing (`kreft dev` serves it at `/docs`); the build now leaves that folder out, does not compile its viewer into `app.js` (about 24 KB less), and the built app has no `/docs` route. The app's own links already go to `PUBLIC_DOCS_URL`. Keep it with `kreft build --with-docs`; a `docs/` folder of your own is still copied.

## 0.0.45-beta (not published: everything below ships in 0.0.46-beta)

- Security: a WebSocket client could make the server keep memory without limit, with no login: thousands of empty fragments of a message that never ends, or pings whose answers it never reads. The server process (the site and `/api` too) could run out of memory. Now every frame counts toward a per-socket limit (`BROADCAST_MAX_FRAMES`, 1000 per window), a message may have at most `BROADCAST_MAX_FRAGMENTS` (128) parts, and pongs are dropped with the socket when it does not read (`BROADCAST_MAX_BUFFER_KB`). Found by a security review of 0.0.44-beta; update if your app uses real-time broadcasting.
- The documentation page is much faster on phones: each chapter is its own section, and the browser only lays out the chapters near the screen (`content-visibility`). The page stays one long page; links, search and the menu work as before.
- Credits: Kreft was created by Mohamoud Hussen Abdi (github.com/gadhyare) with Claude AI. Shown on the website, in the manual, the README, the books and `package.json` (`author`).

## 0.0.44-beta

- Real-time broadcasting, built in with no dependency: a WebSocket server (RFC 6455) on the same port as your app, with Server-Sent Events as fallback. Events with `broadcastOn()` reach the browsers on their channels when you `await event(...)`; `broadcast(e).toOthers(req)` skips the sender; `Broadcast.to('news').emit(...)` needs no class. Private and presence channels are authorized in `routes/channels.js` through `POST /api/broadcasting/auth`, which runs your `auth` middleware (session cookie + XSRF, or an API token) and answers with an HMAC token bound to one socket and one channel. Presence channels list who is here (`here`, `joining`, `leaving`), clients can whisper, and notifications have a `broadcast` channel. `BROADCAST_CONNECTION=redis` shares events and presence across processes and servers through Redis pub/sub.
- In the browser: `Kreftjs.channel(name)`, `Kreftjs.private(name)`, `Kreftjs.presence(name)` with `.listen()`, `.notification()`, `.whisper()`, `.here()`, `.members`; `Kreftjs.echo.state` says whether it is connected. It reconnects by itself (backoff with jitter, and when the network comes back), joins its channels again, falls back to SSE, and `Kreftjs.api` sends `X-Socket-ID`. Typed in `kreftjs.d.ts`; `kreftjs.mjs` exports them.
- Real-time security: Origin and host checks on every upgrade, masked frames and UTF-8 only, no compression, limits on message size, connections per address and in total, channels per socket, messages per window and unsent bytes, banned addresses (Shield) refused. All of them can be set in `.env` (`BROADCAST_MAX_*`).
- Jobs: `timeout`, `failOnTimeout`, `maxExceptions`, `retryUntil()`, `tries = 0` (no limit), `backoff = 'exponential'` or a `backoff()` method, unique jobs (`static unique`, `uniqueId()`, `uniqueFor`), `this.release(seconds)`, `this.fail(error)`, `this.attempts()`, `dispatchIf`, `dispatchUnless`, `dispatchAfterResponse`. Job middleware: `RateLimited`, `WithoutOverlapping`, `ThrottlesExceptions`, `Skip`.
- Chains and batches: `Bus.chain([...]).catch(job)` and `Bus.batch([...]).then(job).catch(job).finally(job).allowFailures()`, with progress, cancel and `add()`, kept in a new `job_batches` table (`kreft queue:batches-table` for existing apps). Callbacks are jobs, never functions, so they can run in any process.
- Workers: queues are taken in the order given (`--queue=high,default`), `*` means every queue, a job whose worker died is taken again after `QUEUE_RETRY_AFTER` seconds (database and Redis), Redis keeps reserved jobs apart so a crash loses none, and `kreft queue:work` stops gracefully on Ctrl+C / SIGTERM and takes `--max-jobs`, `--max-time`, `--memory`, `--sleep`, `--rest`, `--connection`. New `memory` connection for tests.
- New commands: `queue:forget`, `queue:prune-failed`, `queue:monitor`, `queue:batches`, `queue:retry-batch`, `queue:prune-batches`, `queue:batches-table`, `channel:list`, `make:channel`, `make:event --broadcast`. `queue:failed`, `queue:retry` and `queue:clear` work with Redis too.
- Events: wildcard listeners (`Event.listen('user.*', fn)`), subscribers in `app/Listeners`, `Event.once`, `Event.until`, `Event.off`; queued listeners get `tries`, `backoff`, `delay`, `shouldQueue()` and `failed(event, error)`.
- Testing: `Queue.fake()` (`assertPushed`, `assertPushedOn`, `assertNotPushed`, `assertNothingPushed`, `assertCount`), `Bus.assertChained`, `Bus.assertBatched`, `Event.fake()` (`assertDispatched`, `assertNotDispatched`, `assertListening`), `Broadcast.fake()` (`assertBroadcast`, `assertBroadcastOn`), and worker hooks `Queue.before/after/failing/on(...)`.
- Fixed: `backend.ready()` could return while the route files were still loading.

## 0.0.43-beta

- The runtime is also an ES module, `kreftjs.mjs`: `import Kreftjs, { state, app, router } from 'kreftjs'` in bundlers and Node. `require` and `<script src="kreftjs.js">` keep the classic file. The module still sets `window.Kreftjs` and reuses a copy already loaded by a `<script>` tag. It is generated from `kreftjs.js` (`node bin/esm.js`), the named exports are typed in `kreftjs.d.ts`, and `package.json` gains `module`, an `import` condition and an exact `sideEffects` list.

## 0.0.42-beta

- Package security: `kreft add` / `kreft install` check more than any other installer, before anything is installed. New packages are refused when the npm registry signature does not match (ECDSA, checked on every install), when earlier versions were built by CI with provenance and the new one was not (a stolen token), when they are younger than `security.minimumReleaseAgeHours` (72 hours by default, an older version is suggested), when the name is a look-alike of a popular package (`expres`, `lodahs`, `@type/node`), or when a scan of their code finds what malware does (install scripts that fetch code, exfiltration addresses, credential files read and sent, decoded `eval`). See docs/package-security.md.
- The wait never keeps you on a vulnerable version: a young version that fixes a known advisory of the one you have goes through, and `--allow-new name@version` lets one exact version through once. Every other check still applies.
- Install scripts can be allowed for one exact version and its bytes: `kreft install --allow-script esbuild@0.24.2` scans it, records its integrity and runs it; `--forget-script` removes it.
- Security fixes (from an audit): `<kreft-component :is>` only loads `.kreft` files from your own site (never `data:` or another origin); `cleanHtml` decodes `&#X…;` entities and drops `noembed`, `xmp`, `noframes` and `plaintext`; `kreft build` no longer copies hidden files, keys, certificates, dumps, Docker files or a flat `config/` into `dist`, and its `.htaccess` refuses them; `kreft dev` / `kreft serve` keep `server/` and `config/` private whatever the letter case (macOS, Windows).

## 0.0.41-beta

- Phone UI kit, a new look for all of it: one set of colours, sizes, shadows and motion at the top of `edge.css` (light and dark), and every component reads it. Right-to-left languages mirror by themselves, people who asked for less motion get none, and there is a visible keyboard focus.
- Top bar: a `large` title that folds into the bar as the page scrolls, a `loading` line, dot badges, a `below` slot. Bottom bar: the indicator slides to the active button, dot badges, a `primary` raised round button. Side menu: a backdrop, drag to close, Esc, sections, dividers, a header with a name and a picture.
- Components do more: button (`soft`, `success`, `iconEnd`, `square`, `badge`), floating button (`actions`, a speed dial), text input (`prefix`, `suffix`, `counter`, `variant`), list (`header`, `footer`, coloured icon tiles), progress bar (`circle`), radio group (`cards`), tab row (`pills`), modal (`icon`, `tone`, `position`), menu (sections, ticks, opens upward when there is no room), 11 new icons.
- Fixed: a filled button no longer turns see-through while a mouse is on it, or after a tap on a phone.
- The `/edge` page shows all of it, with a new "Bars" tab; the phone home page has coloured shortcut tiles.

## 0.0.40-beta

- Editors: Emmet in `.kreft` files (`ul>li*3` in `<view>`, `m10` in `<style>`) in VS Code, Antigravity, Cursor, Sublime Text and Zed, and two new plugins, for JetBrains IDEs (WebStorm, PhpStorm, IDEA...) and for Vim / Neovim. `kreft editor <name>` installs one: `vscode`, `sublime`, `zed`, `jetbrains`, `vim`. `kreft editor <name> --download` writes it as one file instead (`.vsix`, `.sublime-package`, `.jar`, `.zip`). The manual has a part for each editor: Editor plugins.
- The package and the editor plugins name the website, kreftjs.com, and the repository's new address, github.com/gadhyare/kreftjs.

## 0.0.39-beta

- Release builds: the server address built into an app is the one you decided (a stale PUBLIC_API_URL in the terminal can no longer replace it), and the finished build is checked before anything is signed.
- Website builds never copy signing keys, native projects, release files, security reports or the Capacitor config, also in projects with index.html at the top.
- Package security judges a shared dependency whose version the new package changes, and cancelling or interrupting an install leaves no stage folders behind.
- `kreft electron:build` keeps every electron-builder option with its value (`--publish never`, `--win nsis`, `--mac dmg zip`).
- Tauri on Windows: `tauri dev` passes its settings as a file. The Tauri window refuses to navigate outside the app and `webview.allowedNavigation`.
- Electron grants a permission only to the app's own pages (a frame of unknown address gets none) and refuses redirects of the window to other sites. `kreft add electron` allows the installed Electron's install script in `allowScripts` (an exact version, as npm requires) and `electron:dev` downloads the app if npm did not.
- Checked installs list the packages whose install scripts were not run. A cut-off install restores the old `node_modules`, and the reports folder cannot lead outside the project through a link.
- Android releases: old build outputs are removed before Gradle runs, a missing `apksigner` is reported, and a keystore whose password cannot be saved is removed.
- `kreft electron:build` and `kreft tauri:build` note when `security.csp` is not set.
- Security (found by an outside review): MCP `query_database` asks SQLite itself what a query may read (credential tables are refused, credential columns read as NULL, however the SQL is written) and is turned off, with a message, where the engine gives no such protection (MySQL, PostgreSQL, older Node.js) unless `MCP_DATABASE_RESTRICTED=true` says the connection is limited; a percent sign in a database API address no longer stops the server; `cleanHtml` answers unfinished tags at once (its work grew exponentially); a form that another web site (or another port of the same host) submits to a login or any backend route is refused (login CSRF; `KREFT_ALLOWED_ORIGINS` lists the allowed senders); `kreft add electron|tauri` resolves the whole manifest (all dependency sections) without downloading anything, refuses disallowed packages (by name or version) and addresses that are not on the registry in use, then installs exactly that checked lock file with `npm ci`.
- Fixes: `kreft build --out` refuses a folder that would contain the app, the backend or the project (it was emptied first); the Vite plugin writes valid module code; `harmony:build --api-url` is not overridden by a PUBLIC_API_URL left in the terminal; `watch` of an object reports changes made inside it and a stopped watcher runs its cleanup; the VS Code formatter keeps the spaces inside `<pre>`, `<textarea>` and multi-line template literals; a deleted controller no longer takes the whole API down, and `{ default: Controller }` exports work. `test/backend.test.js` is part of `npm test`.

## 0.0.37-beta

- Show a colored package status report and installation choices without dependency logs in normal CLI output.
- Keep full security findings in reports and verbose output.
- Preserve project policy enforcement and saved allow/deny choices.

## 0.0.36-beta

- Add staged npm package resolution, dependency policy checks, integrity verification and JSON/text security reports.
- Show a numbered installation menu after security checks, with allow once, disallow once, remember an allowed version and deny a package.
- Add project allow/deny rule management and bounded parallel metadata checks with compact progress output.
- Update web documentation and English and Arabic books with package security guidance.
- Include the current desktop, mobile, HarmonyOS and application release tooling in the package.
- Configure public npm publishing under the beta tag and declare Node.js 22.5 or newer.

Package security limitations and supported project types are documented in docs/package-security.md.
