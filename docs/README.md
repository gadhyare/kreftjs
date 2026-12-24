# Start here

## Introduction

Kreft is a small reactive framework with its own component language. You write a component in a `.kreft` file: declare your state, derived values and actions in plain words, then describe the page in a `<view>`. The framework also ships a full Node.js backend (routes, controllers, models, migrations, queues, mail) so one project can cover the whole stack.

Kreft was created by [Mohamoud Hussen Abdi](https://github.com/gadhyare) with Claude AI.

```html
<!-- Counter.kreft -->
state count = 0
derive double = count * 2
action add() { count++ }

<view>
  <button @click={add}>{count} × 2 = {double}</button>
</view>
```

![How Kreft fits together: .kreft pages, the backend, and every target](images/diagrams/architecture.png)

### What you get

| Part | What it gives you |
|---|---|
| **The `.kreft` language** | `state`, `derive`, `action`, `watch`, props, events, slots, stores, a router with layouts and nested routes, forms with validation, pipes, animations. |
| **The backend** | `Route`, controllers, an Active Record `Model`, multi-connection DB & read/write replicas, migrations, seeders, factories, teams/multi-tenancy, jobs, mail, cache, file storage, policies, scheduling. |
| **Authentication** | Sign-in pages, password reset, email verification, two-factor codes, device sessions and API tokens, ready in every new project (leave them out with `--no-auth`, or add later with `kreft make:auth`). |
| **Laravel & WordPress** | Drop `.kreft` SPA pages (`Kreft::render`, or `kreft::page` / `kreft.Page` in Laravel for Rust / Go) and `<x-kreft>` Blade/Livewire islands into an existing Laravel app with `kreft init laravel`; in Laravel for Rust or Go, `kreft init laravel --auth` adds Laravel's sign-in, register, password reset, email verification, dashboard and profile pages — and, when asked for, the admin pages — as `.kreft` pages. Or embed widgets in WordPress with `kreft init wordpress`. |
| **Tooling** | `kreft dev` with hot reload that keeps state, DevTools, `kreft types` end-to-end TypeScript generation, `kreft check`, `kreft map`, `kreft build`, Vite, and targets for every platform: Tauri, Electron, iOS/Android (Capacitor), HarmonyOS and PWA. |
| **Platforms** | The web, desktop apps for macOS, Linux and Windows (Tauri by default, or Electron), and phone apps for iOS, Android and HarmonyOS. TV apps are coming soon. See [One codebase, every screen](#one-codebase-every-screen). |
| **Security by default** | Escaped views, CSRF protection, hashed passwords, rate limits, hardened package installs, URL/path-traversal guards. See [Security overview](#security-overview). |

### Where it runs

One project, many targets. The pages are the same `.kreft` files everywhere; only the shell around them changes.

| Target | What it is | Build it | Details |
|---|---|---|---|
| **Web** | The normal website. | `kreft build` | — |
| **PWA** | The site as an installable app that works offline. | `kreft build --pwa` | [Mobile apps (iOS and Android)](#mobile-apps-ios-and-android) |
| **Desktop — Electron** | A desktop program for Windows, macOS and Linux (ships its own browser). | `kreft new app --electron`, then `kreft electron:build` | [Desktop apps with Electron](#desktop-apps-with-electron) |
| **Desktop — Tauri** | A desktop program with installers of a few MB (uses the system web view, needs Rust). | `kreft new app --tauri`, then `kreft tauri:build` | [Desktop apps with Tauri](#desktop-apps-with-tauri) |
| **Mobile — iOS and Android** | A real app for the App Store and Google Play (a Capacitor WebView). | `kreft new app --mobile`, then `kreft mobile:build --android` | [Mobile apps (iOS and Android)](#mobile-apps-ios-and-android) |
| **Mobile — HarmonyOS** | A small native ArkTS shell with a web view for Huawei phones and tablets. | `kreft new app --harmony`, then `kreft harmony:build` | [HarmonyOS apps](#harmonyos-apps) |

- The backend never runs inside a desktop or phone app: it runs on your computer or a server, and the app reaches it with `--api-url` (or `PUBLIC_API_URL` in `.env`).
- Combine flags for one project that targets several platforms, for example `kreft new app --mobile --tauri`. `--desktop` defaults to `--tauri` (use `--electron` to choose Electron).
- To add Kreft to an **existing** Laravel (PHP, [Rust](#laravel-for-rust) or [Go](#laravel-for-go)) or WordPress project instead of creating a new standalone app, run `kreft init` inside that project. See [Laravel and WordPress integrations](#laravel-and-wordpress-integrations).

### How the docs are organised

1. **Start here** gets a project running.
2. **The Kreft language** is everything in the browser.
3. **Backend** is everything on the server.
4. **Tooling** covers the command line, building and deploying, and **Platforms** covers desktop, phone and (soon) TV apps.
5. **Security** and **Reference** are for checking details.

> [!NOTE]
> Some chapters mention a few tools by name only (for example `kreft make:model`). Run `kreft list` to see every command that your installed version has.

### Table of contents

- [Start here](#start-here): [Introduction](#introduction) · [Installation](#installation) · [Using Kreft with Bun](#using-kreft-with-bun) · [Your first app](#your-first-app) · [Project structure](#project-structure)
- [The Kreft language](#the-kreft-language): [Components and the .kreft file](#components-and-the-kreft-file) · [Templates and directives](#templates-and-directives) · [Props, events and slots](#props-events-and-slots) · [Sharing state](#sharing-state) · [Saving data in the browser](#saving-data-in-the-browser) · [Router and layouts](#router-and-layouts) · [Fetching data](#fetching-data) · [Forms and validation](#forms-and-validation) · [Internationalization and RTL](#internationalization-and-rtl) · [Using Kreft from JavaScript](#using-kreft-from-javascript)
- [Backend](#backend): [Routing](#routing) · [Controllers and requests](#controllers-and-requests) · [Models and the database](#models-and-the-database) · [Migrations, seeders and factories](#migrations-seeders-and-factories) · [Authentication](#authentication) · [Middleware](#middleware) · [Queues, mail, cache and files](#queues-mail-cache-and-files) · [Real-time: broadcasting and channels](#real-time-broadcasting-and-channels) · [Configuration](#configuration) · [Testing](#testing) · [Laravel and WordPress integrations](#laravel-and-wordpress-integrations) · [Supabase, Firebase and BaaS backends (Web, Mobile & Desktop)](#supabase-firebase-and-baas-backends-web-mobile--desktop)
- [Tooling](#tooling): [Command line](#command-line) · [Developer tools](#developer-tools) · [Editor plugins](#editor-plugins) · [Build and deploy](#build-and-deploy) · [TypeScript](#typescript) · [Vite, Electron and Tauri](#vite-electron-and-tauri) · [One codebase. Every screen.](#one-codebase-every-screen) · [Desktop apps with Electron](#desktop-apps-with-electron) · [Desktop apps with Tauri](#desktop-apps-with-tauri) · [Desktop configuration](#desktop-configuration) · [HarmonyOS apps](#harmonyos-apps) · [Mobile apps (iOS and Android)](#mobile-apps-ios-and-android) · [How to Use Mobile UI, Elements and Edge](#how-to-use-mobile-ui-elements-and-edge) · [Mobile Starters, Offline SQLite and Instant Preview](#mobile-starters-offline-sqlite-and-instant-preview) · [Mobile Performance, Tree-Shaking and Slim APKs](#mobile-performance-tree-shaking-and-slim-apks) · [Kreft Mobile vs. NativePHP Mobile](#kreft-mobile-vs-nativephp-mobile) · [TV apps](#tv-apps) · [Packages](#packages) · [Built for AI agents](#built-for-ai-agents) · [MCP for AI agents](#mcp-for-ai-agents) · [Running `kreft dev` outside a project](#running-kreft-dev-outside-a-project) · [Kreft Shield](#kreft-shield) · [Memory watchdog](#memory-watchdog)
- [Security](#security-3): [Security overview](#security-overview) · [Production checklist](#production-checklist) · [Known limits](#known-limits)
- [Reference](#reference): [Environment variables](#environment-variables) · [API cheat sheet](#api-cheat-sheet) · [Compared with other frameworks](#compared-with-other-frameworks) · [Coming from Vue](#coming-from-vue) · [Glossary](#glossary) · [Credits](#credits)

## Installation

### Requirements

| You need | Why |
|---|---|
| [Node.js](https://nodejs.org) **22.5 or newer** (or [Bun](https://bun.sh) **1.1+**) | Runs the `kreft` command, the dev server and the backend. Both Node 22.5+ (`node:sqlite`) and Bun (`bun:sqlite`) give you SQLite with nothing to install. |
| A terminal | macOS Terminal, Windows PowerShell, or any Linux shell. |
| A modern browser | Chrome, Edge, Firefox or Safari. |
| MySQL, PostgreSQL or Redis | Only if you choose them. SQLite needs nothing. |

Check your Node version:

```bash
node --version      # v22.5.0 or higher
```

### Install the command

Always ask npm for the newest version with `@latest`. Pick one way.

**1. Once, for every project (recommended).** The `kreft` command then works in any folder. Kreft is a developer tool: install it globally with `npm i -g kreftjs`:

```bash
npm install -g kreftjs@latest
```

**2. Inside one project.** The version is saved in the project's `package.json`, so everyone who clones the project, your server and your CI get the same one:

```bash
npm install -D kreftjs@latest
npx kreftjs dev
```

**3. Without installing anything.** `npx` downloads Kreft, runs it and forgets it. Good for trying it out:

```bash
npx kreftjs@latest new my-app
```

> [!NOTE]
> The scripts of a new project (`npm run dev`, `build`, `serve` …) call `kreftjs`. With way 1 that is the global command. With way 2, npm finds it in the project's `node_modules` by itself. On a server where it is not installed globally, run `npm install -D kreftjs@latest` in the project before `npm run build` or `npm run serve`.

### Check that it works

```bash
kreft --version     # for example 0.1.20
kreft about         # Kreft and Node.js versions, this project's settings and drivers
kreft list          # every command your version has
```

`kreftjs` is a longer name for the same command; both work.

### Set up your editor

```bash
kreft vscode
```

installs colors, snippets and Emmet for `.kreft` files in VS Code and the editors built on it (Antigravity, Cursor, Windsurf, VSCodium). Restart the editor afterwards.

Other editors have their own plugin, each with Emmet (`ul>li*3` in `<view>`, `m10` in `<style>`):

```bash
kreft editor sublime      # Sublime Text
kreft editor zed          # Zed
kreft editor jetbrains    # WebStorm, PhpStorm, IntelliJ IDEA, PyCharm, Android Studio ...
kreft editor vim          # Vim and Neovim
```

`kreft editor` alone lists them. [Editor plugins](#editor-plugins) has one part per editor: what you get, how to install it, and how to download the plugin as a file.

### Update

```bash
npm install -g kreftjs@latest      # the command (or: npm install -D kreftjs@latest inside a project)
cd my-app
kreft update --check       # what would change
kreft update --core        # refresh this app's kreftjs.js and type files, and a phone app's kreftjs-native.js (backup in .kreft/backup/)
```

Every app has its own copy of the browser runtime, `frontend/kreftjs.js`. Updating the command does not touch it, so an existing app keeps its old version until you run `kreft update --core` inside it (which also refreshes `frontend/kreftjs-native.js` in a phone app). Backups are written to `.kreft/backup/` (for example `.kreft/backup/frontend/kreftjs.js`), never to `frontend/`; a `.bak` left by an older update is moved there as `.older`, not deleted, and the update message says where the backup is.

### With a bundler (ES module)

The package also ships the runtime as an ES module, `kreftjs.mjs`. Bundlers (Vite, esbuild, Rollup, webpack) and `import` in Node pick it by themselves; `require('kreftjs')` and `<script src="kreftjs.js">` keep the classic file:

```js
import Kreftjs, { state, app, router } from 'kreftjs'   // named exports are the same as Kreftjs.state, Kreftjs.app…
```

It is the same runtime: it still sets `window.Kreftjs`, and when `kreftjs.js` was already loaded with a `<script>` tag it reuses that copy, so state is never split between two copies. The runtime is one file, so a bundler keeps all of it (about 47 kB gzipped); `package.json` marks it as having side effects (`sideEffects`) because it sets `window.Kreftjs` when it loads.

### Uninstall

```bash
npm rm -g kreftjs
```

### Working on Kreft itself

Run `npm link` inside the Kreft folder. The `kreft` command then runs that folder's code, and every edit shows at once. Undo it with `npm unlink -g kreftjs`.

The two books are made from Markdown: `npm run book` writes `book/kreft-book-ar.docx` from `book/ar/` (in the order of its index, `book/ar/README.md`) and `book/kreft-book-en.docx` from this manual, with the version of `package.json` on the cover. `npm run book -- ar` (or `en`) makes only one. A chapter file that the index does not list stops it.

The phone chapters are also documents of their own: `npm run book -- mobile` writes `book/kreft-mobile-en.docx` from `docs/MOBILE.md` and `book/kreft-mobile-ar.docx` from `book/ar/19-mobile.md`. `npm run book` writes those two as well.

The browser extension guide in Arabic is a Word file too: `npm run book:extension` writes `book/kreft-extension-ar.docx` from `docs/EXTENSION_AR.md`, and `npm run book` writes it as well.

### If something goes wrong

| What you see | What to do |
|---|---|
| `command not found: kreftjs` | npm's global folder is not on your `PATH`. Run `npm config get prefix`, add its `bin` folder to `PATH`, and open a new terminal. |
| `EACCES: permission denied` while installing | Do not use `sudo`. Install Node with [nvm](https://github.com/nvm-sh/nvm), or run `npm config set prefix ~/.npm-global` and add `~/.npm-global/bin` to `PATH`. |
| `SQLite needs Node.js 22.5 or newer` | Update Node.js. `node --version` must show 22.5.0 or higher. |
| A new project shows `Missing APP_KEY` or a database error on the first run | Run `kreft mobile:setup` (or `kreft mobile:dev`, which does it): it creates `.env` and the key, links storage and migrates. |
| The phone shows an old version of your app after you rebuilt | An older build registered a service worker that keeps serving cached files. New builds remove it by themselves, but a phone that already has it may need the app's data cleared once (Android: *App info → Storage → Clear data*, or `adb shell pm clear com.example.yourapp`) or the app uninstalled and installed again. |
| `kreft --version` shows an old number | Another copy comes first on your `PATH`. Run `which -a kreftjs` (Windows: `where kreftjs`) and remove the old one. |
| PowerShell says "running scripts is disabled" (Windows) | Run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`, or use Command Prompt. |
| The browser shows a blank page or "Not found: /" | Run `kreft dev` from the project's top folder (the one with `frontend/` and `backend/`). The dev server serves `frontend/`. |

Next: [Your first app](#your-first-app).

## Using Kreft with Bun

Kreft supports [Bun](https://bun.sh) (`>= 1.1`) out of the box as a fast alternative runtime alongside Node.js 22.5+.

### Create a Bun project

```bash
bunx kreftjs@latest new my-app --bun
cd my-app
bun install
bun run dev
```

Passing `--bun` configures `package.json` with:
- `"start": "bun server.js"`
- `"engines": { "bun": ">=1.1", "node": ">=22.5" }`

### Supported commands under Bun

| Command | What it does |
|---|---|
| `bun run dev` | Starts the Kreft dev server with hot reload and auto-migrations. |
| `bun run build` | Builds `dist/` and `deploy/` cleanly (automatically avoids `esbuild.transformSync` worker deadlocks under Bun). |
| `bun run migrate` / `bun run db:seed` | Runs SQLite migrations and seeders using Bun's built-in `bun:sqlite` driver. |
| `bunx kreft check --fix --json` | Static-checks `.kreft` templates and ESM/TS backend files safely in memory via `Bun.Transpiler` without executing user code. |
| `bunx kreft map --json` | Generates the compact project map for developers and AI agents. |

> [!NOTE]
> `bun.lock` and `bun.lockb` are automatically treated as private files by `kreft dev`, `kreft serve`, and `kreft build`, so they are never served over HTTP or copied into `dist/`.

## Your first app

Create a project, move into it and start the development server:

```bash
kreft new my-app            # asks: JavaScript or TypeScript?
cd my-app
npm run dev
```

Pass `--js` or `--ts` to skip the question, and `--db sqlite` or `--ui tailwind` (also `daisyui`, `bootstrap`, `bulma`, `pico`) to start with a database or a CSS library. In an existing app, run `kreft add daisyui` to add DaisyUI 5 + Tailwind CSS 4 for short semantic classes (`btn btn-primary`, `card`, `badge`, `input`, `modal`).

Options can be combined. For example, a Bootstrap app without login pages:

```bash
kreft new app-name --ui bootstrap --no-auth
```

More examples:

```bash
kreft new shop --db mysql --ts          # TypeScript, with a MySQL database
kreft new site --ui tailwind --no-auth  # Tailwind, no sign-in
kreft new site --ui daisyui             # DaisyUI 5 + Tailwind 4 short semantic classes (or: kreft add daisyui)
kreft new desk --electron               # with desktop-app support
kreft new desk --tauri                  # desktop app with small installers (needs Rust)
kreft new phone --harmony               # HarmonyOS app (Huawei, needs DevEco Studio)
```

> [!NOTE]
> Write the option values exactly: `bootstrap` (not `bootstap`), `tailwind`, `bulma` or `pico`. Any other value stops with a message that lists the allowed ones.

A new app opens on its **first page**: a blueprint sheet with a live "Hello, world." card and a top navbar (Home, Docs, Log in / Sign up, and a dark/light toggle). The sign-in pages use the same blueprint: login, registration, password reset, email verification, a profile and an admin area. `kreft new` asks whether you want authentication; pass `--auth` or `--no-auth` to skip the question. `--no-auth` starts a plain site with the first page, the error monitor and the tests (and the Todos example with `--db`), with no users table, sessions or sign-in pages. A new app does **not** include a welcome tour or a copy of this manual; every Documentation link opens https://kreftjs.com/docs.

Open the address the terminal shows (normally `http://localhost:8000`). If that port is busy, the next free one is used.

The new project already has a working login page. `npm run dev` creates the tables and a test user, **test@example.com** with the password **password**. Emails (verify, reset) are printed in the terminal until you set `MAIL_URL`.

> [!WARNING]
> The test user is for local development only. Delete it, or never run `--seed` against a real database.

### The smallest possible app

You can use Kreft without any project at all. An app is an HTML page plus `.kreft` files:

```html
<!-- index.html -->
<div id="app"></div>
<script src="kreftjs.js"></script>
<script>
  Kreftjs.app('App.kreft').mount('#app')
</script>
```

```html
<!-- App.kreft -->
state name = 'World'

<view>
  <h1>Hello {name}</h1>
  <input k-model="name">
</view>
```

> [!WARNING]
> `.kreft` files need a web server. Browsers refuse to load files from `file://`, so always open your app through `npm run dev` or any other server.

## Project structure

`kreft new` creates two folders that never mix: `frontend/` is what browsers receive, `backend/` is the server and is never reachable over HTTP.

```text
my-app/
├── frontend/
│   ├── index.html          entry point
│   ├── App.kreft             root component and router container
│   ├── routes/web.kreft      page routes
│   ├── layouts/            app.kreft (signed in), guest.kreft (sign-in pages)
│   ├── pages/              one .kreft file per screen, auth/ for sign-in pages
│   ├── components/         reusable pieces
│   ├── ui.css              the design system
│   └── tests/              component tests
├── backend/
│   ├── config/             app.js, auth.js, database.js, redis.js, session.js
│   ├── app/
│   │   ├── Http/           Controllers, Middleware, Requests, Resources
│   │   ├── Models/         User, PersonalAccessToken
│   │   └── Auth/           session helpers
│   ├── database/           migrations, seeders, factories
│   └── routes/             api.js, auth.js, console.js
├── .env                    secrets and settings (never commit it)
├── package.json
└── kreftjs.config.json         CLI options
```

### Why the two folders matter

- `kreft dev` and `kreft build` serve only `frontend/`. The `backend/` folder, database files and `.env` have no web address.
- On macOS and Linux `kreft new` gives `backend/` and `.env` permissions that only the owner can read.
- Files such as `.env`, `*.db`, `*.pem`, `package.json` and `kreftjs.config.json` are refused even if requested by name.

### Adding a CSS library

Any CSS library works. Add its `<link>` to `index.html`, or install it and import the file from a `.kreft` file; it becomes a `<link>` added once, and `kreft build` copies it (with its fonts and images) into `dist/vendor/`.

```html
import 'bootstrap/dist/css/bootstrap.min.css'   // npm i bootstrap
import './theme.css'                            // your own file, next to this .kreft file
```

### npm packages in the browser

Install a package with `kreft add`, then import it in any `.kreft` file:

```bash
kreft add dayjs nanoid lodash
kreft add -D esbuild      # once per project: it prepares packages for the browser
```

```html
import dayjs from 'dayjs'
import { nanoid } from 'nanoid'

state id = nanoid()

<view>
  <p>{dayjs().format('YYYY-MM-DD')}</p>
</view>
```

`kreft dev` serves each package as one browser-ready file and tells the browser where it is with an import map. Old-style packages (`module.exports`, such as lodash) work too.

# The Kreft language

## Components and the .kreft file

A `.kreft` file has three parts:

1. **The script**: everything outside `<view>` and `<style>`. Each line starts with a keyword.
2. **`<view>`**: the HTML of the component.
3. **`<style>`** (optional): CSS. Add `scoped` so it applies only to this component.

### Keywords

| Keyword | Example | Meaning |
|---|---|---|
| `state` | `state count = 0` | A value that can change. When it changes, the view updates. |
| `derive` | `derive double = count * 2` | A value calculated from other values. It updates by itself. |
| `action` | `action add(n) { count += n }` | A function you call from the view or from other actions. |
| `when` | `when count > 10 { … }` | Runs the block each time the condition becomes true. |
| `watch` | `watch count { … }` | Runs each time the value changes. Inside, `value` is the new value and `old` the previous one. `watch query after 300ms { … }` waits until the value has stopped changing for that long (`, at most 5 seconds` sets the longest wait). |
| `every` / `after` | `every 30 seconds { … }` | Runs the block again and again / once after that time, while the component is on the screen. See [Timers](#timers-every-and-after). |
| `on` | `on ready { … }` | Lifecycle: `on start`, `on ready`, `on update`, `on show`, `on hide`, `on destroy`. |
| `prop` | `prop start = 0` | A value the parent passes in. The value after `=` is the default. |
| `event` | `event save, remove` | Events this component sends to its parent with `send('save', data)`. |
| `use` | `use cart` | Use a shared store. `use mouse = trackMouse()` uses shared logic from a `.js` file. |
| `shared` | `shared settings = { theme: 'dark' }` | Like `state`, and shared with everything inside this component (the same as `state` + `share`). |
| `share` / `receive` | `share theme = 'dark'` | Give a value to everything inside this component / take a value a parent shared. |
| `import` | `import Card from './Card.kreft'` | Use another component or a JavaScript module. |
| `saved` | `saved todos = []` | Like `state`, but kept in `localStorage` (`as 'key'` to share across components). |
| `session` | `session step = 1` | Like `saved`, but kept in `sessionStorage` until the tab closes. |
| `secure` | `secure token = '' as 'auth.token'` | A secret. In an Expo app it is kept in the iOS Keychain / Android Keystore; in a browser it is kept in memory only (gone on reload), never in localStorage. See [Secrets](#secrets-secure). |
| `query` | `query search = ''` | Like `state`, synced two-way with `?search=` in the URL (`as 'q'` optional). |
| `load` | `load users = api.get('/api/users')` | Loads data and gives `users.data`, `users.loading`, `users.error`, `users.reload()`. |

Inside the script you use names **directly**: write `count++`, not `this.count++`.

### A complete example

```html
<!-- TodoPage.kreft -->
state todos = []
state text = ''

derive remaining = todos.filter((t) => !t.done).length

action add() {
  if (!text.trim()) return
  todos.push({ id: Date.now(), text, done: false })
  text = ''
}

action clearDone() {
  todos = todos.filter((t) => !t.done)
}

when todos.length && remaining === 0 {
  bus.send('toast', 'All done!')
}

<view>
  <form @submit.prevent={add}>
    <input k-model="text" placeholder="New todo">
  </form>
  <label k-each="todo in todos" k-key="todo.id">
    <input type="checkbox" k-model="todo.done"> {todo.text}
  </label>
  <p>{remaining} left · <button @click={clearDone}>Clear done</button></p>
</view>
```

### Good to know

- An `action` that uses `await` becomes async automatically.
- A line that does not start with a keyword is normal JavaScript (`let timer`, `const max = 10`). Your actions can use it, but the view cannot. Use `state`, `derive` or `action` for anything the view needs.
- Every Kreft function is available in the script: `bus`, `store`, `signal`, `watch`, `tick`, `send`, `props`, `$route`, `$router`.
- Errors name the file and line, for example `"state" needs a name, like: state count = 0 (Bad.kreft, line 3)`.

### Lifecycle

| Hook | Runs |
|---|---|
| `on start` | Before the component is shown. Good for first data. |
| `on ready` | The component is on the screen. |
| `on update` | After the view changed. |
| `on show` / `on hide` | A [kept](#keep-and-wait) component comes back / is put away. |
| `on destroy` | The component is being removed. Clean up here. |

### Timers: `every` and `after`

```html
every 30 seconds { posts.reload() }
after 3 seconds { message = '' }
```

`every` runs the block again and again, `after` runs it once. They start when the component is on the screen and stop by
themselves when it goes, so there is no `setInterval` to clear and no timer left running on another page. A [kept](#keep-and-wait)
component's `every` rests while it is put away. Neither runs while a page is drawn on the server.

The time is a number or a name with a unit: `ms`, `seconds` (`s`, `sec`), `minutes` (`m`, `min`) or `hours` (`h`):
`every 500ms`, `after 1.5 seconds`, `every refresh minutes` (a space between a name and its unit), `after (tries * 2) seconds`,
or one unit alone, as you would say it: `every second`, `every minute`, `every hour`.

An `every` whose block is still running (a slow request) skips that turn instead of starting again on top of itself. A time
that is not a number does not run (with a warning), `every` waits at least 10 ms, and a wait longer than a browser timer
allows (about 24.8 days) is capped.

To wait until someone stops typing, put `after` on a `watch`:

```html
state query = ''
watch query after 300ms { posts.reload() }
```

The block runs once the value has stopped changing for 300 ms; `old` is the value from before the changes.

For a value that may keep changing for a long time (a draft someone is writing), add the longest wait:

```html
state draft = ''
watch draft after 1 second, at most 5 seconds { api.put('/api/draft', { text: draft }) }
```

The block runs one second after the typing stops, and never later than five seconds after the first change, even if the
typing goes on; then the next change starts the wait again.

A run still waiting when the component goes away (the visitor opens another page) runs at that moment, so the last change
is not lost. It never runs while a page is drawn on the server. Closing the browser tab is not a component going away:
nothing runs then, so keep the wait short for anything that saves.

Use `watch … after` for search boxes, filters, checks while typing and saving drafts. For data the page needs when it opens
use `load`, and for work that must happen days later use the server (`schedule:`), since a browser timer lives only while
the page is open.

### Ownership: what a component starts, it stops

As in Rust, where a value is dropped when its owner goes away, what a component's script starts belongs to the component.
When the component goes away (the visitor opens another page), Kreft stops it, so nothing keeps running for a page that is
gone and nothing keeps its state in memory:

```html
state price = 0
setInterval(async () => { price = await api.get('/api/price') }, 5000)   stops with the component
const socket = new WebSocket('wss://example.com/live')                   closed with the component
```

| Started in a `.kreft` script                                           | Stopped with                     |
| ---------------------------------------------------------------------- | -------------------------------- |
| `setInterval`, `setTimeout`                                            | `clearInterval` / `clearTimeout` |
| `requestAnimationFrame`                                                | `cancelAnimationFrame`           |
| `new WebSocket`, `new EventSource`, `new BroadcastChannel`             | `close()`                        |
| `new Worker`                                                           | `terminate()`                    |
| `new ResizeObserver`, `new MutationObserver`, `new IntersectionObserver` | `disconnect()`                 |
| `fetch(…)`, `api.get(…)`, `api.post(…)` and the other `api` calls      | aborted                          |
| desktop: `kreftDesktop.on(…)`, `onMenu`, `onTray`, `onShortcut`, `onUpdate`, `onDeepLink` … (Electron and Tauri) | the function each returns |
| phone: `native.on(…)` or `Kreftjs.native.on(…)`, `native.position.watch(…)`, `native.pushBack(…)` | the function each returns |

**On the desktop and the phone.** A desktop or phone listener returns a function that stops it, and Kreft calls that
function when the component goes away, so a page that listens for a menu click, the app coming back (`resume`) or the
phone's position stops listening when it is left. A listener you stopped yourself is not stopped twice. In an
**Expo** app the same goes for `setInterval`, `setTimeout`, `requestAnimationFrame`, `fetch`, `api` and
`new WebSocket` in a screen's script: they stop when the screen is removed (a kept tab that is only hidden keeps them).

You can still stop them yourself earlier; `clearInterval(id)` works as always. A socket is still a `WebSocket`
(`socket instanceof WebSocket`, `WebSocket.OPEN`). Something started after the component is gone, for example after an
`await` that finished once the visitor had left, does not start, and the console says so.

A request is cancelled even when it was started by a click, after an `await`: when the visitor leaves the page before the
answer comes, the server's answer is not waited for. The `await` then fails, as an aborted `fetch` does: with an
`AbortError` for `fetch`, and with an `ApiError` whose `cancelled` is `true` for `api`. Kreft does not report a
cancelled request as an error (no `load failed` warning, nothing in the console). A request's own `signal` still works:

```html
const stopper = new AbortController()
fetch('/api/search?q=' + query, { signal: stopper.signal })   stops with stopper.abort() or with the component
```

For the rare timer that must outlive its component, use the browser's own: `window.setInterval(…)`. A listener on `window`
or `document` is not stopped for you: remove it in `on destroy { … }`.

**The leak finder.** While `kreft dev` runs, Kreft also watches what code outside the script starts (an imported `.js`
file, a library): listeners on `window` and `document`, and intervals, added while a component is set up or in its
`on ready`. If one is still there after the component goes away, the console says which component and what is still
running:

```text
[Kreft warn] Clock was removed, but it left this running:
  - a "resize" listener on window
Stop it in `on destroy { … }`, or start it in the component's .kreft script, where Kreft stops it for you.
```

`Kreftjs.leaks()` returns the same list (`[{ component, what }]`), for a test that opens and leaves a page. A built app
never runs the leak finder.

## Templates and directives

### Showing values

```html
<h1>Hello {name}</h1>
<p>{count} items · total {total.toFixed(2)}</p>
<p>{isAdmin ? 'Admin' : 'User'}</p>
```

Values are always escaped, so they are safe to show. To show a literal `{`, write `\{` (or `{ "{ text }" }`).
`&#123;` does not work: the browser turns it back into `{` before Kreft reads the page.

A `{ }` that is not a complete expression, like `{user.name(}`, is shown as it was written, and the console says which
one it is; the other `{ }` around it still work. `kreft check` finds it with its line before you open the page.

### Attributes

```html
<img src={user.photo} alt={user.name}>         <!-- the value as it is -->
<button disabled={count === 0}>Reset</button>   <!-- false removes the attribute -->
<div class="card {active ? 'on' : ''}">         <!-- build a text -->
<a href="/users/{user.id}">Profile</a>
```

`:class` and `:style` also accept objects: `:class="{ done: todo.done }"`.

### Events

```html
<button @click={add}>Add</button>
<button @click="add(5)">Add 5</button>
<input @input="search($event.target.value)">
<form @submit.prevent={save}>
<input @keyup.enter={send}>
```

Modifiers: `.prevent` `.stop` `.self` `.once` `.capture` `.passive`. Keys: `.enter` `.esc` `.space` `.tab` `.up` `.down` `.ctrl` `.shift` `.alt` `.meta` `.exact`.

### Directives

| Directive | What it does |
|---|---|
| `k-if` / `k-elif` / `k-else` | Adds or removes the element. |
| `k-match="value"` + `k-case` / `k-default` on its children | Shows the child whose `k-case` equals the value. See [Choosing with k-match](#choosing-with-k-match). |
| `k-each="item in list"` + `k-key="item.id"` | Repeats the element. Also `(item, i) in list`, `(value, key) in object`, `n in 10`. |
| `k-model="name"` | Two-way binding for input, textarea, select, checkbox and radio. Modifiers `.trim` `.number` `.lazy`. |
| `k-show` | Hides with CSS instead of removing. |
| `k-text` / `k-html` | Sets text, or HTML. `k-html` is cleaned of scripts and event handlers, but only bind HTML you trust. |
| `k-ref="box"` | Gives you the element: `state box = null` receives it. |
| `k-skip` | Leaves the element as it is (for code samples that contain `{ }`). |
| `k-once` | Draws the element once and never updates it. |
| `k-memo="[a, b]"` | Updates the element only when `a` or `b` changes. |
| `k-animate="fade"` | Animates the element when it comes and goes. |
| `<template k-if>` / `<template k-each>` | Groups elements without a wrapper. |
| `<kreft-component :is="name">` | Shows a component chosen while the app runs. |
| `<kreft-portal to="body">` | Renders content somewhere else (modals, toasts). |

### Loops

```html
<ul>
  {for user in users key user.id}
    <li>{user.name}</li>
  {empty}
    <li>No users yet</li>
  {/for}
</ul>
```

- `key user.id` is optional; it lets Kreft keep and move the right rows.
- `{empty}` is optional and shows when the list is empty.
- `{for (user, i) in users}` or `{for user, i of users}` gives the index, `{for (value, key) in object}` walks an object, `{for n in 5}` counts 1 to 5.
- Loops work with pipes too: `{for u, i of users | search:q | sortBy:'name.asc'}`.
- `k-each` on an element does the same: `<li k-each="user in users" k-key="user.id">`.
- In a table, the line breaks and indents between the cells of a `{for}` row are not copied into each row (they would cost memory in every row). A table does not draw them anyway; if your CSS makes cells inline blocks (`td { display: inline-block }`), space them with a margin, not with blank text.
- A plain event in a row (`@click="select(row.id)"`, with no modifier) is heard once for the whole list, by the element the rows go into, instead of by one listener on each row. Your handler runs as before: before the handlers of the list's element and its parents, with `$event.currentTarget` set to the row's element, and `$event.stopPropagation()` stops the ones above it. It runs in the capture phase of the list's element, so `$event.eventPhase` is 1, and a row element that was removed from the page no longer runs it when code calls its `click()`. If a row has a modifier on an event (`@click.stop`), all its listeners of that event stay on its elements. The first row of a list always keeps its own listeners.
- When an input uses both `k-model` and `@input` or `@change`, Kreft updates the bound state **before** running your handler so you always read the new value immediately.

### Conditions: `{if}`

```html
{if user.admin}
  <a href="/admin">Admin</a>
{elif user}
  <p>Welcome, {user.name}</p>
{else}
  <kreft-link to="/login">Log in</kreft-link>
{/if}
```

The same as `k-if`, `k-elif` and `k-else`, written like `{for}`: one branch is shown, and it follows the state. `{elif}` and
`{else}` are optional, `{else}` comes last, and every `{if}` needs its `{/if}`. `{if}` and `{for}` can be inside each other.

### Animations

```html
<p k-if="open" k-animate="fade">Hello</p>
<div k-show="menu" k-animate="slide">…</div>

<ul>
  {for item in items key item.id animate slide}
    <li>{item.name}</li>
  {/for}
</ul>
```

`k-animate` works with `k-if`, `k-show`, loops, `<kreft-component>` and `<kreft-view>` across Web, Mobile (iOS/Android), Tablets & Foldables, Desktop (Tauri/Electron), and TV. Ready-made presets: `fade`, `slide`, `slide-up`, `slide-down`, `slide-left`, `slide-right`, `scale`, `zoom`, `pop`, `spring`, `flip`, `blur`, `sheet`, `pulse`, `shake`.

You can also trigger animations from JavaScript with `Kreftjs.animate`:

```js
await Kreftjs.animate.run(box, 'shake', { duration: 360 })
await Kreftjs.animate.stagger('.card', 'slide-up', { stagger: 45 })
const handle = Kreftjs.animate.spring(0, 100, (v) => { progress = Math.round(v) })
Kreftjs.animate.register('spin-in', [{ opacity: 0, transform: 'rotate(-12deg)' }, { opacity: 1, transform: 'none' }])
Kreftjs.animate.setEnabled(false) // respects prefers-reduced-motion: reduce automatically
```

Your own animation is CSS with these classes (replace `name`):

| Class | When |
|---|---|
| `name-in` | The whole time it comes in (put the `transition` here). |
| `name-in-from` | The first moment: where it comes from. |
| `name-out` | The whole time it goes out. |
| `name-out-to` | Where it goes to. |
| `name-move` | A list item moving to its new place. |

```css
.drop-in, .drop-out { transition: all .3s ease }
.drop-in-from { opacity: 0; transform: translateY(-30px) }
.drop-out-to  { opacity: 0; transform: translateX(60px) }
```

- Kreft waits for the longest `transition` or `animation` before removing the element.
- `k-animate.after` lets the old element leave before the new one comes in.
- Nothing animates when the page first opens; add `.first` to animate then too.

### Faster views

Kreft already changes only the exact text or attribute that changed. For very large pages:

```html
<footer k-once>Opened at {openedAt}</footer>

{for row in rows key row.id}
  <tr k-memo="[row.id === selected]" class={row.id === selected ? 'on' : ''}>…</tr>
{/for}
```

With `k-memo`, picking another row redraws two rows, not all of them.

### Your own directives

```js
app.directive('focus', {
  ready(el, binding) { el.focus() },
  update(el, binding) {},
  destroy(el, binding) {},
})
```

```html
<input k-focus>
<div k-tooltip:top={message}></div>   <!-- binding.arg = 'top', binding.value = message -->
```

### Choosing with k-match

When one value decides what to show, `k-match` reads better than a chain of `k-if` / `k-elif`:

```html
<div k-match="status">
  <b k-case="'ok'">Done</b>
  <i k-case="'wait', 'queued'">Waiting</i>
  <u k-default>Unknown</u>
</div>
```

- The comparison is strict (`===`). Several values in one `k-case` (separated by commas) mean "one of these".
- Only the first matching case shows. `k-default` shows when none match; put it last.
- The children are turned into `k-if` / `k-elif` / `k-else`, so components, `<template>` and `k-animate` work on them as usual.

### Pipes

Pass a value through a pipe with `|` to format it, instead of calling helper functions in the view:

```html
<p>{price | currency:'EUR'}</p>
<p>{createdAt | ago}</p>
<p>{title | capitalize | truncate:30}</p>
<a title={name | upper}>{tags | join:' · '}</a>
```

- Arguments follow a colon (`truncate:30`, `currency:'EUR'`) or sit in parentheses (`number(2)`). Pipes run left to right.
- `||`, `|=` and a `|` inside a string, a regular expression or brackets are not pipes.
- Numbers, currency and dates follow the app's language (`Kreftjs.locale`).

| Pipe | Result |
|---|---|
| `upper` `lower` `capitalize` `trim` | Text case and spaces. |
| `truncate:n` | Cuts text to `n` characters and adds `…`. |
| `currency:'USD'` | `$1,234.50`, in the current language. |
| `number:digits` `percent:digits` | `1,234.5`, `45%` (0.45). |
| `date:'short'` `time` | `short`, `medium` (default), `long`, `full`; or an `Intl.DateTimeFormat` options object. |
| `ago` | `3 hours ago`, `in 2 days`. A date like `2026-11-05 15:39:58` from the Kreft database is read as UTC. |
| `bytes` | `1.5 KB`. |
| `json` | Pretty-printed JSON, for debugging. |
| `fallback:'n/a'` | The value, or the fallback when it is empty. |
| `join:sep` `first` `last` `slice:a:b` `reverse` `sortBy:'key':'desc'` `count` | Lists. |

**Your own pipe.** Any function in the component works as a pipe, and wins over a built-in with the same name:

```html
const wrap = (value, left = '«', right = '»') => left + value + right

<view><p>{name | wrap}</p> <p>{name | wrap:'[':']'}</p></view>
```

For the whole app: `Kreftjs.pipe('shout', (value) => String(value).toUpperCase() + '!')`.

> `a | b` used to be a bitwise OR. In a view it is now a pipe; write bit operations inside a function in the script.

## Props, events and slots

### Using a component

Register it once by its path, or import it where you need it:

```js
Kreftjs.app('App.kreft')
  .component('UserCard', 'components/UserCard.kreft')
  .mount('#app')
```

```html
import UserCard from './UserCard.kreft'

<view>
  <user-card name="Alice Smith" age={30}></user-card>
</view>
```

In the view, write component names in **kebab-case** (`<user-card>`).

### Props: parent to child

```html
<!-- UserCard.kreft -->
prop name
prop age = 0
prop admin = false

<view>
  <div class="card">{name} ({age}) <b k-if="admin">admin</b></div>
</view>
```

```html
<user-card name="Alice Smith" age={30} admin></user-card>
```

The default's type decides how plain text attributes are read: `age="30"` becomes the number `30`, and `admin` with no value becomes `true`. A child cannot change a prop; send an event instead.

### Typed props

Write the type the way TypeScript does. A wrong value, or a missing required prop, warns while you develop (in `kreft dev` and in a built app's console):

```html
prop tone: 'info' | 'warn' = 'info'   // only these values; 'info' when not given
prop label: string                     // required: leaving it out warns
prop count?: number                    // optional
prop items: string[] = []
prop onSave: (id: number) => void
```

- Checked: `string` `number` `boolean` `null` `undefined` `object` `Date`, `T[]`, functions, literal values (`'sm'`, `3`, `true`) and unions of them. Your own type names (`User`), `any` and `unknown` are not checked.
- A prop is required when it has no default, no `?` and its type has no `null` / `undefined`.
- `number`, `boolean` and `string` also decide how a plain attribute is read: `count="5"` becomes `5`.


### Events: child to parent

```html
<!-- TodoItem.kreft -->
prop todo
event remove

<view>
  <li>{todo.text} <button @click="send('remove', todo.id)">✕</button></li>
</view>
```

```html
<!-- parent -->
action removeTodo(id) { todos = todos.filter((t) => t.id !== id) }

<view>
  <todo-item k-each="t in todos" k-key="t.id" todo={t} @remove={removeTodo}></todo-item>
</view>
```

### `k-model` on a component

```html
<!-- Toggle.kreft -->
prop modelValue = false
event update:modelValue

<view>
  <button @click="send('update:modelValue', !modelValue)">{modelValue ? 'On' : 'Off'}</button>
</view>
```

```html
<toggle k-model="darkMode"></toggle>
```

Named models: `k-model:title="pageTitle"` uses `prop title` and the event `update:title`.

### Slots

```html
<!-- Card.kreft -->
prop items = []

<view>
  <div class="card">
    <header><slot name="header">Default title</slot></header>
    <slot></slot>
    <li k-each="item in items"><slot name="item" item={item}>{item}</slot></li>
  </div>
</view>
```

```html
<card items={users}>
  <template k-slot:header>Users</template>
  <p>Body content</p>
  <template k-slot:item="{ item }"><b>{item.name}</b></template>
</card>
```

### Styles

- `<style>` applies to the whole page.
- `<style scoped>` applies only to this component.
- `.parent :deep(.child)` reaches into child components from scoped CSS.
- Attributes such as `class` that you put on a component tag land on its root element.

### Keep and wait

**Keep** puts a component away instead of removing it. Typed text, scroll position and state are all still there when it returns:

```html
<kreft-component :is="tab" keep></kreft-component>
<kreft-view keep></kreft-view>
<kreft-view keep="5"></kreft-view>   <!-- keep at most 5; the one used longest ago goes -->
```

```html
on show { timer.start() }   <!-- it came back (also the first time) -->
on hide { timer.stop() }    <!-- it was put away -->
```

**Wait** shows a placeholder until everything inside is ready (lazy components, every `load`, every `on start` that awaits):

```html
<kreft-wait>
  <user-profile id={5}></user-profile>
  <p k-waiting>Loading…</p>
  <p k-failed="error">Could not load: {error.message}</p>
</kreft-wait>
```

## Sharing state

| Need | Use |
|---|---|
| Parent to child | `prop` |
| Child to parent | `event` + `send()`, or `k-model` |
| Many components, anywhere | stores: `Kreftjs.store()` + `use` |
| A parent to everything inside it | `share` / `receive` |
| "Something happened" messages | `bus.send()` / `bus.on()` |

### Stores

Create a store once in your page's script:

```js
Kreftjs.store('cart', {
  items: [],
  get count() { return this.items.length },
  get total() { return this.items.reduce((s, p) => s + p.price, 0) },
  add(product) { this.items.push(product) },
})
```

Use it in any `.kreft` file. Every component sees the same data:

```html
use cart

<view>
  <span>Cart: {cart.count} · {cart.total}</span>
  <button @click="cart.add(product)">Add</button>
</view>
```

Every store also has `$patch` (change several values at once), `$reset()` (back to the start) and `$watch(fn)` (runs on every change and stops by itself when the component goes away).

### Shared logic

Logic that many components need goes in a `.js` file as a function. It can use `Kreftjs.state`, `Kreftjs.watch`, `Kreftjs.onDestroy` and the rest:

```js
// logic/mouse.js
export function trackMouse() {
  const pos = Kreftjs.state({ x: 0, y: 0 })
  const move = (e) => { pos.x = e.clientX; pos.y = e.clientY }
  window.addEventListener('pointermove', move)
  Kreftjs.onDestroy(() => window.removeEventListener('pointermove', move))
  return pos
}
```

```html
import { trackMouse } from '../logic/mouse.js'
use mouse = trackMouse()

<view><p>{mouse.x}, {mouse.y}</p></view>
```

### Share and receive

```html
<!-- Layout.kreft -->
shared settings = { theme: 'dark', lang: 'so' }

<!-- any component inside it, however deep -->
receive settings

<view><p>Theme: {settings.theme}</p></view>
```

`shared settings = { … }` is state that this component uses like any `state`, and shares with everything inside it. It is the short way to write:

```html
state settings = { theme: 'dark', lang: 'so' }
share settings = settings
```

A change made anywhere, in the layout or in a component that received it, shows everywhere, also when the whole value is replaced (`settings = { theme: 'light' }`): receivers get a live reference to the state, not the object it held at the start. (With the long form, a receiver keeps the old object when the whole value is replaced; change its fields instead.) `share` on its own gives a value as it is: `share theme = 'dark'` for a value that does not change; for one that changes, use `shared` (or share a `state`). `Kreftjs.app(…).share('key', value)` shares with the whole app.

#### Borrowing: `receive` reads, `receive mut` changes

As in Rust, where `&cart` lets you read and `&mut cart` lets you change, the component that writes `shared cart = …`
owns it. A component that writes `receive cart` borrows it to read; one that also changes it says so with `mut`:

```html
<!-- Layout.kreft: the owner reads and changes it -->
shared cart = { items: [] }

<!-- CartCount.kreft: only reads -->
receive cart
<view><span>{cart.items.length}</span></view>

<!-- AddButton.kreft: changes it, and says so -->
receive mut cart
<view><button @click="cart.items.push(product)">Add</button></view>
```

Reading the file now tells you which components can change the cart, and a change from anywhere else is a mistake you
see. When a component changes something it received read-only (a field, a list's `push`, or the whole value), from its
script or from its template, the console says which component, which value, who owns it and how to fix it:

```text
[Kreft warn] CartCount changes "cart", but it received it read-only (receive cart). Write `receive mut cart` to change
it, or let Layout, which owns it, do the change (an action it shares). A later major version of Kreft will refuse this change.
```

For now the change is still made, so an app written before this rule keeps working; each component and value warns
once. The rule is for what is shared with `shared`; a value given with `share` (`share theme = 'dark'`) is received
as it is. `receive mut cart = []` takes a fallback, as `receive` does.

### Event bus

```html
<!-- sending -->
action save() { bus.send('toast', 'Saved!') }

<!-- listening -->
state message = ''
on ready { bus.on('toast', (text) => (message = text)) }
```

Listeners added in `on start` or `on ready` are removed automatically when the component goes away. Others stay until you call `bus.off('toast', fn)`.

## Saving data in the browser

Write `saved` instead of `state` and the value is kept in `localStorage`. It survives reloads and closing the browser. Use `session` for `sessionStorage` (kept until the tab closes), and `query` to keep a value in sync with the URL query string (`?search=…`).

```html
saved todos = []
saved theme = 'light'
saved favorites = [] as 'shaafi_favorites'   <!-- choose the storage key yourself -->

session step = 1                             <!-- kept in sessionStorage for this tab -->
session draft = '' as 'checkout.draft'

query search = ''                            <!-- synced with ?search= in the URL -->
query category = 'All' as 'cat'              <!-- synced with ?cat= (omitted when 'All') -->
```

- Every change is saved by itself, including deep ones: `todos.push(…)`, `todo.done = true`, `toggle(favorites, id)`.
- The default key for `saved` and `session` is `<Component>.<name>`, for example `Home.todos`. Use `as '…'` to share one value between components.
- `saved` recovers safely if stored data is corrupt or the wrong shape, and a change made in another tab of the same site shows up in this tab too.
- `query` coerces numbers, booleans, and comma-separated arrays automatically, omits default values to keep URLs clean, and updates on browser Back/Forward.

A store keeps its plain values when you add `saved`:

```js
Kreftjs.store('cart', { items: [] }, { saved: true })            // or { saved: ['items'] } for some fields
```

From JavaScript:

```js
const theme = Kreftjs.saved('theme', 'light')    // localStorage signal
const step = Kreftjs.session('step', 1)          // sessionStorage signal
const q = Kreftjs.query('q', '')                 // URL ?q= signal
Kreftjs.storage.set('user', { name: 'Alice Smith' })
Kreftjs.storage.get('user')
Kreftjs.storage.remove('user')
Kreftjs.storage.clear()                          // removes only what Kreft saved
Kreftjs.sessionStorage.get('draft')              // same API for sessionStorage
```

Everyday browser helpers available directly in `.kreft` scripts and views (and on `Kreftjs`):

```html
state isMobile = media('(max-width: 768px)')

action toggleFav(id) {
  if (toggle(favorites, id)) toast('Saved to favorites')   // returns true when added, false when removed
}

action share(url) {
  if (await copy(url)) toast('Copied')                     // clipboard with safe fallback
}

<view>
  {if !online}<p>You are offline</p>{/if}
</view>
```

> [!WARNING]
> localStorage belongs to one browser on one site, holds about 5 MB and can be read by anyone using that browser, and by any script that runs on your page. Never store passwords or long-lived secrets in it.

### Secrets (`secure`)

Write `secure` for a secret: a sign-in token, an API key, a PIN. In a phone app built with Expo (`kreft expo:build`) it is kept in the iOS Keychain or the Android Keystore. A browser has no Keychain, so there it is kept **in memory only**: it is gone when the page reloads, and it is never written to `localStorage` or `sessionStorage`. The console says so once. For a login on the web, let the server set an `httpOnly` cookie instead.

```html
secure token = '' as 'auth.token'     // one key for every component that uses it
secure pin = ''                       // no "as": the key is "<Component>.pin"

on ready { api.setup({ secureToken: 'auth.token' }) }   // each request sends Bearer <token>

action async login() {
  token = (await api.post('/api/login', { email, password })).token   // the next api call already sends it
}
action logout() { token = null }      // null removes it; the value goes back to ''
```

- **Keys** use letters, digits, `.`, `-` and `_` only (the Keychain refuses others). A key made from a file name like `[slug].kreft` says to give the value a key with `as '…'`.
- **Values** are any JSON, at most 2048 bytes in one item. Values go in and come out as copies, so a change made in place (`session.user = …`) is checked for size too.
- From code (`secure` in a `.kreft` file, `Kreftjs.secure` in a `.js` file), every call returns a promise: `secure.get(key, fallback)`, `secure.set(key, value)` (`null` removes it), `secure.delete(key)`, `secure.has(key)`, `secure.available()` (`false` in a browser) and `secure.canUseBiometrics()` (`false` in a browser). The options `{ when }` and `{ biometrics }` matter only on a phone, but an unknown `when` is refused here too, so a typo shows up in `kreft dev`.
- `api.setup({ secureToken: 'auth.token' })` reads the token before each request. Use it, not a `token` function that returns a promise, when your `.kreft` files are protected: the token for those file requests must be ready at once, and a promise is not waited for.
- A Capacitor app (`kreft mobile:build`) runs in a WebView, so `secure` is memory only there too: use `Kreftjs.native.secure` for its Keychain / Keystore.

The phone side (Face ID, `when`, what the build adds) is in `docs/MOBILE.md`, under "Secrets in the Keychain and the Keystore".

## Router and layouts

### Defining routes

```js
const router = Kreftjs.router({
  routes: [
    { path: '/', component: 'pages/Home.kreft', meta: { title: 'Home' } },
    { path: '/users/:id', name: 'user', component: 'pages/User.kreft', props: true },
    { path: '/posts/:slug?', component: 'pages/Posts.kreft' },
    { path: '/old', redirect: '/' },
    { path: '/admin', component: 'pages/Admin.kreft', guard: () => isAdmin() || '/login' },
    { path: '*', component: 'pages/NotFound.kreft' },
  ],
})

Kreftjs.app('App.kreft').use(router).mount('#app')
```

```html
<!-- App.kreft -->
<view>
  <nav>
    <kreft-link to="/">Home</kreft-link>
    <kreft-link to="/users/{user.id}">Profile</kreft-link>
  </nav>
  <kreft-view></kreft-view>
</view>
```

With `props: true`, the `:id` parameter arrives as a prop:

```html
<!-- pages/User.kreft -->
prop id
derive user = users.find(id)
action back() { $router.back() }
```

| Feature | How |
|---|---|
| Current route | `$route.path`, `$route.params.id`, `$route.query.tab`, `$route.meta` |
| Navigate | `$router.go('/users/5?tab=info')`, `$router.replace(to)`, `$router.back()` |
| Active link | The `kreft-link-active` and `kreft-link-exact` classes |
| Page title | `meta: { title: '…' }` |
| Check before every page | `router.before((to, from) => …)`. Return `false` to stop, or a path to go elsewhere. |
| Check one route | `guard: (to, from) => …` |
| After every page | `router.after((to, from) => …)` |

Each page file is loaded the first time someone opens it.

### Route files

New projects keep their pages in `frontend/routes/web.kreft`, and `index.html` only points to it:

```js
Kreftjs.router({
  routes: ['routes/web.kreft', 'routes/shop.kreft'],
  layout: 'app',
  errors: 'errors',
  middleware: {
    auth: (to) => (auth.user ? true : '/login?redirect=' + encodeURIComponent(to.fullPath)),
    guest: () => (auth.user ? '/dashboard' : true),
  },
})
```

```js
// routes/web.kreft
Route.view('/', 'pages/Home.kreft').name('home').title('Home')
Route.view('/posts/:id', 'pages/Post.kreft')

Route.middleware('auth').group(() => {
  Route.view('/dashboard', 'pages/Dashboard.kreft').middleware('verified')
})

Route.layout('guest').middleware('guest').group(() => {
  Route.view('/login', 'pages/auth/Login.kreft').title('Log in')
})

Route.prefix('/account').name('account.').middleware('auth').group(() => {
  Route.view('/settings', 'pages/account/Settings.kreft').children(() => {
    Route.view('', 'pages/account/General.kreft')       // /account/settings
    Route.view('mail', 'pages/account/Mail.kreft')      // /account/settings/mail
  })
})

Route.redirect('/home', '/')
Route.fallback('pages/NotFound.kreft')

// pages for you while developing: kreft dev shows them, a built app leaves them out
Route.dev(() => {
  Route.view('/error-monitor', 'pages/ErrorMonitor.kreft').name('error-monitor')
})
```

A new app puts its error monitor and `tests/` pages inside `Route.dev`, so visitors to the built app get a 404 for them. `$router.has('error-monitor')` says whether a route with that name exists. Use it to hide a link to a dev-only page: `<kreft-link k-if="$router.has('error-monitor')" to="/error-monitor">`.

| On a route | What it does |
|---|---|
| `.name('home')` | `$router.go({ name: 'home' })` |
| `.title('Home')` | The page title. |
| `.layout('guest')`, `.layout('none')` | Another layout, or none. |
| `.middleware('auth', 'role:editor')` | Runs these before the page. |
| `.meta({ … })` | Anything else, in `$route.meta`. |
| `.children(() => …)` | Nested pages, shown in the page's own `<kreft-view>`. |

> [!NOTE]
> Client-side `auth` middleware only decides which screens to show. It does not protect data: every API route must check the user on the server.

### File-based routing

Like Next.js and Nuxt, the pages in `frontend/pages/` can be routes by their file names, with no route file to write. Turn it on with `'pages/'` in the router's `routes`:

```js
Kreftjs.router({ routes: ['routes/web.kreft', 'pages/'] })   // routes written by hand come first and win
```

| File | Address |
|---|---|
| `pages/index.kreft` | `/` |
| `pages/About.kreft` | `/about` (PascalCase becomes kebab-case: `ForgotPassword.kreft` → `/forgot-password`) |
| `pages/posts/index.kreft` | `/posts` |
| `pages/posts/[slug].kreft` | `/posts/:slug` (the page gets the prop `slug`) |
| `pages/users/[[id]].kreft` | `/users/:id?` (optional) |
| `pages/docs/[...path].kreft` | `/docs/*` (everything below `/docs`); `pages/[...missing].kreft` catches every unknown address |
| `pages/(admin)/Reports.kreft` | `/reports` (a folder in brackets groups pages without adding to the address) |
| `pages/_Card.kreft` | not a page (a name starting with `_` is a part) |

A page says the rest of its route in its first lines:

```html
<!-- pages/(admin)/Reports.kreft -->
title 'Reports'
middleware auth, admin
layout app

<view>…</view>
```

`kreft dev` reads the folder on each request (`/__kreft/pages.json`), so a new file is a new page at once; `kreft build` writes the list into `app.js`, and `kreft sitemap` lists every page without a `:param` and without a middleware. Pages are drawn on the server like any other ([Pages drawn on the server](#pages-drawn-on-the-server)). Static addresses come before dynamic ones, and the catch-all last.

### Layouts

A layout is the frame around your pages: bar, menu, footer. Put it in `layouts/` and use `<slot>` where the page goes.

```html
<!-- layouts/app.kreft -->
state menuOpen = false

<view>
  <header>…</header>
  <main><slot></slot></main>
</view>
```

| Where | What you write |
|---|---|
| Every page | `Kreftjs.router({ layout: 'app', routes })` |
| One route and its children | `{ path: '/admin', component: …, layout: 'admin' }` |
| Inside a page file | `layout admin` on its own line |
| No layout | `layout: false` on the route, or `layout none` in the page |

When more than one applies, the route wins, then the page file, then the router. Going between two pages that use the same layout keeps the layout on screen, with its state.

A page can also fill other places in its layout:

```html
<!-- in the layout -->
<kreft-yield name="actions">shown when the page has no such section</kreft-yield>

<!-- in the page -->
<kreft-section name="actions">
  <button class="primary" @click="save()">Save</button>
</kreft-section>
```

### Error pages

Each HTTP error can have its own page in `errors/`. Turn them on with `errors: 'errors'` in the router. New projects already have the folder (`kreft make:errors` adds it to an older one):

```text
errors/401.kreft 402.kreft 403.kreft 404.kreft 419.kreft 429.kreft 500.kreft 503.kreft
errors/error.kreft      any other status
errors/minimal.kreft    the shared frame
```

An unknown address shows `errors/404.kreft`; a page that cannot load shows `errors/500.kreft`. From any `.kreft` file, `abort(404)` (also `$router.abort()` and `Kreftjs.abort()`) shows the matching page:

```html
prop id
load post = api.get('/api/posts/' + id)
watch post.error { if (post.error && post.error.status === 404) abort(404) }
```

### Clean URLs

By default the router uses URLs without `#` (`/users/5`). Two things make that work:

1. A `<base href="/">` tag in `index.html` (use `<base href="/demo/">` if the app lives in a folder).
2. The server must send `index.html` for every page path, so reloading `/users/5` is not a 404. `npm run dev` does this for you.

If you cannot change the server, use `mode: 'hash'`; URLs then look like `/#/users/5`.

## Fetching data

The global `api` client is available in every `.kreft` file, and `Kreftjs.api` in plain JavaScript:

```js
const users = await api.get('/api/users', { query: { page: 2 } })
const user  = await api.post('/api/users', { name: 'Alice Smith' })
await api.put('/api/users/1', user)
await api.patch('/api/users/1', { status: 'active' })
await api.delete('/api/users/1')
```

### Loading data: `load`

`load` declares a reactive resource. It handles the loading state, the error, and fetches again when the values it reads change:

```html
<!-- pages/Posts.kreft -->
state query = ''
state page = 1

load posts = api.get('/api/posts', { query: { q: query || undefined, page } })

<view>
  <input type="search" k-model.lazy="query" placeholder="Search posts…">

  <p k-if="posts.loading">Loading posts…</p>
  <div k-elif="posts.error">
    Failed to load: {posts.error.message}
    <button @click={posts.reload}>Try again</button>
  </div>
  <div k-else>
    {for post in posts.data || [] key post.id}
      <article><h3>{post.title}</h3><p>{post.body}</p></article>
    {empty}
      <p>No posts found for "{query}".</p>
    {/for}
  </div>

  <button @click={() => page++}>Next page ({page})</button>
</view>
```

| Property | Meaning |
|---|---|
| `posts.data` | The result (`null` until loaded). |
| `posts.loading` | `true` while a request is running. |
| `posts.loaded` | `true` once the first answer arrived. |
| `posts.error` | The error, or `null`. |
| `posts.reload()` | Fetch again now. |

### Tables

For tables served by `kreft dev --db` or the automatic table API, `table(name)` gives ready-made calls:

```html
const posts = table('posts')

load list = posts.all({ q: search, _sort: '-created_at', _limit: 10 })

action createPost() {
  const created = await posts.create({ title: 'New article' })
  list.data = [created, ...list.data]
}
```

Methods: `all(query)`, `find(id)`, `count(query)`, `create(data)`, `update(id, data)` (PUT), `patch(id, data)`, `remove(id)`.

### Errors

A failed request throws an `ApiError` with `status`, `message`, `data` and `errors` (validation messages). Network problems and timeouts have `status` 0.

```html
state errors = {}

action save() {
  try {
    await api.post('/api/users', form)
  } catch (e) {
    errors = e.errors || {}      // { email: ['The email has already been taken.'] }
  }
}
```

### Settings

```js
Kreftjs.api.setup({
  base: '/api',                               // then api.get('users') is /api/users
  token: () => Kreftjs.storage.get('token'),      // sent as Authorization: Bearer …
  // or secureToken: 'auth.token',                // the token kept with `secure` (see Secrets)
  headers: { 'Accept-Language': 'en' },
  timeout: 10000,
})

Kreftjs.api.onError((e) => { if (e.status === 401) location.href = '/login' })

const github = Kreftjs.api.create({ base: 'https://api.github.com' })    // a second client
```

Options for one request: `query`, `headers`, `timeout`, `signal` (to cancel) and `full: true` (returns `{ data, status, headers }`).

Requests to your own backend also send `X-XSRF-TOKEN` from the `XSRF-TOKEN` cookie (and `X-CSRF-TOKEN` from `<meta name="csrf-token">`), plus `X-Requested-With`.

### A practice API

```bash
kreft dev --api db.json              # a REST API at /api, made from a JSON file
kreft dev --api db.json --delay 500  # answer slowly, to see loading states
```

It gives GET and POST on `/api/posts`, GET, PUT, PATCH and DELETE on `/api/posts/1`, search with `?q=text`, filters with `?field=value`, and standard paging and sorting.

> [!WARNING]
> `--api` and `--db` are for development. They have no login. `kreft dev` answers only your own computer, and refuses requests that change data when they come from another web site, but do not expose them to the internet. In production, write real routes (see [Routing](#routing)).

## Forms and validation

Give a form its rules in declarative style. A form with mistakes is never sent:

```html
state post = form({ title: '', email: '' }, { title: 'required|min:3|max:120', email: 'required|email' })

action save() {
  const created = await post.$submit((values) => api.post('/api/posts', values))
  if (created) post.$reset()
}

<view>
  <form @submit.prevent={save}>
    <input k-model="post.title">
    <p k-if="post.$error('title')" class="error">{post.$error('title')}</p>
    <button disabled={post.$busy}>Save</button>
  </form>
</view>
```

| On the form | What it is |
|---|---|
| `post.title`, `post.email` | The values, for `k-model`. |
| `post.$error('title')` | The first message for a field, or `''`. |
| `post.$errors` | Every message: `{ title: ['…'] }`. |
| `post.$valid`, `post.$busy` | No mistakes / sending right now. |
| `post.$submit(send)` | Checks, then calls `send(values)`. A 422 from the server fills the same errors. Gives `false` when it did not send. |
| `post.$check()`, `post.$reset(values?)`, `post.$setErrors(e)` | Check now / start again / show errors from elsewhere. |

Errors appear after the first submit, then follow your typing.

Without a form, `validate(values, rules)` gives `{}` or `{ field: ['…'] }`. Custom messages go in the third argument: `form(values, rules, { messages: { 'title.required': 'Write a title.' } })`.

The same rule names work on the server in `req.validate()` (see [Controllers and requests](#controllers-and-requests)), so one set of rules can describe both sides.

### Passwords

`not_common_password` refuses a password that is among the most used ones (`password`, `12345678`, `qwertyuiop` …), one character repeated (`aaaaaaaa`), a plain run (`12345678`, `abcdefgh`), or the same as the email address. A new app uses it next to `min:8` when people register, reset or change a password, in the pages and in the controllers:

```js
password: 'required|min:8|confirmed|not_common_password'
```

It is a short list that runs offline, with no service called, so it catches the worst choices and nothing more. For longer ones, raise `min` (a passphrase of four words beats a short mix of symbols). Change the message in `lang/en/validation.json` (`not_common_password`).

## Internationalization and RTL

Kreft translates text and flips direction for right-to-left languages such as Arabic, Hebrew, Persian and Urdu.

### Translations

Put translation files in a `lang/` folder: `lang/` or `frontend/lang/` in your project (`backend/lang/` and `resources/lang/` are read too). Use `lang/en.json` for plain strings, or `lang/en/messages.json` for grouped keys. In any view:

```html
<h1>{$t('messages.welcome', { name: user.name })}</h1>
<p>{$choice('messages.apples', count)}</p>
```

A message uses `:name` for values. For plurals, separate the forms with `|`: `{0} No apples|{1} One apple|[2,*] :count apples`. Under the hood, categories use the browser's `Intl.PluralRules` for the current locale.

Change the language with `Kreftjs.locale('ar')`. The page's `<html lang>` and `dir` update, and every view re-renders. `Kreftjs.fallbackLocale('en')` sets the fallback, `Kreftjs.locales()` lists loaded languages, and `Kreftjs.translations('so', { … })` registers more text from code.

### Direction

`dir` is set for you from the locale, and you can also bind it by hand:

```html
<view dir={isArabic ? 'rtl' : 'ltr'}>…</view>
```

### Write CSS that flips by itself

Use CSS logical properties instead of left/right:

| Avoid | Use |
|---|---|
| `margin-left` / `margin-right` | `margin-inline-start` / `margin-inline-end` |
| `padding-left` / `padding-right` | `padding-inline-start` / `padding-inline-end` |
| `left: 0` / `right: 0` | `inset-inline-start: 0` / `inset-inline-end: 0` |
| `text-align: left` / `right` | `text-align: start` / `end` |
| `border-left` / `border-right` | `border-inline-start` / `border-inline-end` |

```css
.sidebar {
  position: fixed;
  inset-inline-start: 0;           /* left in LTR, right in RTL */
  padding-inline-start: 24px;
  border-inline-end: 1px solid var(--border);
}

[dir="rtl"] .back-arrow { transform: scaleX(-1); }    /* flip an icon */
```

On the server, request language comes from `?lang=`, the `lang` cookie or `Accept-Language`, and backend messages live in `backend/lang/<locale>/`.

## Using Kreft from JavaScript

You can write components as plain objects. The rules match the `.kreft` language: values are state, getters are derived values, functions are actions.

```js
Kreftjs.app({
  count: 0,
  get double() { return this.count * 2 },
  add() { this.count++ },
  template: `<button @click={add}>{count} × 2 = {double}</button>`,
}).mount('#app')
```

| JavaScript | Same as in `.kreft` |
|---|---|
| `Kreftjs.state({ … })` | `state` + `derive` + `action` together, for code outside components. |
| `Kreftjs.signal(0)` | One value, read and written with `.value`. |
| `Kreftjs.derived(() => …)` | `derive` |
| `Kreftjs.watch(source, (value, old) => …)` | `watch` |
| `Kreftjs.effect(() => …)` | Runs again whenever what it reads changes. |
| `Kreftjs.tick()` | Wait until the page has updated. |

`Kreftjs.render(view, data)` turns a view and data into an HTML string, with every directive working and every value escaped. Use it for emails and print views:

```js
Kreftjs.render(`<ul><li k-each="u in users">{u}</li></ul>`, { users: ['Alex', 'Alice'] })
// <ul><li>Alex</li><li>Alice</li></ul>
```

### Server templates

Blade and similar engines use `{{ }}`; Kreft uses `{ }`, so they do not clash. Put `kreftjs.js` and your `.kreft` files in your public folder and mount as usual.

# Backend

## Routing

A project made with `kreft new` has a Node.js backend. `kreft dev` and `kreft serve` load `backend/routes/api.js` by themselves, every address in it starts with `/api`, and `kreft dev` picks up each change you save. The backend folder never reaches the browser.

```js
// routes/api.js
const { Route } = require('kreftjs/server')
const PostController = require('../app/Http/Controllers/PostController')

Route.get('/hello', (req) => ({ hello: req.input('name', 'world') }))      // GET /api/hello

Route.apiResource('posts', PostController)    // index, store, show, update, destroy
Route.get('/posts/{post}/comments', [PostController, 'comments']).name('posts.comments')

Route.middleware('auth').group(() => {
  Route.delete('/posts/{post}', [PostController, 'destroy'])
})

Route.prefix('admin').middleware(['auth', 'admin']).group(() => { … })
```

- Parameters are written `{post}`, or `{post?}` when optional.
- A route can have a name (`.name('…')`), a pattern (`.whereNumber('id')`) and middleware (`.middleware('auth')`).
- `kreft route:list` prints every route with its name, controller and middleware.

### Namespaces

PHP-style namespaces are supported for controllers, models and relations:

```js
const { Route, use, namespace } = require('kreftjs/server')

const User = use('App\\Models\\User')
const { DashboardController, UserController } = namespace('App\\Http\\Controllers\\Admin')

Route.namespace('Admin').group(() => {
  Route.get('/users', 'UserController@index')
  Route.apiResource('users', 'UserController')
})
```

## Controllers and requests

A controller method gets the request first, then the route's parameters. What it returns is sent as JSON; returning nothing answers `204`.

![A request, end to end: browser, server, router, middleware, controller, model and database](images/diagrams/request-flow.png)

```js
const { response, abort } = require('kreftjs/server')
const Post = require('../../Models/Post')

class PostController {
  async index(req) {
    return Post.with('author').where('published', true).latest().paginate(15, req.integer('page', 1))
  }

  async store(req) {
    const data = await req.validate({
      title: 'required|max:200|unique:posts,title',
      author_id: 'required|exists:authors,id',
    })
    return response(await Post.create(data), 201)
  }

  async show(req, id) { return Post.findOrFail(id) }               // 404 when missing
  async destroy(req, id) { await (await Post.findOrFail(id)).delete() }
}

module.exports = PostController
```

Generate one with `kreft make:controller PostController --api` (also `--model Post`, `--route=api`, `--auth`).

### The request

| Call | Gives |
|---|---|
| `req.input('name', default)`, `req.all()`, `req.only('a', 'b')`, `req.except(…)`, `req.has(…)`, `req.filled(…)` | Values from the body and the query. |
| `req.boolean('x')`, `req.integer('page', 1)`, `req.string('q')` | A value in the right type. |
| `await req.validate(rules, messages, names)` | The same rules as `form()`, plus `unique:table,column` and `exists:table,column`. Returns only the checked fields, or answers `422`. `messages` are your own texts (`{ 'title.unique': 'That title is already used.' }`, or `{ unique: '…' }` for every field); `names` are nicer field names (`{ email: 'e-mail address' }`). |
| `req.params`, `req.query`, `req.body`, `req.header('x')`, `req.bearerToken()`, `req.ip()`, `req.user` | The rest. |
| `req.file('avatar').store('avatars')` | Saves an upload with a random name. |
| `response(data, 201)`, `response(data).header('X', 'y')`, `abort(403, 'message')` | Answers. |
| `response.stream('/path/video.mp4', { type, download, headers })` | Sends a file with byte ranges. See [Video and audio files](#video-and-audio-files). |

### Video and audio files

To serve a video or audio file, return `response.stream(path)` instead of reading the file yourself:

```js
const path = require('path')

Route.get('/videos/:name', (req) =>
  response.stream(path.join(__dirname, '../storage/videos', path.basename(req.params.name))))

Route.get('/podcast/:id/download', (req) =>
  response.stream('/var/media/episode.mp3', { download: true }))   // saved as a file instead of played
```

- **Seeking works.** The server answers `Range` requests with `206 Partial Content`, so a player can jump to any minute without downloading the rest, and Safari, which refuses to play video without ranges, plays it. A range that does not fit the file gets `416`.
- **Only the needed bytes are read**, and reading stops when the viewer leaves or seeks elsewhere.
- **Caching is built in.** The answer carries `ETag` and `Last-Modified`, so an unchanged file is answered with `304`. `HEAD` requests get the headers only.
- **A missing file is a plain `404`**, not a crash.
- Options: `type` (the media type; guessed from the extension for `mp4`, `webm`, `mov`, `mp3`, `m4a`, `ogg`, `wav`, `flac`, `m3u8`, `mpd`, `vtt` …), `download: true` (adds `Content-Disposition: attachment`), and `headers` (extra headers).

> [!WARNING]
> Never build the path straight from the request. Use `path.basename(...)` as above, or look the file up in your database, so nobody can ask for `../../.env`.

`kreft dev` and `kreft serve` also send the static media files of your app (`.mp4`, `.webm`, `.mp3`, HLS playlists …) with ranges, so a `<video src="/intro.mp4" controls>` seeks without any code.

### Form requests, resources and policies

For bigger endpoints, move rules and authorization out of the controller:

```js
// app/Http/Requests/StorePostRequest.js
const { FormRequest } = require('kreftjs/server')

class StorePostRequest extends FormRequest {
  authorize(req) { return req.user != null }           // false answers 403
  rules() { return { title: 'required|max:200', body: 'required' } }
  messages() { return { 'title.required': 'Give the post a title.' } }
}

module.exports = StorePostRequest
```

```js
const data = await StorePostRequest.validate(req)                // in a controller
return PostResource.collection(await Post.paginate(15))          // { data, meta }
await req.authorize('update', post)                              // app/Policies/PostPolicy.js
```

Generate them with `kreft make:request`, `kreft make:resource` and `kreft make:policy`.

### Passing data from controllers to pages

A page receives data from the API with `load` (see [Fetching data](#fetching-data)). Return plain objects, collections or paginator results from controllers; hidden model fields (`static hidden`) are never included.

### Server actions

Like Next.js server actions, a page can call a function of your backend directly, with no route or `fetch` to write. Put them in `backend/app/Actions/` (`kreft make:action Posts`):

```js
// backend/app/Actions/Posts.js
const { action } = require('kreftjs/server')
exports.create = action({ rules: { title: 'required|max:120' } }, async (input, { user }) => Post.create({ ...input, user_id: user.id }))
exports.latest = action({ public: true }, async () => Post.latest().limit(5).get())
exports.remove = action({ authorize: (user) => user.is_admin }, async ({ id }) => { await Post.destroy(id) })
```

```js
// in a page
const post = await Kreftjs.actions.posts.create({ title })   // or Kreftjs.action('posts/create')({ title })
await form.$submit(Kreftjs.actions.posts.create)             // a 422 fills the form's errors
```

Each action is a `POST /api/_actions/<file>/<name>` route (`kreft route:list` shows them) and goes through the same middleware as your other routes. Only functions wrapped in `action()` can be called; an action needs a signed-in user (`auth`) unless it says `public: true`; with `rules` it gets only the checked fields (422 otherwise); `authorize(user, input)` returning false gives 403; prototype keys are removed from the input.

## Models and the database

Models are Active Record classes, like Eloquent:

```js
// app/Models/Post.js
const { Model, Str } = require('kreftjs/server')

class Post extends Model {
  static fillable = ['title', 'body', 'user_id']        // what create() and update() may fill
  static hidden = []                                    // never sent as JSON
  static casts = { published: 'boolean', meta: 'json' }
  static softDeletes = true                             // delete() fills deleted_at

  user() { return this.belongsTo(require('./User')) }
  comments() { return this.hasMany(require('./Comment')) }
  tags() { return this.belongsToMany(require('./Tag')) }

  static scopePublished(q) { q.where('published', true) }
  static async creating(post) { post.slug ??= Str.slug(post.title) }
}

module.exports = Post
```

**Always set `static fillable`.** Without it a model lets `create()` and `update()` set every column except `id`, so `Post.create(req.all())` would save `{ "is_admin": true }` from a visitor. The controllers made by `kreft make:controller --model` read only the `fillable` columns (`req.only(...Model.fillable)`) and stop with an error until you set it. Kreft prints a warning when a model without `fillable` is given a privilege-looking column (`is_admin`, `role`, `permissions` …).

The table is the plural of the class name (`Post` is `posts`); set `static table = '…'` for another one.

### Querying

```js
await Post.all()
await Post.find(5)                       // or findOrFail(5): 404 when missing
await Post.where('published', true).orderByDesc('id').limit(10).get()
await Post.where('views', '>', 100).orWhere('pinned', true).count()
await Post.query().published().with('user', 'comments.author').withCount('comments').paginate(15, page)
await Post.query().whereHas('comments', (q) => q.where('approved', true)).get()

const post = await Post.create({ title: 'Hi' })     // fills created_at and updated_at
await post.update({ title: 'Hello' })
await post.delete()

await post.comments().create({ body: 'Nice' })
await post.tags().sync([1, 2, 3])                   // also attach(), detach(), toggle()
```

Relations: `hasOne`, `hasMany`, `belongsTo`, `belongsToMany` (with `pivot`), `hasManyThrough`, `hasOneThrough`, `morphOne`, `morphMany`, and `morphTo`. Soft deleted rows come back with `withTrashed()` and return with `restore()`.

### Enterprise ORM: polymorphic relations, optimistic locking, encrypted casts and auditing

Kreft's ORM (`bin/backend/model.js` + `bin/backend/model-extras.js`) goes beyond standard Active Record with built-in concurrency protection, transparent encryption, auditing, and N+1 guards:

```js
const { Model, OptimisticLockError } = require('kreftjs/server')

class Account extends Model {
  static usesUlids = true                 // or static usesUuids = true (auto-generated PKs)
  static optimisticLock = true            // atomic version check; throws OptimisticLockError (409) on conflict
  static auditable = true                 // records old/new diffs to audit_logs & Model.onAudit(fn), scrubbing secrets
  static defaultWith = ['owner']          // eager-loaded by default (opt out with Account.without('owner'))
  static globalScopes = { active: (q) => q.where('active', true) }
  static fillable = ['name', 'email', 'token', 'balance_cents']
  static casts = {
    email: 'lowercase',                   // also 'uppercase', 'trim', 'slug'
    token: 'encrypted',                   // AES-256-GCM via APP_KEY (also 'encrypted:json' / 'encrypted:array')
    balance_cents: { get: (v) => v / 100, set: (v) => Math.round(v * 100) }, // custom caster
  }

  owner() { return this.belongsTo(require('./User')) }
  notes() { return this.morphMany(require('./Note'), 'notable') }
}

// Polymorphic morph map, combined filter+eager-load, N+1 guard, and strict single-row lookup
Model.morphMap({ account: Account, invoice: Invoice })
await Account.withWhereHas('notes', (q) => q.where('pinned', true)).get()
await Account.whereRelation('notes', 'pinned', true).sole() // 404 if 0, MultipleRecordsFoundError (409) if >1
Model.preventLazyLoading(true)            // throws LazyLoadingViolationError on accidental N+1 lazy queries
await account.loadMissing('notes')        // loads only relations not yet loaded
await Account.prune()                     // batch-deletes rows matching static prunable(query)
```

Without a model:

```js
await DB.table('orders').join('users', 'users.id', '=', 'orders.user_id').groupBy('status').get()
await DB.select('SELECT * FROM posts WHERE id = ?', [5])
await DB.transaction(async () => { await Order.create({ … }); await Stock.decrement(…) }, { retries: 3 })
```

### Advanced queries, multi-connections and telemetry

Kreft's query builder and `DB` layer include production-grade database features across SQLite, MySQL and PostgreSQL:

```js
// Upsert & insert-or-ignore (cross-dialect)
await Post.upsert([{ slug: 'hello', title: 'Hello' }], ['slug'], ['title'])
await DB.table('tags').insertOrIgnore([{ name: 'news' }])

// O(1) cursor pagination & memory-safe async streaming
const page = await Post.query().orderByDesc('id').cursorPaginate(25, cursor)
for await (const row of Post.query().lazyById(200)) { /* process in chunks */ }

// JSON, multi-column search, CTEs, unions, row locks, TTL cache & relation aggregates
await Post.whereJson('meta.featured', true).search(['title', 'body'], q).get()
await Post.query().withExpression('recent', DB.table('posts').limit(50)).from('recent').get()
await Post.query().where('published', true).remember(60, 'posts:published').get()
await User.query().withSum('orders', 'total').withAvg('reviews', 'rating').withExists('orders').get()
await DB.table('accounts').where('id', 1).lockForUpdate().first()

// Named connections, read/write replicas & query profiling
DB.addConnection('analytics', 'postgres://user:pass@host:5432/analytics')
await DB.on('analytics').table('events').count()
await Post.on('analytics').where('published', true).get()
DB.configureReadWrite({ write: process.env.DATABASE_URL, read: [process.env.DB_READ_URL] })
DB.onSlowQuery(100, ({ sql, ms }) => console.warn('Slow query', ms, sql))
```

### Teams and multi-tenant isolation

Scaffold a complete teams and multi-tenant setup with `kreft make:teams`, or use `Tenant` and `TeamRoles` directly from `kreftjs/server`:

```js
const { Model, Tenant, TeamRoles } = require('kreftjs/server')

class Invoice extends Model {
  static tenantScoped = true          // automatically scopes queries & inserts by tenant_id
  static tenantColumn = 'tenant_id'
  static fillable = ['amount', 'status']
}

// Middleware resolves the current tenant per request (header, subdomain or session)
Route.middleware(['auth', Tenant.middleware()]).group(() => {
  Route.apiResource('invoices', InvoiceController)
})

// Bypass scoping explicitly when needed (e.g. admin reports)
await Tenant.withoutTenant(() => Invoice.count())
```

> [!WARNING]
> Values always travel as parameters (`?`). Never build SQL by joining user input into a string. `whereRaw`, `selectRaw` and `orderByRaw` take raw SQL on purpose: pass user values through their parameter array.

### Databases

The database comes from `DATABASE_URL` in `.env`:

```env
DATABASE_URL=sqlite:backend/database/app.db                  # built into Node.js, nothing to install
DATABASE_URL=mysql://user:pass@localhost:3306/shop           # npm i mysql2
DATABASE_URL=postgres://user:pass@localhost:5432/shop        # npm i pg
```

The same migrations and models work on all three.

## Migrations, seeders and factories

A migration describes a table in JavaScript; the same file works on SQLite, MySQL and PostgreSQL:

```js
// database/migrations/2026_10_29_120000_create_posts_table.js
module.exports = {
  up(schema) {
    schema.create('posts', (table) => {
      table.id()
      table.foreignId('author_id').constrained().cascadeOnDelete()
      table.string('title', 200).unique()
      table.text('body').nullable()
      table.boolean('published').default(false)
      table.json('meta').nullable()
      table.timestamps()
    })
  },
  down(schema) {
    schema.dropIfExists('posts')
  },
}
```

Column types include `id`, `string`, `text`, `integer`, `bigInteger`, `decimal`, `float`, `boolean`, `date`, `dateTime`, `timestamp`, `timestamps`, `json`, `foreignId`. Plain `.sql` files in `database/migrations` also work (they run once each, in name order).

A seeder fills starting data:

```js
// database/seeders/DatabaseSeeder.js
const { Seeder } = require('kreftjs/server')
const Post = require('../../app/Models/Post')

class DatabaseSeeder extends Seeder {
  async run() {
    await Post.create({ title: 'Hello', author_id: 1 })
    await this.call(require('./CommentSeeder'))
  }
}

module.exports = DatabaseSeeder
```

Factories make fake data for seeders and tests:

```js
await User.factory().count(10).has(Post.factory().count(3), 'posts').create()
```

### Commands

| Command | What it does |
|---|---|
| `kreft migrate` | Runs the new migrations (`kreft dev` does this by itself). |
| `kreft migrate:rollback` | Undoes the last batch (`--step 2` for the last two). |
| `kreft migrate:fresh --seed` | Drops every table, migrates again, then seeds. |
| `kreft migrate:status` | Which migrations ran. |
| `kreft db:seed` | Runs `DatabaseSeeder` (`--class PostSeeder` for another). Without that seeder it stops before opening the database, names the folder it searched and, when a folder nearby has the seeder, the `--backend` that finds it. |
| `kreft make:model Post -mfsc` | A model plus migration (`-m`), factory (`-f`), seeder (`-s`), controller (`-c`), page (`-p`), route (`-r`). |
| `kreft make:migration create_posts_table` | `add_x_to_posts_table` makes a `schema.table` one. |
| `kreft make:seeder`, `kreft make:middleware` | The files, in the right folders. |

> [!NOTE]
> `migrate:fresh` and `db:wipe` destroy data. They are meant for development databases only.

## Authentication

New projects come with every sign-in screen and the backend behind it (if you started with `--no-auth`, you can add full authentication at any time with `kreft make:auth`). `layouts/guest.kreft` puts them on the same blueprint sheet as the first page: the top navbar (Home, Docs, dark/light toggle), the Detail A card, the component/route/state/runtime table and the title block. The Docs link is external (https://kreftjs.com/docs); no welcome page or manual is copied into the project.

| Page | Address | What it does |
|---|---|---|
| `pages/auth/Login.kreft` | `/login` | Log in with email and password. |
| `pages/auth/Register.kreft` | `/register` | Make an account and get an email to verify the address. |
| `pages/auth/ForgotPassword.kreft` | `/forgot-password` | Email a link to choose a new password. |
| `pages/auth/ResetPassword.kreft` | `/reset-password/:token` | The link from that email. |
| `pages/auth/VerifyEmail.kreft` | `/verify-email` | "Check your email", and the link from it opens `/verify-email/:id/:hash`. |
| `pages/auth/ConfirmPassword.kreft` | `/confirm-password` | Type the password again before something serious. |
| `pages/Dashboard.kreft`, `pages/Profile.kreft` | `/dashboard`, `/profile` | The first page after logging in; account settings. |

### How a login works

- A login puts a token in an **HttpOnly cookie**. Page scripts cannot read it, so a script injected into a page cannot steal it. Only a hash of the token is stored in the database.
- Every change (POST, PUT, PATCH, DELETE) also needs the `X-XSRF-TOKEN` header to match the `XSRF-TOKEN` cookie. `Kreftjs.api` does this for you.
- A script or an app that sends `device_name` when it logs in gets an **API token** (`Authorization: Bearer 5|…`) instead.
- Passwords are hashed with scrypt. Reset links expire after 60 minutes and sign the user out everywhere.
- Session ids change on every login, so a session cannot be planted in a browser beforehand.

On the server:

```js
Route.middleware(['auth', 'verified']).group(() => {
  Route.get('/orders', [OrderController, 'index'])               // req.user is the user
})

Route.delete('/account', …).middleware(['auth', 'password.confirm'])   // asks for the password again (423)
```

Helpers you can use anywhere in the backend:

```js
const { Hash, Str, Url, Mail, Crypt } = require('kreftjs/server')

Hash.make('secret')                      // store this, never the password
Hash.check('secret', user.password)      // true or false
Str.random(40)                           // a random token
Url.signed('/verify-email/5/abc', 60)    // a link that works for 60 minutes, unchanged
await Mail.send({ to, subject, text })   // printed in the terminal until MAIL_URL is set
```

### Protections in the sign-in routes

- Visitors get `throttle:6,1`: six tries a minute per address.
- Each **account** also locks after `LOGIN_MAX_FAILURES` (10) wrong passwords in `LOGIN_WINDOW_SECONDS` (15 minutes), whatever address the tries come from. After that, even the right password gets `429` until the window ends.
- Two-factor codes are counted per account too: `TWO_FACTOR_MAX_FAILURES` (8) wrong codes lock it, and starting a new login does not reset the count.
- "Forgot your password?" answers the same whether or not the address has an account.
- Changing the email address needs a password confirmation from the last 3 hours (answer `423`), because the address is what password reset trusts.

### Two-factor, devices and API tokens

- **Two-factor**: authenticator-app codes (TOTP) plus recovery codes. Each recovery code works once. In your own login code use `await TOTP.verifyOnce(secret, code)`: it refuses a code that was used already, in every copy of the server.
- **Devices**: `/profile` lists the signed-in browsers, and any of them can be logged out.
- **API tokens**: create them in `/profile` with the permissions `read`, `create`, `update`, `delete`. A token can only use the HTTP methods its permissions allow, on **every** route (`GET` needs `read`, `POST` needs `create`, `PUT`/`PATCH` need `update`, `DELETE` needs `delete`). Only browser sessions and `*` tokens can manage tokens, the password and the account.

### Admin users

An admin is a user whose `is_admin` column is true. The test user is one; give the rights to others on the Users page, or with `kreft make:admin you@example.com`. Use `Route.middleware(['auth', 'admin'])` for admin-only routes.

## Middleware

Middleware runs before the controller and can stop the request or change the answer:

```js
// app/Http/Middleware/EnsureIsAdmin.js     ('ensure-is-admin' in a route, or 'ensure-is-admin:editor')
const { abort } = require('kreftjs/server')

class EnsureIsAdmin {
  async handle(req, next, role = 'admin') {
    if (!req.user || req.user.role !== role) abort(403)
    const response = await next(req)               // the controller runs here
    return response.header('X-Checked', 'yes')
  }
}

module.exports = EnsureIsAdmin
```

A name in a route finds its file in `app/Http/Middleware`: `'auth'` is `Authenticate.js`, `'ensure-is-admin'` is `EnsureIsAdmin.js`.

### Built in

| Middleware | What it does |
|---|---|
| `throttle:60,1` | Rate limiting: 60 requests a minute per visitor and route, then `429`. Counted in memory, or in Redis with `CACHE_STORE=redis` so that every copy of the server shares the count. |
| `csrf` | Checks the CSRF token on POST, PUT, PATCH and DELETE (`419` when wrong). |
| `can:ability,model` | Policy checks through `Gate.authorize()`. |
| `auth`, `guest`, `verified`, `password.confirm` | The sign-in set from `app/Http/Middleware`. |

For every route, list middleware in `app/Http/Kernel.js`:

```js
module.exports = {
  middleware: ['throttle:120,1'],
}
```

Exempt a route with `.withoutMiddleware('csrf')`, or `new VerifyCsrfToken({ except: ['webhooks/*'] })`.

## Queues, mail, cache and files

Each tool has its own folder in `backend/app/` and a `kreftjs make:` command:

```js
await dispatch(new SendWelcome(user))                   // app/Jobs: runs in the background (tries, backoff, failed())
await event(new OrderShipped(order))                    // app/Listeners
await Mail.to(user).send(new WelcomeMail(user))         // app/Mail: subject, text, html or markdown({ … })
await user.notify(new InvoicePaid(invoice))             // app/Notifications: 'mail', 'database' and 'broadcast' channels
await Cache.remember('stats', 600, () => loadStats())   // database, file, memory or redis (CACHE_STORE)
const path = await req.file('avatar').store('avatars')  // uploads; Storage.url(path) is /storage/avatars/…
```

### Jobs

`Job.dispatch(...)` returns an object you can chain (`delay(seconds)`, `onQueue(name)`, `chain([...])`) and then `await`:

```js
await SendWelcome.dispatch(user)
await SendWelcome.dispatch(user).delay(60).onQueue('mail')
await SendWelcome.dispatchIf(user.wantsMail, user)
```

> [!WARNING]
> `dispatch` sends the job when you `await` it (or call `.then`). Calling it and forgetting the `await` sends nothing.

A job class says how it should be run. Everything is optional:

```js
// backend/app/Jobs/ImportCsv.js   (kreft make:job ImportCsv)
const { Job, RateLimited, WithoutOverlapping } = require('kreftjs/server')

class ImportCsv extends Job {
  static tries = 5                 // tries in all (0 = no limit; then give retryUntil())
  static backoff = 'exponential'   // or 10, or [10, 60, 300]: seconds before the next try
  static timeout = 120             // seconds one try may take
  static maxExceptions = 3         // errors allowed (a release() is not an error)
  static queue = 'imports'         // a named queue
  static unique = true             // not queued again while one with the same uniqueId() waits

  constructor(file) { super(); this.file = file }
  uniqueId() { return this.file.id }
  retryUntil() { return new Date(Date.now() + 3600_000) }
  middleware() {
    return [new RateLimited('imports', { max: 30, per: 60 }), new WithoutOverlapping(`file:${this.file.id}`)]
  }

  async handle() {
    if (this.attempts() > 1) Log.info('trying again')
    if (await busy()) return this.release(30)    // back on the queue in 30 seconds
    if (broken(this.file)) return this.fail('The file is not a CSV.')   // no more tries
  }
  failed(error) { /* after the last try */ }
}
```

Job middleware: `RateLimited(key, { max, per })` lets at most `max` jobs with that key run every `per` seconds (the others wait for the next window); `WithoutOverlapping(key)` never runs two with the same key at once; `ThrottlesExceptions(10, 600)` makes a job wait 10 minutes after 10 errors in a row; `Skip.when(fn)` removes it without running. A plain function `(job, next) => …` is middleware too.

#### Chains and batches

```js
const { Bus } = require('kreftjs/server')

// one after the other; when one fails, the rest is dropped and the catch job runs (with this.chainError)
await Bus.chain([new FetchFeed(url), new ParseFeed(url), new NotifyFollowers(url)]).catch(new FeedBroke(url)).dispatch()

// in parallel, with progress and callbacks
const batch = await Bus.batch(rows.map((r) => new ImportRow(r)))
  .name('import users')
  .then(new ImportDone(admin))       // every job succeeded
  .catch(new ImportFailed(admin))    // the first failure (this.failedJobId)
  .finally(new CleanUp())            // all done, either way
  .allowFailures()                   // keep going after a failure (otherwise the batch is cancelled)
  .dispatch()

const b = await Bus.findBatch(batch.id)
b.progress()   // 0–100      b.processedJobs()   b.failedJobs   b.finished()   await b.cancel()   await b.add([more])
```

Inside a batched job, `await this.batch()` is its batch. Callbacks are jobs, never functions: a function cannot be stored and run by another process. Batches are kept in the `job_batches` table (new apps have it; older ones: `kreft queue:batches-table`, then `kreft migrate`).

#### Workers

Queued jobs, listeners, mail, notifications and broadcasts run in the background. `kreft dev` and `kreft serve` work through the `high`, `default` and `low` queues every second (`QUEUE_NAMES`, or `QUEUE_WORKER=off` when a separate worker does it). Choose the driver with `QUEUE_CONNECTION`: `database` (the `jobs` table), `redis`, `memory` (this process only, for tests) or `sync` (at once).

```bash
kreft queue:work --queue=high,default      # takes queues in this order; Ctrl+C or SIGTERM finishes the current job first
kreft queue:work --max-jobs=500 --max-time=3600 --memory=256 --sleep=3   # stop after a while (a process manager starts it again)
kreft queue:restart                        # every worker stops after its current job (after a deploy)
kreft queue:failed                         # kreft queue:retry <id|all>, queue:forget <id>, queue:flush, queue:prune-failed --hours=48
kreft queue:monitor high,default --max=100 # how many wait; exit code 1 above --max (for an alert)
kreft queue:batches                        # kreft queue:retry-batch <id>, queue:prune-batches --hours=24
```

A job whose worker died while it ran is taken again after `QUEUE_RETRY_AFTER` seconds (90 by default; keep it above your longest `timeout`). With Redis, waiting, delayed and reserved jobs are kept apart, so a crash never loses one.

Hooks for logs and metrics: `Queue.before(fn)`, `Queue.after(fn)`, `Queue.failing(fn)`, or `Queue.on('retrying' | 'released' | 'queued', fn)`.

#### Testing jobs and events

```js
Queue.fake()
await placeOrder()
Queue.assertPushed(SendInvoice, (job) => job.order.id === 1)
Queue.assertPushedOn('high', ChargeCard)
Bus.assertChained([FetchFeed, ParseFeed])
Bus.assertBatched((b) => b.jobs.length === 3)
Queue.restore()

Event.fake()                          // or Event.fake([OrderShipped]): only those
await shipOrder()
Event.assertDispatched(OrderShipped, (e) => e.order.id === 1)
Event.restore()
```

#### Events and listeners

Listeners in `app/Listeners` find their event themselves (`static event = 'OrderShipped'`). A listener with `static queue = true` (or a queue name) runs on the queue, retries like a job (`tries`, `backoff`, `timeout`), can say `shouldQueue(event)` and gets `failed(event, error)`. A class with `subscribe(events)` in `app/Listeners` is a subscriber. `Event.listen('user.*', fn)` listens to every event whose name starts with `user.`; `Event.once`, `Event.until` (the first answer) and `Event.off` are there too.

### Uploads

`req.file('avatar').store('avatars')` saves with a random name and never trusts the original one. Only known plain-data extensions (images, PDF, text, office files, audio, video, archives) keep their extension; anything else is stored as `.bin`. Use `file.isImage()` to also check the file's real header, not only its name.

Files on the public disk are served from `/storage/…` as downloads of plain data, so an uploaded `.html` or `.svg` can never run scripts on your site.

### Scheduling

```js
// backend/routes/console.js
Schedule.call(async () => { await Post.onlyTrashed().forceDelete() }).daily().name('clean-trash')
Schedule.job(new SendDailyReport()).weekdays().at('08:00')
Schedule.command('send:report Daily').hourly()
```

`kreft dev` and `kreft serve` check the schedule every minute. Set `SCHEDULER=off` to run it from cron with `kreft schedule:run`; `kreft schedule:list` shows what is planned.

### Redis

Kreft includes its own Redis client (RESP2 over TCP or TLS) with no extra package. It works with Redis, Valkey and hosted Redis services.

```env
CACHE_STORE=redis
QUEUE_CONNECTION=redis
REDIS_URL=rediss://default:secret@host:6379/0      # or REDIS_HOST, REDIS_PORT, REDIS_USERNAME, REDIS_PASSWORD, REDIS_DB
REDIS_PREFIX=kreft_
```

```bash
kreftjs redis:ping        # PONG (1ms) — 127.0.0.1:6379/0
```

Redis also gives you atomic locks (`Cache.lock('report', 30)`) and publish/subscribe.

## Real-time: broadcasting and channels

Send events from the server to the browsers that are open, as they happen. Kreft has its own WebSocket server (no package to install) with Server-Sent Events as fallback, private and presence channels, whispers, and a client in the runtime that reconnects by itself.

```js
// backend/app/Events/OrderShipped.js   (kreft make:event OrderShipped --broadcast)
const { PrivateChannel } = require('kreftjs/server')
class OrderShipped {
  constructor(order) { this.order = order }
  broadcastOn() { return [new PrivateChannel(`orders.${this.order.id}`)] }
  broadcastAs() { return 'order.shipped' }               // optional: the name in the browser (default: the class name)
  broadcastWith() { return { id: this.order.id, at: this.order.shipped_at } }   // optional (default: its public fields)
}

await event(new OrderShipped(order))                     // listeners run, and the browsers on the channel get it
await broadcast(new OrderShipped(order)).toOthers(req)   // everyone except the browser that sent this request
await Broadcast.to('news').emit('headline', { title })   // without an event class
```

```js
// in the browser (any component or page)
Kreftjs.private(`orders.${id}`).listen('order.shipped', (e) => { order.status = 'shipped' })
Kreftjs.channel('news').listen('headline', (e) => headlines.unshift(e))
```

### Who may listen: routes/channels.js

Public channels are open to anyone. A channel whose name starts with `private-` or `presence-` needs permission, decided in `backend/routes/channels.js`:

```js
const { Broadcast } = require('kreftjs/server')

Broadcast.channel('orders.{id}', async (user, id) => (await Order.find(id))?.user_id === user.id)
Broadcast.channel('App.Models.User.{id}', (user, id) => String(user.id) === id)
Broadcast.channel('chat.{room}', (user, room) => ({ id: user.id, name: user.name }))   // presence: what the others see
Broadcast.channel('projects.{id}', require('../app/Broadcasting/ProjectChannel'))       // a class with join(user, id)
```

Before joining, the browser asks `POST /api/broadcasting/auth`. That route goes through your `auth` middleware (the session cookie with its XSRF header, or an API token) and then the callback. The answer is a token made with `APP_KEY` for that one socket and that one channel, so it can't be reused on another connection or for another channel, and member data can't be changed after it was signed. Change the middleware in `app/Http/Kernel.js` (`broadcasting: { middleware: ['auth'] }`). `kreft channel:list` lists the channels; `kreft make:channel Project` makes a channel class.

### Presence channels and whispers

```js
const room = Kreftjs.presence('chat.lobby')
  .here((members) => { online = members })          // everyone here when you join
  .joining((member) => online.push(member))
  .leaving((member) => online = online.filter((m) => m.id !== member.id))
room.members.value                                  // reactive list of who is here

room.whisper('typing', { name: me.name })           // to the others, without going through your code
room.listenForWhisper('typing', (e) => typing = e.name)
Kreftjs.leaveChannel('chat.lobby')
```

A user with several tabs counts once. On the server, `await Broadcast.members('presence-chat.lobby')` lists who is there.

### Notifications in the browser

Add `'broadcast'` to `via()`; the browser gets `toBroadcast(user)` (or `toArray`) on the user's private channel:

```js
class InvoicePaid extends Notification {
  via() { return ['database', 'broadcast'] }
  toBroadcast(user) { return { amount: this.invoice.amount } }
}
Kreftjs.private(`App.Models.User.${me.id}`).notification((n) => toast(n.type + ': ' + n.amount))
```

### The client

The connection opens on the first channel. It reconnects by itself (backoff with jitter, and as soon as the network is back), joins every channel again with fresh tokens, checks with a ping that the connection is alive, and falls back to Server-Sent Events when a WebSocket can't get through. `Kreftjs.api` sends `X-Socket-ID`, so `toOthers(req)` works with no extra code. Inside a component, `listen()` stops when the component goes away.

```js
Kreftjs.echo.state.value                       // 'connecting' | 'connected' | 'reconnecting' | 'offline'
Kreftjs.echo.setup({ path: '/broadcasting', authEndpoint: '/api/broadcasting/auth', transports: ['websocket', 'sse'] })
const other = Kreftjs.realtime({ host: 'realtime.example.com' })   // a second connection with its own settings
```

### Several processes or servers

`BROADCAST_CONNECTION=memory` (the default) is right for one server process. With several processes (a queue worker, a cluster, several servers behind a load balancer), set `BROADCAST_CONNECTION=redis`: every process sends and receives through Redis pub/sub, and presence members are kept in Redis, so a broadcast from `kreft queue:work` reaches browsers connected to the web server. A process that stops is dropped from the member lists within 30 seconds. `log` writes broadcasts to the log, and `null` drops them.

### Limits and security

| Setting (.env) | Default | What |
| --- | --- | --- |
| `BROADCAST_PATH` | `/broadcasting` | `<path>/ws` (WebSocket), `<path>/sse` (fallback) |
| `BROADCAST_MAX_MESSAGE_KB` | 16 | one message from a browser |
| `BROADCAST_MAX_PAYLOAD_KB` | 256 | one event from the server |
| `BROADCAST_MAX_CONNECTIONS` | 10000 | open sockets in one process |
| `BROADCAST_MAX_CONNECTIONS_PER_IP` | 100 | open sockets from one address |
| `BROADCAST_MAX_CHANNELS` | 100 | channels one socket may join |
| `BROADCAST_MAX_MESSAGES` / `BROADCAST_RATE_WINDOW_SEC` | 100 / 10 | messages a socket may send in that window (then it is closed) |
| `BROADCAST_MAX_FRAMES` | 1000 | frames of any kind (pings, fragments) a socket may send in that window |
| `BROADCAST_MAX_FRAGMENTS` | 128 | frames one message may be split into |
| `BROADCAST_MAX_BUFFER_KB` | 1024 | unsent data (messages, pongs) before a socket that does not read is dropped |
| `BROADCAST_ALLOWED_ORIGINS` | | other sites allowed to connect (`https://app.example.com`) |

Every private and presence subscription is checked on the server. A browser from another site can't connect (its `Origin` must be this site, `APP_URL`, `KREFT_ALLOWED_ORIGINS` or `BROADCAST_ALLOWED_ORIGINS`), and `kreft dev` refuses other host names (DNS rebinding). Frames must be masked and text must be UTF-8. Compression is not offered (no compression bombs), and a socket that reads too slowly is dropped instead of filling memory. Banned addresses (`SHIELD=true`) can't open one. The SSE fallback only accepts `application/json` messages to a secret socket id, so a form on another site can't send one.

Tests: `Broadcast.fake()`, then `Broadcast.assertBroadcast(OrderShipped)`, `Broadcast.assertBroadcastOn('private-orders.1')`, `Broadcast.assertNothingBroadcast()`.

On your own Node server: `require('kreftjs/server').Realtime.attach(httpServer)`, and send `Realtime.handleHttp(req, res, path)` the requests of the SSE fallback.

## Configuration

Settings come from `.env`, `backend/config/*.js` and defaults, through one helper:

```js
const { config } = require('kreftjs/server')

config('app.name', 'My app')
config('database.default', 'sqlite')
config.has('redis.connections.default')
config.set('app.debug', false)
```

Files in `backend/config/`: `app.js`, `auth.js`, `database.js`, `redis.js`, `session.js`. See [Environment variables](#environment-variables) for what `.env` controls.

### Sessions and inactivity

Two layers log out a user who walks away:

```env
SESSION_LIFETIME=120            # minutes of inactivity before the server drops the session
PUBLIC_SESSION_TIMEOUT=15       # minutes before the page itself sends the user to /login
PUBLIC_SESSION_WARNING=2        # minutes of warning before that
AUTH_TOKEN_DAYS=30              # a token unused for this many days stops working
```

`PUBLIC_` values are copied into the browser (`Kreftjs.env`); never put secrets in them.

### Behind a proxy

The visitor's address comes from the connection. Behind nginx, Cloudflare or a load balancer, list your proxies:

```env
TRUSTED_PROXIES=10.0.0.1          # or *
TRUSTED_PROXY_HOPS=1              # with *: how many proxies stand in front
```

`X-Forwarded-For` is read from the right, so the visitor cannot choose their own address.

## Testing

Backend code is tested with Node's own test runner and an in-memory SQLite database, so tests are fast and never touch your real data.

```json
{
  "scripts": { "test": "node --test \"tests/**/*.test.js\"" }
}
```

```js
// tests/models/post.test.js
const test = require('node:test')
const assert = require('node:assert/strict')
const { createSchema, setConnection } = require('kreftjs/server')
const { connect } = require('kreft/bin/db.js')
const Post = require('../../backend/app/Models/Post')

test.before(async () => {
  const db = await connect('sqlite::memory:')       // a new empty database for this test file
  setConnection(db)
  await createSchema(db).create('posts', (table) => {
    table.id()
    table.string('title')
    table.timestamps()
  })
})

test('a post can be created and found', async () => {
  const post = await Post.create({ title: 'Hello' })
  assert.equal((await Post.find(post.id)).title, 'Hello')
})
```

To test a whole project's tables, run its real migrations instead of building the schema by hand: `migrator.migrate(db, 'backend/database/migrations')`.

Component pages for the browser live in `frontend/tests/` and are opened with `kreft dev`.

## Laravel and WordPress integrations

Kreft separates **creating a standalone full-stack app** (`kreft new my-app`) from **adding Kreft into an existing backend framework** (`kreft init`).

Inside an existing Laravel or WordPress project, run:

```bash
kreft init                  # auto-detects Laravel (PHP, Rust or Go) or WordPress
kreft init laravel          # install Kreft into a Laravel app (SPA + Blade/Livewire islands), or a Laravel for Rust or Go app
kreft init wordpress        # install the Kreft WordPress widget plugin & REST client
```

### One page, three Laravels: PHP, Rust and Go

Kreft works with all three Laravels: the PHP one, [Laravel for Rust](#laravel-for-rust) and
[Laravel for Go](#laravel-for-go). You write each page once, as a `.kreft` file in `public/kreft/`, and it runs on any
of them.

A page behaves like a single-page app. The first visit gets ordinary HTML. After that, moving between pages fetches
only JSON, and the new page replaces the old one without a reload. You do not build a separate API for your pages, and
there is no build step for `.kreft` files. If you have used Inertia, it will feel familiar.

![Laravel keeps the server; Kreft takes the browser page with a .kreft file](images/diagrams/laravel-flow.png)

`kreft init laravel` finds your backend by itself:

| Backend | Kreft finds it by | Server helper it installs |
|---|---|---|
| PHP | `artisan` and `composer.json` | `app/Support/Kreft.php` |
| Rust | `laravel-rust` in `Cargo.toml` | `src/kreft.rs` |
| Go | `go.laravel.com` in `go.mod` | `kreft/kreft.go` |

Add `--force` to refresh the installed files later.

**Only the server helper is different.** Each backend gets one small helper that sends a page with its data, its
props. The same handler answers the first visit and every visit after it:

```php
return Kreft::render('Users', ['users' => $users]);                // PHP
```

```rust
kreft::page("Users").prop("users", users).render(&request).await   // Rust
```

```go
return kreft.Page("Users").Prop("users", users).Render(r)          // Go
```

The browser side is the same in every app. `public/js/kreftjs.js`, `public/js/kreft-bridge.js` and your `.kreft` pages
are copied byte for byte, and a page never knows which server sent it. So a page written for the PHP app runs
unchanged on the Rust or Go app.

**What each backend gives you:**

| Feature | What it does | PHP | Rust | Go |
|---|---|---|---|---|
| Props | Data the page gets | `Kreft::render($name, [...])` | `.prop()` | `.Prop()` |
| Deferred props | Loaded right after the page shows | `Kreft::defer()` | `.defer()` | `.Defer()` |
| Lazy props | Loaded only when the page asks | `Kreft::lazy()` | `.lazy()` | `.Lazy()` |
| Merge | Added to a list the page has, as in infinite scroll | `Kreft::merge()` | `.merge()` | `.Merge()` |
| Shared props | On every page, like the signed-in user | `Kreft::share()` | `shared()` | `shared` |
| Named routes | Lets a page call `kreft.call('users.update', id)` | `Kreft::routes()` | the `ROUTES` list | `kreft.Register()` |
| Leave the app | A full page load, for downloads or other sites | `Kreft::location()` | `kreft::location()` | `kreft.Location()` |
| Flash toasts | Redirect back with `success`, `error` or `status` | `back()->with()` | `Redirect::back().with()` | `web.Back().With()` |
| Permissions | Policy checks sent to the page | `Kreft::can()` | PHP only | PHP only |
| Islands | A Kreft widget inside a Blade or Livewire view | `<x-kreft>` | PHP only | PHP only |

**Forms and validation.** In a page, `kreft.form()` keeps the values in `form.data`, gives you `form.error(field)` and
`form.processing`, and sends with `form.post()`, `put()`, `patch()` or `delete()`. Validation stays on the server.
When Laravel answers `422`, each error appears under its field with no extra code. `form.post()` follows a redirect
quietly in the background, so call `kreft.visit()` when the page should move on:

```html
<!-- public/kreft/Login.kreft -->
state form = kreft.form({ email: '', password: '' })

action save() {
  const result = await form.post('/login')
  if (result.ok) kreft.visit('/')
}

<view>
  <form @submit.prevent={save}>
    <input k-model="form.data.email">
    <p k-if="form.error('email')">{form.error('email')}</p>
    <button disabled={form.processing}>Sign in</button>
  </form>
</view>
```

**How a visit travels.** One URL and one handler answer both kinds of request, and one header tells them apart:

1. The first visit has no `X-Kreft` header, so the server sends the HTML page: a CSRF meta tag, the two scripts and
   one `data-kreft-page` element holding the props as JSON.
2. The bridge loads the `.kreft` file that element names, then asks for any deferred props straight away.
3. Every later visit sends `X-Kreft: true`. The server answers with a JSON page object (`component`, `src`, `props`,
   `title`, `url`) and the bridge swaps the page in place.
4. A partial reload names the props to build again in `X-Kreft-Partial-Data` or `X-Kreft-Partial-Except`, so the
   others are not computed twice.

The server also sends `Vary: X-Kreft`, so a cache never gives JSON to a browser that asked for HTML.

**Two things that can trip you up:**

- **Use the bridge's form, not the runtime's.** The plain Kreft runtime has another form object, with `$error()` and
  `$submit()`. Neither exists on `kreft.form()` in a Laravel page, and the page stops with an error such as
  `login.$error is not a function`. Use `form.error()`, `form.data.email` and `form.post()`.
- **Browsers can keep an old page.** A page's address, such as `/kreft/Login.kreft`, stays the same when you edit the
  file, so a browser may run the old copy for hours. Add the file's modified time to the address (`?v=`) in the
  helper, so every edit gets a new one.

**Another backend?** Only the server half is new work. [The Kreft page protocol](PAGE_PROTOCOL.md) lists every header,
the HTML page, the JSON page object and how props are built. Write one helper that follows it, and your existing pages
work as they are. `kreft laravel:help` prints the details for the app you are in.

### Laravel: full-page `.kreft` SPA mode (no build step)

`kreft init laravel` installs:
- `app/Support/Kreft.php` — server-side response helper (`Kreft::render`, `share`, `defer`, `lazy`, `merge`, `can`, `routes`, `location`).
- `public/js/kreftjs.js` and `public/js/kreft-bridge.js` — reactive runtime + `window.kreft` bridge.
- `resources/views/kreft.blade.php` — SPA host view (auto-loads `@vite(['resources/css/app.css'])`, wraps `<x-layouts.app>` / `<x-app-layout>`, injects named routes, and cache-busts assets).
- `resources/views/components/kreft.blade.php` — `<x-kreft>` Blade/Livewire island component.
- `public/kreft/Counter.kreft` and `public/kreft/AGENTS.md` — starter component and AI guide.

To keep the two runtime files apart from your own JavaScript, put them where Laravel puts files that packages publish:

```bash
kreft init laravel --vendor
```

They go to `public/vendor/kreft/`, and the pages, the `<x-kreft>` component (and, in Laravel for Rust and Go, the page and
the helper) load them from there. An app that already has them in `public/js/` is moved, and Kreft's two files are
removed from `public/js/`. Later runs of `kreft init laravel` keep the folder; `--js` moves them back. Do not edit
them: `kreft init` replaces them as they are. To hide them in your editor as well, list them in its excluded files
(VS Code: `files.exclude` in `.vscode/settings.json`).

How `Kreft.php` and `kreft-bridge.js` talk to each other (headers, the page object, deferred and partial props) is written down in [the Kreft page protocol](PAGE_PROTOCOL.md), for anyone writing the same helper for another backend.

Scaffold a new `.kreft` page at any time with:

```bash
kreft laravel:page Users/Index
kreft laravel:help
```

Return `.kreft` pages directly from Laravel controllers (just like Inertia, with zero Vite/Node build step for `.kreft` files):

```php
use App\Support\Kreft;
use App\Models\User;

class UserController extends Controller
{
    public function index(Request $request)
    {
        $users = User::query()
            ->when($request->search, fn ($q, $s) => $q->where('name', 'like', "%{$s}%"))
            ->paginate(15)
            ->withQueryString();

        return Kreft::render('Users/Index', [
            'users' => $users,
            'stats' => Kreft::defer(fn () => ['total' => User::count()]),
            'can'   => Kreft::can(['create' => User::class]),
        ]);
    }
}
```

### The `window.kreft` bridge in `.kreft` pages

Inside any Laravel `.kreft` page, `kreft` (also `window.KreftBlade`) gives you SPA navigation, named routes, reactive forms, Livewire-style pagination, filters, and styled dialogs:

```html
<!-- public/kreft/Users/Index.kreft -->
prop users = {}
state f = kreft.filters({ search: '', sort: '' }, { only: ['users'], debounce: 300 })
derive pg = kreft.paginate(users, { only: ['users'] })

action editUser(u) {
  const res = await kreft.prompt('Edit user', [u.name, u.email], { labels: ['Name', 'Email'] })
  if (!res) return
  const [name, email] = res
  if ((await kreft.put(`/users/${u.id}`, { name, email }, { toast: 'User updated' })).ok) {
    kreft.reload({ only: ['users'] })
  }
}

action deleteUser(id) {
  if ((await kreft.delete(`/users/${id}`, { confirm: 'Delete this user?', toast: 'User deleted' })).ok) {
    kreft.reload({ only: ['users'] })
  }
}

<view>
  <input k-model="f.search" placeholder="Search users…" />
  <ul>
    {for u, i of pg.items key u.id}
      <li>
        {u.name} ({u.email})
        <button @click={editUser(u)}>Edit</button>
        <button @click={deleteUser(u.id)}>Delete</button>
      </li>
    {/for}
  </ul>
  <div k-html="pg.render()"></div>
</view>
```

| Helper | What it does |
|---|---|
| `kreft.visit(url, opts)` / `kreft.prefetch(url)` | SPA navigation (preserves scroll/focus, cancels stale requests) and hover prefetching. |
| `kreft.route(name, params)` | Resolves Laravel named routes exported via `Kreft::routes()`. |
| `kreft.call` / `submit` / `put` / `patch` / `delete` | CSRF-aware requests with `{ confirm, toast, only }` options. |
| `kreft.form(initial)` | Reactive form with validation `errors`, `processing`, `progress`, automatic `FormData` for files, and `_method` spoofing. |
| `kreft.filters(initial, opts)` | Debounced reactive URL query filters synced with partial reloads (`only`). |
| `kreft.paginate(paginator, opts)` | Livewire-style paginator helper (`pg.items`, `pg.links`, `pg.next()`, `pg.prev()`, `pg.render()`). |
| `kreft.toast(msg, opts)` / `confirm(msg, opts)` / `prompt(title, val, opts)` | Modern dialogs & toasts (6 positions, 4 types, multi-field prompts). Customize globally with `kreft.config({ toast, confirm, prompt, pagination })` using CSS classes or Tailwind utilities. |
| `kreft.modal` / `optimistic` / `exportCsv` / `exportExcel` / `exportJson` / `exportPdf` / `dnd` / `poll` / `shortcut` / `copy` | Built-in UI & data helpers; shortcuts and polls are automatically cleaned up on navigation. |

A `PUT`, `PATCH` or `DELETE` to your own site is sent as `POST` with an `X-HTTP-Method-Override` header. Laravel routes it by the header, so your `Route::put(...)` and `Route::delete(...)` work as usual, and a controller that ends with `return back()` or `redirect()->route(...)` brings the page it redirects to, without sending the change twice. In your server's access log these requests show as `POST`.

### Blade and Livewire islands

Embed any `.kreft` component inside an existing Blade or Livewire view:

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

### Laravel for Rust

[Laravel for Rust](https://laravel.com/rust/docs) apps get the same `.kreft` pages. Run `kreft init` (or
`kreft init laravel`) in the app's folder: Kreft finds `laravel-rust` in `Cargo.toml` and installs:

- `src/kreft.rs`: the server helper (`kreft::page`, `kreft::location`), and adds `pub mod kreft;` to `src/lib.rs`.
  It is yours to change: `shared()` at its top gives props to every page, and `ROUTES` lists the routes
  `kreft.call()` may use, because Laravel for Rust cannot list its routes from code.
- `resources/views/kreft.html`: the page a first visit gets (CSRF token, route table, scripts, and your
  `resources/css/app.css` through Vite when the app has it).
- `public/js/kreftjs.js`, `public/js/kreft-bridge.js`, `public/kreft/Counter.kreft` and `public/kreft/AGENTS.md`. The
  two `.js` files are listed in `.prettierignore`, so the app's `npm run check` does not reformat them.

The app's CI checks (`cargo fmt --check`, `cargo clippy -- -D warnings`, `cargo test`, `npm run check`) still pass
after `kreft init`.

Return a page from a handler:

```rust
use laravel::http::Response;
use laravel::prelude::*;

use crate::kreft;

pub async fn index(request: Request) -> laravel::Result<Response> {
    kreft::page("Users")                                       // public/kreft/Users.kreft
        .title("Users")
        .prop("users", User::query().get().await?)
        .defer("stats", async || Ok(stats::summary().await?))     // loaded right after the page shows
        .lazy("logs", async || Ok(logs::recent().await?))         // only on kreft.reload({ only: ['logs'] })
        .merge("feed", posts)                                     // appended to the list the page has
        .render(&request)
        .await
}
```

Everything else works as in PHP Laravel: `Redirect::back().with("success", "Saved.")` updates the page and shows a
toast, a failed `Valid<T>` gives `kreft.form()` its field errors, `PUT`, `PATCH` and `DELETE` from a page reach
`route.put(…)`, `route.patch(…)` and `route.delete(…)`, and `kreft::location(&request, url)` leaves the single-page
app. `src/kreft.rs` comes with its own tests, which run with `cargo test`. There are no Blade-style islands
(`<x-kreft>`) yet; write the island's `<div data-kreft="/kreft/Counter.kreft">` into a view by hand.

To build the CSS with `npm run build`, add `resources/css/app.css` to `input` in `vite.config.ts`. For Tailwind
classes in `.kreft` pages, add `@source "../../public/kreft";` to `resources/css/app.css`.

### Laravel for Go

[Laravel for Go](https://laravel.com/go/docs) apps get the same pages. Run `kreft init` (or `kreft init laravel`) in
the app's folder: Kreft finds `go.laravel.com` in `go.mod` and installs:

- `kreft/kreft.go` (the server helper: `kreft.Page`, `kreft.Location`) and `kreft/kreft_test.go`, which runs with
  `go test ./...`. `shared` at the top of `kreft.go` gives props to every page; the file is yours to change.
- `kreft.Register(app)` in `services.New` (`services/services.go`), so a page can call any named route:
  `route.Put("/posts/{post}", posts.Update).Name("posts.update")` and `kreft.call('posts.update', post.id, data)`.
  When `services.New` is not in the shape a new app has, Kreft leaves it alone and prints the two lines to add.
- `resources/views/kreft.html`, the runtime and bridge in `public/js/`, `public/kreft/Counter.kreft`,
  `public/kreft/AGENTS.md`, and the `.prettierignore` lines described for Rust above.

```go
import "app/kreft"

func Index(r *web.Request) *web.Response {
	return kreft.Page("Users"). // public/kreft/Users.kreft
		Title("Users").
		Prop("users", users).
		Defer("stats", func() (any, error) { return stats.Summary(r) }).
		Lazy("logs", func() (any, error) { return logs.Recent(r) }).
		Merge("feed", posts).
		Render(r)
}
```

Flash messages (`web.Back().With("success", "Saved.")`), validation errors (`web.Fail(err)` after `r.Validate`),
`PUT`, `PATCH` and `DELETE`, and `kreft.Location(r, url)` work as in Laravel for Rust. `resources/views` is built
into the app, so restart it after `kreft init`. The CSS notes for Rust above apply too.

### Accounts and dashboard pages (PHP, Laravel for Rust and Go)

Sign in, register, forgot and reset the password, verify an email, the dashboard and the profile are the same pages in
every Laravel, and so is the admin dashboard you can ask for. Laravel (PHP) gets them from a starter kit such as
Breeze or Jetstream; a new Laravel for Rust or Go app has a `users` table but no pages, so Kreft writes them as
`.kreft` pages together with the server code behind them:

```bash
kreft init laravel --auth
```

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
password reset emails and email verification, with `Authenticate` (a guest goes to the login page) and
`RedirectIfAuthenticated` (a signed-in user goes to the dashboard). Their own guides say the pages are the
application's: [Laravel for Go](https://laravel.com/go/docs/authentication) and
[Laravel for Rust](https://laravel.com/rust/docs/authentication). `--auth` writes those pages and marks them the way
each port finds them: Go names the routes `login`, `dashboard`, `password.reset`, `verification.notice` and
`verification.verify`; Rust marks the handlers with `#[laravel::auth::page(…)]`, using `login`, `home`,
`reset_password`, `verification_notice` and `verify_email`. Rename or move one of those pages and guests, reset links
or verification links stop finding it.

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
  (and `is_admin`), and the admin area adds a migration, the `kreft_admin` seeder (`database/seeders/kreft_admin.go`
  or `kreft_admin.rs`, with `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env.example`) and the `kreft:admin` command. A
  file that is not in the shape a new app has is left alone, and the line to add is printed. Running it again changes
  nothing; adding `--admin` later adds the admin area to the accounts you have.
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

`queue:work` sends the reset and verification emails (with `MAIL_MAILER=log` they are written to the log). The app's
own checks (`go vet`, `gofmt`, `cargo fmt --check`, `cargo clippy -- -D warnings`, the app's tests and `npm run check`)
still pass.

### Commands and pages: PHP, Laravel for Rust and Laravel for Go

Everything `kreft init laravel` adds, in one place. The flags can be combined, for example
`kreft init laravel --auth --admin --vendor`; `kreft add laravel` takes the same flags.
See also the standalone guides: [Laravel (PHP, Rust & Go) — English](LARAVEL.md) and [Arabic (`LARAVEL_AR.md`)](LARAVEL_AR.md).

**In this reference:** [Kreft commands](#kreft-commands) · [The admin command](#the-admin-command) ·
[Laravel's own commands](#laravels-own-commands) · [The account and admin pages](#the-account-and-admin-pages) ·
[Commands that were already there](#commands-that-were-already-there)

#### Kreft commands

Run these in the Laravel project folder.

| Command | Works in | What it does |
|---|---|---|
| `kreft init laravel --vendor` | PHP, Rust, Go | Puts `kreftjs.js` and `kreft-bridge.js` in `public/vendor/kreft/` instead of `public/js/`. An app that already has them in `public/js/` is moved, and later runs keep the folder. |
| `kreft init laravel --js` | PHP, Rust, Go | Moves those two files back to `public/js/`. |
| `kreft init laravel --auth` | Rust, Go | Adds login, register, logout, forgot and reset password, email verification, a dashboard and a profile page. If the app has no admin area, it asks whether to add one. |
| `kreft init laravel --auth --admin` | Rust, Go | Adds the admin area too, without asking. |
| `kreft init laravel --auth --no-admin` | Rust, Go | Adds only the account pages, without asking. |
| `kreft init laravel --auth` | PHP | Adds nothing, and points to Laravel's starter kits, which already have these pages. |

#### The admin command

`--auth --admin` adds a seeder and a command to the app, in Rust and Go:

| Command | What it does |
|---|---|
| `laravel db:seed kreft_admin` | Creates the first administrator from `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env`: a verified account with a hashed password. The email is saved in lowercase, as the register page saves it, and `ADMIN_PASSWORD` must pass the register page's rules (8 characters or more, at most 72 bytes). If that account exists, it becomes an admin with a verified email; its name and password stay as they are. Without the two keys, Go logs a warning and makes no one (so in Go a plain `laravel db:seed` or `migrate:fresh --seed` also makes the administrator when the keys are set); Rust runs it only when named, and stops with an error. |
| `laravel kreft:admin you@example.com` | Lets that user open `/admin`. |
| `laravel kreft:admin you@example.com --remove` | Takes admin access away. |

Put the first administrator's email and password in `.env` (`.env.example` lists the two keys) before
`db:seed kreft_admin`:

```
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=choose-a-strong-password
```

#### Laravel's own commands

These are Laravel's commands, not Kreft's. `kreft init laravel --auth` lists them when it finishes:

```bash
laravel migrate
laravel queue:work
laravel db:seed kreft_admin
laravel kreft:admin you@example.com
```

- `laravel migrate` adds the `users.is_admin` column when you added the admin area.
- `laravel queue:work` sends the password reset and verification emails.

#### The account and admin pages

`--auth` adds these in Rust and Go; in Laravel (PHP), a starter kit has them.

| Address | Page |
|---|---|
| `/login`, `/register` | Sign in, create an account |
| `/forgot-password`, `/reset-password/{token}` | Forgot password, choose a new one |
| `/email/verify` | Asks the user to verify their email, and sends a new link |
| `/dashboard`, `/profile` | Dashboard; name, email, password and deleting the account |
| `/admin`, `/admin/users` | Admin overview, and the user list (only with the admin area) |

For what each page does and how Laravel finds it, see
[Accounts and dashboard pages](#accounts-and-dashboard-pages-php-laravel-for-rust-and-go) above.

#### Commands that were already there

`kreft init laravel`, `kreft laravel:page <Name>` and `kreft laravel:help` work as before. `kreft help` and
`kreft laravel:help` also list `--vendor` and `--auth`.

### WordPress integration

`kreft init wordpress` generates the `kreftjs-widgets` WordPress plugin (`kreftjs-widgets.php`, `assets/kreft-wp-mount.js`) and REST client (`wordpress.js`) so you can mount `.kreft` widgets in posts and pages with `[kreft component="Counter" props='{"start":1}']`.

## Supabase, Firebase and BaaS backends (Web, Mobile & Desktop)

Connect any Kreft **Web**, **Mobile (Capacitor)**, or **Desktop (Tauri / Electron)** app to Supabase, Firebase, or open-source BaaS alternatives with zero extra npm dependencies:

```bash
kreft add supabase      # Auth, PostgREST, Storage, Edge Functions  → frontend/lib/supabase.js
kreft add firebase      # Auth, Firestore, Realtime DB, Storage     → frontend/lib/firebase.js
kreft add appwrite      # Auth, Databases, Storage                  → frontend/lib/appwrite.js
kreft add pocketbase    # Auth, Collections, Files                  → frontend/lib/pocketbase.js
kreft add nhost         # Hasura Auth, GraphQL, Storage             → frontend/lib/nhost.js
kreft add convex        # HTTP Queries, Mutations, Actions          → frontend/lib/convex.js
kreft add directus      # Auth, Items CRUD, Assets                  → frontend/lib/directus.js
```

Every generated client works identically across all three platforms:
- **Mobile (Android / iOS Capacitor):** automatically routes requests through `Kreftjs.native.api` (`CapacitorHttp`, bypassing WebView CORS) and stores auth tokens in `Kreftjs.native.secure` (Keychain / Keystore).
- **Web & Desktop (Tauri / Electron):** uses standard `fetch` and `localStorage`, reading `PUBLIC_*` variables from `.env` (auto-added to `.env.example`).

```js
import { supabase } from './lib/supabase.js'
await supabase.auth.signIn('ada@example.com', 'secret')
const rows = await supabase.from('todos').select('*')
```

# Tooling

## Command line

Run `kreft list` to see every command your installed version has, and `kreft help` for the options of the main ones.

### The main commands

| Command | What it does |
|---|---|
| `kreft new my-app` | Makes a standalone full-stack project (`--js`, `--ts`, `--bun`, `--db sqlite`, `--ui tailwind\|daisyui`, `--no-auth`, `--desktop` (Tauri default), `--tauri`, `--electron`, `--mobile`, `--harmony`, `--vite`, `--redis`). |
| `kreft init [laravel\|wordpress]` | Adds Kreft to an **existing** Laravel (PHP, Rust or Go) or WordPress project (auto-detects the framework when omitted). |
| `kreft laravel:page <Name>` | Scaffolds a new `.kreft` page inside a Laravel project (`public/kreft/<Name>.kreft`), and prints the handler for PHP, Rust or Go. |
| `kreft types` | Generates `frontend/kreft-api.d.ts` from backend actions, routes, models and migrations (`--check` for CI, `--json` for agents). |
| `kreft dev` | Development server with hot reload (`--port`, `--host`, `--db`, `--api`, `--server`, `--backend`, `--seed`, `--no-hot`, `--gc`). |
| `kreft build` | Compiles the app into minified files in `dist/`, excludes `tests/` (`--out`, `--base`, `--prerender`, `--obfuscate`, `--no-minify`). |
| `kreft serve [dist]` | Runs a built app for real users. Answers everyone, serves only the tables you list. `--share`: phones on this Wi-Fi too, with a QR code. |
| `kreft update` | Updates npm packages and refreshes `kreftjs.js` (`--core`, `--npm`, `--latest`, `--check`). |
| `kreft add <package\|baas>` | A safer `npm install`, or scaffold a cross-platform BaaS client (`supabase`, `firebase`, `appwrite`, `pocketbase`, `nhost`, `convex`, `directus`). See [Packages](#packages). |
| `kreft about`, `kreft env`, `kreft log`, `kreft tinker` | Versions and folders, environment, logs, a console with your models (`await User.count()`). |
| `kreft down --secret=x` / `kreft up` | Maintenance mode: visitors get `503`, and `/x` lets you in. |
| `kreft vscode` | Installs colors, snippets, folding and Emmet for `.kreft` files in VS Code, Antigravity, Cursor, Windsurf and VSCodium. |
| `kreft editor <name>` | The same for `sublime`, `zed`, `jetbrains` (WebStorm, PhpStorm, IDEA...) and `vim` (Vim, Neovim). |
| `kreft editor <name> --download [folder]` | Writes the plugin as one file instead of installing it: [Editor plugins](#editor-plugins). |
| `kreft electron:dev`, `kreft electron:build` | A desktop window, and installers: [Desktop apps](#desktop-apps-with-electron). |
| `kreft tauri:dev`, `kreft tauri:build` | The same with Tauri: [Desktop apps with Tauri](#desktop-apps-with-tauri). |
| `kreft harmony:build`, `kreft harmony:open` | A HarmonyOS project and DevEco Studio: [HarmonyOS apps](#harmonyos-apps). |
| `kreft mobile:init`, `mobile:build`, `mobile:open`, `mobile:dev` | iOS and Android apps with Capacitor: [Mobile apps](#mobile-apps-ios-and-android). |
| `kreft mobile:ui`, `mobile:icons`, `mobile:splash` | The phone UI kit, the app icon and the splash screen: [The phone UI kit](#the-phone-ui-kit). |
| `kreft mobile:components --json` | The kit as a manifest for people and AI agents: [The phone UI kit](#the-phone-ui-kit). |
| `kreft make:home --mobile` / `--desktop` | An app-style home page: [Home pages made for apps](#home-pages-made-for-apps). |
| `kreft build --pwa` | Also writes a manifest and a service worker (an installable site that works offline). |
| `kreft build --no-split` | Keeps every page in `app.js`. Without it, each page of `pages/` is its own file (`pages/Users.js?v=…`), loaded the first time it is visited, and `app.js` keeps only the shell, layouts and shared components (about half the size in a new app). Pages drawn on the server load their file the same way. |
| `kreft build --no-deploy` | Writes `dist/` only. Without it, a project with a backend also gets `deploy/`: the whole app ready to upload ([Deploying the backend](#deploying-the-backend)). |
| `kreft build --with-docs` | Keeps a `docs/` folder you added to the app. New projects do not include the manual; the Documentation links open https://kreftjs.com/docs. Without this flag a `docs/` folder is left out of the build (it is for development). |

### Generators and database

| Group | Commands |
|---|---|
| `make:` | `auth`, `teams`, `model`, `controller`, `page`, `routes`, `migration`, `seeder`, `factory`, `middleware`, `request`, `resource`, `policy`, `rule`, `job`, `event`, `listener`, `mail`, `notification`, `observer`, `command`, `lang`, `errors`, `admin`, `electron`, `tauri`, `harmony`, `mobile`, `home`, `vite` |
| `migrate` | `migrate`, `:rollback`, `:fresh`, `:refresh`, `:reset`, `:status`, `:file`, `:undo` |
| `db:` | `db:seed`, `db:wipe` |
| `queue:` | `work`, `start`, `stop`, `pause`, `resume`, `restart`, `status`, `failed`, `retry`, `flush`, `clear`, `table` |
| `schedule:` | `run`, `work`, `list` |
| Others | `route:list`, `cache:clear`, `storage:link`, `key:generate`, `event:list`, `log:clear` |
| Clearing caches | `cache:clear` (`clear:cache`, `clear cache`), `view:clear`, `optimize:clear` (`clear`), plus `config:clear`, `route:clear`, `event:clear` |

**Clearing caches, as in Laravel.** `kreft cache:clear` (or `kreft clear cache` / `kreft clear:cache`) empties the app's cache (`CACHE_STORE`: the cache table, `backend/storage/cache`, or Redis; it needs the database only when the cache is kept there). `kreft view:clear` (or `kreft clear view`) clears the pages the server drew ([Pages drawn on the server](#pages-drawn-on-the-server)): every running `kreft serve` and `kreft dev` empties its page cache within a second, also on another process or terminal. `kreft optimize:clear` (or simply `kreft clear`) does both at once and lists what it cleared. Kreft does not cache the config, the routes or the events (it reads them at every start), so `config:clear`, `route:clear` and `event:clear` say there is nothing to clear: a deploy script written for Laravel still runs. Browsers need no clearing: `kreft build` gives every changed file a new address (`?v=…`), also the modules a page imports.

`kreft dev --seed` seeds a brand-new database the first time. `kreft key:generate` writes a 256-bit `APP_KEY` into `.env` (`--show` prints it instead).

### Development server safety

- `kreft dev` answers only this computer (`127.0.0.1`) and only requests whose `Host` is a local name (`localhost`, `127.0.0.1`, `::1`, `*.localhost`). This stops DNS-rebinding attacks, where a web page tries to reach your dev server through its own domain name.
- To reach it through a tunnel or another name, set `KREFT_ALLOWED_HOSTS=my-tunnel.example`. To share it on your network, use `--share` (below).

### Open the app on a phone (same Wi-Fi)

`kreft dev --share` and `kreft serve --share` open the app to the phones, tablets and computers on the same network. The terminal lists this computer's network addresses (like `http://192.168.1.20:8000/`) and draws a QR code of the first one: point the phone's camera at it.

```bash
kreft serve --share
```

- With `kreft serve`, a production server sends plain `http://` visitors to `https://`. A phone on the same Wi-Fi has no certificate for this computer's address, so `--share` lets requests to those addresses through over `http://`. A request to your real domain is still sent to `https://`.
- Signing in needs `https://` in production (the login cookie is `Secure`), so on these addresses visitors see the pages but cannot log in. To try logins on a phone, use `kreft dev --share`.
- If the phone cannot open it, allow Node.js through this computer's firewall. Anyone on the network can open the app while the server runs: stop it with <kbd>Ctrl</kbd>+<kbd>C</kbd> when you are done.
- Requests that change data in `--api` or `--db` mode are refused when they come from another web site (a browser `Origin` that is not local).
- **Moving or deleting the project folder.** The operating system cannot refuse a delete, so the server says so after it happens: if the project folder is deleted or moved to the Trash while `kreft dev` or `kreft serve` runs, it stops at once with a message. Any `kreftjs` command started from a deleted folder or one in the Trash refuses to run. Stop the server with <kbd>Ctrl</kbd>+<kbd>C</kbd> before you move or delete a project.

## Developer tools

Everything here comes with Kreft. Nothing else to install.

**Hot reload.** While `kreft dev` runs, save a `.kreft` file and only that component is swapped; its state stays. A `.css` file is reloaded without a page refresh, and an error shows an overlay with the file and line.

**Kreft DevTools.** The **S** button in the corner (or <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>D</kbd>) opens a panel. In the phone app the button is hidden so it never covers the bottom bar; to show it there run `localStorage.setItem('kreft:devtools-button', 'on')` in the app's console:

| Tab | Shows |
|---|---|
| Components | The live tree. Pick one to see props, state and derived values, and change state right there. |
| Stores | Every store's values, which you can change, and `$reset()`. |
| Route | The current route and every route, with a button to go there. |
| Timeline | Store actions and bus messages as they happen. |

The button and the panel only exist under `kreft dev`; built apps never include them.

**Types.** `kreftjs.d.ts` describes everything in `Kreft`, so TypeScript and your editor know it. `kreft new` copies it into new projects, and `kreft update --core` refreshes it.

### Error monitor

In development, an uncaught error on the server shows an interactive page instead of a bare message:

- A stack explorer that hides vendor frames and highlights yours.
- A source preview around the failing line.
- A suggestion engine for common mistakes (a method typo on a model, reading a property of `undefined`, a missing table that needs `kreft migrate`).
- The request: method, URL, route and query values, body, headers and client address. Passwords, tokens, cookies and CSRF values are masked.
- Copy the error as Markdown for an issue, or as JSON.

The page is only shown when `APP_ENV` is not `production` and `APP_DEBUG` is true. **In production the same error answers a plain `Server error.`** with no stack or file names.

Frontend errors use the same design through `errors/ErrorMonitor.kreft`; pass it a caught exception:

```html
import ErrorMonitor from 'errors/ErrorMonitor.kreft'
state caught = null

<view>
  <error-monitor k-if="caught" error={caught} status={500} title={caught.name} message={caught.message}></error-monitor>
</view>
```

## Editor plugins

Kreft has a plugin for each editor (this page online: [kreftjs.com/docs](https://kreftjs.com/docs#editor-plugins)). Every one gives `.kreft` files colors, snippets and **Emmet**: type `ul>li.item*3` in `<view>`, or `m10`, `df`, `bgc` in `<style>`, and expand it.

| Editor | Install | Download as a file | Source |
|---|---|---|---|
| VS Code, Antigravity, Cursor, Windsurf, VSCodium | `kreft editor vscode` | `kreft-vscode-<version>.vsix` | [editors/vscode](https://github.com/gadhyare/kreftjs/tree/main/editors/vscode) |
| Sublime Text | `kreft editor sublime` | `Kreft.sublime-package` | [editors/sublime](https://github.com/gadhyare/kreftjs/tree/main/editors/sublime) |
| Zed | `kreft editor zed` | `kreft-zed-<version>.zip` | [editors/zed](https://github.com/gadhyare/kreftjs/tree/main/editors/zed) |
| WebStorm, PhpStorm, IntelliJ IDEA, PyCharm, Android Studio | `kreft editor jetbrains` | `kreft-jetbrains-<version>.jar` | [editors/jetbrains](https://github.com/gadhyare/kreftjs/tree/main/editors/jetbrains) |
| Vim, Neovim | `kreft editor vim` | `kreft-vim.zip` | [editors/vim](https://github.com/gadhyare/kreftjs/tree/main/editors/vim) |

`kreft editor all` installs every one. `kreft editor` alone prints the list. The plugin in your editor does not update itself: after you update Kreft, run the command again.

What each editor colors in a `.kreft` file:

| | VS Code and its forks, Sublime Text, Vim | Zed, JetBrains IDEs |
|---|---|---|
| `<view>` HTML, `<style>` CSS, the script as JavaScript | yes | yes (JetBrains: the JavaScript in `<script>` only) |
| Kreft keywords (`state`, `action`, `secure`, `on ready`, `every 30 seconds`...) | yes, every one | no: they read `.kreft` as HTML |
| `{if}`/`{for}` blocks, `{ }` expressions, `k-*`, `@event`, `:bind` | yes | `k-*`, `@event`, `:bind` only |
| `<edge-*>`, `<kreft-*>` and component tags | yes | yes |

### Download a plugin

Add `--download` and the plugin is not installed: it is written as one file, in the form the editor installs by itself. Use it to share the plugin with your team, to keep it, or to set up a computer that has no Kreft.

```bash
kreft editor vscode --download            # kreft-vscode-<version>.vsix in this folder
kreft editor jetbrains --download ~/Downloads
kreft editor all --download plugins       # the five files in ./plugins
```

Without a Kreft project, `npx` does the same:

```bash
npx kreftjs@beta editor sublime --download
```

The command prints the file and how to install it. The same steps are below.

### VS Code, Antigravity, Cursor, Windsurf

```bash
kreft editor vscode
```

It installs the extension in every one of these editors it finds, and sets the project's `.vscode/settings.json`. Restart the editor. (`kreft vscode` is the same command.)

From a file: `kreft editor vscode --download`, then in the editor open *Extensions > the `...` menu > Install from VSIX...* and pick `kreft-vscode-<version>.vsix`. Or from a terminal:

```bash
code --install-extension kreft-vscode-2.6.0.vsix
```

Antigravity, Cursor and Windsurf search [Open VSX](https://open-vsx.org), not the VS Code Marketplace, and Kreft is not on Open VSX yet: a search for "Kreft" in their Extensions view finds nothing. Install it with `kreft editor vscode`, or from the `.vsix` with *Install from VSIX...* or the editor's own command: `antigravity-ide --install-extension`, `cursor --install-extension`, `windsurf --install-extension`.

You get: colors for `<view>`, `<style>` and `<script>`, every Kreft keyword, `{if}`/`{for}` blocks, `{ }` expressions and `k-*`/`@event`/`:bind` attributes, *Format Document*, snippets (`kreftjs`, `state`, `action`, `for`, `kreft-wait`...), folding, and Emmet. If you have your own `emmet.includeLanguages` setting, the extension asks once and adds `"kreftjs": "html"` to it. To expand with Tab, set `"emmet.triggerExpansionOnTab": true`.

### Sublime Text

```bash
kreft editor sublime
```

It copies the package to `Packages/Kreft`. Reopen your `.kreft` files.

From a file: `kreft editor sublime --download`, then *Preferences > Browse Packages...*, go one folder up, and put `Kreft.sublime-package` in `Installed Packages`. Do not rename the file: its name is the package's name.

For Emmet, install the **Emmet** package: *Command Palette > Package Control: Install Package > Emmet*. It needs no setting.

### Zed

```bash
kreft editor zed
```

It puts the extension in `~/.kreft/editors/zed`. In Zed, open the command palette, run **zed: install dev extension** and pick that folder. Zed compiles the extension, so [Rust](https://rustup.rs) must be installed.

From a file: `kreft editor zed --download`, unzip it, and pick the `kreft-zed` folder in the same command.

Zed reads a `.kreft` file with its HTML grammar: the markup, the CSS, `k-*`/`@event`/`:bind` attributes and the script at the top (as JavaScript) are colored, but the Kreft keywords and the `{ }` in the markup are not. That needs a tree-sitter grammar for Kreft, which does not exist yet.

Emmet needs no other extension and no setting: the Kreft extension starts the Emmet language server itself (Zed downloads it the first time). To turn it off:

```json
"languages": { "Kreft": { "language_servers": ["!kreft-emmet"] } }
```

### JetBrains IDEs

For WebStorm, PhpStorm, IntelliJ IDEA, PyCharm, RubyMine, GoLand, Rider and Android Studio, 2022.3 or newer.

```bash
kreft editor jetbrains
```

It builds the plugin and puts it in every JetBrains IDE it finds. Restart the IDE.

From a file: `kreft editor jetbrains --download`, then *Settings > Plugins > the gear > Install Plugin from Disk...* and pick `kreft-jetbrains-<version>.jar`.

A `.kreft` file opens as HTML, so the markup, the CSS in `<style>` and the JavaScript in `<script>` are colored and completed, and Emmet expands with Tab. The snippets are live templates: *Settings > Editor > Live Templates > Kreft*. Emmet for CSS needs an IDE with web support (WebStorm, PhpStorm, IDEA Ultimate, PyCharm Professional); Kreft-only syntax such as `state x = 0` is shown as plain text.

### Vim and Neovim

```bash
kreft editor vim
```

It copies the plugin to `pack/kreft/start/kreft` in your Vim and Neovim folders. It colors every Kreft keyword, the script as JavaScript, `{if}`/`{for}` blocks, `{ }` expressions and `k-*`/`@event`/`:bind` attributes, and `%` (with the matchit plugin) jumps between `{if}`, `{elif}`, `{else}` and `{/if}`.

From a file: `kreft editor vim --download`, then unzip `kreft-vim.zip` into `~/.vim/pack/kreft/start/` (Neovim: `~/.config/nvim/pack/kreft/start/`).

For Emmet, install [emmet-vim](https://github.com/mattn/emmet-vim) and press `Ctrl+y` then `,` after an abbreviation. In Neovim (0.11 or newer) you can use the Emmet language server instead (`npm i -g @olrtg/emmet-language-server`):

```lua
vim.lsp.config('emmet_language_server', {
  cmd = { 'emmet-language-server', '--stdio' },
  filetypes = { 'html', 'css', 'kreft' },
  init_options = { includeLanguages = { kreft = 'html' } },
})
vim.lsp.enable('emmet_language_server')
```

### Another editor

An editor that takes TextMate grammars can use `editors/vscode/syntaxes/kreftjs.tmLanguage.json`. For Emmet, tell the editor to treat `.kreft` files as HTML: that is all the plugins above do.

## Build and deploy

`kreft build` compiles your app ahead of time:

```bash
npm run build      # or: kreft build
npm run preview    # check the result: kreft dev dist
```

| File | What it is |
|---|---|
| `index.html` | Your page, now loading the files below. |
| `kreftjs.js` | The framework. |
| `app.js` | Every `.kreft` file, already compiled. |
| `app.css` | All `<style>` blocks; scoped ones already scoped. |
| `main.js` | The inline `<script>` code from `index.html`. |
| `deps/`, `vendor/` | The npm packages and CSS your `.kreft` files import, minified. |

What you get:

- **A faster first load.** The browser downloads one `app.js` and compiles nothing.
- **A strict Content-Security-Policy works.** Every expression becomes a real function, so the built app never uses `eval` or `new Function`.
- **Errors before you deploy.** A mistake in any `.kreft` file stops the build and names the file and line.

![The build pipeline: compile .kreft files, bundle the runtime, write pages and assets into dist/](images/diagrams/build-pipeline.png)

Options: `kreft build ./site --out public` builds another folder, `--base /` changes `<base href>`, and `--url https://example.com` sets the site address for SEO files (default: `APP_URL` from `.env`). `--no-htaccess` skips `.htaccess`, and `--no-seo` skips automatic SEO & AI discovery files. For web builds, `kreft build` automatically generates `sitemap.xml`, `robots.txt`, and `llms.txt` (following `llmstxt.org`, listing only public non-auth/non-dev pages), enriches missing Open Graph, Twitter Card, canonical, and JSON-LD `WebSite` tags in `index.html`, and enables gzip compression (`mod_deflate`) and security headers in `.htaccess` without overwriting any files or tags you already wrote. In production (`kreft serve`), local build URLs (`http://localhost:8000`) in `sitemap.xml`, `robots.txt`, and `llms.txt` are rewritten to your live `APP_URL` automatically. If esbuild is installed (`kreft add -D esbuild`), `kreftjs.js`, `app.js`, `main.js` and the CSS are minified in the output (`kreftjs.js`: about 44 kB gzipped instead of 69 kB); `--no-minify` copies them as they are. esbuild is not installed with `kreftjs`, so a new app builds without minifying until you add it; the build then says so under its summary (`Not minified: esbuild is not installed …`). Pass `--stealth` (or set `"build": { "stealth": true }` in `kreftjs.config.json`, enabled by default in new web, mobile, Electron, and Tauri apps; override with `--no-stealth`) to hide framework fingerprints: `kreftjs.js` is renamed to `vendor.<hash>.js`, `kreftjs-native.js` to `bridge.<hash>.js`, `window.Kreftjs` / `window.Kreft` are removed from the global scope (bound internally to `window.__appRt`), `version` is cleared, `data-kreft-*` DOM attributes become `data-v-*`, and Kreft banner comments are stripped from the runtime, `app.js`, `app.css`, and `.htaccess`. In Electron desktop apps, `Electron/<version>` is also stripped from the default `User-Agent`, DevTools are disabled in production, and Tauri release binaries strip debug symbols (`strip = true`).

### Upload to a host

**Static hosting: Hostinger, cPanel, any Apache host.** Upload what is *inside* `dist/` (not the `dist` folder itself) to the folder the website is served from, normally `public_html`. In Hostinger's hPanel: **Files → File Manager → public_html → Upload**, or use FTP. Do not use the "framework" or "Node.js app" importers for this: they look for a `package.json` and say *Unsupported framework or invalid project structure*, because `dist/` holds only finished files.

`kreft build` also writes the page-address rules for the other hosts: `dist/_redirects` (Netlify, Cloudflare Pages, Render), `dist/web.config` (IIS, Windows hosting), `dist/nginx-kreft.conf` (nginx on a VPS: include it in the server block) and `dist/404.html`. A host with none of these rules can still serve every page: build with `kreft build --prerender`, so each page is a file of its own.

`kreft build` also writes `dist/.htaccess`:

```apache
RewriteEngine On
RewriteBase /
RewriteRule ^index\.html$ - [L]
RewriteCond %{REQUEST_FILENAME} !-f
RewriteCond %{REQUEST_FILENAME}/index.html !-f
RewriteCond %{REQUEST_URI} !^/api/
RewriteCond %{REQUEST_URI} !\.[A-Za-z0-9]+$
RewriteRule . /index.html [L]
```

Apache only knows the files on disk, so without these rules `/docs` or any other clean address gives a 404 when someone opens or reloads it. With them, every page address (no file extension, not under `/api/`) that is not a real file, or a folder with its own `index.html`, opens `index.html` and the router takes over. A missing file such as `app.js`, or an `/api/` address, stays a plain 404, so code that asks for data never receives the page's HTML. Upload the file too (it starts with a dot, so some file managers hide it; turn on "show hidden files"). If the site lives in a folder, build with `--base /folder/` and the rules follow it. An `.htaccess` you keep in `public/` is used as it is. `kreft build` also puts a short hash into the address of each script and style sheet (`app.js?v=28a965f6`), and the `.htaccess` tells the host never to keep `index.html`. Hosts cache `.js` and `.css` for days, so without the hash visitors would keep running the old runtime and old pages after you upload a new build. A relative base (`--base ./`, used by the desktop build) gets no file.

> [!NOTE]
> This hosts the front end only. Login, the database and everything under `/api` need the Node.js server, which Apache does not run.

**A Node.js plan or a VPS.** Upload the whole project (without `node_modules`), not `dist/`. Add Kreft to its dependencies with `npm install kreftjs@latest`, build with `npm run build`, and start the server with `npm start` (`node server.js`, or `npm run serve` — both read the `PORT` your host sets; use `npm run dev` only for local development).


On a VPS, keep it running with PM2 and put nginx in front of it for your domain and HTTPS:

```bash
npm install && npm run build
npm i -g pm2
pm2 start "npm run serve" --name my-app && pm2 save
```

```nginx
server {
    server_name example.com;
    location / {
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

Then `sudo certbot --nginx -d example.com` adds HTTPS. Set `APP_ENV=production` and a real `APP_KEY` in `.env` first, and read the [Production checklist](#production-checklist).


### Publish the website (kreftjs.com)

The Kreft website is the `demo/` app plus the `docs/` manual. Three commands make it, and a fourth puts it online:

```bash
npm install kreftjs@latest     # in a project that uses Kreft; in this repository, plain: npm install
npm run build                  # writes the finished site to dist/kreftjs-com
```

Then upload what is *inside* `dist/kreftjs-com` (not the folder itself, and including the hidden `.htaccess`) to the folder kreftjs.com is served from, normally `public_html` (see [Upload to a host](#upload-to-a-host)). Open https://kreftjs.com and reload a page such as `/docs` to check that the clean addresses work.

`npm run build` runs `kreft build demo --out dist/kreftjs-com --base / --include docs`. `--base /` makes every path start at the site's root, and `--include docs` copies the manual in. To look at the result before you upload it, run `npm run preview`.

**Releasing a new version of the package.** This is done by the maintainer, before the site is built, so the site and the package agree.

A version lives in `package.json`, in `package-lock.json` (two places) and in `kreftjs.js` — the header comment and `VERSION`, which is what `Kreftjs.version` and `kreft --version` report. New apps carry their own copy of that file. The tests compare the first and the last, so a half-done bump fails them. A version can be published only once, so always move forward.

```bash
node bin/esm.js --check && npm test    # the regression tests must pass
npm version <next-version> --no-git-tag-version --ignore-scripts  # updates package.json and package-lock.json
# then set the header line and VERSION in kreftjs.js to the same number, and refresh the copies:
cp kreftjs.js templates/app/frontend/kreftjs.js && node bin/esm.js && node scripts/playground-runtime.js
npm pack --dry-run                     # review the package contents
npm publish --access public            # publishes as latest; runs the tests again; needs npm authentication
npm view kreftjs dist-tags             # latest shows the new number
```

`package.json` sets public access, the official npm registry and the `latest` tag, so `npm publish` puts this version on `latest`: existing installs get it with `npm i -g kreftjs@latest`. A version number can be published only once, so the next try is the next number. To test the folder you are in without publishing anything, run `npm link` (undo with `npm unlink -g kreftjs`). `kreft --version` after `npm install -g` reads the globally installed package, not the repository.

**Trying a version before everyone gets it.** Publish it under another tag. `latest` and `beta` stay on the old version, so nobody gets it by accident:

```bash
npm publish --tag beta --access public             # npm asks you to approve in the browser
npm install -g kreftjs@beta                         # you, on any computer
kreft --version                                     # shows the new number
npm dist-tag add kreftjs@<next-version> latest      # when it is good: latest moves
```

### Ready HTML for every page: `--prerender`

```bash
npm i -D jsdom                              # once per project
kreft build --prerender                       # every route without :params
kreft build --prerender /users/1,/users/2     # and these addresses too
```

Each page is opened in a simulated browser, its data loaded, and the result saved as `dist/<page>/index.html`, so visitors and search engines get finished HTML.

The tags a page sets with `.seo({...})` or `meta` (description, canonical, Open Graph, Twitter, `hreflang`, JSON-LD, `lang` and `dir`) are saved in the page's HTML too, so link previews and crawlers that don't run JavaScript see them. A canonical written in `index.html` is kept for the home page only. A page where the app shows its error page is skipped.

Pages that come from your data (`/posts/:slug`) need their addresses: `kreft build --prerender --urls urls.js`. The file is `urls.json` (a list), `urls.txt` (one address per line), or `urls.js` (a list, or an async function that returns it).

### SEO for pages from your database: `backend/routes/seo.js`

A page whose content comes from a table can't be known at build time. List what the server should put in `<head>` for an address:

```js
// backend/routes/seo.js
const Post = require('../app/Models/Post')

module.exports = {
  '/': { title: 'My shop', description: 'Everything for the home' },
  '/posts/:slug': async ({ slug }) => {
    const post = await Post.where('slug', slug).first()
    if (!post) return null                  // a real 404, with noindex
    return {
      title: post.title,
      description: post.excerpt,
      og: { image: post.image },
      schema: { '@type': 'Article', headline: post.title },
      alternates: { en: `https://example.com/posts/${slug}`, ar: `https://example.com/ar/posts/${slug}` },
    }
  },
  // the addresses of your data pages, for `kreft sitemap`: '/path' or { path, lastmod }
  urls: async () => (await Post.all()).map((p) => ({ path: '/posts/' + p.slug, lastmod: p.updated_at })),
}
```

`kreft dev` and `kreft serve` answer a page request with `index.html` plus the tags of the first matching address (`:param` and a trailing `/*` work). Set `APP_URL` and each page also gets its `canonical`. An address that isn't listed is the normal page. The browser keeps these tags until the first navigation, then the router's own tags take over.

### Pages drawn on the server

Like Next.js and Nuxt, `kreft dev` and `kreft serve` can answer every page request with the page already drawn: the visitor sees the content at once, search engines and link previews see it without running JavaScript, and the browser then takes the page over.

```bash
KREFT_SSR=all           # every visitor (new apps: in .env)
KREFT_SSR=bots          # crawlers and link previews only (the default for older apps)
KREFT_SSR=off           # never
```

How it works:

- **No extra package.** Kreft draws the page with its own small server DOM, in a fresh sandbox for every page, so nothing (stores, the signed-in user, caches) passes from one visitor to another. `KREFT_SSR_ENGINE=jsdom` uses jsdom instead (`npm i -D jsdom`).
- **The data is loaded on the server.** Your pages don't change: `load posts = api.get('/api/posts')` runs on the server while the page is drawn. The answers go into the page (`<script type="application/json" id="kreft-data">`), and the browser's first `api.get` of the same address uses them instead of asking again. In the browser the page shows the same thing at once, with no second request.
- **Signed-in visitors get their own page.** A visitor is signed in when the request has the session cookie (`kreft_session`, or `SESSION_COOKIE`), another login cookie you name in `KREFT_SSR_COOKIES` (comma-separated), or an `Authorization` header; any other cookie (analytics, a theme) gets the guest page, so a made-up cookie cannot skip the cache. The visitor's cookie (or API token) goes with the page's requests to your own server, never to another site. New apps' `auth` store starts from `window.__KREFT_SSR_USER__` (the answer of `/api/user`, or `KREFT_SSR_USER_URL`), so pages behind `.middleware('auth')` are drawn with the user's data. Such a page is sent with `Cache-Control: private, no-store` and is never cached or shared.
- **Guests share a cache, refreshed like Next.js ISR.** A page drawn for a visitor who is not signed in is kept for `KREFT_SSR_TTL` seconds (default 300; `kreft dev` never keeps them). When it is older, the next visitor still gets it at once while it is drawn again in the background for the visitor after (`KREFT_SSR_STALE=off` waits for the new drawing instead). The same address asked twice at once is drawn once.
- **Draw a page again on demand.** After a change, tell the server which pages are out of date; the next visitor gets them drawn fresh:

  ```js
  const { revalidatePage } = require('kreftjs/server')
  await post.save()
  revalidatePage('/posts/' + post.slug)   // one page;  revalidatePage('/posts/*') a group;  revalidatePage('*') all
  ```

  It acts on the server process it runs in (with several processes, each one's copy expires after `KREFT_SSR_TTL`). To clear every page in every process at once, run `kreft view:clear`.
- **Limits.** `KREFT_SSR_CONCURRENCY` pages are drawn at once (8 with the built-in engine, 2 with jsdom); the others wait up to 15 seconds. A page that takes longer than 15 seconds, fails, or is not a page of the app gets the normal page, and is not tried again for 30 seconds. While drawing, nothing is requested from other sites, WebSockets and timers don't run, and the page sees `window.__KREFT_SSR__ = true`.
- If the app shows its `errors/404.kreft` page, the answer has status 404. A page that `kreft build --prerender` already drew is sent as it is. Responses carry `Vary: User-Agent, Cookie, Authorization` and the same security headers as every other page.

In production the built app draws a guest page in about 0.2 seconds the first time and answers from the cache after that; a signed-in page takes about the same, every time.

### Sitemap and robots.txt: `kreft sitemap`

```bash
kreft sitemap --url https://example.com                  # public/sitemap.xml and public/robots.txt
kreft sitemap --url https://example.com --urls urls.js   # and the addresses in that file
```

It lists the routes of `Kreftjs.router({ routes })` in `index.html` and `routes/web.kreft`, skipping redirects and patterns like `/posts/:id`, plus the `urls` of `backend/routes/seo.js` and `--urls`. A `lastmod` is written only when you give one (a database date such as `2026-01-02 10:00:00` becomes `2026-01-02`). A route can list `alternates: { en: '/about', ar: '/ar/about' }` for `xhtml:link` entries.

### Deploying the backend

In a project with a backend, `kreft build` writes two folders: `dist/` (the website, as before) and `deploy/`, the whole app ready to upload to a Node.js host, in the same folders as your project (like a Laravel app), not packed into one file:

```
deploy/
├── public/               the built website (with sitemap.xml, robots.txt, llms.txt, .htaccess)
├── backend/              the server: routes, controllers, models, migrations, storage/
├── lang/                 when the project has it
├── server.js             the start file hosts find by themselves: kreft serve public, from any folder
├── package.json          main + npm start = server.js · npm run build · npm run migrate · deps + kreftjs + DB driver
├── .env.example          the settings to fill in
├── deploy-manifest.json  compact, zero-secret JSON map of routes, tables, env names, SEO and ops for AI agents
├── AGENTS.md / CLAUDE.md maintenance and troubleshooting guide for AI agents (refused by .htaccess)
├── .htaccess             a guard for the wrong upload (the whole folder in public_html)
├── Dockerfile  .dockerignore  ecosystem.config.cjs (pm2)
└── README.md             the steps for each kind of host
```

Upload `deploy/` and, on the server:

```bash
npm install --omit=dev        # kreftjs, your packages and the database driver
cp .env.example .env          # fill it in: APP_KEY (npx kreft key:generate --show), APP_URL, DATABASE_URL, MAIL_URL …
npm run migrate               # creates or updates the tables (or KREFT_MIGRATE_ON_START=true)
npm start                     # node server.js (PORT and HOST from the host or .env, default 8000)
```

What never goes into `deploy/`: your `.env` (its `.env.example` is your project's own, or one made from `.env` with the secret values left empty), `node_modules`, the SQLite database of your computer, the contents of `storage/` (logs, uploads, cache), hidden files, keys and certificates. `package-lock.json` is copied into `deploy/` only when its dependencies match `deploy/package.json` cleanly, so hosts never fail `npm ci` on stripped `devDependencies`, `kreftjs`, or added database drivers. `deploy/package.json` also includes a `build` script that checks `public/index.html`, so hosts that run `npm run build` on `deploy/` (Hostinger `hbuilds`, Render, Railway) finish without error. Uploads live in `backend/storage/app` on the server, so keep that folder when you upload a new build. `kreft build` only deletes a `deploy/` folder it made itself (it carries a `.kreft-deploy` file); `kreft build --no-deploy` writes `dist/` only.

**The start file.** `server.js` goes to its own folder, then runs `kreft serve public` with the `kreftjs` package installed next to it (or found through `NODE_PATH`, such as cPanel/GoDaddy's `nodevenv`). It ignores launcher arguments when loaded by Passenger or LiteSpeed `lsnode`, and never lets stray command-line words overwrite `public/` or `dist/`. So it works as the "Application startup file" of cPanel's *Setup Node.js App* (Passenger, also on GoDaddy and Namecheap), as the entry file of a Hostinger Node.js app (`hbuilds`), under pm2, in Docker, or as `node server.js`, whatever folder the host starts it from. A project with `"type": "module"` gets the same file as an ES module.

**Environment and database settings.** In production, Kreft reads `.env` first and falls back to `.env.production` if no `.env` is present; real environment variables from the host always win (unless left empty). Outer quotes pasted into hosting panels (such as `"base64:..."`) are stripped, UTF-8 BOMs are ignored, `$` inside passwords (such as `MyP$ss123`) is kept untouched when not naming a defined variable, and `${APP_NAME}` inside `PUBLIC_*` panel values is expanded. For the database, Kreft accepts either `DATABASE_URL` or Laravel-style `DB_CONNECTION`, `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD`, and `DB_SSL`.

**Settings are checked before the server starts.** `kreft serve` (and so `server.js`) lists every missing or wrong setting in one message and exits with code 1, instead of crashing later or restarting over and over:

| Stops the server | Only a warning |
|---|---|
| no `APP_KEY`, or one shorter than 16 bytes | an `APP_KEY` of 16–31 bytes (32 is best) |
| no `APP_URL`, or one that is not a web address | `APP_URL` on localhost, or `http://` instead of `https://` |
| no `DATABASE_URL` (or `DB_*` settings) while `backend/database/migrations` has files | `APP_DEBUG=true`, `APP_ENV` other than `production` |
| a MySQL / PostgreSQL `DATABASE_URL` whose driver is not installed (`npm install mysql2` / `npm install pg`) | `redis` chosen without `REDIS_URL` / `REDIS_HOST` |
| Node.js older than 22.5; `backend/storage` or the SQLite folder not writable | |

The message names the settings, never their values, and is also written to `backend/storage/logs/startup.log` (for hosts that hide the output). `KREFT_ENV_CHECK=off` skips the check.

**Check before you upload.** `kreft deploy:check` (in the project, or `kreft deploy:check deploy`, or `npx kreft deploy:check` in the uploaded folder) prints what the server will need (the settings, the database driver, Node.js 22.5+, write access to `backend/storage`) and the same problems, without starting anything. `--json` gives the result as JSON.

**Migrations at start.** `KREFT_MIGRATE_ON_START=true` runs new migrations every time the server starts, logging each one. Turn it on for one process only (not for every container copy). With pm2's copies (`WEB_INSTANCES`) or `kreft serve --workers`, only copy 0 runs them.

**More than one CPU core.** One copy of the server uses one core. `kreft serve --workers 4` starts four copies on the same port, and `--workers max` one per core (`npm start -- --workers 4` works too). Copy 0 starts first: it checks the settings, runs the migrations if you asked for that, and is the only one that runs the queue and the schedule. A copy that stops by itself is started again. On Ctrl+C or SIGTERM the running requests get 8 seconds to finish. The copies share the database but no memory, so set `BROADCAST_CONNECTION=redis` (or a broadcast reaches only the browsers of one copy) and `CACHE_STORE=redis` (or each copy counts the `throttle` limits by itself, and a visitor can make that many times more requests). `kreft serve` prints what is not shared yet. It needs Node.js, not Bun, and a database that is not in memory. Under pm2, choose the copies with `WEB_INSTANCES` instead.

**Health check.** `GET /up` answers `{"status":"ok","version":"1.2.3","database":"ok"}` (the version of your app's package.json), or 503 with `"database":"error"` when the database does not answer within 3 seconds. Nothing secret is in it, and it answers over plain HTTP too, so a load balancer or Docker can ask it. `HEALTH_PATH=/healthz` moves it, `HEALTH_PATH=off` turns it off.

**Where to upload it.** On a Node.js host (cPanel *Setup Node.js App*, GoDaddy, Hostinger), put `deploy/` in its own folder **outside** `public_html`, choose Node.js 22 or newer and startup file `server.js` (on Hostinger `hbuilds`, pick Framework preset **Other**), paste the settings (GoDaddy takes one `NAME=value` per line, quotes or no quotes), and press *Run NPM Install*. On a VPS, `pm2 start ecosystem.config.cjs` runs three processes: the website (with `QUEUE_WORKER=off` and `SCHEDULER=off`), `kreft queue:work` and `kreft schedule:work`. With `BROADCAST_CONNECTION=redis` in `.env`, the website runs as one copy per CPU core (pm2's cluster mode); `WEB_INSTANCES=4` picks the number and `WEB_INSTANCES=1` keeps one copy. Set `CACHE_STORE=redis` and `QUEUE_CONNECTION=redis` too, so the copies share the cache, the jobs and the `throttle` counts. With Docker: `docker build -t my-app deploy && docker run --env-file .env -p 8000:8000 my-app` (mount volumes on `/app/backend/storage` and, for SQLite, `/app/backend/database`). `deploy/README.md` has the steps for each.

**Or let the host build it.** A host that installs and builds the project itself (Hostinger's *Node.js app* / `hbuilds` with Framework **Other**, and similar importers) can take the whole project: a new app's `package.json` lists `kreftjs` as a dependency (so `npm install` gives the host the `kreft` command and `npm run build` works), and `npm start` / the project's own `server.js` start the production server: `kreft serve dist` from the project folder, so the database and uploads stay in `backend/`, which a build never touches. A build never deletes the app's settings and data in `deploy/` either: see *Building again* below. Upload the project without `node_modules/`, `.env` and the local database, set the framework to **Other**, build command to `npm run build` and entry file to `server.js`, and add the settings (`APP_KEY`, `APP_URL`, `DATABASE_URL` or `DB_*`, `APP_ENV=production`) in the host's environment variables. An app made before 0.0.50-beta needs the same changes by hand: `"dependencies": { "kreftjs": "<version>" }`, `"start": "kreft serve dist"` (it was `kreft dev --seed`, the development server; 0.0.49-beta apps have `node server.js`: copy the new `server.js` from a fresh `kreft new` app), and `npm install` to update `package-lock.json`.

**Building again keeps the settings and data.** `kreft build` writes `deploy/` again with the new code: changed files are replaced and files that are gone from the project are removed. What the running app and the host keep there is never touched: `.env` and other `.env.*` files (not `.env.example`, which comes from the project), every database file (`*.db`, `*.sqlite`, with `-wal`, `-shm` and `-journal`), all of `backend/storage/` (customer uploads, sessions, cache, logs, queued jobs), `node_modules/`, `public/.well-known/` (SSL certificate checks) and the `public/storage` link. The build lists them after `Kept:`. Settings people change on the site are saved in the database or in `backend/storage/`, so they stay too.

> [!WARNING]
> Never upload `deploy/` into `public_html` of a host that only serves files: the app needs Node.js, and a host that ignores `.htaccess` would hand out `backend/` and `.env`. If it happens anyway, `deploy/.htaccess` serves the site from `public/` and refuses `backend/`, `lang/`, `node_modules/`, `package.json`, `README.md`, `server.js` and every hidden file (Apache 2.2 and 2.4); `backend/` and `lang/` also refuse everything with their own `.htaccess`. For a site without a backend, upload the contents of `public/` only.

Queues and the schedule: run `npm run queue:work` and `npm run schedule:work` as their own processes (pm2, systemd) and set `QUEUE_WORKER=off` and `SCHEDULER=off` in `.env`, or leave both on and `npm start` runs them itself.

Before you go live, work through the [Production checklist](#production-checklist).

## TypeScript

TypeScript works in the browser (`.kreft` files and `.ts` modules) and on the server (`routes/api.ts`, `app/**/*.ts`, migrations, seeders).

```bash
kreft new my-app --ts
```

Inside a `.kreft` file you can write `interface`, `type`, `enum`, `import type`, and typed `prop`, `state`, `derive` and `saved`. `kreftjs make:*` writes `.ts` files when the project has a `tsconfig.json` (or with `--ts`; `--js` forces JavaScript).

Execution needs no setup: Kreft uses `esbuild` if installed, otherwise Node's built-in type stripping (Node 22.6+), otherwise its own zero-dependency stripper.

> [!NOTE]
> Kreft removes types; it does not check them. Run `tsc --noEmit` in your CI for type checking.

## Vite, Electron and Tauri

**Vite.** If your team prefers the Vite ecosystem, Kreft has a plugin that compiles `.kreft` files on the fly:

```bash
kreft vite:init       # writes vite.config.js with the Kreft plugin
kreft vite:dev        # Vite dev server with the backend API proxied
kreft vite:build      # optimised bundle with code splitting
kreft vite:preview
```

**Electron.** Turn the same app into a desktop application. See [Desktop apps with Electron](#desktop-apps-with-electron) below.

**Tauri.** The same, with installers of a few megabytes, because the system web view is used instead of a bundled browser. See [Desktop apps with Tauri](#desktop-apps-with-tauri).

## One codebase. Every screen.

**One codebase, every screen.** A single Kreft project runs as a **web application**, a desktop app for **macOS, Linux and Windows** (with **Electron** or **Tauri**), a phone or tablet app for **iOS, Android and HarmonyOS**, and an extension for **Chrome, Edge and Firefox**. **TV apps are coming soon** and are not available yet. The pages are the same `.kreft` files everywhere; each target only adds a native shell around them.

### Where a Kreft app runs

| Target | Shell | Add it | Run it | Package it | Status |
|---|---|---|---|---|---|
| Web application | the browser | `kreft new my-app` | `kreft dev` | `kreft build` | Tested |
| macOS (Electron) | Electron | `kreft add electron` | `kreft electron:dev` | `kreft electron:build --mac` | Tested |
| Linux (Electron) | Electron | `kreft add electron` | `kreft electron:dev` | `kreft electron:build --linux` | Tested |
| Windows (Electron) | Electron | `kreft add electron` | `kreft electron:dev` | `kreft electron:build --win` | Tested |
| macOS (Tauri) | Tauri | `kreft add tauri` | `kreft tauri:dev` | `kreft tauri:build` | Tested |
| Linux (Tauri) | Tauri | `kreft add tauri` | `kreft tauri:dev` | `kreft tauri:build` | Tested |
| Windows (Tauri) | Tauri | `kreft add tauri` | `kreft tauri:dev` | `kreft tauri:build` | Tested |
| iOS | Capacitor | `kreft new my-app --mobile` | `kreft mobile:run --ios` | `kreft mobile:release --ios` | Supported |
| Android | Capacitor | `kreft new my-app --mobile` | `kreft mobile:run --android` | `kreft mobile:release --android` | Tested |
| Expo (iOS & Android) | Expo / React Native (no WebView) | `kreft new my-app --expo` | `kreft expo:dev` | `kreft expo:build` | Compiler tested |
| HarmonyOS | ArkTS web view | `kreft new my-app --harmony` | `kreft harmony:open` (DevEco Studio) | `kreft mobile:release --harmony` | Supported |
| Chrome and Edge (extension) | the browser | `kreft add extension` | Load unpacked `dist-extension/chrome` | `kreft extension:build --zip` | Tested |
| Firefox (extension) | the browser | `kreft add extension` | Load Temporary Add-on `dist-extension/firefox` | `kreft extension:build --zip` | Tested |
| Android TV, tvOS, webOS, Tizen | | | | | **Coming soon** |

**What the status means.** *Tested* means it was run for real on that system. The Electron and Tauri apps were run on macOS, Linux and Windows; the automated runtime tests (menu, DevTools, window, security, production builds) were run on macOS. An Android app was run on the emulator and built as a signed release. The extension was loaded in Chrome for Testing, Edge 158 and Firefox 160 on macOS, and its popup, options page and background were checked. *Supported* means the same code and commands make the app for that system, but Kreft's own tests do not build or run it there: check your app on a device before you ship. *Coming soon* means planned and not available.

### Which one do I choose?

| I want… | Choose |
|---|---|
| A website only | The web. Nothing to add. |
| A desktop app, and I want the page to look the same on every system | **Electron**. It ships its own Chromium. Needs only Node.js. Installers are about 100 MB. |
| A desktop app with a small installer, and I can use Rust | **Tauri**. It uses the system's web view. Installers are a few megabytes. Needs Rust. |
| An app in Google Play | **Android**. |
| An app in the App Store | **iOS**. Needs a Mac with Xcode and a paid Apple Developer account. |
| An app for Huawei phones and tablets | **HarmonyOS**. Needs DevEco Studio. |
| A popup or an options page in the browser's toolbar | **A browser extension** (Chrome, Edge and Firefox). Needs only Node.js. |

Both desktop runtimes can live in one project (`kreft add electron tauri`), and a project can have desktop and phone targets together (`kreft new my-app --mobile --electron`). They share your pages. See [Desktop configuration](#desktop-configuration) for the settings file each one reads.

### What each target needs

| Target | You need installed |
|---|---|
| Web | Node.js 22.5 or newer |
| Electron | Node.js (Electron and electron-builder come with `kreft add electron`) |
| Tauri | Node.js and [Rust](https://rustup.rs); on Linux the WebKitGTK libraries; on Windows the Visual Studio C++ build tools |
| Android | Android Studio and a Java from 21 to 23 |
| iOS | A Mac with Xcode |
| HarmonyOS | DevEco Studio (and a Huawei developer account to sign for a real device) |
| Browser extension | Node.js; Chrome, Edge or Firefox to load it (a store account only to publish) |

Build a desktop installer **on the system it is for**: a macOS installer needs a Mac, a Windows installer is best built on Windows, a Linux one on Linux.

### What is different on each target

- **The backend does not run inside an app.** A desktop or phone app holds your built pages. Point the API client at a server you host (for phones, build with `--api-url https://…`). See [Desktop apps with Electron](#desktop-apps-with-electron) and [Mobile apps](#mobile-apps-ios-and-android).
- **The address style.** A packaged app loads its pages from files, so the router uses `mode: 'hash'` there; `harmony:init` and `extension:init` set that up so the website keeps its normal addresses.
- **The native bridge.** Electron and Tauri both give pages `window.kreftDesktop` (also `Kreftjs.desktop`), with the same function names; the phone apps give `Kreftjs.native` (camera, files, share, haptics…). Write the page once and ask which one it is running in:

```js
if (Kreftjs.desktop) {               // an Electron or a Tauri window
  kreftDesktop.notify('Saved', 'Your note was saved.')
} else if (Kreftjs.native.isNative()) {  // an iOS or Android app
  Kreftjs.native.system.share({ text: 'Hello' })
}

Kreftjs.native.platform()    // 'ios' | 'android' | 'electron' | 'tauri' | 'web'
Kreftjs.native.isDesktop()   // true in Electron and Tauri
```

HarmonyOS apps run your pages in a web view, so they behave as the web there; use feature checks (`'share' in navigator`) for anything that depends on the device.

### A desktop or phone app does not open in a web browser

Only a web build runs in a web browser. A build for a desktop, phone or TV shell starts **only inside that shell**: open its `index.html` (or the folder it was built into) in Chrome, Safari or Firefox and the app is not mounted; the page says instead that this is a desktop app, a phone app, a HarmonyOS app, a TV app or a browser extension, in Arabic when the page's `<html lang>` is Arabic and in English otherwise.

Every packaging command records what it builds for, so you do not have to:

| Command | Builds for | Starts in |
|---|---|---|
| `kreft build` | `web` | any browser, and every shell |
| `kreft electron:build` | `electron` | the Electron app |
| `kreft tauri:build` | `tauri` | the Tauri app |
| `kreft mobile:build`, `mobile:run`, `mobile:release` | `mobile` | the iOS or Android app (Capacitor) |
| `kreft harmony:build` | `harmony` | the HarmonyOS app |
| `kreft extension:build` | `extension` | the installed extension (`chrome-extension://`, `moz-extension://`) |

You can say it yourself with `kreft build --target web|electron|tauri|desktop|mobile|harmony|tv|extension` (`desktop` starts in Electron or Tauri). The target is written into the built `kreftjs.js`, the file that mounts the app, so no build for a shell leaves the check out; `--prerender` is refused for these targets, because no browser opens their pages. In the page, `Kreftjs.target` is what the app was built for and `Kreftjs.shell` is where it runs (`'electron'`, `'tauri'`, `'capacitor'`, `'harmony'`, `'extension'`, or `null` in a browser).

**During development** you still work in the browser. `kreft electron:dev`, `kreft tauri:dev` and `kreft mobile:dev` tell their dev server what the app is for: open that address in a browser and the app runs, with a bar at the bottom that says it is a development preview and the built app will not start in a browser. Inside the shell there is no bar. To preview an app for a shell with the plain dev server, run `kreft dev --target electron` (or `tauri`, `mobile`, `harmony`, `tv`, `extension`). Only `kreft dev` does this; a built app never runs in a browser.

This keeps a desktop or phone build from being used as a website by accident. It is not a lock: the app's files are still readable, so anything secret belongs on your server, never in the app.

### TV apps (coming soon)

TV apps are **planned and not available yet**. Kreft has no TV packaging and no remote-control navigation today. What is planned:

| Target | Plan |
|---|---|
| Android TV | The Android app, with a remote-control (D-pad) focus ring and a TV layout kit |
| Apple tvOS | A tvOS shell around the same pages |
| LG webOS | A packaged web app for LG TVs |
| Samsung Tizen | A packaged web app for Samsung TVs |

There is no release date, and nothing here is promised until it ships and is tested. Until then, a TV that has a web browser can open your website; that is not a packaged TV app and has no focus handling for a remote.

### Platform commands at a glance

| I want to… | Command |
|---|---|
| Add Electron or Tauri to an app | `kreft add electron`, `kreft add tauri`, or `kreft add electron tauri` |
| Check the desktop settings | `kreft electron:config`, `kreft tauri:config` |
| Run a desktop app | `kreft electron:dev`, `kreft tauri:dev` |
| Make desktop installers | `kreft electron:build [--mac] [--win] [--linux]`, `kreft tauri:build` |
| Add phone support | `kreft new my-app --mobile`, or `kreft mobile:init` |
| Run on a phone or emulator (Capacitor) | `kreft mobile:run --android`, `kreft mobile:run --ios`, `kreft mobile:dev` |
| Build a 100% Native Expo (React Native) app | `kreft new my-app --expo`, `kreft expo:dev`, `kreft expo:check --strict`, `kreft expo:build` |
| Add HarmonyOS | `kreft new my-app --harmony`, or `kreft harmony:init` |
| Build and open HarmonyOS | `kreft harmony:build --api-url https://…`, `kreft harmony:open` |
| Make a browser extension | `kreft add extension` (or `kreft extension:init`), then `kreft extension:build [--zip]` |
| Release a phone app | `kreft mobile:release --android`, `--ios`, `--harmony`; the steps are in [Publishing your app to Google Play and the App Store](#publishing-your-app-to-google-play-and-the-app-store) |

## Desktop apps with Electron

Kreft can package your app as a desktop application for Windows, macOS and Linux. The pages are the same `.kreft` files you already have; Electron only supplies the window.

### Quick start

```bash
kreft new my-app --electron   # a new app with desktop support
cd my-app && npm install
kreft electron:dev            # a desktop window only (the server is hidden), with hot reload
kreft electron:build          # an installer in dist-electron/
```

Add desktop support to an existing app instead:

```bash
kreft add electron            # config/electron.config.js, electron/, scripts, packages (runs npm install)
```

Everything you can change (window, menu, DevTools, security, tray, updates, installers) is in `config/electron.config.js`: see [Desktop configuration](#desktop-configuration).

### Commands

| Command | What it does |
|---|---|
| `kreft add electron` | Writes `config/electron.config.js`, the generated `electron/main.js` and `electron/preload.js` and the app icon `build/icon.png`, adds the scripts (including `electron:build:mac`, `:win`, `:linux` and `:all`) and the `electron` and `electron-builder` dev dependencies to `package.json`, and runs `npm install`. An existing config file is never replaced without a yes (`--force` replaces it). `kreft electron:init` (alias `make:electron`) does the same without `npm install`. It also removes the Google Fonts links from `index.html`, so the app starts without a network. |
| `kreft electron:config` | Checks `config/electron.config.js` and prints the final settings (`--json` for machines). |
| `kreft electron:dev` | Checks the settings, then opens the app in a desktop window only: no browser opens and no URL is printed. The dev server runs hidden on a private port of your computer that only the window uses (hot reload works). Closing the window stops the server. Flags after the command go to the dev server. |
| `kreft electron:build` | Runs `kreft build --base ./`, then `electron-builder`. With no flag it builds for the system you are on. |
| `kreft electron:build --mac` | `.dmg` and `.zip` for macOS. |
| `kreft electron:build --win` | NSIS installer and portable `.exe` for Windows. |
| `kreft electron:build --linux` | AppImage, `.deb` and `.rpm` for Linux. |
| `kreft electron:build --mac --win --linux` | All three systems in one run. |
| `kreft electron:build --all` | The same as `--mac --win --linux`. |
| `npm run electron:build:mac`, `:win`, `:linux`, `:all` | Shortcuts for the four commands above. |

Other flags go straight to electron-builder: `--x64`, `--arm64`, `--ia32`, `--armv7l`, `--universal` (macOS) and `--dir` (an unpacked app folder only, no installer: fast for testing).

`kreft electron` is the same as `kreft electron:dev`. If the `electron/` folder is missing, both commands create it first.

### Quick reference

| I want to… | Do this |
|---|---|
| Add desktop support | `kreft new my-app --electron`, or `kreft add electron` in an existing app |
| Open the app in its window | `kreft electron` (no browser, no URL) |
| Open DevTools | `kreft electron --devtools=bottom`, `devtools.openOnStart` in the config file, or F12 |
| Show, auto-hide or hide the menu | `menu.visibility` (`'hidden'` is the default), `kreft electron --menu=visible`; `kreftDesktop.setMenu('visible')` |
| Change any setting | Edit `config/electron.config.js`, or `--set window.width=1000` for one run |
| Change the icon | Replace `build/icon.png` (square PNG, 512×512 or bigger) |
| Change the app name and id | `app.name` and `app.id` in `config/electron.config.js` |
| Make an installer | `npm run electron:build:mac`, `:win`, `:linux` or `:all` |
| Get help in the terminal | `kreft electron:help` |

### Project layout

```text
my-app/
├── config/
│   └── electron.config.js   your settings: the only file you edit
├── electron/
│   ├── main.js        generated: the main process, reads your settings (do not edit)
│   ├── preload.js     generated: the safe bridge exposed to your pages as window.kreftDesktop
│   ├── custom.js      yours, optional: your own main-process code (see "Your own code")
│   ├── kreft.resolved.json    written by the commands: your settings, checked and merged
│   └── builder.config.json    written by the commands: the electron-builder configuration
├── dist/              the static build the packaged app loads
├── dist-electron/     installers written by electron-builder
└── package.json       "main": "electron/main.js"
```

### How it runs

- **Development.** The window loads `http://localhost:8000` (change it with `PORT`). Hot reload, the DevTools button and the error overlay work as in the browser.
- **Packaged.** The window loads `dist/index.html` from disk. That is a static build, so the Kreft backend (`routes/`, the database, `kreft serve`) is **not** inside the app. Point the API client at a server you host:

```js
const api = Kreftjs.api.create({ base: 'https://api.example.com' })
```

  Use a `PUBLIC_` value from `.env` for the address, so development and production can differ. Remember that CORS on your server must allow the app.

### Detecting the desktop app

```js
if (Kreftjs.isElectron) {
  const info = await Kreftjs.desktop.getInfo()   // { name, version, platform, arch, isPackaged }
}
```

`Kreftjs.desktop` is `null` in a normal browser, so the same page works in both.

### The desktop bridge

`window.kreftDesktop` (also `Kreftjs.desktop`) is the only way your pages reach the system. Nothing else from Node.js or Electron is exposed.

| Function | Result |
|---|---|
| `getInfo()` | `{ name, version, platform, arch, isPackaged }` |
| `minimize()`, `maximize()`, `close()` | Control the window. `maximize()` toggles. |
| `openDevTools(mode)`, `closeDevTools()`, `toggleDevTools()` | DevTools; `mode` is `right`, `bottom`, `left` or `detach`. |
| `showMessageBox(options)` | A native message dialog. |
| `showOpenDialog(options)` | A native "open file" dialog. |
| `showSaveDialog(options)` | A native "save file" dialog. |

Every call returns a promise. The dialog functions pass on only a fixed list of options (for example `title`, `filters`, `properties`); anything else is dropped.

```kreftjs
state path = ''

async function pick() {
  const r = await Kreftjs.desktop.showOpenDialog({
    title: 'Choose a file',
    filters: [{ name: 'Images', extensions: ['png', 'jpg'] }],
    properties: ['openFile'],
  })
  if (!r.canceled) path = r.filePaths[0]
}
```

### Adding your own desktop function

`electron/main.js` and `preload.js` are generated, so your code goes in `electron/custom.js`:

1. In `electron/custom.js`, register a handler whose name starts with `app:`: `ipcMain.handle('app:ping', () => 'pong')`.
2. Call it from a page: `await kreftDesktop.invoke('app:ping')`.

Pages can reach only channels that start with `app:`, never the built-in ones. Expose one narrow function per task. Never pass a path or a command from a page straight to the file system or a shell without checking it in `custom.js`. See [Your own code](#your-own-code).

### DevTools

They are available while you work, closed when the window opens, and **off in the installed app**. All three are settings (`devtools.development`, `devtools.openOnStart`, `devtools.production`, `devtools.mode`). To open them at start for one run:

```bash
kreft electron:dev --devtools          # right side
kreft electron:dev --devtools=bottom   # bottom, left or detach
kreft electron:dev --no-devtools
ELECTRON_DEVTOOLS=bottom kreft electron:dev
```

F12 or Ctrl+Shift+I toggles them (Cmd+Option+I on macOS) where they are allowed. In production they are refused: the shortcuts do nothing and DevTools that open anyway are closed. See [Desktop configuration](#desktop-configuration).

### The window menu

The menu bar is **hidden by default**. Set `menu.visibility` in `config/electron.config.js` (`'hidden'`, `'visible'` or `'auto'`), or for one run:

```bash
kreft electron --menu=visible        # the menu bar
kreft electron --menu=auto           # hidden, press Alt to show it (Windows and Linux)
ELECTRON_MENU=show kreft electron    # the older variable still works: show | auto | hide
```

Or change it while the app runs, from a page:

```js
window.kreftDesktop.setMenu('visible')   // 'visible' | 'auto' | 'hidden' ('show' and 'hide' also work)
window.kreftDesktop.getMenu()            // the current mode
```

Your own menu goes in `menu.template` (see [Desktop configuration](#desktop-configuration)).

On macOS the menu lives in the top bar of the screen, so `visible` and `auto` look the same, and `hidden` keeps only an app menu (with Quit) and an Edit menu, because macOS always has a menu bar and copy and paste need Edit. For your own menu (File, Edit…), use `menu.template`; to send a click to the page, give the entry an `id` and listen with `kreftDesktop.onMenu`.

### The app icon

`kreft add electron` copies the Kreft logo to `build/icon.png`. Replace it with your own square PNG, 512×512 or bigger (or point `packaging.icon` at another file). The window uses it, and electron-builder makes the `.icns` (macOS) and `.ico` (Windows) files from it. The app name and id are `app.name` and `app.id` in `config/electron.config.js`.

### Packaging and installers

```bash
kreft electron:build --mac                 # .dmg and .zip
kreft electron:build --win                 # NSIS installer and portable .exe
kreft electron:build --linux               # AppImage, .deb and .rpm
kreft electron:build --mac --win --linux   # all three
kreft electron:build --all                 # the same as the line above
```

The `package.json` scripts do the same: `npm run electron:build:mac`, `:win`, `:linux` and `:all`.

`electron:build` checks your settings, writes `electron/builder.config.json` from them and runs electron-builder, which writes to `dist-electron/` (`packaging.electron.outputDir`). Flags go to electron-builder, for example `kreft electron:build --mac --arm64`. The defaults are:

| System | Targets |
|---|---|
| Windows | `nsis` installer (choose the folder), `portable` |
| macOS | `dmg`, `zip` |
| Linux | `AppImage`, `deb`, `rpm` |

Change the targets in `packaging.electron` (`mac`, `win`, `linux`) and the app id and name in `app`; anything else electron-builder knows goes in `advanced.builder`. The `build` block of `package.json` is not used any more. Build for each system on that system: a macOS installer needs a Mac (on a Mac, the Linux `AppImage` and the Windows installers build, but `.deb` and `.rpm` fail: build those on Linux, or remove them from `build.linux.target`). Code signing and notarisation (macOS) or a signing certificate (Windows) are set up through electron-builder (electron.build/code-signing) and are needed before you give the app to other people; unsigned macOS apps show a Gatekeeper warning.

The packaged app loads the built `dist/index.html` and does not start a backend. A frontend-only app works as is; a full-stack app (login, database) does not work once installed.

### `npm run build` or `electron:build`?

Adding Electron does not change `npm run build`. The two commands make different things:

| Command | What it makes | Use it for |
|---|---|---|
| `npm run build` | The website in `dist/`, with paths that start at `/` (the `docs/` folder is included). | Putting the app on a web server. |
| `npm run electron:build` | The same site built with `--base ./` so it opens from a file, then an installer in `dist-electron/`. | Giving the app to people as a desktop program. |

A `dist/` made by `npm run build` shows a white window if you open it in Electron, because its paths start at `/`. Run `electron:build` (or `kreft build --base ./`) first. Doing both is fine: `electron:build` rewrites `dist/`, so run `npm run build` again before you deploy the website.

### Security

The window follows Electron's security guidance, and each of these is a setting in `security` (the defaults are the safe values; turning one off prints a note):

- `contextIsolation`, `sandbox` and `webSecurity` are on; `nodeIntegration` and `allowRunningInsecureContent` are off.
- Links to other sites open in the system browser, and new windows are denied.
- Navigation away from the app is blocked: only the dev server (development) or files inside `dist/` (packaged) can load.
- The bridge exposes named functions only, with the option lists described above.

Do not turn these off to make something work. Add a function in `electron/custom.js` instead. The permission requests of a page (location, camera, clipboard…) are all refused unless listed in `security.permissions`.

### Troubleshooting

| Problem | Fix |
|---|---|
| `Electron is not installed locally` | `kreft add -D electron` |
| `electron-builder is not installed` | `kreft add -D electron-builder` |
| A white window in the packaged app | Run `electron:build` again; the build must use `--base ./`. Check that `dist/index.html` exists. |
| API calls fail in the packaged app | The backend is not bundled. Set an absolute `base` for the API client (see above). |
| The window opens before the server is ready | It waits up to 15 seconds. Check the terminal for a dev server error. |
| Port 8000 is taken | Nothing to do: the hidden server picks the next free port. |

## Desktop apps with Tauri

Tauri is the other way to make a desktop app from your Kreft project. Your pages are the same `.kreft` files. Instead of shipping a browser like Electron, Tauri uses the web view the system already has (WebView2 on Windows, WebKit on macOS and Linux), so installers are small and the app uses less memory. The trade-off is that the small native part is written in Rust.

### What you need

| You need | Why |
|---|---|
| [Rust](https://rustup.rs) (`cargo`) | Tauri compiles a small Rust program around your pages. Open a new terminal after installing. |
| Linux only | `webkit2gtk` and a few libraries. See [tauri.app/start/prerequisites](https://tauri.app/start/prerequisites/). |
| Windows only | The Visual Studio C++ build tools. WebView2 is already part of Windows 10 and 11. |

Install Rust once: from [rustup.rs](https://rustup.rs), or on a Mac with Homebrew:

```bash
brew install rustup
rustup default stable
```

Check it with `cargo --version`. Homebrew's `rustup` is *keg-only* (not linked into your normal path), so add it to your shell profile and open a new terminal:

```bash
echo 'export PATH=/opt/homebrew/opt/rustup/bin:$PATH' >> ~/.zshrc
```

Rust from rustup.rs puts `cargo` in `~/.cargo/bin`, which its installer adds to your path. `kreft tauri` also looks in `~/.cargo/bin` and in the Homebrew folder by itself, so it works even in a terminal that was opened before you installed Rust.

### Start

```bash
kreft new my-app --tauri      # a new project with Tauri included
cd my-app
npm install                   # installs @tauri-apps/cli
kreft tauri                   # opens the app in a desktop window
```

For a project you already have, run `kreft add tauri` (it also runs `npm install`). `kreft tauri:init` (alias `kreft make:tauri`) does the same without installing. It writes `config/tauri.config.js`, adds a `src-tauri/` folder and three scripts to `package.json`, and never replaces your config file without a yes. Everything you can change (window, menu, DevTools, security, tray, updates, installers) is in `config/tauri.config.js`: see [Desktop configuration](#desktop-configuration).

| Command | What it does |
|---|---|
| `kreft tauri` (or `tauri:dev`) | Starts the dev server on a free port and opens a Tauri window on it. No browser tab opens. Close the window to stop both. `--port N` chooses the port. |
| `kreft tauri:build` | Runs `kreft build --base ./`, then `tauri build`. Installers are written to `src-tauri/target/release/bundle/`. |
| `kreft tauri:init` | Adds Tauri to an existing project (`kreft add tauri` also installs the packages). |
| `kreft tauri:config` | Checks `config/tauri.config.js` and prints the final settings (`--json` for machines). |
| `kreft tauri:sync` | Writes `src-tauri/` from the settings. `tauri:dev` and `tauri:build` do it by themselves. |
| `kreft tauri:help` | Prerequisites, files and options. |

`tauri:build` builds for the system you run it on. Options: `--debug` (faster, larger build), `--bundles dmg|app|nsis|msi|deb|rpm|appimage` (which installers to make), `--target <rust-triple>` (another CPU). The first build compiles Rust and takes several minutes; later builds are quick.

### The files

| File | What it is |
|---|---|
| `config/tauri.config.js` | **Your settings.** The only file you edit. |
| `src-tauri/tauri.conf.json` | Generated from your settings: name, identifier, window, security, installers. Options this file lacks go in `advanced.tauriConf`. |
| `src-tauri/capabilities/default.json` | Generated: what the window may do (`core:default`, plus notifications and updates when on, plus `security.capabilities`). |
| `src-tauri/src/kreft_generated.rs` | Generated: menu, DevTools, right-click menu, tray, notifications and updates. Never edit it. |
| `src-tauri/src/main.rs` | **Yours.** Written once; it calls `kreft_generated::apply`. Add your own commands here. |
| `src-tauri/Cargo.toml` | Rust dependencies. Kreft rewrites only the lines between its two `kreft-generated` comments; add your own crates anywhere else. |
| `build/icon.png` | The app icon: a square PNG, 1024x1024 is best. Kreft writes a default one if you have none. `kreft tauri` makes every size from it into `src-tauri/icons/` with `tauri icon` whenever one is missing. To use your own, replace the file and run `npx tauri icon build/icon.png`. |

### In the page: `kreftDesktop`

Inside the Tauri window, pages get `window.kreftDesktop` (also `Kreftjs.desktop`), with the same names as in an Electron window. A page written for one runs in the other. In a browser it is `null`.

```js
if (Kreftjs.desktop) {
  const info = await kreftDesktop.getInfo()              // { name, version, platform, arch, isPackaged, tauri }
  const { canceled, filePaths } = await kreftDesktop.showOpenDialog({ properties: ['openFile'], filters: [{ name: 'Notes', extensions: ['md'] }] })
  await kreftDesktop.notify('Saved', 'Your note was saved.')
  kreftDesktop.onMenu((id) => { if (id === 'file-new') newNote() })
}
```

| Function | What it does | Needs |
|---|---|---|
| `getInfo()` | Name, version, system, processor, packaged or not | |
| `minimize()`, `maximize()`, `close()` | The window (`maximize` puts a maximized window back) | |
| `setTitle(text)`, `setFullscreen(on)`, `setAlwaysOnTop(on)`, `startDragging()` | The window; `startDragging` moves a window without a frame (or give an element `data-tauri-drag-region`) | |
| `getMenu()`, `setMenu('visible' \| 'hidden')` | The menu bar (Windows and Linux) | |
| `openDevTools()`, `closeDevTools()`, `toggleDevTools()` | DevTools, where `devtools.*` allows them | |
| `notify(title, body)` | A system notification (asks for permission once) | `notifications.enabled` |
| `showOpenDialog(o)`, `showSaveDialog(o)`, `showMessageBox(o)` | System dialogs, with Electron's options and answers | `plugins: ['dialog']` |
| `openExternal(url)` | Opens a link in the browser | on by default (`webview.openExternalLinksInBrowser`) |
| `copyText(text)`, `readText()` | The clipboard (the plugin skips the browser's permission prompt) | `plugins: ['clipboard']`, or the browser's clipboard |
| `onMenu(cb)`, `onTray(cb)` | A menu or tray entry with an `id` was clicked | `menu.template`, `tray.menu` |
| `onShortcut(cb)` | A global shortcut was pressed, even with the app in the background | `shortcuts` |
| `onDeepLink(cb)` | A link like `notes://open/42` opened the app (also the one that started it) | `deepLinks.schemes` |
| `onSecondInstance(cb)` | Someone opened the app again; its window has come forward | `app.singleInstance` |
| `onUpdate(cb)`, `checkForUpdates()`, `installUpdate()` | Updates: `installUpdate` downloads, installs and restarts | `updates.*` |
| `commands.<name>(…)`, `invoke(name, args)` | Your Rust commands (below) | |

Every `on…` function returns a function that stops listening. A function whose plugin is missing does not fail with "undefined is not a function". It says which word to add to `config/tauri.config.js`, and `kreft check` finds the call before you run the app.

### Your Rust code: commands with nothing to wire

Write a `#[tauri::command]` function in `src-tauri/src/`. Kreft finds it and registers it. There is no `generate_handler![…]` to keep up to date, and pages call it by name, with the arguments in order:

```rust
// src-tauri/src/main.rs
#[tauri::command]
fn word_count(text: String, ignore_numbers: bool) -> usize {
    text.split_whitespace().filter(|w| !ignore_numbers || w.parse::<f64>().is_err()).count()
}
```

```js
const n = await kreftDesktop.commands.word_count(note.body, true)
// or, as Tauri names the arguments (camelCase):
const m = await kreftDesktop.invoke('word_count', { text: note.body, ignoreNumbers: true })
```

- Commands in another file need `mod commands;` in `main.rs` and `pub fn`. Kreft says so when one is missing.
- Arguments Tauri fills in itself (`State`, `AppHandle`, `Window`, `WebviewWindow`) are left out of the page's call.
- `src-tauri/kreft-desktop.d.ts` is written with the types of every command (`word_count(text: string, ignoreNumbers: boolean): Promise<number>`), so the editor completes them.
- `kreft check` reports a call to a command that does not exist, too many arguments, and a snake_case name in an object (`{ ignore_numbers: true }`, which Tauri would not see). `kreft map desktop` lists the commands with their types for an AI agent.
- Do not call `.invoke_handler(…)` in `main.rs`: it would replace what Kreft registered. While it is still there, `kreft tauri:dev` and `kreft tauri:build` stop before compiling and show the file, the line and the fix.
- While `kreft tauri:dev` runs, a new command, a changed menu or a new plugin in the settings is written into `src-tauri/` at once, and Tauri rebuilds the program.

### Plugins by name

The official Tauri plugins take one word each in `config/tauri.config.js`. Kreft writes the crate into `Cargo.toml`, the `.plugin(…)` line into `kreft_generated.rs` and the permission into the capabilities. Take the word out and all three go.

```js
// example: tauri
module.exports = {
  plugins: ['dialog', 'store', 'clipboard'],
  app: { singleInstance: true },                                    // one copy of the app
  window: { rememberState: true },                                  // opens where it was left
  shortcuts: [{ accelerator: 'CmdOrCtrl+Shift+N', id: 'quick-note' }], // works in the background
  deepLinks: { schemes: ['notes'] },                                // notes://open/42 opens the app
}
```

| Word | What it gives the app |
|---|---|
| `dialog` | Open, save and message dialogs (`kreftDesktop.showOpenDialog`, `showSaveDialog`, `showMessageBox`). |
| `notification` | System notifications (`kreftDesktop.notify`). The same as `notifications.enabled`. |
| `opener` | Links open in the browser, files in their app (`kreftDesktop.openExternal`). On by default with `webview.openExternalLinksInBrowser`. |
| `clipboard` | Read and write the clipboard without the browser asking (`kreftDesktop.copyText`, `readText`). |
| `fs` | Files in the app's own folders (`window.__TAURI__.fs`). Wider access needs a scope in `security.capabilities`. |
| `store` | A small key-value file that survives updates (`window.__TAURI__.store`). |
| `sql` | A local SQLite database inside the app (`window.__TAURI__.sql`), for apps that work without a server. |
| `window-state` | The window opens where, and as large as, it was left. The same as `window.rememberState`. |
| `single-instance` | Only one copy runs; opening it again brings the window forward (`kreftDesktop.onSecondInstance`). The same as `app.singleInstance`. |
| `deep-link` | Links like `notes://open/42` open the app (`kreftDesktop.onDeepLink`). Added by `deepLinks.schemes`. |
| `global-shortcut` | Keyboard shortcuts that work in the background (`kreftDesktop.onShortcut`). Added by `shortcuts`; list the word too if the page registers its own. |
| `autostart` | Start the app when the user logs in (`window.__TAURI__.autostart.enable()`). |
| `os` | The system, its version and the processor (`window.__TAURI__.os`). |
| `process` | Restart or quit from the page. Added by `updates.enabled`. |
| `log` | A log file in the app's log folder, and the terminal (`window.__TAURI__.log`). |
| `updater` | Updates. Set them up with `updates.*` instead of listing the word. |

Plugins that come from a setting appear in `kreft tauri:config` and in `kreft map desktop`. `single-instance` is always registered first, as Tauri requires, and gets its `deep-link` feature when both are on, so a link reaches the copy that is already running on Windows and Linux.

### Talking to your server: `backend.url`

The Node backend of a Kreft app is not inside a desktop app. Set `backend.url` to where it runs, and the installed app's `api.get('/api/posts')` goes to `https://api.acme.com/api/posts`. `kreft tauri:dev` keeps using the dev server and its own backend, so nothing changes while you work. The address is also added to the Content-Security-Policy. Use a token for login (cookies from another site are not sent to the app).

### Small, fast and safe by default

| What | Default | Why |
|---|---|---|
| `packaging.tauri.optimize` | `'size'` | The release profile the Tauri docs recommend: link-time optimization, one code unit, no unwinding, symbols stripped. The program is often 30–50 % smaller. `'speed'` keeps the rest with the fastest code; `'none'` is Cargo's default. Written in its own marked block of `Cargo.toml`; a `[profile.release]` of your own is kept. |
| `packaging.tauri.removeUnusedCommands` | `true` | Tauri (2.4 and later) leaves out the plugin commands no permission allows: smaller, and less to attack. |
| `security.csp` | `'auto'` | A strict policy made for Kreft builds: scripts only from the app, no `eval` (a Kreft build does not need it), no frames, no plugins, with `backend.url`, `webview.allowedNavigation`, and the outside stylesheets and scripts your `index.html` links (Google Fonts in a new app) allowed. `kreft tauri:dev` runs without it (`devCsp: null`), because the dev server compiles `.kreft` files in the page. |
| `webview.openExternalLinksInBrowser` | `true` | A link to another site opens in the system browser; the app window never leaves the app. |

After `kreft tauri:build`, the size of the program and of every installer is printed, so you see at once when a change makes the app larger.

### Releases: update keys, signing, `latest.json`, every system

**Update keys.** Updates must be signed. `kreft tauri:keys` makes the key pair. The private key goes to `~/.tauri/<app id>.key`, outside the project. The public key goes to `src-tauri/kreft-updater.pub`, which `updates.pubkey: null` uses. `--no-password` makes a key without a password; `--force` replaces the pair, but only do that if the old one is lost, because installed apps accept updates signed with their own key only.

**Building.** With `updates.enabled`, `kreft tauri:build` stops before compiling when there is no private key (instead of failing at the end). It signs with `~/.tauri/<app id>.key` by itself, or with `TAURI_SIGNING_PRIVATE_KEY`. Then it writes `latest.json` next to the installers, with the signature and address (under `updates.url`) of this system's update file. Upload both. `updates.url` is the folder (`https://dl.acme.com/notes`, the app reads `…/latest.json`) or the address of the JSON itself.

**Signing.** macOS: `packaging.tauri.macSigningIdentity` (or `APPLE_SIGNING_IDENTITY`); `'-'` signs ad hoc, which is enough for your own Macs. For notarization, set `APPLE_ID`, `APPLE_PASSWORD` and `APPLE_TEAM_ID` (or `APPLE_API_ISSUER`, `APPLE_API_KEY` and `APPLE_API_KEY_PATH`). Windows: `packaging.tauri.windowsCertificateThumbprint` (with `windowsTimestampUrl`), or `windowsSignCommand` for cloud signing. Before a release build, Kreft says what will be signed and what will not.

**Every system.** Tauri makes the installers of a system only on that system. `kreft tauri:ci` writes `.github/workflows/tauri-release.yml`. Push a tag like `v1.2.0` and GitHub builds for macOS (Apple Silicon and Intel), Windows and Linux (with the Visual Studio C++ tools on PATH, so `link.exe` is found), and puts the installers on a draft release, with `latest.json` when updates are on. The update secrets go in the repository's settings. The Apple ones are in the file as comments, to switch on when you have them.

### For AI agents

`kreft map desktop --json` gives the desktop side in one line: the runtimes, the window, the plugins, the permissions, the CSP, `backend.url`, every Rust command with its typed arguments and its file and line, and the events the page can hear (menu, tray, shortcut and deep-link ids). `kreft check --json` reports the mistakes that would only show in the window: a call to a command that does not exist, wrong arguments, and a `kreftDesktop` function whose plugin the app does not have, each with the fix. Both read files; neither runs the project's code.

### Electron or Tauri?

| | Electron | Tauri |
|---|---|---|
| Installer size | About 100 MB | A few MB |
| Needs | Node.js only | Node.js and Rust |
| Web view | Its own Chromium, the same everywhere | The system's, so small differences between systems |
| Your own system code | JavaScript (`electron/custom.js`) | Rust commands, registered by Kreft |
| The page's API | `window.kreftDesktop` | `window.kreftDesktop`, with the same names |

### The app icon

Tauri needs the icon in several sizes (`src-tauri/icons/32x32.png`, `128x128.png`, `128x128@2x.png`, `icon.icns`, `icon.ico`) and will not compile without them. You do not have to make them: `kreft tauri` and `kreft tauri:build` make every size from `build/icon.png` whenever one is missing, and write a default `build/icon.png` first if your project has none.

To use your own icon, put a square PNG (1024x1024 is best) at `build/icon.png`, then make the sizes again. Run it **inside your project folder**, where `node_modules` is:

```bash
cd my-app
npx tauri icon build/icon.png
```

`tauri icon` also writes iOS and Android icon folders next to the desktop ones. A Tauri desktop app does not use them, so you can ignore them.

> [!NOTE]
> If `npx tauri` says `could not determine executable to run`, you are in the wrong folder or the command line is not installed. `cd` into your project and run `npm install` (it installs `@tauri-apps/cli`). Check with `ls node_modules/.bin | grep tauri`.

### What has been tested

`tauri:init`, `kreft new --tauri`, `tauri:dev` (the window opens on a free port and closes together with the dev server) and `tauri:build --debug --bundles app` (a macOS `.app`) were run with Rust 1.99 on macOS. An app with all sixteen plugins, global shortcuts, deep links, one instance, a tray, updates and Rust commands in two files was compiled with Tauri 2.12 and started on macOS. In its window, `kreftDesktop` called a Rust command (arguments in order and as an object), read the app info and the menu, refused an unknown command, and the `'auto'` policy blocked `eval`; `backend.url` became the API base. The browser stays closed during that test. The same commands build the app on Linux and Windows, and `kreft tauri:ci` builds it on all three systems on GitHub.

### Tauri troubleshooting

| Problem | Fix |
|---|---|
| `Rust is not installed (cargo was not found)` | Install Rust (see the install steps above). If it is installed already, your terminal cannot see it: run `cargo --version`; if that says "command not found", add its folder to your path: `export PATH="$HOME/.cargo/bin:$PATH"` for rustup.rs, or `export PATH=/opt/homebrew/opt/rustup/bin:$PATH` for Homebrew (put the line in `~/.zshrc`, then open a new terminal). `kreft tauri` already looks in both folders, so this error usually means Rust is not installed at all. |
| `failed to open icon …/icons/32x32.png` (a Rust "proc macro panicked" error) | The icon sizes were not made. In your project folder run `npx tauri icon build/icon.png` (any square PNG works; if you have none, copy one to `build/icon.png` first). Kreft versions after 0.0.28-beta do this by themselves. |
| `npx tauri` says `could not determine executable to run` | You are not in your project folder, or `@tauri-apps/cli` is not installed. `cd` into the project and run `npm install`. |
| `The Tauri command line is not installed` | Run `npm install` (or `kreft add -D @tauri-apps/cli`). |
| A white window in the packaged app | Run `tauri:build` again; the build must use `--base ./`. Check that `dist/index.html` exists. |
| API calls fail in the packaged app | The backend is not inside the app. Set `backend.url` to the address of your server. |
| `kreftDesktop.showOpenDialog needs the "dialog" plugin` | Add the word it names to `plugins` in `config/tauri.config.js`. `kreft check` finds these calls before you run the app. |
| `"greet" is not a Rust command of this app` | The function needs `#[tauri::command]`, and in another file `pub fn` plus `mod name;` in `main.rs`. `kreft tauri:sync` says what is missing. |
| `updates.enabled is true … there is no private key` | Run `kreft tauri:keys` once, or set `TAURI_SIGNING_PRIVATE_KEY`. |
| Linux build fails on `webkit2gtk` | Install the Linux libraries listed above. |
| Port 8000 is taken | Nothing to do: the dev server picks the next free port. |

## Desktop configuration

Electron and Tauri apps are set up from **one readable JavaScript file each**: `config/electron.config.js` and `config/tauri.config.js`. You change the window, the menu, DevTools, security, the tray, notifications, updates and the installers there. You never edit the native files Kreft generates (`electron/main.js`, `src-tauri/tauri.conf.json`, `src-tauri/src/kreft_generated.rs`): they read your settings.

### Add a runtime

```bash
kreft add electron            # config/electron.config.js, electron/, scripts, packages (runs npm install)
kreft add tauri               # config/tauri.config.js, src-tauri/, scripts, packages
kreft add electron tauri      # both, side by side
```

| Flag | What it does |
|---|---|
| `--no-install` | Do not run `npm install`. |
| `--force` | Replace an existing config file with the defaults (the old one is saved as `.bak`). |

**An existing config file is never replaced without a yes.** On a terminal `kreft add` asks `Replace it with the default settings? [y/N]`. Without a terminal (CI) it keeps your file and tells you to use `--force`. `kreft new my-app --electron` and `--tauri` write the same files. `kreft electron:init` and `kreft tauri:init` do the same as `add`, without installing packages.

### The config file

The file lists every option with its default, so you can see what exists. Change a value, save, run `kreft electron:dev` (or `tauri:dev`) again. Options you delete keep their default.

```js
// config/electron.config.js (a CommonJS project)
/** @type {import('kreftjs/desktop').ElectronConfig} */
module.exports = {
  window: { width: 1000, height: 700 },
  menu: { visibility: 'hidden' },
  devtools: { openOnStart: false },
}
```

In a project with `"type": "module"` in `package.json` the file uses `export default { … }` instead; `kreft add` writes the right form. A `.cjs` or `.mjs` file name also works. The file may export a function that returns the settings (it may be `async`), which receives the mode (`'development'` or `'production'`), the platform and the environment:

```js
// example: electron
module.exports = ({ mode }) => ({
  window: { title: mode === 'development' ? 'My app (dev)' : 'My app' },
  devtools: { openOnStart: mode === 'development' },
})
```

### What is used, in this order

The last one wins. Each layer is checked on its own, then they are merged group by group (a list is replaced, not added to).

| # | Layer | Where | Applies to |
|---|---|---|---|
| 1 | Built-in defaults | the tables below | the runtime |
| 2 | Shared KreftJS configuration | `kreftjs.config.json` → `"desktop"` | both runtimes |
| 3 | Shared environment | `KREFT_DESKTOP_WINDOW_WIDTH=1000` | both runtimes |
| 4 | Runtime configuration file | `config/electron.config.js`, `config/tauri.config.js` | one runtime |
| 5 | Runtime environment | `KREFT_ELECTRON_WINDOW_WIDTH=1000`, `KREFT_TAURI_WINDOW_WIDTH=1000` (and the older `ELECTRON_MENU`, `ELECTRON_DEVTOOLS`) | one runtime |
| 6 | Command line | `--set window.width=1000`, `--menu=visible`, `--devtools[=mode]`, `--no-devtools` | one run |

Layers 2 and 3 serve both runtimes, so an option or value one runtime does not have (`security.sandbox` in Tauri, `menu.visibility: 'auto'` in Tauri) is **ignored there with a note**, not an error. In layers 4 to 6 the same mistake is an error, because you wrote it for that runtime.

```json
{ "desktop": { "window": { "width": 1100, "height": 760 }, "tray": { "enabled": true } } }
```

The environment variable name of an option is its path in capitals with `_` between words: `window.minWidth` → `KREFT_ELECTRON_WINDOW_MIN_WIDTH`. A list is written with commas (`KREFT_ELECTRON_SECURITY_PERMISSIONS=geolocation,media`) or as JSON. `--set` takes any option (`--set devtools.mode=bottom --set window.resizable=false`); a value is read as JSON when it can be (`true`, `1000`, `null`), as text otherwise.

### Check your settings

```bash
kreft electron:config       # checks config/electron.config.js and prints the final settings
kreft tauri:config --json   # the same for Tauri, as JSON
```

`dev` and `build` check the settings too, **before** they start anything, so a mistake stops a build before it spends minutes. Every option is validated: unknown names, wrong types, numbers out of range, values the runtime does not support. All the problems are listed together, with where they come from:

```text
The tauri configuration has 3 problems:
  - menu.visibility: "auto" is not allowed in tauri (that value is for Electron). Use one of: hidden, visible.
    (from config/tauri.config.js)
  - window.widht: unknown option. Did you mean "width"? The options in window are: title, width, height, …
    (from config/tauri.config.js)
  - window.minWidth: is 1300, larger than window.width (1200). Lower minWidth or raise width.
```

Settings that are allowed but unsafe (`security.nodeIntegration: true`, `devtools.production: true`…) are not errors; each one prints a note.

### The defaults

| Setting | Default | Meaning |
|---|---|---|
| `menu.visibility` | `'hidden'` | No menu bar. On macOS the system menu bar always exists, so a minimal app menu (Quit) and an Edit menu stay: without Edit, Cmd+C and Cmd+V stop working. |
| `devtools.development` | `true` | DevTools are available while you work (F12 or Ctrl+Shift+I; Cmd+Option+I on macOS). |
| `devtools.openOnStart` | `false` | …but closed when the window opens. Set it to `true` to open them by themselves. |
| `devtools.production` | `false` | No DevTools in the installed app: the shortcuts do nothing, and in Electron DevTools that open anyway are closed. In Tauri a release build is made without its `devtools` feature. |
| Electron `security` | `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, `webSecurity: true` | Pages cannot reach Node.js. Turning one off prints a note. |
| `security.blockNewWindows` | `true` | A page cannot open windows; a link to another site opens in the system browser. |
| `webview.allowedNavigation` | `[]` | The window cannot go to any site except the app itself. |
| `notifications.enabled` | `false` | A page may not show notifications until you allow it. |
| `window` | 1200 × 800, minimum 800 × 600 | Resizable, centered. In both runtimes the size is the page area, without the title bar. |

### Every option

Runtime says where the option exists. Setting an Electron-only option in `config/tauri.config.js` (or the other way round) is an error that tells you what to use instead.

<!-- desktop-options:start (made by "node bin/desktop/docs.js --write": do not edit between the markers) -->

#### `app`

Name, id and version of the app.

| Option | Runtime | Default | What it does |
|---|---|---|---|
| `app.name` | both | `null` | The name people see. Default: the "productName" or "name" in package.json. |
| `app.id` | both | `null` | The reverse-domain id, for example "com.acme.notes". Default: com.kreftjs. followed by the lowercase name. |
| `app.version` | both | `null` | The version number. Default: the "version" in package.json. |
| `app.description` | both | `null` | A one-line description. Default: the "description" in package.json. |
| `app.author` | both | `null` | Who makes the app. Default: the "author" in package.json. |
| `app.homepage` | both | `null` | The web address of the app. Default: the "homepage" in package.json. |
| `app.copyright` | both | `null` | The copyright line shown in the installer and the About box. |
| `app.singleInstance` | Tauri | `false` | Only one copy of the app runs. Opening it again brings the window forward, and the page hears it with kreftDesktop.onSecondInstance (Tauri adds its single-instance plugin). |

#### `window`

How the main window looks and behaves.

| Option | Runtime | Default | What it does |
|---|---|---|---|
| `window.title` | both | `null` | The window title. Default: the app name. |
| `window.width` | both | `1200` | Width in pixels. From 200 to 16000. |
| `window.height` | both | `800` | Height in pixels. From 150 to 16000. |
| `window.minWidth` | both | `800` | The window cannot be made narrower than this. From 0 to 16000. |
| `window.minHeight` | both | `600` | The window cannot be made lower than this. From 0 to 16000. |
| `window.maxWidth` | both | `null` | The window cannot be made wider than this. null: no limit. From 200 to 32000. |
| `window.maxHeight` | both | `null` | The window cannot be made higher than this. null: no limit. From 150 to 32000. |
| `window.x` | both | `null` | Distance from the left edge of the screen. null: the system chooses (or the window is centered). From -32000 to 32000. |
| `window.y` | both | `null` | Distance from the top edge of the screen. null: the system chooses (or the window is centered). From -32000 to 32000. |
| `window.center` | both | `true` | Open the window in the middle of the screen (ignored when x and y are set). |
| `window.resizable` | both | `true` | Let people resize the window. |
| `window.fullscreen` | both | `false` | Open the window in full screen. |
| `window.maximized` | both | `false` | Open the window maximized. |
| `window.alwaysOnTop` | both | `false` | Keep the window above all others. |
| `window.frame` | both | `true` | Draw the system title bar and border. false: a window without them. |
| `window.transparent` | both | `false` | A see-through window background (the page must draw its own background). |
| `window.backgroundColor` | both | `'#ffffff'` | The colour shown before the page has drawn, as #rrggbb. |
| `window.theme` | both | `'system'` | The look of the window frame and the system dialogs. Values: `system`, `light`, `dark`. |
| `window.skipTaskbar` | both | `false` | Keep the window out of the taskbar or dock. |
| `window.showOnReady` | Electron | `true` | Show the window only when the page is ready, so it never opens as a white flash. |
| `window.rememberState` | Tauri | `false` | The window opens where, and as large as, it was when the app was closed (Tauri adds its window-state plugin). |

#### `menu`

The native application menu.

| Option | Runtime | Default | What it does |
|---|---|---|---|
| `menu.visibility` | both | `'hidden'` | "hidden": no menu bar. "visible": the menu bar. "auto": hidden until Alt is pressed (Electron on Windows and Linux only). On macOS the system menu bar always exists, so "hidden" keeps a minimal app and Edit menu: without them, copy and paste shortcuts stop working. Values: Electron `hidden`, `visible`, `auto`; Tauri `hidden`, `visible`. |
| `menu.template` | both | `null` | Your own menu, as a list of top-level entries with a submenu. null: the default menu of the runtime. |

#### `contextMenu`

The right-click menu.

| Option | Runtime | Default | What it does |
|---|---|---|---|
| `contextMenu.enabled` | both | `true` | Allow the right-click menu. false: right-click does nothing. |
| `contextMenu.items` | Electron | `['copy', 'cut', 'paste', 'selectAll']` | The entries of the right-click menu on text. |
| `contextMenu.inspectElement` | Electron | `true` | Add "Inspect element" when DevTools are allowed. |

#### `devtools`

The developer tools.

| Option | Runtime | Default | What it does |
|---|---|---|---|
| `devtools.development` | both | `true` | Allow DevTools while you work (kreft electron:dev, kreft tauri:dev). |
| `devtools.production` | both | `false` | Allow DevTools in the installed app. Keep it false unless you need to debug a release. |
| `devtools.openOnStart` | both | `false` | Open DevTools by themselves when the window opens (only where they are allowed). |
| `devtools.mode` | both | Electron `'right'`, Tauri `'detach'` | Where DevTools open. Tauri can only open them in their own window. Values: Electron `right`, `bottom`, `left`, `detach`; Tauri `detach`. |
| `devtools.shortcut` | both | `true` | F12 and Ctrl+Shift+I (Cmd+Option+I on macOS) toggle DevTools where they are allowed. |

#### `webview`

The web page inside the window.

| Option | Runtime | Default | What it does |
|---|---|---|---|
| `webview.zoomFactor` | both | `1` | The page zoom. 1 is 100 %. From 0.25 to 5. |
| `webview.userAgent` | both | `null` | Text sent to servers as the browser name. null: the default of the runtime. |
| `webview.spellcheck` | Electron | `false` | Underline misspelled words in text fields. |
| `webview.backgroundThrottling` | Electron | `true` | Slow the page down when the window is hidden. |
| `webview.openExternalLinksInBrowser` | both | `true` | A link to another site opens in the system browser, not in the app window. |
| `webview.allowedNavigation` | both | `[]` | Origins (like "https://login.acme.com") the window may go to besides the app itself. Everything else is blocked. |

#### `security`

What the page may do. The defaults are the safe ones.

| Option | Runtime | Default | What it does |
|---|---|---|---|
| `security.csp` | both | Electron `null`, Tauri `'auto'` | The Content-Security-Policy of the pages, for example "default-src 'self'". null: none is added. "auto" (Tauri): a strict policy made for Kreft builds (scripts only from the app, no eval), with backend.url, webview.allowedNavigation and the outside stylesheets and scripts of index.html allowed. |
| `security.blockNewWindows` | both | `true` | Pages cannot open new windows. |
| `security.contextIsolation` | Electron | `true` | Keep the page and the preload script in separate JavaScript worlds. |
| `security.sandbox` | Electron | `true` | Run the page in the operating system sandbox. |
| `security.nodeIntegration` | Electron | `false` | Give the page access to Node.js. Leave it false: any script on the page could then run programs on the computer. |
| `security.webSecurity` | Electron | `true` | Keep the same-origin policy of the browser. |
| `security.allowRunningInsecureContent` | Electron | `false` | Let an https page load http scripts. |
| `security.permissions` | Electron | `[]` | Browser permissions the page may get, for example "geolocation", "media", "clipboard-read". Notifications are allowed by notifications.enabled. |
| `security.capabilities` | Tauri | `[]` | Extra Tauri permissions for the window, like "dialog:default" (the plugin must also be added in src-tauri/Cargo.toml). "core:default" is always there. |
| `security.globalTauri` | Tauri | `true` | Put the Tauri API on window.__TAURI__. |

#### `tray`

The system tray icon.

| Option | Runtime | Default | What it does |
|---|---|---|---|
| `tray.enabled` | both | `false` | Show an icon in the system tray (the menu bar on macOS). |
| `tray.icon` | both | `null` | A PNG file, relative to the project. null: the app icon. |
| `tray.tooltip` | both | `null` | Text shown when the mouse rests on the icon. null: the app name. |
| `tray.closeToTray` | both | `false` | Closing the window hides it; the app keeps running in the tray. Choose "Quit" in the tray menu to leave. |
| `tray.clickAction` | both | `'toggle'` | What a click on the tray icon does. Values: `toggle`, `show`, `none`. |
| `tray.menu` | both | `[{'label':'Show', 'action':'show'}, {'type':'separator'}, {'label':'Quit', 'action':'quit'}]` | The entries of the tray menu. |

#### `notifications`

System notifications.

| Option | Runtime | Default | What it does |
|---|---|---|---|
| `notifications.enabled` | both | `false` | The page may show system notifications. In Tauri this adds the notification plugin (a crate and a permission). |

#### `updates`

Updates.

| Option | Runtime | Default | What it does |
|---|---|---|---|
| `updates.enabled` | both | `false` | Look for new versions of the app. |
| `updates.url` | both | `null` | The https address of the folder that holds the update files (Electron: latest.yml and the installers; Tauri: the update JSON). |
| `updates.channel` | both | `'latest'` | The release channel, like "latest" or "beta". |
| `updates.checkOnStart` | both | `true` | Look for an update each time the app starts (installed app only). |
| `updates.autoDownload` | Electron | `false` | Download an update without asking. |
| `updates.pubkey` | Tauri | `null` | The public key that update files are signed with. null: the one in src-tauri/kreft-updater.pub, written by "kreft tauri:keys". |

#### `packaging`

How the installers are made.

| Option | Runtime | Default | What it does |
|---|---|---|---|
| `packaging.icon` | both | `'build/icon.png'` | The app icon, a square PNG (1024×1024 is best), relative to the project. |
| `packaging.category` | both | `null` | The category in app stores and menus, like "public.app-category.productivity" (macOS) or "Utility" (Linux). null: the default of the runtime. |
| `packaging.electron.outputDir` | both | `'dist-electron'` | The folder the installers are written to. |
| `packaging.electron.mac` | both | `['dmg', 'zip']` | Installers to make for macOS. |
| `packaging.electron.win` | both | `['nsis', 'portable']` | Installers to make for Windows. |
| `packaging.electron.linux` | both | `['AppImage', 'deb', 'rpm']` | Installers to make for Linux. |
| `packaging.electron.asar` | both | `true` | Pack the app files into one archive. |
| `packaging.electron.compression` | both | `'normal'` | How much the installer is compressed. Values: `store`, `normal`, `maximum`. |
| `packaging.electron.files` | both | `['dist/**/*', 'electron/**/*', 'package.json']` | The files that go into the app (build/icon.png and the tray icon are added). |
| `packaging.electron.extraResources` | both | `[]` | Extra files copied next to the app, relative to the project. |
| `packaging.tauri.targets` | both | `null` | Installers to make. null: all that fit the system you build on. |
| `packaging.tauri.resources` | both | `[]` | Extra files that go into the app, relative to src-tauri/. |
| `packaging.tauri.macMinimumSystemVersion` | both | `'10.15'` | The oldest macOS the app runs on. |
| `packaging.tauri.windowsWebviewInstall` | both | `'downloadBootstrapper'` | How the installer gets WebView2 on Windows. Values: `skip`, `downloadBootstrapper`, `embedBootstrapper`, `offlineInstaller`. |
| `packaging.tauri.optimize` | both | `'size'` | "size": the smallest release program (link-time optimization, one code unit, no unwinding, symbols stripped; often 30–50 % smaller). "speed": the same with the fastest code. "none": Cargo's defaults. Values: `size`, `speed`, `none`. |
| `packaging.tauri.removeUnusedCommands` | both | `true` | Leave out of the program the plugin commands no capability allows (Tauri 2.4 and later): smaller, and less to attack. |
| `packaging.tauri.macSigningIdentity` | both | `null` | The certificate macOS apps are signed with, like "Developer ID Application: Acme (TEAMID)", or "-" to sign without one. null: APPLE_SIGNING_IDENTITY from the environment, or unsigned. |
| `packaging.tauri.windowsCertificateThumbprint` | both | `null` | The thumbprint of the code-signing certificate in the Windows certificate store. null: not signed (or windowsSignCommand). |
| `packaging.tauri.windowsSignCommand` | both | `null` | A command that signs a file instead, like "trusted-signing-cli -e https://… %1" (%1 is the file). For cloud signing. |
| `packaging.tauri.windowsTimestampUrl` | both | `null` | The timestamp server for Windows signatures, like "http://timestamp.digicert.com". null: none. |

#### `plugins`

Official Tauri plugins to add by name.

| Option | Runtime | Default | What it does |
|---|---|---|---|
| `plugins` | Tauri | `[]` | Official Tauri plugins to add by name. Kreft writes the crate, the .plugin(…) line and the permission, and removes them when the name goes. Some come by themselves from a setting (notifications, updates, singleInstance, rememberState, deepLinks, shortcuts, openExternalLinksInBrowser). |

#### `shortcuts`

Keyboard shortcuts that work even when the app is in the background.

| Option | Runtime | Default | What it does |
|---|---|---|---|
| `shortcuts` | Tauri | `[]` | Keyboard shortcuts that work even when the app is in the background. The page hears them with kreftDesktop.onShortcut((id) => …). |

#### `deepLinks`

Links that open the app.

| Option | Runtime | Default | What it does |
|---|---|---|---|
| `deepLinks.schemes` | Tauri | `[]` | The link schemes that open the app, like "acme" for acme://open/42. The page hears them with kreftDesktop.onDeepLink((urls) => …). |

#### `backend`

Where the API is once the app is installed (the Node backend is not inside a desktop app).

| Option | Runtime | Default | What it does |
|---|---|---|---|
| `backend.url` | Tauri | `null` | The server the installed app talks to, like "https://api.acme.com": api.get('/api/posts') goes there. kreft tauri:dev keeps using the dev server. null: the app has no server. |

#### `advanced`

A way out for options this file does not know. Values here are merged into the generated native configuration last.

| Option | Runtime | Default | What it does |
|---|---|---|---|
| `advanced.builder` | Electron | `{ … }` | Merged into the electron-builder configuration. Use it for options this file does not have. |
| `advanced.tauriConf` | Tauri | `{ … }` | Merged into src-tauri/tauri.conf.json. Use it for options this file does not have. |

<!-- desktop-options:end -->

### Electron and Tauri are not the same

The two runtimes do not offer the same things, so each has its own adapter (`bin/desktop/electron-adapter.js`, `bin/desktop/tauri-adapter.js`) and the options that exist in only one are marked above. The differences that matter:

| | Electron | Tauri |
|---|---|---|
| What the settings become | `electron/kreft.resolved.json` (read by `electron/main.js`) and `electron/builder.config.json` (for electron-builder) | `src-tauri/tauri.conf.json`, `src-tauri/capabilities/default.json`, the dependency block of `Cargo.toml` and `src-tauri/src/kreft_generated.rs` |
| Menu `'auto'` (Alt shows it) | Yes (Windows, Linux) | No |
| Custom menu roles | the shared ones, and `reload`, `forceReload`, `toggleDevTools`, `zoomIn`, `zoomOut`, `resetZoom` | the shared ones only (`undo`, `redo`, `cut`, `copy`, `paste`, `selectAll`, `minimize`, `close`, `quit`, `fullscreen`, `about`) |
| Right-click menu | You choose the entries (`contextMenu.items`) | The web view's own menu; only on or off (`contextMenu.enabled`) |
| DevTools | right, bottom, left or detached; can be switched off in development | detached window only; a development build always has them (`devtools.development` must be `true`) |
| Permissions | `security.permissions` (browser permissions) | `security.capabilities` (Tauri permissions); notifications and updates add theirs by themselves |
| Notifications | a permission, and `kreftDesktop.notify(title, body)` | the `tauri-plugin-notification` crate, added by `notifications.enabled`, and the same `kreftDesktop.notify(title, body)` |
| Updates | `electron-updater` (install it: `kreft add electron-updater`) and a `generic` feed at `updates.url` | `tauri-plugin-updater`, a signed update JSON at `updates.url` and the public key in `updates.pubkey` |
| Installers | `packaging.electron` (targets per system, `asar`, compression…) | `packaging.tauri` (`targets`, `resources`, WebView2 install mode…) |
| A way out | `advanced.builder` (merged into the electron-builder configuration) | `advanced.tauriConf` (merged into `tauri.conf.json`) |
| Page API | `window.kreftDesktop` | `window.kreftDesktop` (the same names, plus `commands`, `openExternal`, `copyText`…), and `window.__TAURI__` (`security.globalTauri`) |
| Events to the page | `kreftDesktop.onMenu(cb)`, `onTray(cb)`, `onUpdate(cb)` | the same, plus `onShortcut(cb)`, `onDeepLink(cb)`, `onSecondInstance(cb)` |
| Your own native code | `electron/custom.js`, called with `kreftDesktop.invoke('app:name')` | `#[tauri::command]` functions in `src-tauri/src/`, registered by Kreft, called with `kreftDesktop.commands.name(…)` |
| Plugins | built into Electron | `plugins: ['dialog', 'store', …]`: Kreft writes the crate, the Rust line and the permission |

### Examples

A custom menu, a tray icon that keeps the app running, and a notification (Electron):

```js
// example: electron
module.exports = {
  menu: {
    visibility: 'visible',
    template: [
      { label: 'File', submenu: [{ label: 'New note', id: 'note-new', accelerator: 'CmdOrCtrl+N' }, { type: 'separator' }, { role: 'quit' }] },
      { label: 'Edit', submenu: [{ role: 'undo' }, { role: 'redo' }, { type: 'separator' }, { role: 'copy' }, { role: 'paste' }] },
    ],
  },
  tray: {
    enabled: true,
    closeToTray: true,
    tooltip: 'My notes',
    menu: [{ label: 'Open', action: 'show' }, { label: 'New note', action: 'emit', id: 'note-new' }, { type: 'separator' }, { label: 'Quit', action: 'quit' }],
  },
  notifications: { enabled: true },
}
```

In the page, listen for the entries that have an `id`:

```js
if (window.kreftDesktop) {
  kreftDesktop.onMenu((id) => { if (id === 'note-new') newNote() })
  kreftDesktop.onTray((id) => { if (id === 'note-new') newNote() })
  kreftDesktop.notify('Saved', 'Your note was saved.')
}
```

A fixed-size window, no right-click menu, and a strict content policy (Tauri):

```js
// example: tauri
module.exports = {
  window: { width: 480, height: 640, minWidth: 480, minHeight: 640, resizable: false, center: true },
  contextMenu: { enabled: false },
  security: { csp: "default-src 'self'; connect-src 'self' https://api.acme.test" },
  webview: { allowedNavigation: ['https://login.acme.test'] },
}
```

Updates (Tauri). Make the key pair once with `npx tauri signer generate -w ~/.tauri/notes.key`, keep the private key secret, and put the **public** key in the file:

```js
// example: tauri
module.exports = {
  updates: {
    enabled: true,
    url: 'https://updates.acme.test/notes/{{target}}/{{current_version}}',
    pubkey: 'dW50cnVzdGVkIGNvbW1lbnQ6IG1pbmlzaWduIHB1YmxpYyBrZXk6IEFCQ0RFRjAxMjM0NTY3ODk=',
  },
  notifications: { enabled: true },
  security: { capabilities: ['dialog:default'] },
}
```

Updates and installers (Electron), with an option this file does not have, passed on to electron-builder:

```js
// example: electron
module.exports = {
  app: { id: 'com.acme.notes', name: 'Acme Notes', copyright: 'Copyright © 2026 Acme' },
  updates: { enabled: true, url: 'https://updates.acme.test/notes', channel: 'latest' },
  packaging: {
    category: 'public.app-category.productivity',
    electron: { mac: ['dmg'], win: ['nsis'], linux: ['AppImage', 'deb'], compression: 'maximum' },
  },
  advanced: { builder: { mac: { hardenedRuntime: true } } },
}
```

### Both runtimes in one project

`kreft add electron tauri` installs both. They are independent: each has its own file (`config/electron.config.js`, `config/tauri.config.js`), folder (`electron/`, `src-tauri/`) and commands (`electron:dev`, `tauri:dev`…), and one never reads the other's file. Settings you want in both go in `kreftjs.config.json` under `"desktop"`. The page can tell which one it runs in (`Kreftjs.shell` is `'electron'` or `'tauri'`); `window.kreftDesktop` exists in both.

### Your own code

You never edit the generated files, so your own code has its own place:

- **Electron.** Create `electron/custom.js`: it is loaded after the window opens. Register handlers there and call them from a page through the `app:` channels (a page can reach no other channel):

  ```js
  // electron/custom.js
  const { ipcMain } = require('electron')
  module.exports = function (app, win, config) {
    ipcMain.handle('app:ping', () => 'pong')
  }
  ```

  ```js
  const answer = await kreftDesktop.invoke('app:ping')      // 'pong'
  kreftDesktop.on('app:progress', (n) => update(n))          // sent with win.webContents.send('app:progress', n)
  ```

- **Tauri.** Write your commands in `src-tauri/src/main.rs`, which is yours and is never overwritten; it already calls `kreft_generated::apply`. Calling `.setup(…)` or `.invoke_handler(…)` on the builder replaces what was set before, so call `kreft_generated::setup(app)?` inside your own setup.

### TypeScript and editor autocomplete

`kreftjs/desktop` has the types, made from the same description as the validation, with a comment on every option:

```js
/** @type {import('kreftjs/desktop').TauriConfig} */
module.exports = { devtools: { mode: 'detach' } }
```

```js
const { defineElectronConfig } = require('kreftjs/desktop')
module.exports = defineElectronConfig({ window: { width: 1000 } })
```

The editor then completes option names and values, and underlines a value the runtime does not accept (for example `menu.visibility: 'auto'` in a Tauri file). `ElectronConfig`, `TauriConfig` and `SharedDesktopConfig` (for `kreftjs.config.json`) are exported. In a TypeScript project, name the file `config/electron.config.cjs` or use `export default`.

### If you used Electron or Tauri with an earlier Kreft

- **The menu is hidden by default now.** It used to be visible. Set `menu.visibility: 'visible'` (or `ELECTRON_MENU=show`) to bring it back.
- **`ELECTRON_MENU` and `ELECTRON_DEVTOOLS` still work**, as layer 5.
- **The `build` block of `package.json` is ignored.** Installers are made from `packaging` and `app` in `config/electron.config.js`. Move your `appId`, `productName` and targets there (or into `advanced.builder`).
- **`electron/main.js` and `preload.js` are generated.** A hand-written `main.js` is saved as `main.js.bak` and replaced the next time you run a command; move your code to `electron/custom.js`.
- **`src-tauri/tauri.conf.json`, `capabilities/default.json` and `src/kreft_generated.rs` are written from the config file** every time. Put options this file lacks in `advanced.tauriConf`. Your `Cargo.toml` keeps your own dependencies; Kreft only writes the lines between its two `kreft-generated` comments.
- **`window.width` and `height` are the page area** in Electron too (they used to include the title bar).

### What has been tested

Automated tests (`npm test`) cover the defaults of both runtimes, the six layers and their order, validation (unknown, wrong, unsupported and out-of-range values, with the messages), CommonJS and ESM projects, never overwriting a config file, both runtimes in one project, the files made for electron-builder and Tauri, and the TypeScript definitions and the examples above.

The runtime tests (`npm run test:desktop`) start the real apps and read back what they do: the menu is hidden, DevTools are closed at start, open with the shortcut in development and are refused in production, `openOnStart` works only where DevTools are allowed, the window settings and the secure `webPreferences` are in effect, the file < environment < command line order holds in the real window, a production Electron build is packaged, starts and holds the checked configuration, and Tauri development and release builds compile with the safe defaults and with everything turned on. They were run on **macOS (Apple silicon)**. The same command runs on Linux (with a display or `xvfb-run`) and Windows: run it there before you ship to that system.

### Configuration troubleshooting

| Problem | Fix |
|---|---|
| `unknown option` | A name is misspelled or in the wrong group. The message lists the valid names and suggests the closest. |
| `is not supported by Tauri` / `by Electron` | The option belongs to the other runtime. The message says what to use instead (see the table above). |
| `x and y go together` | Set both `window.x` and `window.y`, or neither. |
| `config/electron.config.js could not be loaded` | A syntax error, or the wrong module style: `module.exports` in a `"type": "module"` project (use `export default` or `.cjs`). |
| My change has no effect | Restart `kreft electron:dev` / `tauri:dev`: the file is read at start. In Tauri, check `kreft tauri:config` shows your value. |
| `electron/kreft.resolved.json is missing` | Start the app with `kreft electron:dev` or `kreft electron:build`; they write it. Running `electron .` by hand does not. |
| A Tauri `main.rs` that ignores the settings | The note says to add `mod kreft_generated;` and `kreft_generated::apply(tauri::Builder::default())`. |
| `updates.pubkey` is required | Tauri verifies every update. `npx tauri signer generate -w ~/.tauri/app.key`, then put the public key in the file. |
| Shortcuts (F12) do nothing | DevTools are off in production (`devtools.production`), or `devtools.shortcut` is `false`. |

## HarmonyOS apps

Huawei phones and tablets running HarmonyOS NEXT cannot install Android apps, and Capacitor does not target them. So Kreft makes a small native project in ArkTS (the HarmonyOS language) whose only page is a full-screen web view. It loads your built site from the app's own files, so the pages are the same `.kreft` files and the app opens without a network.

### What you need

| You need | Why |
|---|---|
| [DevEco Studio](https://developer.huawei.com/consumer/en/deveco-studio/) | It brings the HarmonyOS SDK, the emulator and the tools that build and sign the app. |
| A Huawei developer account | Only to sign the app for a real phone. The emulator needs none. |

### Start

```bash
kreft new my-app --harmony      # a new project with HarmonyOS included
cd my-app
kreft harmony:build --api-url https://your-server.example
kreft harmony:open              # opens harmony/ in DevEco Studio; press Run
```

For a project you already have, run `kreft harmony:init` (alias `kreft make:harmony`). It writes a `harmony/` folder and never overwrites a file that exists.

| Command | What it does |
|---|---|
| `kreft harmony:build` | Runs `kreft build --base ./`, then copies `dist/` into `harmony/entry/src/main/resources/rawfile/`. `--api-url` sets the server the app talks to (written to `.env`). `--hap` also runs `hvigor` to make the `.hap` file (needs DevEco Studio's command line tools). |
| `kreft harmony:open` | Opens `harmony/` in DevEco Studio. |
| `kreft harmony:init` | Adds HarmonyOS to an existing project. |
| `kreft harmony:help` | Prerequisites, files and options. |

Run `harmony:build` again after every change to your pages. The backend does not run inside the phone, so the app needs `--api-url` (or a `PUBLIC_API_URL` in `.env`) to reach your server.

### The files

| File | What it is |
|---|---|
| `harmony/entry/src/main/ets/pages/Index.ets` | The web view. Change its settings here. |
| `harmony/entry/src/main/module.json5` | Device types and permissions (`INTERNET` is on). |
| `harmony/AppScope/app.json5` | Bundle name (`com.kreftjs.<name>`), version and icon. |
| `harmony/entry/src/main/resources/rawfile/` | Your site, written by `harmony:build`. It is not committed. |

> [!NOTE]
> `harmony:init` makes one change to your project: in `frontend/index.html` the router gets `mode: /^https?:$/.test(location.protocol) ? 'history' : 'hash'`. Inside the app, addresses look like `#/login` (the app's own files have no `/login`); on your website they stay normal. If you set a `mode` yourself, it is left alone. `window.kreftDesktop` and the other Electron helpers do not exist here.

> [!NOTE]
> The project follows the DevEco Studio template for HarmonyOS NEXT (API 12). DevEco Studio may offer to upgrade the build files to its newer version the first time you open it: accept.

> [!NOTE]
> **What has been tested.** The `harmony/` files, `harmony:build`, the copy into `rawfile/`, the site rendering and the `#/` page addresses were tested on a computer. Kreft's own tests do not open the project in DevEco Studio, so its build files may need small changes: report what DevEco Studio says and it will be fixed.

### HarmonyOS troubleshooting

| Problem | Fix |
|---|---|
| A white screen in the app | Run `kreft harmony:build` again and check that `rawfile/index.html` exists. |
| Pages show "not found" after a click | The router must use `mode: 'hash'` inside the app (see the note above; `harmony:init` adds it unless you set a `mode`). |
| API calls fail | Build with `--api-url https://…`. A phone cannot reach `localhost` on your computer. |
| `hvigor was not found` | Use `kreft harmony:open` and run from DevEco Studio instead of `--hap`. |
| The phone refuses to install the app | The app must be signed in DevEco Studio (File > Project Structure > Signing Configs). |

## Browser extensions (Chrome, Edge and Firefox)

![](images/browsers/chrome.svg) **Chrome** · ![](images/browsers/edge.svg) **Edge** · ![](images/browsers/firefox.svg) **Firefox**

A Kreft app can be a browser extension: the popup that opens from the toolbar, an options page and a side panel are pages of the app, written in `.kreft` like any other. One build makes a folder for Chrome and Edge and one for Firefox, both Manifest V3.

Manifest V3 runs only the extension's own code, with no `eval`. A Kreft build has no `eval` (every expression becomes a function ahead of time), so the app runs as it is.

### Start

```bash
kreft add extension          # or: kreft extension:init
kreft dev                    # work on the pages at /popup and /options in the browser
kreft extension:build        # dist-extension/chrome (Chrome and Edge) and dist-extension/firefox
```

`kreft add extension` writes these, and never overwrites a file that exists:

| File | What it is |
|---|---|
| `extension/manifest.json` | The extension's manifest, which you edit: name, description, permissions (`storage`, `activeTab`), the popup, the options page, the background. Leave `version` out and the build takes it from `package.json`. |
| `extension/pages.json` | Which route each page of the extension opens: `{ "popup.html": "/popup", "options.html": "/options" }`. |
| `extension/background.js` | The background. It runs without a page, so it has no `document` and no `localStorage`. It is copied as it is, not built. |
| `extension/icon.png` | The icon, from `build/icon.png` (or the Kreft logo). |
| `frontend/pages/Popup.kreft`, `Options.kreft` | The two pages, with their routes added to `routes/web.kreft`. The options page saves a greeting that the popup shows. |

It also gives the router `mode: /^https?:$/.test(location.protocol) ? 'history' : 'hash'` in `frontend/index.html`, so the extension's pages use `#/addresses` and the website keeps its normal ones, and adds `/dist-extension/` to `.gitignore`.

### Load it in a browser

| Browser | How |
|---|---|
| Chrome | `chrome://extensions`, turn on **Developer mode**, **Load unpacked**, pick `dist-extension/chrome`. |
| Edge | `edge://extensions`, turn on **Developer mode**, **Load unpacked**, pick `dist-extension/chrome`. |
| Firefox | `about:debugging#/runtime/this-firefox`, **Load Temporary Add-on…**, pick `dist-extension/firefox/manifest.json`. |

Run `kreft extension:build` after every change, then press the reload button on the extension's card (Firefox: **Reload**).

### What `extension:build` does

1. Runs `kreft build --target extension`, so the built app starts only as an extension: opened as a web page it says it is a browser extension.
2. Writes each page of `extension/pages.json` from the built `index.html`. Each page opens its own route (`popup.html#/popup`) and keeps it through a reload.
3. Copies every other file of `extension/` (the background, icons, content scripts) as it is, and leaves out the website's files (`sitemap.xml`, `robots.txt`, `.htaccess`, `404.html`…).
4. Writes a manifest for each browser. Chrome and Edge get yours, with the version. Firefox runs the background as a script, not a service worker, so `background.service_worker` becomes `background.scripts`; a `side_panel` becomes a Firefox `sidebar_action`; and the Firefox id in `browser_specific_settings` stays only in the Firefox manifest.

| Option | What it does |
|---|---|
| `--api-url https://api.example.com` | The server the extension talks to. It is written to `.env` as `PUBLIC_API_URL` and added to the built manifest's `host_permissions`, so the extension may reach it. |
| `--zip` | Also writes `dist-extension/<name>-<version>-chrome.zip` and `-firefox.zip`, the files to upload to the Chrome Web Store, Edge Add-ons and addons.mozilla.org. |

The build stops with the fix when:

- `index.html` loads a script from another site (`<script src="https://…">`): Manifest V3 refuses it. Put the file in the project. For Tailwind, build the CSS file instead of using its browser script.
- the manifest names a page (`default_popup`, `options_ui.page`, a side panel…) that is not in `extension/pages.json` and not a file in `extension/`.

A stylesheet from another site, such as Google Fonts in a new app, is left out of the extension's pages, and the build names it: the popup would stay blank until it loads, and without a network it never does. Put the fonts in the project.

### What is tested, and what is not yet

> [!WARNING]
> **Tested:** a new app made into an extension and loaded in Chrome for Testing, Edge 158 (Load unpacked) and Firefox 160 (a temporary add-on) on macOS. The background set a value, the options page changed it, the popup showed it, and each page kept its address through a reload, with no console errors. **Stores and Safari:** you send the zips to the stores yourself, and Safari needs Xcode's converter.

> [!NOTE]
> **Content scripts**, code that runs inside other sites' pages, are plain `.js` files in `extension/` for now: list them under `content_scripts` in the manifest and they are copied. Kreft pages do not run inside other sites' pages yet.

The pages, the background and the stores are in the next two chapters: [Browser extension pages and data](#browser-extension-pages-and-data) and [Publishing a browser extension](#publishing-a-browser-extension).

## Browser extension pages and data

The popup, the options page and a side panel are `.kreft` pages; the background and content scripts are plain JavaScript in `extension/`. This chapter shows how they keep data and talk to each other.


### Write the pages

The browser's own functions are `chrome.*` in Chrome and Edge and `browser.*` in Firefox. The starter pages use whichever exists, and check for it, so they also open in `kreft dev`:

```html
<!-- Popup.kreft -->
const browserApi = globalThis.browser || globalThis.chrome

state greeting = ''
state inExtension = Boolean(browserApi && browserApi.storage)

on ready {
  if (inExtension) browserApi.storage.local.get('greeting').then((saved) => { greeting = saved.greeting || 'Hello' })
}

<view>
  <h1>{greeting || 'Hello'}</h1>
</view>
```

- **Where data lives.** `saved` keeps data in `localStorage`, which every page of the extension shares (they are one site). The background cannot read `localStorage`: keep what it shares with the pages in `storage.local`.
- **A popup is small** (at most 800 × 600) and closes when it loses focus. Keep what must last in storage.
- **Permissions.** Each one shows a warning when the extension is installed, so ask for few. `activeTab` gives the popup the tab you are on, with no warning.

### storage.local or saved

| | `storage.local` | `saved` (`localStorage`) |
|---|---|---|
| Popup, options page, side panel | Yes | Yes (they are one site) |
| Background | Yes | No (a service worker has no `localStorage`) |
| Content scripts | Yes | No (they see the other site's `localStorage`) |

Use `saved` for what only the pages need. Use `storage.local` for anything the background or a content script reads. To update a page when another one changes a value:

```js
on ready {
  if (!inExtension) return
  browserApi.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.greeting) greeting = changes.greeting.newValue
  })
}
```

### The background

`extension/background.js` runs without a page: Chrome and Edge run it as a service worker, Firefox as a background script. The browser stops it when it has nothing to do and starts it again for the next event, so keep state in `storage.local`, not in variables, and add its listeners at the top level of the file.

To answer a page, listen for messages. `sendResponse` with `return true` works the same in Chrome, Edge and Firefox:

```js
// extension/background.js
const browserApi = globalThis.browser || globalThis.chrome

browserApi.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'count-tabs') {
    browserApi.tabs.query({}).then((tabs) => sendResponse({ count: tabs.length }))
    return true // the answer comes later
  }
})
```

```html
<!-- frontend/pages/Popup.kreft -->
state tabs = 0

action countTabs() {
  if (!inExtension) return
  browserApi.runtime.sendMessage({ type: 'count-tabs' }).then((answer) => { tabs = answer.count })
}
```

### Add a page: a side panel

Every page of the extension is a route of the app:

1. Write `frontend/pages/Panel.kreft` and add `Route.view('/panel', 'pages/Panel.kreft').layout('none')` to `routes/web.kreft`.
2. Add `"panel.html": "/panel"` to `extension/pages.json`.
3. Add `"side_panel": { "default_path": "panel.html" }` to the manifest, and `"sidePanel"` to its `permissions`.
4. Build. Firefox gets a `sidebar_action` instead, without the `sidePanel` permission.

To open the panel from the toolbar icon (Chrome and Edge), remove `default_popup` from `action` and add `browserApi.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })` to `background.js`. A new tab page (`chrome_url_overrides.newtab`) or a DevTools page (`devtools_page`) is added the same way.

### Content scripts

A content script runs inside other sites' pages. Kreft pages do not run there yet: write a plain `.js` file in `extension/` and list it in the manifest. Name only the sites you need; `<all_urls>` asks to read and change every site.

```json
"content_scripts": [
  { "matches": ["https://*.example.com/*"], "js": ["content.js"] }
]
```

### Talk to your server

The backend does not run inside the extension. Deploy it, then build with `kreft extension:build --api-url https://api.example.com`: `Kreftjs.api` sends its requests there, and the address is added to the built manifests' `host_permissions` so the extension may reach it.


## Publishing a browser extension

### Chrome, Edge and Firefox

You write one manifest; `kreft extension:build` writes one for each browser:

| | Chrome and Edge (`dist-extension/chrome`) | Firefox (`dist-extension/firefox`) |
|---|---|---|
| Background | `background.service_worker` | `background.scripts` |
| Side panel | `side_panel` | `sidebar_action` |
| `sidePanel` permission | Kept | Removed |
| `browser_specific_settings.gecko` | Removed | Kept (Firefox needs the id) |
| `version` | From `package.json` when the manifest has none | The same |

A store takes one to four numbers, so `1.2.3-beta` in `package.json` becomes `1.2.3`. Edge takes the Chrome folder as it is. Safari is not supported yet.

### Send it to the stores

```bash
kreft extension:build --zip --api-url https://api.example.com
```

| Store | Upload |
|---|---|
| Chrome Web Store | `dist-extension/<name>-<version>-chrome.zip`, in the Chrome Web Store developer dashboard |
| Edge Add-ons | The same `-chrome.zip`, in Microsoft Partner Center |
| addons.mozilla.org | `dist-extension/<name>-<version>-firefox.zip`. First change the id `<name>@example.com` in `extension/manifest.json` to an address you own. |

Before you upload:

- `name`, `description` and the icon in `extension/manifest.json` are your own.
- The version in `package.json` is higher than the one in the store.
- `permissions`, `host_permissions` and `content_scripts` hold only what the extension uses. Each store asks why you need each permission.
- You loaded the built folders in each browser and tried the popup, the options page and the background.


### Extension troubleshooting

| Problem | Fix |
|---|---|
| The popup is blank | Run `kreft extension:build` again, then reload the extension. Open the popup's DevTools (right-click in the popup > **Inspect**) and read the console. |
| "Refused to load the script" in the console | A script from another site. The build stops for one in `index.html`; one added from a page must be put in the project too. |
| The popup cannot reach the API | Build with `--api-url https://…` (it adds `host_permissions`); an extension cannot reach `localhost` on another computer. |
| Firefox: "background.service_worker is currently disabled" | Load `dist-extension/firefox`, not `dist-extension/chrome`. |
| Firefox will not sign the add-on | Change the id `<name>@example.com` in `extension/manifest.json` to an address you own. The build reminds you. |

## Mobile apps (iOS and Android)

Kreft apps run on phones in three ways. All start from `.kreft` components.

**1. An installable website (PWA).** `kreft build --pwa` also writes `manifest.webmanifest`, a service worker `sw.js` and `pwa-register.js`. Visitors can add the site to their home screen, and pages they have seen open without a connection. Requests to `/api/` are never cached. Put a 512x512 `icon.png` next to `index.html` for the home screen icon.

**2. A real app with Capacitor.** The built site runs inside a native WebView and goes to the App Store or Google Play.

**3. A 100% Native React Native app with Expo (no WebView).** `kreft new my-app --expo` compiles `.kreft` files directly to native React Native JSX and `StyleSheet` objects (Hermes-compatible, with native `<edge-*>` components and Tailwind classes styled by NativeWind). See [Native mobile apps with Expo](#native-mobile-apps-with-expo-react-native-no-webview) below.

![One page from .kreft to the phone: Edge components, the mobile build and the phone's native APIs](images/diagrams/mobile-flow.png)

```bash
kreft new my-app --mobile                  # Ready template + Node/Bun backend
kreft new my-app --mobile --empty          # Blank starter (top & bottom bar only)
kreft new my-app --mobile --offline        # Local SQLite only (no backend/ or server.js)
cd my-app && npm install
kreft mobile:preview                       # Instant QR preview on your phone (no Xcode / Android Studio)
kreft mobile:build --android --api-url https://api.example.com
kreft mobile:open --android                # Android Studio (--ios: Xcode, needs a Mac)
```

| Command | What it does |
|---|---|
| `kreft mobile:init` (alias `kreft make:mobile`) | Adds `capacitor.config.json`, the Capacitor packages, the native plugins, the `mobile:*` scripts and the [phone UI kit](#the-phone-ui-kit) |
| `kreft mobile:plugin [name\|list]` | Installs an optional native plugin (`camera`, `biometrics`, `scanner`, `notifications`, `push`, `secure`, `sqlite`, `maps`) and syncs native projects |
| `kreft mobile:build [--android] [--ios]` | Builds the site with a relative base, adds the platform the first time, then runs `cap sync`. Without a flag it syncs the platforms that exist. (No service worker goes into a phone app: its files are inside the app.) |
| `kreft mobile:run [--android] [--ios] [--target id]` | The one command to see your app: builds, then installs and starts it on an emulator or phone. With one running Android device it uses that one; with several (or none) Capacitor asks, or pass `--target emulator-5554`. Run it again after every change |
| `kreft mobile:setup` | First-run setup: `key:generate` (only when `APP_KEY` is missing), `storage:link` and `migrate`. Safe to run again. `mobile:dev` runs it for you |
| `kreft mobile:preview` (`kreft mobile:jump`) | Instant phone preview over Wi-Fi with a scannable QR code and live reload — no Android Studio or Xcode needed |
| `kreft mobile:open` | Opens the native project |
| `kreft mobile:dev [--android] [--ios] [--target id] [--lan] [--no-setup]` | Runs the first-run setup, starts your dev server and runs the app with live reload: a saved change shows on the phone within a second or two, without building again |
| `kreft mobile:ui [--layout] [--gallery]` | Adds the [phone UI kit](#the-phone-ui-kit) to an app |
| `kreft mobile:components [word] [--json]` | The phone kit in plain English: every edge component with what it is for, its props (and defaults), events and slots. `--json` prints the same as a manifest an AI agent can read |
| `kreft mobile:release` | A signed release: `.apk` and `.aab` (Android), `.ipa` (iOS), `.hap` and `.app` (HarmonyOS). See [the release guide](#publishing-your-app-to-google-play-and-the-app-store). |
| `kreft mobile:icons` / `kreft mobile:splash` | Makes the [app icon and splash screens](#app-icon-and-splash-screen) |
| `kreft mobile:help` | Lists these commands in the terminal |

**Building the Android app needs Java 21, 22 or 23** (Capacitor 7 uses Gradle 8.11). An older Java fails with `invalid source release: 21`, and a newer one (24, 25, 26) fails with `Unsupported class file major version`. The `kreft mobile:*` commands pick a fitting Java by themselves: the one Gradle already downloaded, an installed JDK, or the one inside Android Studio (they print `Using Java 21 from …`). If none is found they say so; install one with `brew install --cask temurin@21` (or from adoptium.net), or point to it yourself: `export JAVA_HOME="/path/to/jdk-21"`. Running from Android Studio (`kreft mobile:open --android`) needs no extra setup. The iOS Simulator needs a full Xcode install, not only the command line tools.

**The backend does not run inside the phone.** Run it on a server and give the app its address with `--api-url` (written to `.env` as `PUBLIC_API_URL`), then in your code:

```js
Kreftjs.api.setup({ base: Kreftjs.env.PUBLIC_API_URL, token: () => Kreftjs.storage.get('token') })
```

Use API tokens for sign-in in the app, not cookie sessions.

### Native mobile apps with Expo (React Native, no WebView)

If you want 100% native React Native rendering instead of a WebView, Kreft compiles `.kreft` files directly into standalone Expo JSX and `StyleSheet` objects:

```bash
kreft new my-app --expo          # create a standalone Expo app (or: kreft expo:init in an existing project)
cd my-app
kreft expo:dev                   # live watch + Expo Metro hot reload (press a for Android, i for iOS; --web for browser)
kreft expo:check --strict --json # verify zero React Native / Hermes compatibility issues
kreft expo:build                 # compile frontend/ into dist-expo/ (same as: kreft build --target expo)
```

- **Hermes-safe compilation:** Rewrites `state`, `derive`, `prop`, `action`, `saved`, `k-if`, `k-each`, `k-model`, and pipes without `with()`.
- **Native Edge components:** Compiles `<edge-*>` components (`<edge-card>`, `<edge-button>`, `<edge-text-input>`, `<edge-bottom-sheet>`, `<edge-modal>`, `<edge-lazy-grid>`, etc.) directly to React Native primitives and `StyleSheet`.
- **Tailwind with NativeWind:** a class on a plain tag (`<div>`, `<p>`, `<button>`, `<img>`, `<input>`, `<scroll-view>`) goes to `className`, and NativeWind 5 styles it, so every Tailwind class works, `dark:` and `md:` included. The build adds NativeWind's packages, `global.css`, `metro.config.js` and `postcss.config.mjs` to `dist-expo/`: after the first build run `npm install && npx expo install --fix` there. A class on an `<edge-*>` tag or on your own component is still turned into a style by Kreft (the common classes: `flex-row`, `gap-3`, `p-4`, `rounded-2xl`, `bg-white`, `text-slate-900`, `font-bold`…), because those components set their own styles inline, and an inline style wins over a `className`. For the same reason a class from the page's `<style>` or from `theme.css` wins over a Tailwind class that sets the same property, and `<h1 class="text-sm">` drops the heading's own size. NativeWind 5 is a release candidate: `kreft new my-app --expo --no-nativewind`, `--no-nativewind` on a build, or `EXPO_NATIVEWIND=false` in `.env` keeps Kreft's own Tailwind for every class, with no extra packages.
- **Your own font:** put the family's `.ttf` or `.otf` files in `frontend/fonts/` (`Cairo-Regular.ttf`, `Cairo-Bold.ttf`…) and write `--edge-font: Cairo;` in `frontend/theme.css`. Every text uses it, in the Edge components and in the pages, in the file of the closest weight (`font-weight: 700` takes `Cairo-Bold`); the app waits for the files before its first screen, and the build installs `expo-font`. A family with no file there is named by the build, and the system font is used.
- **Right to left:** `APP_DIRECTION=rtl` in `.env` lays the whole app out right to left (Arabic, Hebrew, Persian, Urdu), whatever the phone's language; without it, a phone set to such a language still does. React Native turns a new direction on at the next start, so close and reopen the app (in Expo Go: reload). Installed builds get it from the `expo-localization` plugin, which the build adds to `dist-expo/app.json` with `forcesRTL`.
- **Mistakes are named, not ignored:** `kreft expo:dev`, `kreft expo:build` and `kreft expo:check` name a line of `theme.css` (or `ui.css`, `edge.css`) whose `;` is missing, which would make the next line part of its value, and a colour that is not one (`#F5F3E`), with the line number. A missing `;` is read as if it were there until you add it. They also name an attribute an `<edge-…>` tag has no prop for on Expo, such as `rounded` on `<edge-text-input>`, with the closest prop (`iconsize` → `iconSize`) or the list of its props. `--strict` fails on them.
- **Your own layout draws the bars:** with `frontend/layouts/expo.kreft`, a page's `edge.setup({ top, bottom })` arrives as the layout's `top` and `bottom` props, and reaches the bars only if the layout passes each option on (`bg={top.bg}`, `fg={top.color}`, `menu={Boolean(top.menu)}` with `@menu`, `variant={bottom.variant}`, `labels={bottom.labels}`, `k-if="top.show !== false"`). `kreft publish expo-layout` writes a layout that passes them all; see section 18 of `docs/MOBILE.md`.
- **`<edge-text-input>` on Expo:** `label`, `placeholder`, `icon` (`iconPosition="right"`), `type` (`password` gets a show/hide button), `multiline`, `k-model`, and the look: `variant="filled"` (a grey field with no outline or shadow), `border={false}` and `shadow={false}` (`"none"` works too).
- **Icons on Expo:** an icon name Kreft does not have (`car`, `book`, `rocket`) is an Ionicons name (see icons.expo.fyi). Like the built-in names, it is drawn as its outline, and solid when selected or with `filled`. To pick the style yourself, write the full name: `car-outline` or `car-sharp`.
- **No browser-only APIs:** Use `saved x = ... as 'key'` instead of `localStorage`, `$router.go('/path')` / `$router.back()` for navigation, and `edge.setup(...)` / `edge.toast(...)` / `edge.alert(...)` / `edge.confirm(...)` for native chrome and overlays. Avoid `document.*`, `display: grid`, `position: fixed`, `:hover`, `calc()`, or web-only CSS libraries like DaisyUI.

**Splash screen & app icon in Expo:**
1. Put `splash.png` (transparent PNG logo, e.g. `1024×1024`) and `icon.png` (`1024×1024`) in `dist-expo/assets/`.
2. Install `expo-splash-screen` inside `dist-expo/`: `npx expo install expo-splash-screen`.
3. Add `icon`, `splash`, and the `expo-splash-screen` plugin to `dist-expo/app.json`:

```json
{
  "expo": {
    "name": "My App",
    "slug": "my-app",
    "icon": "./assets/icon.png",
    "splash": { "image": "./assets/splash.png", "resizeMode": "contain", "backgroundColor": "#0F172A" },
    "plugins": [
      ["expo-splash-screen", { "backgroundColor": "#0F172A", "image": "./assets/splash.png", "imageWidth": 200 }]
    ]
  }
}
```

For a custom in-app intro splash (logo + loading state) inside `.kreft`, gate your entry screen with `state ready = false` and `on ready { setTimeout(() => { ready = true }, 1200) }`. To run native builds with the splash plugin, run `cd dist-expo && npx expo run:android` or `npx expo run:ios`. See Section 18 of `docs/MOBILE.md` for the full Expo + splash screen walkthrough.

### Run it on an emulator, a simulator or a phone

**Side menu.** `<edge-side-nav>` takes the same colour props as the bars (`bg`, `color`, `activeColor`, `indicatorColor`, `borderColor`) and highlights the item for the page you are on. Without colours of its own, the bottom bar shows the active button in the accent colour with a soft tint behind its icon; the layout's dark bars use white on a see-through white pill.

**Dark bars.** The phone kit starts with a dark top bar and bottom bar (`#111827`). The strips behind the clock and the gesture bar follow them: `backgroundColor` in `capacitor.config.json`, an Android window background that `mobile:build` and `mobile:dev` add to `styles.xml` once, and `Kreftjs.native.system.statusBar({ color, style: 'auto' })`, which picks light icons on a dark colour. For a light look set `bg`, `color`, `activeColor`, `indicatorColor` and `borderColor` in the layout's *Appearance* block. **With a USB cable**, `mobile:dev` reopens the cable tunnel by itself if Android's tooling drops it while installing.

`kreft mobile:build` only prepares the native project: it builds the site and copies it into `android/` or `ios/`. **To see the app, run `kreft mobile:run --android` (or `--ios`) inside your app folder**: it builds, installs the app on the emulator or phone and starts it. Or open the project yourself in Android Studio or Xcode, or use `kreft mobile:dev` for live reload.

**Android emulator** (Mac, Windows, Linux):

1. Install [Android Studio](https://developer.android.com/studio). In **Device Manager** choose **Create Device**, pick a Pixel phone and a recent system image, and start it.
2. In your app folder: `kreft mobile:run --android`. After each change to your code, run it again.
3. Prefer Android Studio? `kreft mobile:build --android`, then `kreft mobile:open --android` and press the green **Run** button.

**iOS Simulator** (Mac only):

1. Install **Xcode** from the App Store and open it once to accept the license. Then run `sudo xcode-select -s /Applications/Xcode.app/Contents/Developer`.
2. In your app folder: `kreft mobile:run --ios`. Or `kreft mobile:build --ios`, then `kreft mobile:open --ios`; in Xcode choose a simulator (for example an iPhone) at the top and press **Run**. The first build may ask you to install CocoaPods.

**A real phone.** Android: turn on *Developer options* and *USB debugging*, plug it in, and choose it in Android Studio's device list. iPhone: plug it in, trust the computer, choose it in Xcode and pick a signing team (a free Apple ID works for testing).

**Live reload.** `kreft mobile:dev --android` (or `--ios`) starts your dev server and runs the app on the emulator or phone, so a saved change shows up without building again. It picks the running device by itself and takes the next free port if 8000 is busy, telling the app the right one. It needs the Capacitor tools from `npm install`.

- **Through the cable (the default for Android).** When an Android phone or emulator is connected through `adb` (USB with *USB debugging* on, or wireless debugging), `mobile:dev` runs `adb reverse`, which makes the phone's `localhost:8000` lead to your computer. No Wi-Fi is needed, it works behind any firewall, and the dev server listens on your computer only, not on the network. It removes the tunnel when you stop it.
- **Through the Wi-Fi.** For iOS, when no Android device is connected yet, or with `--lan`, the app uses your computer's address on the Wi-Fi (`10.0.2.2` for an emulator), so the phone must be on the same Wi-Fi as the computer, and the dev server is open to that network.

**Use a network you trust.** In Wi-Fi mode (iOS, `--lan`, or no Android device connected) the dev server listens on your whole network (`--host 0.0.0.0`), so anyone on the same Wi-Fi can open it. Do it at home or on a private network, never on a public one, and stop it when you are done. Through the cable (the Android default) it is not open to the network at all.

**First-run setup.** Before it starts the server, `mobile:dev` runs `kreft mobile:setup` (skip it with `--no-setup`): it creates `.env` and a new `APP_KEY` when they are missing (a fresh checkout from git has no `.env`), links `storage` for public files, and runs the database migrations. A new database is also seeded, so the test user exists. Every step only does something when it is needed, so running it again is harmless. A good `APP_KEY` is never replaced (that would log every user out), and the key is never printed.

**Where is the backend?** The backend runs on your computer or a server, never inside the phone. Give the app the address the phone can reach:

| The app runs on | Address of the server on your computer |
|---|---|
| Android emulator | `http://10.0.2.2:8000` |
| iOS Simulator | `http://localhost:8000` |
| A real phone on the same Wi-Fi | `http://192.168.x.x:8000` (your computer's address; start the server with `kreft dev --host 0.0.0.0`) |
| After you publish | `https://api.your-site.com` |

```bash
kreft mobile:build --android --api-url http://10.0.2.2:8000
```

Plain `http://` is for testing; a published app should always use `https://`.

**Run a mobile command from any folder.** Every `kreft mobile:…` command (and `kreft make:home`) takes `--app <folder>`, which is the same as going into the app first: `kreft mobile:dev --android --app ~/projects/my-app`.

### Mobile and desktop in one app

`kreft new my-app --mobile --electron` makes one project for both. Pages use the dashboard layout (`layouts/app.kreft`) as in a web app, and `pages/Home.kreft` shows the desktop workspace inside the Electron window and the phone screen everywhere else (the phone one draws its own top bar and bottom bar). With only `--mobile`, every page uses `layouts/mobile.kreft`. To use the phone layout in a project that has both, run `kreft mobile:ui --layout`.

### The animated splash screen

A phone app shows the native splash screen (made by `kreft mobile:splash`) while the web part loads. The kit adds an **animated splash** that takes over from it without a flash: your logo moves, the app name fades in, and when the app is on the screen it fades away. It is the `<div id="edge-splash">` in `index.html`. The native splash covers only the first moment (`launchAutoHide: false` in `capacitor.config.json` lets the page decide): as soon as the animated one is painted, the native one fades away and the animation plays. Give both the same background colour, so nothing flashes: `kreft mobile:splash splash.png --bg "#ffffff"` for the native one and `--edge-splash-bg` for the animated one. The splash is never stuck: it is gone after 8 seconds at the latest.

```html
<div id="edge-splash" class="edge-splash" data-anim="pulse" data-web="false">…</div>
```

- `data-anim` is `pulse` (the logo breathes), `zoom` (it pops in), `rise` (it slides up) or `none`.
- `data-web="true"` shows it in a browser too; by default a browser skips it.
- Colours: `--edge-splash-bg` and `--edge-splash-fg` in `edge.css` (they follow dark mode). Change the logo by changing the `<img>`.
- From code: `Kreftjs.native.splash.set({ minTime: 1500, anim: 'zoom' })` (the animation plays at least `minTime` milliseconds from when it appears; 900 by default, and `0` means as soon as the app is ready) and `Kreftjs.native.splash.hide()`.
- People who asked their phone for less motion get a plain fade.

To turn it off, delete the `#edge-splash` element and set `"launchAutoHide": true` under `plugins.SplashScreen` in `capacitor.config.json`.

### Home pages made for apps

A website's welcome page is not what an app should open on. `kreft new my-app --mobile` writes a **phone home screen** (a gradient greeting card with a time-of-day hello and the signed-in user's name, shortcut tiles that animate in one after another, a card that shows the touch events; the top bar and bottom tab bar come from the layout), and `kreft new my-app --electron` writes a **desktop workspace** (sidebar, toolbar with search, info cards, shortcuts). With both flags, `pages/Home.kreft` shows the desktop one inside the Electron window and the phone one everywhere else.

```bash
kreft make:home --mobile      # in an existing project: phone home screen (replaces pages/Home.kreft)
kreft make:home --desktop     # desktop workspace
```

They are normal files (`components/HomeMobile.kreft`, `components/HomeDesktop.kreft`), so change them freely. Preview either in a browser with `?platform=mobile` or `?platform=desktop`. Links to the dashboard, users and profile appear only when the project has them (not with `--no-auth`).

### Touch events

```html
<div @tap={open}>Open</div>
<li @swipeleft={remove($event)} @longpress={select}>Row</li>
<section @swipe={go($event)}>…</section>   <!-- $event.direction: left | right | up | down -->
```

`@tap` (moves less than 10px, under 500ms), `@longpress` (held still for 500ms), `@swipe` and `@swipeleft`, `@swiperight`, `@swipeup`, `@swipedown` (40px or more in under 800ms). They use pointer events, so they work with a finger, a pen and a mouse. `.once`, `.prevent` and `.stop` work. A horizontal swipe keeps vertical scrolling working.

The starter `ui.css` already pads the page for the notch (`env(safe-area-inset-*)`), removes the tap delay and makes buttons and fields at least 44px high on touch screens. New projects have `viewport-fit=cover` set by `kreft build --pwa`.

### The phone UI kit

`kreft new my-app --mobile` also installs a kit made for phones: **44 components** (`edge-` tags), a native API (`Kreftjs.native`), a stylesheet (`edge.css`), a layout whose bars never move, and a page that shows everything live. In an existing app: `kreft mobile:ui` adds the components, the native API and the stylesheet; `kreft mobile:ui --layout` also uses the phone layout for every page; `kreft mobile:ui --gallery` adds the `/edge` page.

The files are copied into your project (`components/edge/`, `kreftjs-native.js`, `edge.css`, `layouts/mobile.kreft`), so you can change any of them. Running the command again only adds what is missing; it never overwrites your edits.

#### Top bar and bottom bar that never move

`layouts/mobile.kreft` puts the page between a top bar and a bottom bar. Only the page scrolls: the bars stay exactly where they are, the document itself does not scroll and does not bounce. They keep clear of the notch and the home bar by themselves.

The starting look is the `base` block at the top of that file: dark bars and a dark side menu. Take the colours out of that block and the bars follow `edge.css` (light in light mode, dark in dark mode). Any page can configure its bars, background, glass material, or sidebar menu in one call with `edge.setup({ … })`, and it resets automatically on the next page:

```html
use edge

on ready {
  edge.setup({
    bg: '#f4f7f5',
    top: {
      title: 'Cart',
      center: true,
      menu: true,
      bg: '#111827',
      color: '#ffffff',
      right: [{ icon: 'search', id: 'search', onTap: () => openSearch() }, { icon: 'bell', badge: 3 }],
    },
    bottom: {
      variant: 'floating',   // minimal | glass | floating | center-action | pill | dark | gradient | line
      labels: 'active',      // 'always' | 'active' | 'never'
      activeColor: '#38bdf8',
    },
  })
}
```

| `top` options (`edge.setup({ top })` / `edge.setTop({ … })`) | |
|---|---|
| `title`, `subtitle` | The text. Without a title the page's `.title('…')` from the routes is used. Quick shorthand: `edge.title('Cart', '3 items')`. |
| `back` | `'auto'` (default: an arrow on pages that are not a bottom button), `true` or `false`. |
| `menu`, `logo` | `menu: true` adds the sidebar hamburger button, in place of the automatic back arrow (the start of the bar holds one button; `back: true` keeps the arrow instead). `logo: 'logo-mark.svg'` adds your app logo on the left. |
| `bg`, `color`, `height` | Colours and the height in px (the notch area is added). `bg` turns the bar's glass off, so the colour shows; `glass: true` in the same call keeps the glass. |
| `center`, `border`, `elevated`, `blur`, `glass` | Centre the title, the line under the bar, a shadow, frosted blur, or Apple glass (`true` \| `'thin'` \| `'thick'`). |
| `large` | A big title under the bar. It folds into the bar when the page scrolls, and opens again at the top. |
| `loading` | A thin moving line under the bar while you work. |
| `left`, `right` | Buttons: `[{ icon \| text \| src, label, id, badge, disabled, onTap }]`. `badge: true` is a dot. |
| `show` | `false` hides the bar. `edge.hideBars()` and `edge.showBars()` do both bars. |

| `bottom` options (`edge.setup({ bottom })` / `edge.setBottom({ … })`) | |
|---|---|
| `items` | The buttons: `[{ label, icon \| text \| src, activeIcon, to, badge, disabled, primary, onTap }]`. An item with `to` opens that page and is active on it. `badge: true` is a dot. `primary: true` is a raised round button (the "+" in the middle). |
| `variant` | Ready-made bar presets: `'minimal'`, `'glass'`, `'floating'`, `'center-action'`, `'pill'`, `'dark'`, `'gradient'`, or `'line'`. |
| `labels` | `'always'`, `'active'` or `'never'`. |
| `indicator` | `'pill'`, `'line'` or `'none'`: what shows the active button. It slides from one button to the next. It applies to the bar with no `variant`: each variant brings its own (`minimal`, `line`, `dark`: a line; `pill`, `gradient`: a pill; `glass`, `floating`, `center-action`: none). |
| `bg`, `color`, `activeColor`, `height` | Colours and height. `bg` turns the bar's glass off, so the colour shows; `glass: true` in the same call keeps the glass. |
| `border`, `floating`, `blur`, `glass`, `haptics` | The line above, a rounded floating bar, frosted blur, Apple glass (`true` \| `'thin'` \| `'thick'`), a small buzz on tap. |

`edge.reset()` goes back to the defaults. The two bars are also ordinary components you can use anywhere: `<edge-top-bar title="Cart" back bg="#111" color="#fff">` and `<edge-bottom-nav items={tabs} labels="active">`, with the same names as props. The top bar also has a `below` slot for a row under it (a search field, tabs). Colours for the whole app are the variables at the top of `edge.css` (`--edge-top-bg`, `--edge-bottom-active`, `--edge-accent`, `--edge-radius` …); they follow your `ui.css` colours, so dark mode works by itself. See [One look for the whole kit](#one-look-for-the-whole-kit).

The side menu is `<edge-side-nav k-model="menuOpen">` at the end of the layout. It lists the pages of the bottom bar; give it your own `items` to change that.

Putting the bars in your own layout:

```html
<edge-shell>
  <template k-slot:top><edge-top-bar title="Home"></edge-top-bar></template>
  …the page…
  <template k-slot:bottom><edge-bottom-nav items={tabs}></edge-bottom-nav></template>
</edge-shell>
```

#### Components

Every component has a comment at the top of its file listing its props. Values that change come back with `k-model` (`prop modelValue` and `event update:modelValue`), the way [k-model on a component](#k-model-on-a-component) works. Open `/edge` in your app (or run it in a browser) to see and try all of them.

| Component | What it is |
|---|---|
| `edge-shell` | The frame: top slot, page that scrolls, bottom slot, and an `overlay` slot. |
| `edge-top-bar` | The bar at the top: title, back arrow, buttons with badges, colours, a `large` title that folds away, a `loading` line. |
| `edge-bottom-nav` | The row of buttons at the bottom: icons, labels, badges, a sliding indicator, a `primary` round button. |
| `edge-side-nav` | A drawer from the side with a backdrop (`k-model`, `side`, `items` with sections and dividers, `title`, `subtitle`, `avatar`). Drag it back, tap outside or press Esc to close. |
| `edge-tab-row` | Tabs in a row that scrolls sideways, with badges and a line that slides (`variant`: line or pills). |
| `edge-row`, `edge-column` | Children side by side or one under another (`gap`, `align`, `justify`, `wrap`, `pad`). |
| `edge-stack` | Children on top of each other (`align`). |
| `edge-spacer`, `edge-divider` | Space (flexible or `size`), a line (`label`, `vertical`, `inset`, `space`). |
| `edge-scroll-view` | A box that scrolls on its own (`horizontal`, `snap`, `hideBar`). |
| `edge-list` | Rows like a settings screen (`items`, `inset`, `header`, `footer`, `dense`, or the `item` slot). A row can have a coloured icon tile (`color`), a tick (`checked`) and a `danger` look. |
| `edge-lazy-grid` | A grid that draws more items as you scroll (`columns` or `min`, `step`). |
| `edge-virtual-list` | Thousands of equal rows, only the visible ones exist (`itemHeight`). |
| `edge-carousel` | Cards you swipe sideways with the next one peeking (`peek`, `autoplay`). |
| `edge-pager` | Full pages you swipe between, with dots (`k-model` is the page). |
| `edge-text` | Text: `size`, `weight`, `color`, `muted`, `tone`, `lines` (cut with …), `mono`, `upper`. |
| `edge-icon` | 66 built-in icons (`name`), your own picture (`src`) or a glyph (`text`); `filled`; arrows turn around in right-to-left languages. |
| `edge-image` | Loads near the screen, keeps its shape, shimmers while it loads (`ratio`, `radius`, `fit`, `placeholder`). |
| `edge-badge` | A small number or a dot (`value`, `dot`, `max`, `tone`, `soft`, `ring`, `pulse`). |
| `edge-chip` | A pill: a filter or tag (`selected`, `check`, `closable`, `tone`, `size`, `disabled`). |
| `edge-shape` | A coloured shape: circle, rect, rounded, pill, triangle, diamond, hexagon, star. |
| `edge-canvas` | A drawing surface with a sharp 2D context (`@draw`, `@pointer`). |
| `edge-progress-bar` | A progress bar, or a moving one when the amount is unknown (`indeterminate`); `circle` makes it a ring; `tone`. |
| `edge-activity-indicator` | A spinner (`size`, `color`, `thickness`). |
| `edge-accordion` | Sections that open and close with a slide (`items`, `single`, `inset`, `icon`). |
| `edge-button` | A button made for thumbs: `variant` (filled, tonal, soft, outline, text, danger, success), `size`, `icon`, `iconEnd`, `square`, `badge`, `full`, `loading`. |
| `edge-button-group` | A segmented control: one choice out of a few (`options`, `k-model`, `size`). The picked mark slides. |
| `edge-text-input` | A field with label, icon, hint, error, clear button; no zoom on iPhone. Also `variant` (outline, filled), `border={false}`, `shadow={false}`, `prefix`, `suffix`, `counter`, `required`, `loading`. |
| `edge-checkbox`, `edge-toggle` | A checkbox and a switch (`k-model`, `label`, `subtitle`). |
| `edge-radio-group`, `edge-select` | One choice out of a few (`cards` draws each as a box); a dropdown that opens the phone's own picker. |
| `edge-slider` | A range slider (`min`, `max`, `step`, `showValue`, `unit`, `iconStart`, `iconEnd`). |
| `edge-modal` | A dialog over the page (`k-model`, `title`, `icon` and `tone`, `position`, `fullscreen`, footer slot). |
| `edge-bottom-sheet` | A panel from the bottom you drag down to close (`size`: auto, half, full; `subtitle`, `closeButton`, footer slot). |
| `edge-menu` | A small menu from a button (sections, ticks, a second line); it opens upward when there is no room below; `sheet` opens it as an action sheet. |
| `edge-fab` | The round floating button, `extended` with a label; `actions` fan out small buttons above it (a speed dial). |
| `edge-pressable` | Anything pressable with the feeling you choose: `@press`, `@longpress`. |
| `edge-gesture-area` | `@tap`, `@doubletap`, `@longpress`, `@swipe`, `@swipeleft` … on an area. |
| `edge-refreshable` | Pull down to refresh (`refreshing`, `@refresh`). |
| `edge-web-view` | A web page inside the app (http(s) only, sandboxed). |

Layout helpers: classes in `edge.css` such as `edge-row`, `edge-col`, `edge-center`, `edge-between`, `edge-grow`, `edge-pad`, `edge-page`, `edge-card` (with `edge-card-raised` for a shadow), `edge-section-title`, `edge-avatar`, `edge-skeleton` (a grey box that shimmers while the real thing loads), `edge-round`, `edge-muted`, `edge-ellipsis`. Positioning: `edge-rel` on the parent, then `edge-abs` or `edge-fixed` with `edge-top`, `edge-bottom-right`, `edge-cover` and `edge-z1` … `edge-z3`; `edge-top-start`, `edge-bottom-end` and friends follow the reading direction; `edge-safe-top` and `edge-safe-bottom` pad for the notch and the home bar. Add your own icon with `Kreftjs.edgeIcons.add('logo', 'M2 2h20v20H2z')` (a 24x24 path).

#### One look for the whole kit

Every component reads the same variables at the top of `edge.css`. Change one there and the whole app follows.

| Variables | What they set |
|---|---|
| `--edge-bg`, `--edge-fg`, `--edge-muted`, `--edge-surface`, `--edge-card`, `--edge-raised`, `--edge-border` | The page, text, quiet text, soft fills, cards, what floats over the page (sheets, dialogs, menus, the drawer), lines. They follow `ui.css`. |
| `--edge-accent`, `--edge-danger`, `--edge-success`, `--edge-warning` and the same with `-soft` | The four colours with a meaning, and the tint behind each. |
| `--edge-text-xs` … `--edge-text-2xl` | The type scale (12 to 34px). |
| `--edge-radius-sm`, `--edge-radius`, `--edge-radius-lg`, `--edge-radius-xl` | Corners (10, 14, 20 and 28px). |
| `--edge-space-1` … `--edge-space-6`, `--edge-tap` | Spacing (4 to 32px), and 44px: the smallest thing a finger should have to hit. |
| `--edge-shadow-1`, `--edge-shadow-2`, `--edge-shadow-3` | Shadows: a card, a floating button or bar, a sheet or dialog. |
| `--edge-fast`, `--edge-normal`, `--edge-slow`, `--edge-ease`, `--edge-spring` | How long things move, and how. |

- **Dark mode**: the colours follow `ui.css` (the system setting, or `data-theme="dark"` on `<html>`). `edge.css` adds the dark values `ui.css` does not have.
- **Right to left**: with `<html dir="rtl">` the kit mirrors itself. The drawer opens from the right, the back arrow turns around, badges, switches and sliders change side. `side="start"` and `position="end"` follow the reading direction; `left` and `right` stay where they are.
- **Less motion**: for people who asked their phone for less motion, nothing slides; things just appear.
- **Keyboard and screen readers**: a visible focus ring, Esc closes the drawer, sheets, dialogs and menus, the focus moves into them and goes back when they close, and the arrow keys move through tabs, the bottom bar and menus.
- **Touch**: there is at least 44px to hit (a small button or a chip gets an unseen margin around it), and everything shows that it is pressed.

#### Native features: `Kreftjs.native`

`kreftjs-native.js` works in the phone app (through Capacitor plugins that `kreft mobile:init` adds), in Electron and in a plain browser (with what the browser has), so you can build the whole app in the browser first. Calls return a Promise and give a sensible default instead of failing when something is not available.

| Area | Calls |
|---|---|
| Platform | `native.platform()` is `'android'`, `'ios'`, `'electron'`, `'tauri'` or `'web'`; `isNative()`, `isDesktop()`, `isWeb()`. |
| Device | `device.info()` (platform, OS, model, screen), `device.id()`, `device.battery()`, `device.language()`. |
| Haptics | `haptics.impact('light' \| 'medium' \| 'heavy')`, `haptics.notification('success' \| 'warning' \| 'error')`, `haptics.selection()`, `haptics.vibrate(ms)`. |
| File | `file.pick({ accept, multiple })`, `file.readText(f)`, `file.readDataUrl(f)`, `file.write(path, data)`, `file.read(path)`, `file.list(dir)`, `file.remove(path)`, `file.save(name, data, mime)`. |
| System | `system.openUrl(url)` (http, https, mailto, tel only), `system.share({ title, text, url })`, `system.copy(text)`, `system.paste()`, `system.network()`, `system.app()`, `system.statusBar({ color, style, overlay })`, `system.keyboard.show()` and `.hide()`, `system.hideSplash()`, `system.exit()`. |
| Dialogs | `dialog.alert(text, { title })`, `dialog.confirm(text, { ok, cancel, danger })` gives `true` or `false`, `dialog.prompt(text, { value })` gives the text or `null`, `dialog.actionSheet({ title, options })`, `dialog.toast(text, { tone, position, duration })`. |
| Safe area | `safeArea()` gives `{ top, right, bottom, left }` and sets the CSS variables `--edge-safe-top` … for you. |
| Positioning | `position.get()` (latitude, longitude), `position.watch(fn)` gives a stop function. |
| Events | `on('pause' \| 'resume' \| 'network' \| 'urlOpen' \| 'keyboardShow' \| 'keyboardHide', fn)` gives a stop function. |
| Back button | `pushBack(fn)`: the newest handler gets the Android back button first (return `false` to pass it on); then the page goes back, then the app closes. Modals, sheets and drawers do this by themselves. |
| Assets | `asset('img/logo.png')` gives the right address inside the app, whatever the base. |
| Splash screen | `splash.set({ minTime, anim })` and `splash.hide()` control the [animated splash screen](#the-animated-splash-screen); it hides itself once the app is ready. |

On iPhone, camera, location and photo access need a usage text in `ios/App/App/Info.plist` (Apple asks for it); on Android the plugins add their permissions.

#### App icon and splash screen

```bash
kreft mobile:icons logo.png --bg "#ffffff"                         # a 1024x1024 PNG: every icon size for android/ and ios/
kreft mobile:splash splash.png --bg "#ffffff" --dark-bg "#000000"   # a 2732x2732 PNG, with a dark version
```

They copy the picture to `assets/` and use Capacitor's asset tool (the first run needs the internet). Then build again with `kreft mobile:build --android`.

#### Coming from NativePHP Mobile

| NativePHP Mobile | Kreft |
|---|---|
| Device, File, System | `Kreftjs.native.device`, `.file` (including `.browse()`), `.system` |
| Camera, Scanner, Biometrics | `Kreftjs.native.camera`, `.scanner`, `.biometrics` (`kreft mobile:plugin`) |
| Notifications, Secure Storage | `Kreftjs.native.notifications`, `.secure` (`kreft mobile:plugin`) |
| In-App Browser, API & Local SQLite | `Kreftjs.native.browser`, `.api`, `.db` (auto first-time migrations, `kreft mobile:plugin sqlite`) |
| Maps & Directions | `<edge-map>`, `Kreftjs.native.map` (`.embedUrl`, `.open`, `.directions`, `.distance`, `kreft mobile:plugin maps`) |
| Native Permissions | `Kreftjs.native.permissions` (`.check`, `.request`, `.ensure`) + auto Android/iOS manifest syncing via `kreft mobile:plugin` |
| Native UI, Edge components | the `edge-` components above |
| Routing, Middleware | [the router](#router-and-layouts) and its guards, as in a web app |
| Layouts, Nested components | `layouts/mobile.kreft`, and components with slots |
| Dialogs | `Kreftjs.native.dialog` and `edge-modal`, `edge-bottom-sheet` |
| Safe area, Positioning | `Kreftjs.native.safeArea()`, the `edge-safe-*` and `edge-abs` classes, `Kreftjs.native.position` |
| Events | `Kreftjs.native.on(…)`, and component `event` / `send()` |
| App icons, Splash screens | `kreft mobile:icons`, `kreft mobile:splash` |
| Assets | `Kreftjs.native.asset(…)` |

### Publishing your app to Google Play and the App Store

A *release build* is the signed file you upload to a store. It is different from the debug app that `kreft mobile:run` and `mobile:dev` install. Follow this list from top to bottom for every new version.

> [!NOTE]
> **What has been tested.** The Android steps below (setting the id and version, making a keystore, signing, `./gradlew bundleRelease assembleRelease`, and checking the signature) were run on macOS: they produced a signed `.aab` (3.6 MB) and `.apk` (3.9 MB) with the right id and version. The iPhone steps are Apple's usual Xcode steps. They need a Mac with Xcode and a paid Apple account, and Kreft's own tests do not run them, so check each one on your own computer.

#### The short way: `kreft mobile:release`

One command makes the signed files for a store, for each platform:

```bash
kreft mobile:release --android --api-url https://api.your-site.com --create-keystore   # first time: also makes the signing key
kreft mobile:release --android --api-url https://api.your-site.com --bump              # every later release
kreft mobile:release --ios --team ABCDE12345 --api-url https://api.your-site.com       # a Mac with Xcode
kreft mobile:release --harmony --api-url https://api.your-site.com                     # DevEco Studio
kreft mobile:release --api-url https://api.your-site.com                               # every platform that has a folder
kreft mobile:release --android --api-url https://api.your-site.com --dry-run           # show every step, change nothing
```

| Platform | It makes | Needs |
|---|---|---|
| Android | `release/android/<name>-<version>-<code>.apk` (to install or send to testers) and `.aab` (for Google Play) | Android Studio, Java 21 to 23 |
| iOS | `release/ios/<name>.ipa`, from an Xcode archive | A Mac with Xcode, and your Apple **Team ID** (`--team`, or `APPLE_TEAM_ID`) |
| HarmonyOS | `release/harmony/…hap` (an app package) and `…app` (for AppGallery), from hvigor | DevEco Studio's command line tools (`hvigorw`) and a signing configuration |

What every release does, in order: it checks your options **before** it changes anything, sets the version numbers, builds the site with `--api-url` and copies it into the app, signs the build, then writes the files to `release/<platform>/` and prints each file's size and SHA-256. On Android it also checks the signature of the `.apk` with `apksigner`. The `release/` folder is added to `.gitignore`.

| Option | What it does |
|---|---|
| `--api-url <https://…>` | The server the app talks to (or `PUBLIC_API_URL` in `.env`). **A store build must use `https` and a real address**: `http://…`, `localhost`, `10.0.2.2` and addresses inside your network are refused (`--allow-insecure-api` skips this, for a test build). |
| `--no-api-url` | **The app needs no server** (pages only, no login or database). `PUBLIC_API_URL` in `.env` is ignored and no address is built into the app. Use this when `.env` still holds a test address like `http://10.0.2.2:8000` from an emulator build: the release stops on it, and the message says it comes from `.env`. |
| `--version <1.2.0>` | The version people see. Default: `version` in `package.json`. |
| `--build <number>` | The build number the stores compare: Android `versionCode`, the iOS build, the HarmonyOS `versionCode`. |
| `--bump` | Add 1 to the current build number instead. Every store upload needs a higher number than the last. |
| `--out <folder>` | Where the files go. Default: `release/`. |
| `--dry-run` | Show every step and the exact commands. Writes nothing. |
| `--apk`, `--aab` | Android: only that format. Default: both. |
| `--create-keystore` | Android: make the signing key (see below). |
| `--team <ID>`, `--method <m>` | iOS: your Apple Team ID, and how to export: `app-store` (default), `ad-hoc`, `development` or `enterprise`. |
| `--hap`, `--app` | HarmonyOS: only that file. Default: both. |

#### Why `--api-url`, and do I always need it?

**`--dry-run` isn't required.** It's an optional preview that shows the steps and changes nothing. You only add it when you want to look first. A normal release is just:

```bash
kreft mobile:release --android --api-url https://api.your-site.com
```

**`--api-url` is needed for a release because the backend doesn't run inside the phone.** The app holds only your built pages, and those pages have to call a server somewhere. For a store build, Kreft must know the address of that server and bake it into the app. The release command also refuses addresses a phone can't reach, like `http://…`, `localhost` or `10.0.2.2`, so a test address doesn't get shipped by mistake.

**You can avoid typing it:**

- Put it in `.env` once: `PUBLIC_API_URL=https://api.your-site.com`. The release command reads it, so you can drop the flag.
- If your app needs no server (pages only, no login or database), use `--no-api-url` instead.

**For `kreft mobile:run` and `mobile:dev` you don't need it.** They are for development, and they pick the address for you (the emulator reaches your computer through `10.0.2.2`). Only a release needs the real server address.

**Android signing.** A release build must be signed. `--create-keystore` makes `android/upload-keystore.jks` and `android/keystore.properties` (a random password, readable only by you) **once**, adds the signing to `android/app/build.gradle` and puts the key files in `android/.gitignore`. It never replaces a key that exists. Copy both files somewhere safe **outside the project** (a password manager or an encrypted drive): without them you can never update the app. If you set the signing up by hand as described below, the command recognises it and leaves your `build.gradle` as it is.

**iOS.** The command runs `xcodebuild archive` for the *App* scheme in the *Release* configuration with automatic signing for your team, writes `ExportOptions.plist` and runs `xcodebuild -exportArchive` to make the `.ipa`. Upload an `app-store` build with Transporter or Xcode's Organizer. You must be signed in to your Apple ID in Xcode (*Settings → Accounts*) and have the Apple Developer membership.

**HarmonyOS.** The command runs `kreft harmony:build`, sets the version in `harmony/AppScope/app.json5` and runs hvigor (`assembleHap`, `assembleApp`). Signing is set in DevEco Studio (*File → Project Structure → Signing Configs*, "Automatically generate signature" for a test device, or your AppGallery certificates). Without it the files are made **unsigned**, and the command says so.

> [!NOTE]
> **What has been tested.** `kreft mobile:release --android` was run for real on macOS, in a new project with no manual setup: the key was made, the signing added, `versionCode` raised with `--bump`, and a signed `.apk` and `.aab` came out (the signature checked with `apksigner`); a second run reused the key. The guards (https, folders, key, Team ID) and the exact Xcode and hvigor command lines are covered by automated tests and shown by `--dry-run`; the tests do not make the iOS and HarmonyOS builds themselves. For those, run `--dry-run` first, then build, and send what you see if a step fails.

The rest of this guide explains each step by hand, for when you want to do one yourself or the command stops and you need to know why.

#### Before the first release

1. **Give the app its real id and name.** `kreft new` gives it the id `com.example.<name>`, and stores refuse that. In `capacitor.config.json` set `"appId": "com.yourcompany.myapp"` (reverse domain, lowercase letters and digits) and `"appName"` **before** you run `kreft mobile:build` for the first time: the id is written into `android/` and `ios/` when they are created, and it can never change after the app is published. If you must change it later, delete `android/` and `ios/` (nothing in them is yours unless you edited them) and run `kreft mobile:build` again.
2. **Icon and splash screen.** `kreft mobile:icons logo.png` and `kreft mobile:splash splash.png` (see [App icon and splash screen](#app-icon-and-splash-screen)).
3. **Point the app at your real server.** The backend does not run inside the phone. Build with the address of your server:

   ```bash
   kreft mobile:build --android --api-url https://api.your-site.com
   ```

   A store app must use `https://`, and your server must allow the app in CORS. The address is written to `PUBLIC_API_URL` in `.env`. Never ship an address like `http://10.0.2.2:8000` (that is the emulator's way to reach your computer).
4. **Developer accounts.** Google Play: a one-time fee and identity checks. App Store: the paid Apple Developer Program. Both can take days to approve, so start early.

#### Every release: the version number

A store accepts an upload only if its version number is higher than the one before. Android has two numbers, iOS has two as well:

| | Number the store compares | Number people see |
|---|---|---|
| Android (`android/app/build.gradle`, `defaultConfig`) | `versionCode`: a whole number, +1 for **every** upload, even a rejected one | `versionName`: for example `"1.0.1"` |
| iOS (Xcode, target *App*, *General*) | *Build*: a number that grows for each upload of the same version | *Version*: for example `1.0.1` |

Keep `package.json`'s `version` in step with the number people see.

#### Android: a signed bundle

**1. Make a keystore, once.** The keystore is the key that proves an update comes from you. Run this in `android/` and answer the questions:

```bash
cd android
keytool -genkeypair -v -keystore upload-keystore.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000
```

`keytool` comes with Java (it is in the Java that Android Studio uses). Choose a strong password and write it down.

> [!WARNING]
> Keep a copy of `upload-keystore.jks` and its passwords somewhere safe and **outside the project** (a password manager, an encrypted drive). Do not put them in git. When you use *Play App Signing* (the default for new apps), Google holds the real app key and a lost upload key can be reset by Google support; without it, a lost keystore means you can never update the app again.

**2. Keep the secrets out of git.** Add these lines to `android/.gitignore` (the generated file does not ignore keystores):

```
*.jks
*.keystore
keystore.properties
```

**3. Tell Gradle about the keystore.** Make `android/keystore.properties` (a file only you have):

```
storeFile=../upload-keystore.jks
storePassword=YOUR_PASSWORD
keyAlias=upload
keyPassword=YOUR_PASSWORD
```

Then edit `android/app/build.gradle`. At the top, under `apply plugin`:

```groovy
def keystoreProperties = new Properties()
def keystoreFile = rootProject.file('keystore.properties')
if (keystoreFile.exists()) {
    keystoreFile.withInputStream { keystoreProperties.load(it) }
}
```

and inside `android { … }`, before `buildTypes`, add `signingConfigs`, and use it in the `release` build type:

```groovy
    signingConfigs {
        release {
            if (keystoreFile.exists()) {
                storeFile file(keystoreProperties['storeFile'])
                storePassword keystoreProperties['storePassword']
                keyAlias keystoreProperties['keyAlias']
                keyPassword keystoreProperties['keyPassword']
            }
        }
    }
    buildTypes {
        release {
            signingConfig signingConfigs.release
            minifyEnabled false
            // …the lines that were already there
        }
    }
```

`storeFile` is read from the `android/app` folder, which is why the path starts with `../`.

**4. Build.** First build the site and copy it into the app (this also puts the Java that Gradle needs in `android/gradle.properties`), then ask Gradle for the release files:

```bash
kreft mobile:build --android --api-url https://api.your-site.com
cd android
./gradlew bundleRelease assembleRelease      # on Windows: gradlew.bat
```

You get two files:

| File | For |
|---|---|
| `android/app/build/outputs/bundle/release/app-release.aab` | **Google Play.** Upload this one. |
| `android/app/build/outputs/apk/release/app-release.apk` | Installing on a phone yourself, or sending it to a tester. |

Android Studio can make the same files: `kreft mobile:open --android`, then *Build → Generate Signed App Bundle / APK*. Check that the file is signed and has the right id and version:

```bash
$ANDROID_HOME/build-tools/<version>/apksigner verify --print-certs android/app/build/outputs/apk/release/app-release.apk
$ANDROID_HOME/build-tools/<version>/aapt2 dump badging android/app/build/outputs/apk/release/app-release.apk | head -1
```

**5. Try the release build on a real phone before you upload.** A release app behaves differently from the debug one (it talks to your real server, and it is signed). With the phone plugged in and USB debugging on:

```bash
adb install -r android/app/build/outputs/apk/release/app-release.apk
```

`-r` replaces an installed copy with the same signature. If a debug copy from `kreft mobile:run` is there, uninstall it first: the signatures differ.

**6. Upload to Google Play.** In the [Play Console](https://play.google.com/console) create the app, then *Testing → Internal testing → Create new release*, accept *Play App Signing* and upload the `.aab`. Fill in the store page, the *Content rating*, the *Data safety* form and the privacy policy link. Test with the internal track first; promote the same release to *Production* when it is good. New personal developer accounts may have to run a closed test with a minimum number of testers for some days before production is allowed; check Google's current rule in the Console.

#### iPhone: archive and upload (a Mac with Xcode)

1. `kreft mobile:build --ios --api-url https://api.your-site.com`, then `kreft mobile:open --ios`.
2. In Xcode, select the *App* target, *Signing & Capabilities*: tick *Automatically manage signing* and choose your **Team**. The *Bundle Identifier* must be your `appId`.
3. Set *Version* and *Build* (see above). Add a text for every permission the app asks for (camera, location, photos…) to `ios/App/App/Info.plist`, for example `NSCameraUsageDescription`; Apple rejects an app that asks without explaining.
4. Choose the device **Any iOS Device (arm64)**, then *Product → Archive*.
5. In the Organizer window, *Distribute App → App Store Connect → Upload*.
6. In [App Store Connect](https://appstoreconnect.apple.com) create the app with the same bundle id, wait for the build to finish processing, and test it with *TestFlight* (yourself first, then testers). Then fill in the store page (screenshots for the required device sizes, description, privacy answers), pick the build, and *Submit for Review*.

#### Checklist before every upload

- [ ] The app opens and works on a **real phone**, using the release file, against your real `https://` server.
- [ ] The id is not `com.example…`, and the version number is higher than the last upload.
- [ ] `.env` has no test keys; `PUBLIC_API_URL` is your production address.
- [ ] Only the permissions you use are asked for (check `android/app/src/main/AndroidManifest.xml` and `Info.plist`).
- [ ] A privacy policy page exists at a public address, and the stores' privacy forms say what the app collects.
- [ ] The keystore and its passwords are backed up outside the project and are not in git.
- [ ] You have the store texts and screenshots ready (phone sizes at least; tablets if you support them).

#### Updating a published app

Change the pages, run `kreft mobile:build --android --api-url …` again, raise `versionCode` and `versionName` (Android) or *Build* and *Version* (iOS), build the release file as above, and upload it as a new release. Reviews usually take from some hours to a few days. Only the files inside the app change when you upload; users get them through the store's normal update.

#### Release problems

| Problem | Fix |
|---|---|
| `android/keystore.properties or android/upload-keystore.jks already exists` | You passed `--create-keystore` a second time. It never replaces your key (a lost key means you can never update the app). For later releases drop `--create-keystore` and add `--bump`: `kreft mobile:release --android --api-url https://… --bump`. Keep the key files you already have. |
| `Version code 2 has already been used` (Play) | Raise `versionCode` in `android/app/build.gradle` and build again. |
| `You uploaded an APK that is not signed` / signed with the wrong key | The `release` build type must have `signingConfig signingConfigs.release`, and `keystore.properties` must exist. After the first upload, always use the same keystore. |
| `Keystore was tampered with, or password was incorrect` | A wrong `storePassword` or `keyPassword` in `keystore.properties`. |
| `SDK location not found` | Install Android Studio and set `ANDROID_HOME` (macOS: `~/Library/Android/sdk`), or write `sdk.dir=…` in `android/local.properties`. |
| `Unsupported class file major version` / `invalid source release: 21` | Gradle runs on the wrong Java. Run `kreft mobile:build --android` first: it writes a fitting Java (21 to 23) to `android/gradle.properties`. |
| The app opens but shows no data | The build still points at a test server. Build again with `--api-url https://…` and check that your server allows the app in CORS. |
| `adb install` says `INSTALL_FAILED_UPDATE_INCOMPATIBLE` | A copy signed with another key is installed (for example the debug app). Uninstall it: `adb uninstall com.yourcompany.myapp`. |
| Play rejects the app for the target API level | Raise `targetSdkVersion` (in `android/variables.gradle`) to what the Console asks, update Capacitor's packages (`kreft update`), and build again. |
| Apple: `Missing Purpose String in Info.plist` | Add the `NS…UsageDescription` text for that permission and upload a new build. |
| Apple: `No account for team` / signing fails | Add your Apple ID in Xcode → Settings → Accounts, then choose the team again. |

### Writing your own edge components

The components in `components/edge/` are plain `.kreft` files, so copy one and change it. The ones that came with the kit follow a few rules, because each one was a real bug once. A test in the framework checks them for every kit component:

- **Props for what people customize, CSS variables for the look.** Colours come from the `--edge-*` variables in `edge.css`; a prop such as `bg` only sets a variable on the root.
- **Put `data-edge` on every `<button>`, `<input>`, `<select>` and `<textarea>`.** The starter `ui.css` styles all of them (height, border, hover colour); `data-edge` switches that off so your own CSS decides.
- **Do not name a class like one in `ui.css`** (`btn`, `field`, `label`, `card`, `muted`, `badge`, `danger`, `lead`): the global rule leaks into your component.
- **`k-ref` needs `state`**, not `let`: `state box = null`, then `k-ref="box"`.
- **Do not write `class="a {x}"` and `:class` on the same element**; the static part is lost. Build one text with `derive cls = 'a ' + x` and use `class={cls}`.
- **Scoped CSS cannot reach slotted children** (and `> :deep(*)` compiles to broken CSS). Set what you need on `box.children` from `on ready` and a `MutationObserver`, as `edge-stack` and `edge-pager` do.
- **No `style="…"` in the view** (a strict Content-Security-Policy blocks it): bind `:style="vars"`.
- Use `$router.go(path)` to navigate (there is no `push`), `k-elif` (not `k-else-if`), and give the component a comment at the top that lists its props.

### Mobile troubleshooting

| What you see | Why, and what to do |
|---|---|
| `invalid source release: 21` | Gradle runs on a Java older than 21. `kreft mobile:build`, `mobile:run` and `mobile:dev` fix this for good: they write `org.gradle.java.home=…` into `android/gradle.properties`, so Gradle uses a fitting Java from any terminal and from Android Studio (they never change a line you wrote there). In an app made before that, run `kreft mobile:build --android` once, or add the line yourself. |
| `Unsupported class file major version 69` (or 68, 70) | Gradle runs on a Java newer than 23. Use Java 21 (see above). |
| The phone shows "Webpage not available" (`net::ERR_CONNECTION_…`) | The phone cannot reach your computer: its Wi-Fi is off or it is on another network (mobile data cannot reach an address like `192.168.x.x`). Plug it in with the USB cable and turn on *USB debugging*: `kreft mobile:dev` then goes through the cable and needs no Wi-Fi. Otherwise put the phone on the same Wi-Fi as the computer. |
| A white screen and the error `ReferenceError: Kreftjs is not defined` | `kreftjs.js` did not start, almost always because the browser inside the phone is too old to read it. Update *Android System WebView* and *Chrome* in the Play Store (*Settings → Apps → Android System WebView* shows its version) and reload. The dev error box lists every error and the **first one is the cause** (a `SyntaxError` in `kreftjs.js` means an old browser). In an app made with an older kreft, refresh its runtime with `kreft update --core`. A built app shows "This app could not start…" on the screen instead of a blank page. |
| `This folder is not a Kreft app` | You ran a `mobile:` command outside an app, for example in the folder of the framework itself (a new terminal tab often starts there). Go into your app first, `cd my-app`, or add `--app /path/to/my-app` to the command. The command changes nothing when it refuses. |
| `Capacitor is not installed. Run: npm install` | Run `npm install` in the app. |
| The simulator needs a full Xcode install | Install Xcode, then `sudo xcode-select -s /Applications/Xcode.app/Contents/Developer`. |
| Nothing opens after `kreft mobile:build` | It only prepares the project. Run `kreft mobile:open --android` and press **Run**, or use `kreft mobile:dev`. |
| The page loads but data and sign-in fail | The app is calling an address the phone cannot reach. Build with `--api-url` and read the table in [Run it on an emulator, a simulator or a phone](#run-it-on-an-emulator-a-simulator-or-a-phone). |
| Content sits under the status bar | Android 15 and newer draw apps edge to edge. `capacitor.config.json` from `kreft mobile:init` has `android.adjustMarginsForEdgeToEdge: "force"`; add it to an older config. |
| `kreft mobile:dev` says a port is busy | It uses the next free one and tells the app (`Port 8000 is busy: using 8001`), so there is nothing to do. |
| `kreft mobile:icons` fails | The tool downloads itself the first time and needs the internet. The picture must be a PNG (1024x1024 for icons, 2732x2732 for the splash screen). |
| `kreft --version` shows an old number | The `kreft` command is the globally installed one. Update it: `npm install -g kreftjs@latest` (or the tag you published). |

### Mobile: what to know

- The app is your web app in the phone's WebView. It is not a second, native renderer, so very heavy animation or huge lists need care (use `edge-virtual-list` and `edge-lazy-grid`).
- A phone needs a reasonably current browser engine, and Android System WebView is updated through the Play Store. The framework's own files use no syntax newer than Chrome 64 (a test checks it; `?.` and `??` are avoided on purpose) and add small stand-ins for a few helpers old engines lack, but some features (such as the `ago` pipe) use newer browser features, so keep *Android System WebView* up to date.
- The backend never runs inside the phone. Use `--api-url`, API tokens for sign-in (not cookie sessions) and CORS on your server for the app.
- Android builds work on Mac, Windows and Linux. iOS builds need a Mac with Xcode.
- Camera, location and photo library on iPhone need a usage text in `ios/App/App/Info.plist`.
- The framework's own checks run in the Android emulator: debug builds, the native plugins, the animated splash screen, `kreft mobile:run`, and live reload with `kreft mobile:dev` (a saved edit shows in the running app within seconds). They do not cover the iOS simulator, so check your iPhone app in Xcode.

## How to Use Mobile UI, Elements and Edge

Every mobile app created with `kreft new my-app --mobile` (or upgraded with `kreft mobile:ui`) ships with:

- **44 ready-to-use `<edge-*>` components** in `frontend/components/edge/`
- **Three stylesheets linked in cascade order**: `ui.css` → `edge.css` → `theme.css`
- **A fixed-bars mobile shell layout** in `frontend/layouts/mobile.kreft`
- **The reactive `edge` store** (`use edge`) and native bridge (`Kreftjs.native.*`) in `frontend/kreftjs-native.js`

### 1. Setup & Auto-Registration (`frontend/index.html`)

One line in `frontend/index.html` registers every `<edge-*>` component on demand and lets `kreft build` automatically tree-shake unused components out of your APK/IPA:

```html
<head>
  <link rel="stylesheet" href="ui.css">
  <link rel="stylesheet" href="edge.css">
  <link rel="stylesheet" href="theme.css">
</head>
```

```js
Kreftjs.app('App.kreft')
  .components('edge-', 'components/edge/')
  .use(router)
  .mount('#app')
```

> **Note:** Always put your colour and spacing edits in `frontend/theme.css` (loaded last, so it wins over both `ui.css` and `edge.css`). If you are upgrading an older app without `theme.css`, run `npx kreft publish theme`.

### 2. Styling Page Background, Top Bar, Bottom Bar & Dark Mode

#### A. App-wide styling in `frontend/theme.css`

Edit the CSS variables in `frontend/theme.css` to theme your entire app (web + mobile, light + dark):

```css
:root, :root[data-theme="light"], [data-theme="light"], html.light {
  /* Page & body background + text */
  --background: #f4f6f8;
  --foreground: #0f172a;
  --edge-bg: var(--background);
  --edge-fg: var(--foreground);
  --edge-card: #ffffff;
  --edge-surface: #e2e8f0;
  --edge-border: rgba(15, 23, 42, 0.09);

  /* Brand & primary accents */
  --primary: #2563eb;
  --edge-accent: #2563eb;
  --edge-brand: #2563eb;
  --edge-accent-soft: rgba(37, 99, 235, 0.14);

  /* Top bar & bottom bar */
  --edge-top-bg: #0f172a;
  --edge-top-fg: #ffffff;
  --edge-top-border: rgba(255, 255, 255, 0.1);
  --edge-top-height: 56px;

  --edge-bottom-bg: #0f172a;
  --edge-bottom-fg: #94a3b8;
  --edge-bottom-active: #60a5fa;
  --edge-bottom-indicator: rgba(96, 165, 250, 0.18);
  --edge-bottom-border: rgba(255, 255, 255, 0.1);
  --edge-bottom-height: 64px;
}

:root[data-theme="dark"], [data-theme="dark"], html.dark, .dark {
  --background: #09090b;
  --foreground: #f8fafc;
  --edge-bg: var(--background);
  --edge-fg: var(--foreground);
  --edge-card: #121216;
  --edge-top-bg: #09090b;
  --edge-top-fg: #f8fafc;
  --edge-bottom-bg: #09090b;
  --edge-bottom-fg: #94a3b8;
  --edge-bottom-active: #60a5fa;
}
```

#### B. Complete Edge CSS Design Tokens

| Token | Default (Light) | Controls |
|---|---|---|
| `--edge-bg` | `var(--background, #f8fafc)` | Screen / shell / body background |
| `--edge-fg` | `var(--foreground, #09090b)` | Default text color |
| `--edge-muted` | `var(--muted, #64748b)` | Secondary / subtitle text |
| `--edge-card` | `var(--card, #ffffff)` | Cards, inputs, list panels |
| `--edge-raised` | `var(--card, #ffffff)` | Sheets, modals, menus, side drawer |
| `--edge-surface` | `var(--accent, #f1f5f9)` | Tonal buttons, chips, tracks |
| `--edge-border` | `rgba(15, 23, 42, .09)` | Hairline borders and dividers |
| `--edge-accent` / `--edge-brand` | `#2563eb` / `#fb5f02` | Primary buttons, active indicators |
| `--edge-accent-soft` | `rgba(37, 99, 235, .12)` | Soft tint behind active items |
| `--edge-danger` / `--edge-success` / `--edge-warning` | `#e11d48` / `#10b981` / `#f59e0b` | Semantic status colors |
| `--edge-top-bg` / `--edge-top-fg` / `--edge-top-border` | follows `--edge-bg/fg/border` | `<edge-top-bar>` background, text & border |
| `--edge-top-height` / `--edge-top-large` | `56px` / `52px` | Top bar height & collapsible large title |
| `--edge-bottom-bg` / `--edge-bottom-fg` | follows `--edge-bg` / `--edge-muted` | `<edge-bottom-nav>` background & inactive icons |
| `--edge-bottom-active` / `--edge-bottom-indicator` | `--edge-accent` / `--edge-accent-soft` | Active tab color & sliding pill/line |
| `--edge-bottom-border` / `--edge-bottom-height` | `--edge-border` / `64px` | Bottom bar border & height |
| `--edge-radius-sm` / `--edge-radius` / `--edge-radius-lg` / `--edge-radius-xl` | `10px` / `16px` / `22px` / `28px` | Corner radii across all Edge widgets |
| `--edge-safe-top` / `--edge-safe-bottom` / `--edge-safe-left` / `--edge-safe-right` | `env(safe-area-inset-*)` | Notch & home-indicator safe areas |

#### C. Controlling Bars, Background & Theme from Code (`use edge`)

Every page using `layout('mobile')` shares the reactive `edge` store. Configure bars, background, glass material, theme, or sidebar menu per page in one call with `edge.setup({ … })` — per-page changes reset automatically when navigating to another page:

```html
use edge

on ready {
  edge.setup({
    bg: '#f4f7f5',
    top: {
      title: 'Orders',
      subtitle: '12 pending',
      menu: true,             // adds the sidebar hamburger button
      logo: 'logo-mark.svg',  // optional app logo
      bg: '#131c16',
      color: '#fffaf0',
      elevated: true,
      right: [{ icon: 'search', id: 'search', onTap: () => openSearch() }],
    },
    bottom: {
      variant: 'floating',    // minimal | glass | floating | center-action | pill | dark | gradient | line
      bg: '#131c16',
      color: '#a3b1a8',
      activeColor: '#f5b935',
      indicatorColor: 'rgba(245, 185, 53, .18)',
      labels: 'always',       // 'always' | 'active' | 'never'
    },
  })
}
```

For quick one-line updates you can also use `edge.title('Orders', '12 pending')`, `edge.setGlass(true)`, `edge.setBg('#f4f7f5')`, or `edge.setTop(...)` / `edge.setBottom(...)` / `edge.setMenu(...)` individually.

Switch theme colors dynamically across the whole app at runtime with `edge.setTheme()` (or pass `theme: { … }` inside `edge.setup()`):

```js
// Set any Edge/theme tokens dynamically at runtime
edge.setTheme({
  bg: '#f4f1ea',
  fg: '#1c1f1d',
  accent: '#fb5f02',
  card: '#ffffff',
  topBg: '#131c16',
  topFg: '#fffaf0',
  bottomBg: '#131c16',
  bottomFg: '#a3b1a8',
  bottomActive: '#f5b935',
})

// Reset runtime overrides back to theme.css / edge.css
edge.clearTheme()
```

| `edge` store method | What it does |
|---|---|
| `edge.setup({ bg, glass, theme, top, bottom, menu })` | Recommended one-call configuration for a page's background, glass material, theme tokens, top bar, bottom bar, and sidebar menu |
| `edge.title(title, subtitle)` | Plain-English shortcut to set the top bar's title (and optional subtitle) |
| `edge.toast(msg, tone)` / `edge.say(msg, tone)` / `toast(msg, tone)` | Shows a toast safely on web and mobile (`'success'`, `'error'`, `'warning'`, or options object) |
| `edge.ask(question, opts)` | Shows a native confirmation dialog and returns a boolean promise |
| `edge.buzz(kind)` / `buzz(kind)` | Triggers haptic feedback safely (`'selection'`, `'light'`, `'medium'`, `'heavy'`, `'success'`, `'warning'`, `'error'`) |
| `edge.go(path)` / `edge.back()` | Navigates to a route or steps back safely across web and mobile |
| `edge.setGlass(mode)` | Enables Apple glass on the top bar, bottom bar, and sidebar drawer (`true` \| `'thin'` \| `'thick'` \| `false`) |
| `edge.setTop(opts)` | Updates top bar props (`title`, `subtitle`, `back`, `menu`, `logo`, `glass`, `bg`, `color`, `border`, `borderColor`, `height`, `center`, `elevated`, `blur`, `large`, `loading`, `left`, `right`, `show`) |
| `edge.setBottom(opts)` | Updates bottom bar props (`items`, `active`, `variant`, `labels`, `indicator`, `glass`, `bg`, `color`, `activeColor`, `indicatorColor`, `border`, `borderColor`, `height`, `floating`, `blur`, `haptics`, `show`) |
| `edge.setMenu(opts)` / `edge.openMenu()` / `edge.closeMenu()` / `edge.toggleMenu()` | Configures or toggles the `<edge-side-nav>` sidebar drawer |
| `edge.setBg(color)` | Sets the `<edge-shell>` background color for the current page |
| `edge.setTheme(vars)` | Applies theme tokens (`bg`, `fg`, `card`, `surface`, `border`, `accent`, `accentSoft`, `topBg`, `topFg`, `bottomBg`, `bottomFg`, `bottomActive`, `bottomIndicator`, or any raw `--css-var`) to `:root` |
| `edge.clearTheme()` | Removes runtime overrides set by `edge.setTheme()` |
| `edge.hideBars()` / `edge.showBars()` | Hides or shows both top and bottom bars (great for onboarding, login, or full-screen camera views) |
| `edge.reset()` | Resets `bg`, `top`, `bottom`, and `menu` back to layout defaults |

#### D. Publishing & Editing Components (`kreft publish`)

```bash
kreft publish theme                  # Create frontend/theme.css (inherits ui.css + edge.css)
kreft publish colors                 # Create frontend/colors.css
kreft publish edge EdgeTopBar        # Copy a single Edge component to customize its markup/CSS
kreft publish edge                   # Copy all 44 Edge components into frontend/components/edge/
kreft publish layout mobile          # Copy layouts/mobile.kreft
kreft publish extend frontend/ui.css frontend/brand.css  # Inherit any stylesheet via @import
```

#### E. Built-in Layout Helper Classes (`edge.css`)

- `.edge-page` — standard mobile page padding (`16px`), max-width container, vertical rhythm
- `.edge-card` — themed surface card with `--edge-card`, `--edge-border`, `--edge-radius`, and shadow
- `.edge-scroll` — smooth touch-scrolling container (`-webkit-overflow-scrolling: touch`)
- `data-edge` — add this attribute to custom `<button>`, `<input>`, `<select>`, or `<textarea>` inside your own Edge components so global `ui.css` form styles do not leak in

### 3. Complete Mobile Page Example

```html
<!-- frontend/pages/Notes.kreft -->
use edge

state tab = 'all'
state text = ''
state notes = []

action addNote() {
  if (!text.trim()) return
  notes = [{ id: Date.now(), title: text.trim(), subtitle: 'Just now', icon: 'check-circle' }, ...notes]
  text = ''
  buzz('success')
  toast('Note saved', 'success')
}

on ready {
  edge.title('My Notes', notes.length + ' items')
}

<view>
  <div class="edge-page">
    <edge-tab-row k-model="tab" variant="pills" tabs={['all', 'pinned']}></edge-tab-row>
    <div class="edge-card">
      <edge-column gap={10}>
        <edge-text-input k-model="text" placeholder="Write a note…" icon="edit" @enter="addNote()"></edge-text-input>
        <edge-button label="Add note" icon="plus" full @click="addNote()"></edge-button>
      </edge-column>
    </div>
    <edge-list k-if="notes.length" inset margin={0} items={notes}></edge-list>
    <edge-text k-else muted>No notes yet.</edge-text>
  </div>
</view>
```

### 4. Complete Reference — All 44 `<edge-*>` Components

#### Shell & Navigation (5)

| Component | Props | Events / Slots | Example |
|---|---|---|---|
| `<edge-shell>` | `scroll=true`, `bg=''` | Slots: `top`, default, `rail`, `bottom`, `overlay` | `<edge-shell bg="#f8fafc"><template k-slot:top><edge-top-bar title="Home"></edge-top-bar></template><div class="edge-page">...</div></edge-shell>` |
| `<edge-top-bar>` | `title=''`, `subtitle=''`, `back=false`, `autoBack=true`, `bg=''`, `color=''`, `border=true`, `borderColor=''`, `height=0`, `center=false`, `elevated=false`, `blur=false`, `large=false`, `collapse=true`, `loading=false`, `scrollTarget=''`, `left=[]`, `right=[]` | Events: `@back`, `@action` · Slots: `left`, `title`, `right`, `below` | `<edge-top-bar title="Profile" subtitle="Account" back blur right={[{ icon: 'search', id: 'search' }]} @action="onAct($event)"></edge-top-bar>` |
| `<edge-bottom-nav>` | `items=[]`, `active=''`, `variant=''` (`minimal\|glass\|floating\|center-action\|pill\|dark\|gradient\|line`), `labels='always'` (`always\|active\|never`), `indicator='pill'` (`pill\|line\|none`), `bg=''`, `color=''`, `activeColor=''`, `indicatorColor=''`, `borderColor=''`, `height=0`, `border=true`, `floating=false`, `blur=false`, `haptics=true` | Events: `@select` | `<edge-bottom-nav variant="glass" items={[{ label: 'Home', icon: 'home', to: '/' }, { label: 'Create', icon: 'plus', primary: true }, { label: 'Profile', icon: 'user', to: '/profile' }]} @select="onTab($event)"></edge-bottom-nav>` |
| `<edge-side-nav>` | `k-model`, `side='start'`, `width=308`, `title=''`, `subtitle=''`, `avatar=''`, `items=[]`, `active=''`, `bg=''`, `color=''`, `activeColor=''`, `indicatorColor=''`, `borderColor=''`, `swipe=true`, `dismissible=true` | Events: `@update:modelValue`, `@select`, `@close` · Slots: `header`, `footer` | `<edge-side-nav k-model="drawerOpen" title="My App" items={menuItems} @select="openItem($event)"></edge-side-nav>` |
| `<edge-tab-row>` | `k-model`, `tabs=[]`, `fill=false`, `variant='line'` (`line\|pills`), `color=''`, `border=true` | Events: `@update:modelValue` | `<edge-tab-row k-model="tab" tabs={[{ label: 'All', value: 'all' }, { label: 'Unread', value: 'unread', badge: 4 }]}></edge-tab-row>` |

#### Layout Primitives (7)

| Component | Props | Events | Example |
|---|---|---|---|
| `<edge-card>` | `title=''`, `subtitle=''`, `kicker=''`, `badge=''`, `badgeTone='success'`, `icon=''`, `logo=''`, `bg=''`, `color=''`, `hero=false`, `pad=16`, `radius=0`, `bordered=true`, `clickable=false` | `@click` · Slots: default, `trailing`, `footer` | `<edge-card title="Yaanyo" subtitle="1 kg · $1.50" badge="Fresh"><template k-slot:trailing><edge-button label="Add" size="sm"></edge-button></template></edge-card>` |
| `<edge-column>` | `gap=8`, `align='stretch'`, `justify='start'`, `pad=0`, `grow=false` | — | `<edge-column gap={12} pad={16}><edge-text weight={700}>Hello</edge-text><edge-button label="Go" full></edge-button></edge-column>` |
| `<edge-row>` | `gap=8`, `align='center'`, `justify='start'`, `wrap=false`, `pad=0`, `grow=false` | — | `<edge-row justify="between"><edge-text>Total</edge-text><edge-text weight={700}>\$24.00</edge-text></edge-row>` |
| `<edge-stack>` | `align='center'`, `height=0` | — | `<edge-stack height={180}><edge-image src="banner.jpg" radius={16}></edge-image><edge-text color="#fff" weight={700}>Featured</edge-text></edge-stack>` |
| `<edge-spacer>` | `size=0` (0 = flex expand, >0 = px gap) | — | `<edge-row><edge-text>Left</edge-text><edge-spacer></edge-spacer><edge-text>Right</edge-text></edge-row>` |
| `<edge-divider>` | `vertical=false`, `inset=0`, `color=''`, `label=''`, `space=0` | — | `<edge-divider label="or"></edge-divider>` |
| `<edge-scroll-view>` | `horizontal=false`, `snap=false`, `hideBar=false`, `height=0` | `@scroll` | `<edge-scroll-view horizontal snap hideBar><edge-chip label="All" selected></edge-chip><edge-chip label="New"></edge-chip></edge-scroll-view>` |

#### Buttons & Actions (5)

| Component | Props | Events | Example |
|---|---|---|---|
| `<edge-button>` | `label=''`, `icon=''`, `iconEnd=''`, `variant='filled'` (`filled\|tonal\|soft\|outline\|text\|danger\|success`), `size='md'` (`sm\|md\|lg`), `full=false`, `round=false`, `square=false`, `loading=false`, `disabled=false`, `badge=''`, `type='button'`, `bg=''`, `color=''`, `haptics=true` | `@click` | `<edge-button label="Save" icon="check" variant="filled" full @click="save()"></edge-button>` |
| `<edge-button-group>` | `k-model`, `options=[]`, `full=true`, `size='md'`, `disabled=false`, `bg=''`, `activeColor=''` | `@update:modelValue` | `<edge-button-group k-model="view" options={[{ label: 'Day', value: 'day' }, { label: 'Week', value: 'week' }]}></edge-button-group>` |
| `<edge-fab>` | `icon='plus'`, `label=''`, `extended=false`, `position='end'`, `bg=''`, `color=''`, `size='md'`, `variant='filled'`, `hidden=false`, `loading=false`, `disabled=false`, `actions=[]`, `bottom=''` | `@click`, `@action` | `<edge-fab icon="plus" @click="addItem()"></edge-fab>` |
| `<edge-chip>` | `label=''`, `icon=''`, `selected=false`, `check=false`, `closable=false`, `disabled=false`, `size='md'`, `tone='neutral'` | `@click`, `@close` | `<edge-chip label="Active" selected closable @click="toggle()" @close="remove()"></edge-chip>` |
| `<edge-pressable>` | `feedback='opacity'` (`opacity\|scale\|highlight\|none`), `radius=0`, `disabled=false`, `haptics=false` | `@press`, `@longpress`, `@pressin`, `@pressout` | `<edge-pressable feedback="scale" haptics @press="open()" @longpress="menu()"><div class="edge-card">Tap me</div></edge-pressable>` |

#### Forms & Inputs (6)

| Component | Props | Events | Example |
|---|---|---|---|
| `<edge-text-input>` | `k-model`, `label=''`, `placeholder=''`, `type='text'`, `icon=''`, `hint=''`, `error=''`, `clearable=false`, `multiline=false`, `rows=3`, `maxlength=0`, `disabled=false`, `readonly=false`, `required=false`, `loading=false`, `counter=false`, `prefix=''`, `suffix=''`, `variant='outline'`, `size='md'`, `border=true`, `shadow=true` | `@update:modelValue`, `@enter`, `@focus`, `@blur` | `<edge-text-input k-model="email" label="Email" type="email" clearable @enter="submit()"></edge-text-input>` |
| `<edge-select>` | `k-model`, `options=[]`, `label=''`, `placeholder=''`, `hint=''`, `error=''`, `icon=''`, `variant='outline'`, `disabled=false`, `required=false` | `@update:modelValue` | `<edge-select k-model="country" label="Country" options={['Somalia', 'Kenya', 'UAE']} placeholder="Choose…"></edge-select>` |
| `<edge-toggle>` | `k-model`, `label=''`, `subtitle=''`, `icon=''`, `color=''`, `disabled=false`, `loading=false` | `@update:modelValue` | `<edge-toggle k-model="notify" label="Push alerts" subtitle="Order updates"></edge-toggle>` |
| `<edge-checkbox>` | `k-model`, `label=''`, `subtitle=''`, `color=''`, `disabled=false`, `indeterminate=false` | `@update:modelValue` | `<edge-checkbox k-model="agree" label="I agree to the terms"></edge-checkbox>` |
| `<edge-radio-group>` | `k-model`, `options=[]`, `horizontal=false`, `cards=false`, `color=''` | `@update:modelValue` | `<edge-radio-group k-model="plan" cards options={[{ label: 'Free', value: 'free' }, { label: 'Pro', value: 'pro' }]}></edge-radio-group>` |
| `<edge-slider>` | `k-model`, `min=0`, `max=100`, `step=1`, `label=''`, `showValue=false`, `unit=''`, `iconStart=''`, `iconEnd=''`, `color=''`, `disabled=false` | `@update:modelValue`, `@change` | `<edge-slider k-model="volume" min={0} max={100} step={5} label="Volume" unit="%" showValue></edge-slider>` |

#### Lists, Grids & Paging (7)

| Component | Props | Events / Slots | Example |
|---|---|---|---|
| `<edge-list>` | `items=[]`, `inset=false`, `margin=12`, `divider=true`, `dense=false`, `header=''`, `footer=''` | Events: `@select` · Slot: `item` | `<edge-list inset header="Settings" items={[{ title: 'Notifications', icon: 'bell', chevron: true }]} @select="openRow($event)"></edge-list>` |
| `<edge-virtual-list>` | `items=[]`, `itemHeight=56`, `height=0`, `overscan=6` | Events: `@end` · Slot: `item` | `<edge-virtual-list items={rows} itemHeight={56} height={420} @end="loadMore()"><template k-slot:item="row"><div>{row.title}</div></template></edge-virtual-list>` |
| `<edge-lazy-grid>` | `items=[]`, `columns=2`, `min=0`, `gap=8`, `step=24` | Events: `@more` · Slot: `item` | `<edge-lazy-grid items={photos} columns={2} gap={10} @more="loadMore()"><template k-slot:item="p"><edge-image src={p.url} ratio="1/1" radius={12}></edge-image></template></edge-lazy-grid>` |
| `<edge-accordion>` | `title=''`, `icon=''`, `k-model`, `items=[]`, `single=false`, `inset=false` | Events: `@update:modelValue`, `@toggle` | `<edge-accordion title="Shipping Info" k-model="open">Delivered in 2–3 days.</edge-accordion>` |
| `<edge-carousel>` | `items=[]`, `peek=28`, `gap=12`, `dots=true`, `autoplay=0` | Events: `@change` · Slot: `item` | `<edge-carousel items={banners} dots @change="onSlide($event)"><template k-slot:item="{ item }"><edge-image src={item.img} ratio="16/9" radius={16}></edge-image></template></edge-carousel>` |
| `<edge-pager>` | `k-model`, `count=0`, `dots=true`, `height=0` | Events: `@update:modelValue` | `<edge-pager k-model="step" count={3} dots height={300}><div>1</div><div>2</div><div>3</div></edge-pager>` |
| `<edge-refreshable>` | `refreshing=false`, `threshold=70`, `height=0` | Events: `@refresh` | `<edge-refreshable refreshing={loading} @refresh="reload()"><edge-list items={orders}></edge-list></edge-refreshable>` |

#### Overlays & Menus (3)

| Component | Props | Events / Slots | Example |
|---|---|---|---|
| `<edge-bottom-sheet>` | `k-model`, `title=''`, `subtitle=''`, `size='auto'`, `handle=true`, `closeButton=false`, `dismissible=true` | Events: `@update:modelValue`, `@close` | `<edge-bottom-sheet k-model="sheetOpen" title="Filter"><div class="edge-page"><edge-button label="Apply" full @click="apply()"></edge-button></div></edge-bottom-sheet>` |
| `<edge-modal>` | `k-model`, `title=''`, `icon=''`, `tone='accent'`, `position='center'`, `fullscreen=false`, `dismissible=true`, `closeButton=true` | Events: `@update:modelValue`, `@close` · Slot: `footer` | `<edge-modal k-model="confirmOpen" title="Delete?">Cannot be undone.<template k-slot:footer><edge-button label="Delete" variant="danger" @click="remove()"></edge-button></template></edge-modal>` |
| `<edge-menu>` | `items=[]`, `align='end'`, `sheet=false` | Events: `@select`, `@open`, `@close` | `<edge-menu sheet items={[{ label: 'Edit', id: 'edit' }, { label: 'Delete', id: 'del' }]} @select="onPick($event)"><edge-button icon="more" square variant="text"></edge-button></edge-menu>` |

#### Text, Media & Feedback (7)

| Component | Props | Events | Example |
|---|---|---|---|
| `<edge-text>` | `value=''`, `size='md'` (`xs\|sm\|md\|lg\|xl\|2xl`), `weight=400`, `color=''`, `muted=false`, `tone=''`, `align=''`, `lines=0`, `mono=false`, `upper=false` | — | `<edge-text size="lg" weight={700} lines={2}>Recent Activity</edge-text>` |
| `<edge-icon>` | `name=''`, `size=24`, `color=''`, `src=''`, `text=''`, `stroke=2`, `filled=false`, `mirror='auto'` | — | `<edge-icon name="heart" size={24} color="#e11d48"></edge-icon>` |
| `<edge-image>` | `src=''`, `alt=''`, `ratio=''`, `radius=0`, `round=false`, `fit='cover'`, `placeholder=''`, `width=0`, `height=0` | `@load`, `@error` | `<edge-image src="photo.jpg" ratio="16/9" radius={14}></edge-image>` |
| `<edge-badge>` | `value=''`, `dot=false`, `max=99`, `tone='danger'`, `soft=false`, `ring=false`, `pulse=false` | — | `<edge-badge value={5} tone="danger"></edge-badge>` |
| `<edge-progress-bar>` | `value=0`, `max=100`, `height=6`, `color=''`, `tone='accent'`, `label=''`, `showValue=false`, `indeterminate=false`, `circle=false`, `size=64` | — | `<edge-progress-bar value={65} showValue></edge-progress-bar>` |
| `<edge-activity-indicator>` | `size=28`, `color=''`, `label='Loading'`, `thickness=3` | — | `<edge-activity-indicator size={32}></edge-activity-indicator>` |
| `<edge-shape>` | `shape='circle'`, `size=40`, `width=0`, `height=0`, `color=''`, `border=''`, `radius=12` | — | `<edge-shape shape="circle" size={44} color="#fb5f02">K</edge-shape>` |

#### Gestures, Map, Canvas & WebView (4)

| Component | Props | Events | Example |
|---|---|---|---|
| `<edge-gesture-area>` | — | `@tap`, `@doubletap`, `@longpress`, `@swipe`, `@swipeleft`, `@swiperight`, `@swipeup`, `@swipedown` | `<edge-gesture-area @swipeleft="next()" @swiperight="prev()"><edge-image src={photo} ratio="4/3"></edge-image></edge-gesture-area>` |
| `<edge-map>` | `lat=2.0469`, `lng=45.3182`, `zoom=14`, `height=260`, `label=''`, `provider='osm'`, `showControls=true` | `@locate`, `@directions` | `<edge-map lat={2.0469} lng={45.3182} zoom={14} label="Mogadishu" @locate="onLocate($event)"></edge-map>` |
| `<edge-canvas>` | `width=0`, `height=200`, `redraw=0` | `@draw`, `@pointer` | `<edge-canvas height={220} redraw={tick} @draw="renderCanvas($event)"></edge-canvas>` |
| `<edge-web-view>` | `src=''`, `height=0`, `sandbox='allow-scripts allow-forms allow-popups'`, `title='Web page'`, `showBar=true` | `@load`, `@error` | `<edge-web-view src="web-demo.html" height={420} title="Help"></edge-web-view>` |

## Mobile Starters, Offline SQLite and Instant Preview

When you create a mobile app with `kreft new my-app --mobile`, you can choose both your **backend mode** and your **starter template** interactively — or pass flags directly:

```bash
# Ready template with Node/Bun backend (default)
kreft new my-app --mobile

# Clean blank starter (top & bottom bar, no demo gallery or tasks)
kreft new my-app --mobile --empty

# 100% Offline local SQLite app — no backend/ folder, no server.js
kreft new my-app --mobile --offline

# Blank offline SQLite starter
kreft new my-app --mobile --offline --empty
```

### Offline-first local SQLite (`--offline`)

Not every mobile app needs a cloud server. With `--offline` (or `--local` / `--no-server`), Kreft scaffolds a pure client-side mobile app with **no `backend/` folder and no `server.js`**, pre-wired with `Kreftjs.native.db`:

```js
const MIGRATIONS = [
  { id: '001_create_items', up: 'CREATE TABLE IF NOT EXISTS items (id INTEGER PRIMARY KEY, title TEXT, created_at TEXT)' },
]

on ready {
  Kreftjs.native.db.migrate(MIGRATIONS).then(() => refresh())
}
```

Migrations run once on first launch (`_kreft_migrations`) and all data stays on the device.

### Instant phone preview (`kreft mobile:preview`)

Preview your mobile app on a real iPhone or Android phone in seconds — **no Android Studio, no Xcode, no Gradle, and no USB cable required**:

```bash
kreft mobile:preview    # alias: kreft mobile:jump
```

Kreft starts the dev server on your local Wi-Fi with Hot Reload and prints a scannable **QR code** in the terminal. Point your phone's camera at the QR code to open the app immediately; tap **Add to Home Screen** for a full-screen native-like shell.

### Auth-gated mobile navigation & full-screen QR scanner

- **Auth-gated tabs**: In apps with authentication, `Dashboard`, `Users`, and `Profile` appear in the bottom bar and side drawer **only after login** (`auth.user`). Guests see `Home`, `Sign in`, and `Back`.
- **Auto-catch QR scanner**: `Kreftjs.native.scanner.scan()` opens a full-screen dark camera viewfinder with an animated laser line and zero bottom buttons — it automatically detects QR codes and barcodes, flashes green with haptic feedback, and returns `{ value, format }`.

## Mobile Performance, Tree-Shaking and Slim APKs

Kreft Mobile is engineered for fast cold starts and small release APKs out of the box:

### One-line Edge auto-registration

Instead of registering 44 components manually in `frontend/index.html`, Kreft resolves `<edge-*>` tags automatically with one line:

```js
Kreftjs.app('App.kreft')
  .components('edge-', 'components/edge/')
  .use(router)
  .mount('#app')
```

### Automatic tree-shaking, lazy chunks & minification

During `kreft build` / `kreft mobile:build`:

- **Tree-shaking**: Any `components/edge/Edge*.kreft` component never referenced by your app is omitted completely (0 bytes in `dist/app.js` and `dist/app.css`).
- **Lazy chunking**: Edge components used only on secondary pages are split into `dist/components/edge/*.js` and loaded on demand rather than bloating initial startup.
- **Minification**: Both `kreftjs.js` and `kreftjs-native.js` (`128 KB → 48 KB`) are minified automatically when `esbuild` is installed.

### Slim default Capacitor plugins & Android R8 shrinking

- New mobile apps install only **7 lightweight core Capacitor plugins** (`app`, `device`, `haptics`, `network`, `status-bar`, `splash-screen`, `keyboard`). Heavy/optional native plugins (`camera`, `location`, `filesystem`, `browser`, `share`, `clipboard`, `notifications`, `push`, `biometrics`, `scanner`, `secure`, `sqlite`, `maps`) install on demand via `kreft mobile:plugin <name>`.
- Android release builds automatically enable **R8 code & resource shrinking** (`minifyEnabled true`, `shrinkResources true`) with Capacitor-safe `proguard-rules.pro` keep rules — shrinking release APKs by **~70%** (e.g. `7.6 MB` debug → `2.3 MB` release, and under `2 MB` for `--empty` apps).

### Shared assets folder (Web, Desktop, Mobile & TV)

Keep all shared static assets inside `frontend/assets/` (for example `frontend/assets/css/`, `js/`, `fonts/`, `images/`, `icons/`). `kreft build` copies everything inside `frontend/` into `dist/`, so relative paths like `assets/images/logo.png` work identically across Web, Desktop (Tauri/Electron), Mobile (iOS/Android), and TV. Native OS launcher icons live in `assets/` (Mobile via `kreft mobile:icons`) and `build/icon.png` (Desktop).

## Kreft Mobile vs. NativePHP Mobile

| Criterion | NativePHP Mobile (v3/v4) | Kreft Mobile (`0.1.20`) |
|---|---|---|
| **Language** | PHP / Laravel + Blade (`<native:…>`) | JavaScript / TypeScript + `.kreft` |
| **UI Engine** | Native widgets (SwiftUI / Jetpack Compose) via EDGE & SuperNative | HTML/CSS inside Capacitor WebView with 44 tree-shaken `<edge-*>` components |
| **Backend** | Runs **on the device**: full Laravel + SQLite, serverless | Your choice: **Node/Bun API server** or **`--offline` on-device SQLite** (no server) |
| **Web / Desktop reuse** | Low: native UI written separately in Blade/EDGE | High: one `.kreft` codebase for Web, Desktop (Tauri/Electron), Mobile, and TV |
| **Instant preview** | Jump app (no Xcode/Gradle) | `kreft mobile:preview` / `kreft mobile:jump` (QR over Wi-Fi, no Xcode/Android Studio) |
| **Release APK size** | Larger (embeds PHP runtime) | ~2 MB release APK with 7 slim core plugins + automatic R8 shrinking |

- **Choose NativePHP Mobile** if your team lives in PHP/Laravel and wants platform-native SwiftUI/Compose widgets with full Laravel running inside the device.
- **Choose Kreft Mobile** if your team writes JavaScript/TypeScript and wants **one codebase for Web, Mobile, Desktop, and TV**, with a choice between a central Node/Bun backend or `--offline` local SQLite.

## TV apps

> [!IMPORTANT]
> TV apps are **not available yet**. Kreft has no TV packaging, no TV command and no remote-control navigation today. This chapter says what is planned, and what you can do on a TV now.

### What is planned

| TV system | Plan |
|---|---|
| Android TV | The Android app, with a remote-control (D-pad) focus ring and a TV layout kit |
| Apple tvOS | A tvOS shell around the same pages |
| LG webOS | A packaged web app for LG TVs |
| Samsung Tizen | A packaged web app for Samsung TVs |

The pages will be the same `.kreft` files as your website, desktop and phone apps, like every other target in [One codebase. Every screen.](#one-codebase-every-screen) There is no release date, and nothing here is promised until it ships and is tested.

### What works on a TV today

A TV that has a web browser can open your website. That is a website, not a packaged TV app: it is not in the TV's app store, and Kreft adds nothing for the remote. If you want your site to be usable from a TV browser now, plain web practice helps:

- Use real `<button>` and `<a>` elements for everything that can be pressed, so the TV browser can move between them.
- Give them a clear focus style (`:focus-visible`), large enough to see from a sofa.
- Use large text and wide spacing, and keep the important things away from the edges of the screen.
- Don't hide actions behind hover: a remote has no mouse.

### Follow the progress

New platforms are announced in the [changelog](https://github.com/gadhyare/kreftjs/blob/main/CHANGELOG.md) and on [kreftjs.com](https://kreftjs.com). Until a TV target is listed as available there, build for the web, desktop and phones.

## Packages

`kreft install`, `kreft i` and `kreft add` use the same npm security pipeline.

```sh
kreft install luxon
# CI: explicitly allow installation after policy checks
kreft install luxon --yes
kreft i @scope/package@1.2.3 --dev
kreft install luxon --check --json
```

### The order of things

1. **Check.** Kreft resolves the exact versions in a temporary folder and reviews every package: registry identity, integrity, advisories, license and tier. Your project is not touched.
2. **Ask.** If the review passed, you see the summary and the question. A package that failed the review is blocked and no question is asked.
3. **Install, only on Allow.** Kreft installs the reviewed packages with their integrity verified and scripts disabled, then updates `package.json`, the lockfile and `node_modules` together.
4. **Disallow cancels.** Option 2, Enter, an unknown answer, Ctrl+C, EOF or a closed terminal cancel; option 4 also saves a deny rule.

**What a No changes: nothing.** A cancelled install leaves `package.json`, the lockfile, `node_modules`, `kreftjs.config.json` and other project files exactly as they were. npm may still update its external cache or logs while reviewing metadata. The temporary folder is removed, and no report is written either (no `.kreft/` folder appears). The only answers that write anything are the ones that say so: **Always allow** and **Never allow** save a rule in `kreftjs.config.json`.

### What you see

Normal output shows a colored **Package Security Assessment Report** with only the requested package name, exact version and status, followed by the installation choices. Registry progress, dependency lists and advisory details are hidden. If project policy blocks installation, a short reason replaces the confirmation.

- **Every package, one by one,** is written to `.kreft/security/latest.txt` (and `latest.json`) when reporting is enabled, except on cancellation. Add `--verbose` to `kreft install` to see all of it, and every check message, in the terminal.

After security checks pass, interactive CLI installs display the findings and ask what to do with the requested packages:

Like the JavaScript / TypeScript question in `kreft new`, package installation uses a numbered menu after the security check completes. For example, run `kreft add dayjs`, `kreft i dayjs` or `kreft install dayjs`:

```text
Security checks passed for dayjs@1.11.23. Choose what to do:
  1) Allow installation once
  2) Disallow installation once (default)
  3) Always allow this package in this project
  4) Never allow this package in this project

Installation [1/2/3/4]:
```

The version shown is the exact version resolved for that operation.

| Choice | What happens |
|---|---|
| `1` — Allow once | Install now after checks pass. No rule is saved; ask again next time. Also accepts `a`, `allow`, `y`, `yes`. |
| `2` — Disallow once | Cancel without changing project files or writing a report. This is the default for Enter, an unknown answer, EOF or Ctrl+C. Also accepts `d`, `disallow`. |
| `3` — Always allow | Install now and save the exact reviewed version in `security.allowedPackages`, for example `dayjs@1.11.23`. Future installs of that version still run security checks, then skip the question. Also accepts `r`, `always`. |
| `4` — Never allow | Cancel and save the package name in `security.deniedPackages`, for example `dayjs`. All versions are blocked on later installs. Also accepts `n`, `never`. |

For several requested packages, the answer applies to the whole batch. Saved choices apply to the requested packages, not automatic approvals of their dependencies. An already allowed batch skips the question only after the full review passes. Use `--yes` / `-y` for unattended CI installs; it never bypasses security policy. IDE terminals and redirected streams can answer the numbered question too. If input is closed or no answer is available, installation visibly cancels. Blocked packages cannot be allowed through this menu; dry runs do not prompt.

The installer copies the manifest, npm lockfile and project `.npmrc` to a temporary sibling directory inside the project. npm resolves a lockfile with scripts disabled. Kreft inspects every resolved entry, including nested duplicates, peer and optional dependencies. npm handles version conflicts and cycles. Registry metadata is fetched once per exact package/version per operation, with bounded retries and timeouts. User npm configuration and scoped registry settings remain applicable. Reports can contain private package metadata; registry credentials are not copied into reports.

Before fetching package bodies, Kreft enforces exact registry identity, strong integrity metadata, license policy and npm advisory thresholds. Any policy failure leaves the project manifest, lockfile and node_modules untouched. A successful review installs in staging using `npm ci --ignore-scripts`, which verifies downloaded bytes against lockfile integrity. Kreft compares the resulting lockfile and installed package identities with the approved graph, then promotes the staged tree with recovery on promotion failure. Platform-specific optional omissions are recorded. Existing node_modules is replaced with the approved tree, so extraneous modules and manual edits are removed. An interrupted process or machine failure during promotion may require manual recovery from `.kreft-node-modules-*`; this is not a crash-atomic multi-file transaction.

Configuration follows the existing JSON configuration convention, in `kreftjs.config.json` (including the existing `config/`, `Config/` and legacy filename lookup conventions):

```json
{
  "security": {
    "enabled": true,
    "minimumTier": 2,
    "blockCriticalVulnerabilities": true,
    "blockHighVulnerabilities": true,
    "blockMaliciousPackages": true,
    "ignoreScripts": true,
    "verifyIntegrity": true,
    "auditOnInstall": true,
    "allowUnverified": false,
    "checkDependencies": true,
    "checkLicenses": true,
    "checkMaintenance": true,
    "failOnUnknownSecurityStatus": true,
    "deniedLicenses": ["AGPL-3.0-only"],
    "deniedPackages": ["example-denied", "another-package@1.0.0"],
    "allowedPackages": ["luxon@3.5.0", "@scope/internal-tool"],
    "reports": {
      "enabled": true,
      "format": ["json", "text"],
      "directory": ".kreft/security"
    }
  }
}
```

The deny and allow lists are empty by default; the entries above illustrate organization-specific restrictions. The other settings shown are defaults. Unknown settings and invalid types fail with an error. `enabled`, `ignoreScripts`, `verifyIntegrity` and `checkDependencies` must remain true in this implementation. `--force` and `--yes` never bypass package policy. `--allow-scripts`, `--trusted`, `--no-audit` and `--no-exact` are rejected; script-dependent native packages require a separately reviewed build step. Per-version script exceptions are not yet implemented. Desktop scaffolding (`kreft add electron tauri`) retains its existing separate setup workflow and is not covered by this gatekeeper. Run desktop scaffolding and package installation separately.

### Remembering your decision: allow and deny rules

The prompt's **Always allow** and **Never allow** answers write a rule into `kreftjs.config.json`. You can also edit the rules yourself, without installing anything:

```sh
kreft install --allow-package luxon@3.5.0        # allow this exact version for good
kreft install --allow-package @scope/tool        # allow every version of a package
kreft install --deny-package left-pad            # block a package for good
kreft install --forget-package left-pad          # remove the rule again (a name removes every version)
kreft install --packages                         # list the rules (add --json for a machine-readable list)
```

- **`security.allowedPackages`** lists packages that skip the question. An entry is a package name (any version) or an exact version (`name@1.2.3`). It never holds a range, a tag or a URL.
- **`security.deniedPackages`** lists packages that are blocked. The same two forms.
- **Allowing never bypasses the review.** The security check (registry identity, integrity, advisories, license, tier) runs first, exactly as for any package. An allowed package that fails it is still blocked, and nothing is installed. The allow list only saves you the question. In the same way, `--yes` and `--force` never bypass the policy.
- **Always allow records the exact version** you reviewed, so a new version of the package is reviewed and asked about again.
- **One package cannot be both.** A configuration that allows and denies the same package (with overlapping versions) is rejected with a message. `--allow-package` on a package you denied removes the deny, and `--deny-package` on an allowed package removes the allow: you changed your mind on purpose, and the command says it did so.
- **Your file is kept as written.** Kreft edits only the `security` lists. Every other setting, and every `${NAME}` placeholder, stays exactly as you wrote it, and the new file is written in one step so a crash cannot leave half a file. If the file cannot be written, the choice still counts for the current installation and Kreft says it was not saved.
- A skipped question is recorded in the report as `decisionSource: "allowedPackages"`; an answer at the prompt is `"prompt"`, and a saved choice also has a `remembered` entry.

Commit `kreftjs.config.json` to share the rules with your team, or keep them local: the file is the only place they live.

Classifications:

- **Trusted (Tier 1)** requires verified provenance evidence this implementation cannot supply, so it is never issued. Requiring Tier 1 blocks installation.
- **Established (Tier 2)** requires matching registry identity/integrity, available advisory results, license evidence and (by default) maintainer/repository evidence. These are registry claims, not proof that code is safe.
- **Unverified (Tier 3)** indicates missing evidence, deprecation or license expressions requiring manual review. Permit explicitly with `allowUnverified: true` or `minimumTier: 3`. Missing registry/advisory evidence still blocks unless `failOnUnknownSecurityStatus` is also false.
- **Blocked** means a mandatory configured policy rule failed. Reports give the package, version, graph location, rule and supporting advisory evidence.

Download counts and dependency counts never establish trust. Package age alone never blocks installation. Advertised provenance is reported as unverified. License denial checks SPDX identifier tokens conservatively, including OR expressions; there is no automatic legal interpretation. Maintenance evidence is limited to metadata, not a claim about maintainer trustworthiness.

Reports default to `.kreft/security/latest.json` and `latest.txt`; operations that write reports replace these files. Cancellation preserves any earlier reports. Interactive decisions are recorded in the report as `decision: "allow"`, and a cancellation as `status: "cancelled"` with `policyAllowed: true` (which tells the developer's choice apart from a security block). **A cancellation writes no report file**: see "What a No changes" above. With `--json` the report goes to stdout either way. Other statuses are `approved` (successful review without installation), `installed`, `blocked` and `failed`.

`--json` emits the report to stdout; failures also produce diagnostic stderr and nonzero exit status. `--check` resolves and evaluates without fetching/extracting package bodies, so its approval does not mean artifact bytes have been verified. CI can run `kreft install package --check --json` and inspect the exit status before an actual install.

This version supports standalone npm projects with lockfile versions 2 and 3. Aliases, git/file/URL sources, npm overrides, workspaces, npm shrinkwrap and other package managers fail explicitly. They require additional resolution and verification support; they are not silently converted to npm. npm registry advisory availability is required by default. No advisory database guarantees complete malware or vulnerability detection. Source review, cryptographic provenance verification, historical dependency-change analysis and a dedicated malicious-package feed remain future work.

Validation: `node --test test/package-rules.test.js` covers the allow and deny rules, the prompt answers, the command-line flags and the guarantee that an allowed package is still reviewed. `node --test test/package-gatekeeper.test.js` exercises policy decisions, malicious specifications, advisory and license blocking, missing evidence, graph mismatch, dry runs, exact pinning and project preservation on failure. Resolution uses npm's documented [lockfile behavior](https://docs.npmjs.com/cli/commands/npm-install/) and [npm ci semantics](https://docs.npmjs.com/cli/commands/npm-ci/).

## Built for AI agents

Kreft is made so an AI coding agent (Claude Code, Cursor, Copilot, Windsurf, Antigravity, Codex …) writes it right the first time, and finds its
own mistakes without opening a browser.

**`kreft ai` — AI-Native Toolkit.** One unified command built for every AI coding editor and agent:

```bash
kreft ai context --json          # single-call project snapshot (platforms, map, health, syntax cheatsheet)
kreft ai setup                   # writes AGENTS.md, CLAUDE.md, .cursor/rules/kreft.mdc, .github/copilot-instructions.md, .windsurfrules & .mcp.json
kreft ai doctor --fix --json     # auto-fixes React/Vue typos, verifies every route target, checks all .kreft & backend files
kreft ai mcp                     # local developer MCP server (JSON-RPC 2.0 over stdio: kreft_context, kreft_doctor, kreft_docs)
```

**`AGENTS.md` in every new app.** `kreft new` writes a one-page guide for agents at the top of the project: the commands,
where each kind of file lives, the whole `.kreft` language with an example, and the rules that keep the user's data safe.
It also says that `L12` is the line in a route file, how to ask for one part (`npx kreft map --json api`, or `pages`,
`components`, `models`, `tables`), and that `frontend/kreftjs.js` and the `.d.ts` files are Kreft itself: `.ignore` keeps
them out of searches, and they are opened only to learn how Kreft works. Agents that read `AGENTS.md` pick it up by
themselves; the `CLAUDE.md` next to it (`@AGENTS.md`) makes Claude Code load it. In a TypeScript app it says the backend is
TypeScript and to run `npm run typecheck`.

**`kreft check`** finds what a build or the browser would hit, without building, in well under a second:

```bash
kreft check           # every problem with file:line and a fix
kreft check --fix     # auto-fix common Vue/React typos (v-model, onClick, className, this.<state>)
kreft check --json    # the same for agents and editors; exit code 1 when there is a problem
```

It compiles every `.kreft` file the way `kreft build` does (script, `{for}` blocks), checks every expression in the
templates (`{ count + }` or `k-if="x >"`, which a build lets through and only the browser would report), the route files,
and the backend's JavaScript. It also cross-checks frontend calls to `Kreftjs.actions.*`, `Kreftjs.action(...)`, and static
`Kreftjs.api.<method>('/api/...')` against your backend actions, validation rules, and routes, and flags unvalidated raw
`req.all()` / `req.body` mass-assignment in controllers as a `security` problem. Content inside `k-skip` is left alone.

**`kreft types`** generates `frontend/kreft-api.d.ts` from your backend server actions (inferring required, optional, union,
and primitive types from `rules`), API routes, models, and migrations — giving editors and AI agents end-to-end full-stack
types (`--check` for CI, `--json` for agents, auto-synced on `kreft build`). In a Laravel project, `kreft init laravel` also
installs `public/kreft/AGENTS.md` and `kreft laravel:help`.

```json
{
  "ok": false,
  "checked": { "kreft": 27, "backend": 13 },
  "problems": [
    {
      "file": "frontend/pages/Cart.kreft",
      "line": 4,
      "kind": "template-expression",
      "code": "count +",
      "message": "`count +` is not a complete JavaScript expression",
      "fix": "Write a complete JavaScript expression inside { } or the attribute …"
    }
  ]
}
```

`kind` is `template-expression`, `kreft` (the language), `script`, `route-file` or `backend`. `fix` is `null` when the
message already shows the fix (`"state" needs a name, like: state count = 0`).

**`kreft map`** gives the whole project in one answer, so an agent does not open dozens of files to learn where things are
(reading costs an agent more than writing):

```bash
kreft map           # a short summary for a person
kreft map --json    # compact JSON, one line per entry, for agents
```

Since **0.0.82-beta**, `kreft map --json` is compact: every entry is a line of text, not an object.

| Part | Compact shape |
|---|---|
| pages | `"/login pages/auth/Login.kreft name=login layout=guest mw=guest"` |
| api | grouped by route file: `{"routes/api.js": ["GET /api/posts PostController@index mw=auth L12"]}` |
| components | `"components/Field.kreft props=label,error events=save"` |
| layouts / errors | `"layouts/app.kreft"` |
| models | `"Todo todos fill=title,done"`; `file=` only when the model is not in the usual `app/Models/<Name>.js` |
| tables | `{"todos": "id,title:string,done:boolean,created_at"}` |
| settings | `"APP_NAME,APP_KEY,DATABASE_URL"` |

- Paths start inside `frontend/` or `backend/`; the two folder names appear once at the top of the map.
- `L12` is the line in the route file, `mw=` the middleware, and `only=` the actions of an `apiResource` (such as `index` and `store`).
- The compact form leaves out page `title`s and API route `name`s. They remain in the files and in `--json=full`.
- In a measured 58-page app with 148 API routes the JSON went from about 14,500 tokens to 8,500, 41% less.

> [!WARNING]
> **Breaking change:** a script that read `kreft map --json` as an array of objects must switch to
> `kreft map --json=full`. The full form has one object per entry and full paths.

```bash
kreft map --json api            # only the API (about 2,800 tokens instead of 8,500)
kreft map --json api tables     # several parts together
kreft map --json=full pages     # the old object form, only pages
kreft map models                # works for the text map too
```

The parts are `pages`, `components`, `layouts`, `errors`, `api`, `actions`, `models`, `tables`, `settings` and `commands`.
`kreft`, `frontend` and `backend` are always shown. A folder whose name is also a part is written `./api`. When you ask for
parts, the text map also shows `Errors`, `Settings` and `Commands`.

`kreft help` describes it as:

```text
kreft map [folder]  … --json: compact, for AI agents
                    (--json=full: an object per entry). kreft map api tables: only those parts
```

Both `kreft check` and `kreft map` read the project as text and run none of its code. `kreft map` never reads `.env`.

**Fewer framework files in search: `.ignore`.** `kreft new` writes a `.ignore` file at the top of every project:

```text
# Kreft's own files: left out of searches (ripgrep and AI agents read this file). Never edit them.
/frontend/kreftjs.js
/frontend/kreftjs.d.ts
/backend/server.d.ts
```

ripgrep, and the agents that search with it (Claude Code, Cursor, Codex), skip those files: about 115,000 tokens of the
framework. In one real app a search for `route` returned 32,800 characters; afterwards it returned 9,000, 73% less. The
browser, the build and git still use the files, and they still open by name. `kreft update` adds missing lines to an older
project, keeps the lines you added, and never writes the same line twice. The helper is `bin/agent-ignore.js`.

**Less code to write.** The same five small apps (a counter, a todo list, a search with loading and retry, a dashboard that
refreshes itself, a theme shared with a button) take 562 code tokens in Kreft, against 848 in Vue, 851 in Svelte and 1,077 in
React, each written the way its own documentation writes it, with no extra library. The apps and the counting script are in
`bench/tokens/` of the repository: `node bench/tokens/count.js`.

## MCP for AI agents

Kreft includes a Model Context Protocol server, so an AI coding agent can see your project's routes and schema, and query the database read-only.

| Tool or resource | What it gives |
|---|---|
| `query_database` | Runs one read-only `SELECT`. |
| `list_routes` | Every route with methods, name and middleware. |
| `server_health` | Uptime and memory. |
| `kreft://routes`, `kreft://schema` | The route catalogue; the tables, columns and keys. |

### Local use (stdio)

```bash
kreft mcp
```

```json
{
  "mcpServers": {
    "kreft": { "command": "kreft", "args": ["mcp"], "cwd": "/path/to/your-project" }
  }
}
```

### Over HTTP

`kreft dev` and `kreft serve` also answer at `/mcp`. Set a token and send it:

```env
MCP_TOKEN=a-long-random-secret
```

```bash
curl -H "Authorization: Bearer a-long-random-secret" -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' http://localhost:8000/mcp
```

### What protects it

- **`MCP_TOKEN`** is required whenever it is set. The `APP_KEY` is never accepted in its place.
- **In production** (`NODE_ENV` or `APP_ENV` = `production`), the endpoint is off (`403`) until `MCP_TOKEN` is set.
- **In development without a token**, only a direct local client is accepted: a loopback address, a `localhost` Host header, and no proxy headers (`X-Forwarded-*`). A remote address, a proxy or a tunnel needs `MCP_TOKEN`.
- **Browsers** from foreign origins are refused. `MCP_ALLOWED_ORIGIN` adds one origin.
- **`query_database` is limited**: one `SELECT`, no comments or `;`, no mutations or file functions, no `SELECT … INTO`, and no sleeping or locking. It refuses columns and tables that hold credentials (anything named like a password, token, secret, hash or authentication, and the tokens, sessions and jobs tables), whole-row JSON building, and the database server's own accounts and sessions (`mysql.*`, `performance_schema`, `sys`, `pg_authid`…). Results are masked again by shape (password hashes). The query runs in a transaction that is always rolled back, with a time limit of 5 seconds (`MCP_QUERY_TIMEOUT_MS`).

> [!WARNING]
> The MCP database tool can still read every other table. Use a database account with read-only access and no access to credentials, and keep the token out of version control.

### Calling other MCP servers (client)

Your app can also call tools on a remote MCP server over Streamable HTTP:

```js
const { Mcp } = require('kreftjs/server')

const quran = await Mcp.connect('https://mcp.quran.ai')   // { headers: { Authorization: 'Bearer …' } } if needed
const tools = await quran.tools()
const verses = await quran.call('fetch_quran', { ayahs: '1:1-2' })
await quran.close()
```

`call` returns the structured result (or the text, parsed as JSON when possible) and throws if the tool reports an error. Only `http(s)` URLs are accepted, redirects are refused, and a response over `maxBytes` (10 MB) is cut off. Never pass a URL a visitor typed: your server would fetch addresses of their choosing, including your internal network (SSRF). Use a fixed or allow-listed URL.

## Running `kreft dev` outside a project

`kreft dev` and `kreft serve` start only in a Kreft project: a folder with `index.html`, a `frontend/` folder, `.kreft` pages, a backend or a `kreftjs.config.json`. In any other folder (an empty one, your home folder) they stop and say so, instead of serving whatever is there. `kreft dev --force` serves the folder anyway. `kreft run dev` is not a command: inside a project use `kreft dev`, or `npm run dev`.

## Kreft Shield

Floods and scanners from one address can slow a server to a crawl. Turn on the Shield with one line in `.env` (changes apply without a restart):

```
SHIELD=true
```

For every visitor address (the same `req.ip()` that `throttle` uses, so set `TRUSTED_PROXIES` behind a proxy):

| Protection | Default | Setting |
|---|---|---|
| Rate limit: over the limit answers `429` with `Retry-After` | 300 requests in 10 s | `SHIELD_MAX_REQUESTS`, `SHIELD_WINDOW_SEC` |
| Probing counts more: `401`, `403`, `404` and `405` answers weigh 5 requests | 5 | `SHIELD_ERROR_WEIGHT` |
| Concurrency: requests in flight at once from one address | 60 | `SHIELD_MAX_CONCURRENT` |
| Ban: this many rate-limit hits within the strike window | 3 hits in 10 min | `SHIELD_STRIKES`, `SHIELD_STRIKE_WINDOW_MIN` |
| Ban length, doubling at every repeat up to 24 h | 15 min | `SHIELD_BAN_MINUTES` |
| Connections: open sockets from one address; extra ones are closed (stops slowloris floods that never finish a request) | 100 | `SHIELD_MAX_CONNECTIONS` |
| Overload: when the event loop lags, limits shrink to a quarter | 300 ms lag | `SHIELD_MAX_LAG_MS` |

IPv6 visitors are counted by their `/64` prefix, because one customer owns billions of addresses in it and could otherwise rotate through them.

**Behind nginx, Caddy or a CDN, set `TRUSTED_PROXIES`.** Without it every visitor looks like the proxy: all users would share one limit and one ban, and a proxy on the same computer (`127.0.0.1`) is never limited at all. The Shield prints a warning when it sees `X-Forwarded-For` from an address that is not trusted.

Never limited: addresses in `SHIELD_ALLOW="1.2.3.4,5.6.7.8"` and this computer (`127.0.0.1`, `::1`), unless `SHIELD_LOCAL=true` (use it to try the Shield on your own machine). A banned address is answered with a bare `429` before any work is done.

```js
const { Shield } = require('kreftjs/server')
Shield.on('ban', (b) => Log.warning(`banned ${b.ip} for ${b.minutes} min: ${b.reason}`))
Shield.bans()            // who is banned now
Shield.unban('1.2.3.4')  // let an address back in
Shield.ban('1.2.3.4', 60)
Shield.status()          // counters, limits, event-loop lag
```

The MCP tool `shield_status` returns the same. Bans are kept in memory, so a restart clears them. The Shield protects the application; a flood that fills your network connection has to be stopped by a firewall or a CDN in front of the server.

## Memory watchdog

Long-running servers can slowly collect memory. Start with `--gc` (or `AUTO_GC=1`) and Kreft samples the heap every 30 seconds (`AUTO_GC_INTERVAL_MS`). When it passes `AUTO_GC_THRESHOLD_MB`, Kreft clears its own caches and runs garbage collection. This is a safety net; find the leak if you see it often.

The watchdog is a small memory manager:

- **Adaptive.** A cleanup also runs when the heap keeps growing (more than `AUTO_GC_GROWTH_MB_PER_MIN`, default 20) while already above 60% of the threshold, not only after it passes the limit.
- **Least-used first.** The in-memory cache (`CACHE_STORE=memory`) keeps at most `CACHE_MEMORY_MAX` entries (default 5000) and, under pressure, drops expired and least recently used entries instead of everything. Register your own cache with `onMemoryPressure('name', (fraction) => dropped)`.
- **Leak hint.** After each real GC (needs `--gc`) Kreft records the heap that remains. If it keeps rising by `AUTO_GC_LEAK_RISE_MB` (default 20) over several collections, it reports a suspected leak. `writeHeapSnapshot()` saves a `.heapsnapshot` for Chrome DevTools to show what holds the memory.
- **Alerts.** `onMemoryAlert((alert) => …)` is called when memory is still high after `AUTO_GC_ALERT_AFTER` cleanups in a row (default 3), or a leak is suspected, at most once per 10 minutes. Without a listener the alert is printed as a warning.
- **Report.** `getMemoryReport()` returns the samples, trend, GC and eviction counts, leak state and alerts as JSON; the MCP tool `memory_report` returns the same.

```js
const { getMemoryReport, onMemoryAlert } = require('kreftjs/server')
onMemoryAlert((a) => Log.warning(a.message))
Route.get('/admin/memory', () => getMemoryReport()).middleware('auth')
```

# Security

## Security overview

Kreft is built so the safe thing is the default. This chapter lists what is protected, where, and what stays your job.

### In the browser

- **Escaped views.** Everything in `{ }`, `k-text` and attributes is shown as text. `<script>` in a user's bio is only text.
- **`k-html` is cleaned**, not trusted. Kreft parses the HTML the way the browser does, in a document that runs nothing, then removes scripts, frames, forms, SVG and MathML, every `on…` attribute, `srcdoc`, and addresses that start with `javascript:` or an unsafe `data:`. Even so, bind only HTML you trust or that the server already cleaned.
- **A strict Content-Security-Policy works** with built apps. `kreft build` turns every expression into a function ahead of time, so there is no `eval` and no `new Function`. Without a build, views compile in the browser and a strict CSP blocks that.
- **Prototype pollution is blocked.** Paths and keys such as `__proto__`, `constructor` and `prototype` are ignored in views, translations and JSON bodies.
- **A login cookie is HttpOnly**, so a script on your page cannot read it.

### In the phone app

- **Anything inside the app can be read** by whoever installs it: the files, the code and every `PUBLIC_` value. Secrets (API keys, database passwords, `APP_KEY`) stay on the server; the app talks to your server, and your server talks to the other services.
- **Sign in with API tokens**, not cookie sessions, and keep the token in the phone's secure storage. Use `https://` for every address.
- **`Kreftjs.native.system.openUrl` opens only `http`, `https`, `mailto`, `tel` and `sms`** addresses, never `javascript:` or `file:`. `edge-web-view` shows only `http(s)` and relative addresses, in a sandbox that cannot reach your app's data.
- **Live reload (`kreft mobile:dev`) shares the dev server on your network.** Use a private network.

### On the server

#### CSRF

Kreft uses the double-submit cookie pattern. Any safe request gets an `XSRF-TOKEN` cookie; any request that changes data (POST, PUT, PATCH, DELETE) from a browser must send the same value back in `X-XSRF-TOKEN` (or `X-CSRF-TOKEN`, a `_token` field). The comparison is constant-time, and a wrong or missing token answers `419`.

- `Kreftjs.api` sends the header by itself. HTML forms add `<input type="hidden" name="_token" value="{csrfToken}">`.
- `Route.csrfCookie('/csrf-cookie')` gives a single-page app an endpoint to get the cookie first.
- Exempt only what must be (webhooks): `.withoutMiddleware('csrf')`.
- Requests that carry only an API bearer token and no cookie are not browser sessions and do not need CSRF.

#### HTML on the server

Anything built into HTML on the server should go through the helpers in `kreftjs/server`:

```js
const { escapeHtml, cleanHtml, SafeHtml, html } = require('kreftjs/server')

escapeHtml(userText)                         // turn text into safe text
cleanHtml(userHtml)                          // keep a small set of tags and attributes, drop the rest
```

`cleanHtml` keeps an allow-list of tags and attributes, checks every address, and filters `style`. A tag it cannot read is turned into text (`&lt;`), never passed through.

#### Passwords, keys and tokens

| Tool | What it does |
|---|---|
| `Hash.make` / `Hash.check` | Passwords with scrypt, a new salt each time, constant-time compare. |
| `Crypt.encryptString` / `Crypt.decryptString` | AES-256-GCM with a fresh IV, keyed by `APP_KEY`. Tampering is detected. |
| `Url.signed` / `Url.check` | Links that work only unchanged (and until a time). |
| API tokens, reset tokens | Stored as a SHA-256 hash; the plain value is shown once. |

> [!WARNING]
> `APP_KEY` encrypts sessions and signs links. Changing it signs everyone out and breaks old signed links. Keep it out of version control and out of logs.

#### Limits and lockouts

- `throttle:60,1` limits requests per visitor and route. The sign-in routes allow 6 a minute.
- Accounts lock after repeated wrong passwords or two-factor codes, whatever the address. See [Authentication](#authentication).
- Request bodies are limited (`MAX_BODY_KB`), and JSON bodies cannot carry `__proto__` or `constructor` keys.
- Every API answer carries `X-Content-Type-Options`, `X-Frame-Options` and `Referrer-Policy`; in production also `Strict-Transport-Security`.
- In production every page carries `X-Frame-Options`, `Referrer-Policy`, `Strict-Transport-Security` and a `Content-Security-Policy`. The default policy is `frame-ancestors 'self'; base-uri 'self'; object-src 'none'`. It breaks no app: it stops other sites framing the page, a planted `<base>` tag, and plugins. For a stricter one (which scripts, styles and images may load), write the whole policy in `CONTENT_SECURITY_POLICY` in `.env`.
- The `url` validation rule accepts only `http://` and `https://` addresses, so `javascript:` and `data:` links are refused. Give every field that holds a link (a website, a map, social profiles) `nullable|url`, not just `string`.

#### Plain HTTP

In production a request with `X-Forwarded-Proto: http` is redirected to `https`, and one with `X-Forwarded-Proto: https` is served when it comes from this machine or from a proxy listed in `TRUSTED_PROXIES` (so a proxy that ends TLS works with `FORCE_HTTPS=true` or an `https://` `APP_URL`; anyone else could write that header, so from other addresses it is ignored, and the server says so once in its log). Without that header, `FORCE_HTTPS=true` or an `https://` `APP_URL` redirects every plain request. The address in the redirect comes from `APP_URL` when set, otherwise from the `Host` header only if it looks like a host name; it cannot be used to send visitors to another site.

#### API tokens

A token made in the profile page has a list of permissions (`read`, `create`, `update`, `delete`), and the middleware enforces them from the HTTP method on every route. A read-only token cannot delete anything, even if its owner is an admin.

#### Uploads

Files get random names. Unknown extensions are stored as `.bin`. Public files are served as plain data with a sandbox policy, so they cannot run scripts. Use `isImage()` to check the real file header.

#### The database

- Values travel as parameters. Table and column names are quoted.
- The automatic table API (`--db`) is a development tool with no login. `kreft serve` only serves the tables you list in `kreftjs.config.json`, with `write: false` and `hidden: [...]` where needed; hidden columns cannot be read or used to sort.
- Raw SQL helpers (`whereRaw`, `selectRaw`, `orderByRaw`, `DB.raw`) are for your own SQL; pass user values in their parameter array.

#### Packages

`kreft add` blocks install scripts, typosquats and look-alike names, flags very new packages, and pins exact versions. See [Packages](#packages).

### What stays your job

- **Check access on the server.** Client route guards decide what to show, not who may read data. Every route that returns private data needs `auth` and, where it matters, `admin` or a policy.
- **Never trust HTML you did not clean**, and never put secrets in `PUBLIC_` variables or localStorage.
- **Keep dependencies and Node.js up to date** (`kreft update`, `npm audit`).
- **Protect the machine.** Kreft cannot protect a database, a server or a `.env` file that others can read.

## Production checklist

Go through this before your first real user:

| Check | Why |
|---|---|
| `NODE_ENV=production` and `APP_ENV=production` | Turns off debug pages, enables HSTS and the https redirect, and makes security errors fatal. |
| `APP_DEBUG=false` | Never show stack traces or source code to visitors. |
| `APP_KEY` set to a 32-byte key (`kreft key:generate`) | In production the app refuses to start without a key of at least 16 bytes. A random per-process key would also break sessions on restart. |
| `APP_URL=https://your.site` | Used for links in emails, the https redirect and secure cookies. |
| `TRUSTED_PROXIES` set if you use a proxy | Otherwise every visitor shares the proxy's address and rate limits. |
| A real `DATABASE_URL` and a backup plan | SQLite is fine for small apps; use MySQL or PostgreSQL for several servers. |
| `CACHE_STORE=redis` or `database`, `QUEUE_CONNECTION=redis` or `database` | `memory` is per process. Account lockouts live in the cache, so they are shared between servers only with `database` or `redis`. `throttle` counts are shared only with `redis`. |
| `MAIL_URL` set | Otherwise emails are only printed in the terminal. |
| `MCP_TOKEN` set, or MCP left off | The MCP endpoint is disabled in production without it. |
| Tables listed in `kreftjs.config.json`, or no `--db` at all | `kreft serve` serves only the tables you list. |
| No test user | Do not run `--seed` against production; delete `test@example.com` if it exists. |
| HTTPS in front of the app, and `FORCE_HTTPS=true` | Cookies are `Secure` in production and on `https` URLs. Plain HTTP is only redirected to HTTPS with `FORCE_HTTPS=true` or an `https://` `APP_URL`. |
| No `SESSION_SECURE_COOKIE=false` in `.env` | It switches the `Secure` flag off, so the login cookie is also sent over plain `http://`. Older templates wrote it; the server warns about it at start-up in production. |
| `npm audit` and `kreft update` | Fix known vulnerabilities before release. |
| Phone app: `--api-url` is an `https://` address, and the app id is yours | A published app must not call `http://10.0.2.2` or keep the id `com.example.…`. See [Publishing your app](#publishing-your-app-to-google-play-and-the-app-store). |
| Phone app: no secrets inside it | Everything in an app (the code, `PUBLIC_` values) can be read by whoever installs it. Keep keys and passwords on the server. |

> [!NOTE]
> Kreft does not replace a security review. For regulated or high-risk systems, have the app, its infrastructure and its dependencies reviewed by someone who does that professionally.

## Known limits

- Without a build, views are compiled in the browser with `new Function`, which a strict Content-Security-Policy blocks. Use `kreft build` for production.
- Inside a view, `<` directly followed by a letter starts a tag, so write `{a < b}` with a space.
- The memory of which two-factor codes were already used, and login tickets, is kept per process. Behind several servers, a code can be replayed once on each. The per-account lockout (kept in the cache) still limits guessing.
- The sanitizer removes unsafe markup; it is not a substitute for choosing carefully what HTML you show.
- `--prerender` makes static HTML at build time; on a running server `KREFT_SSR=all` draws every page for every visitor (see [Pages drawn on the server](#pages-drawn-on-the-server)). The browser takes a drawn page over by drawing it again from the same data, not by attaching to the server's HTML (no hydration of the existing nodes yet). Pages are sent whole, not streamed: streaming would have to send the status before the page is drawn, so an address the app does not have could no longer answer 404. Without server rendering an address the app does not have answers 200 (the app shows its own 404 page) unless `seo.js` says otherwise.
- `.kreft` files must be served over `http://` or `https://`, not opened from `file://`.
- Phone apps run your web app in the phone's WebView and need a server for the backend; iOS builds need a Mac with Xcode. See [Mobile: what to know](#mobile-what-to-know).

# Reference

## Environment variables

Set these in `.env` (never commit it). Variables that start with `PUBLIC_` are copied into the browser as `Kreftjs.env`; never put a secret in one.

### App

| Variable | Meaning |
|---|---|
| `APP_NAME`, `APP_URL` | Name and public address (used in emails, https redirects, secure cookies). |
| `APP_ENV`, `NODE_ENV` | `production` turns on production behaviour (either one is enough). |
| `APP_DEBUG` | `true` shows the interactive error page outside production. |
| `APP_KEY` | Encrypts sessions and signs links. Make it with `kreft key:generate`; required in production. |
| `APP_LOCALE`, `APP_FALLBACK_LOCALE`, `APP_TIMEZONE` | Language and time zone defaults. |
| `HOST`, `PORT` | Where `kreft serve` listens. |
| `PUBLIC_APP_NAME` | The app's name in the browser, in the phone app's top bar and home page, and under the animated splash logo. |
| `PUBLIC_API_URL` | The server a phone app talks to. `kreft mobile:build --api-url https://api.example.com` writes it for you; read it with `Kreftjs.env.PUBLIC_API_URL`. It is visible inside the app, so never put a secret in it. |
| `FORCE_HTTPS` | `true` redirects plain HTTP in production. |
| `MAX_BODY_KB` | Largest request body accepted. |

### Database, cache and queues

| Variable | Meaning |
|---|---|
| `DATABASE_URL` | `sqlite:…`, `mysql://…` or `postgres://…`. |
| `DB_CONNECTION`, `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD`, `DB_SSL` | The same as separate values. |
| `CACHE_STORE` | `database`, `file`, `memory` or `redis`. Also `CACHE_PREFIX`, `CACHE_DEFAULT_TTL`. |
| `QUEUE_CONNECTION` | `database`, `redis` or `sync`. Also `QUEUE_NAMES`, `QUEUE_WORKER`. |
| `REDIS_URL`, or `REDIS_HOST` `REDIS_PORT` `REDIS_USERNAME` `REDIS_PASSWORD` `REDIS_DB` `REDIS_TLS` `REDIS_PREFIX` | Redis connection. |
| `SCHEDULER` | `off` hands scheduling to cron (`kreft schedule:run`). |
| `MAX_QUERY_ROWS`, `HARD_QUERY_LIMIT` | Upper limits on rows a query may return. |
| `FILESYSTEM_DISK` | `local` or `public`. |

### Sign-in and sessions

| Variable | Default | Meaning |
|---|---|---|
| `SESSION_LIFETIME` | 120 | Minutes of inactivity before a session ends. |
| `SESSION_EXPIRE_ON_CLOSE` | false | End the session when the browser closes. |
| `SESSION_SECURE_COOKIE`, `SESSION_SAME_SITE`, `SESSION_DOMAIN`, `SESSION_COOKIE` | production / `Lax` | Cookie attributes. |
| `AUTH_TOKEN_DAYS` | 30 | A token unused this long stops working. |
| `PASSWORD_TIMEOUT` | 10800 | Seconds a password confirmation stays valid. |
| `LOGIN_MAX_FAILURES`, `LOGIN_WINDOW_SECONDS` | 10, 900 | Wrong passwords per account before a lockout. |
| `TWO_FACTOR_MAX_FAILURES` | 8 | Wrong two-factor codes per account before a lockout. |
| `PUBLIC_SESSION_TIMEOUT`, `PUBLIC_SESSION_WARNING` | 15, 2 | Minutes of page inactivity before sign-out, and the warning before it. |
| `PUBLIC_DOCS_URL` | `http://kreftjs.com` | Where the "Documentation" links of a new app's pages go. Change it to `https://…` or to your own site. |

### Network and tools

| Variable | Meaning |
|---|---|
| `TRUSTED_PROXIES`, `TRUSTED_PROXY_HOPS` | Which proxies' `X-Forwarded-For` is believed, and how many stand in front with `*`. |
| `KREFT_ALLOWED_HOSTS` | Extra host names `kreft dev` answers to. |
| `MCP_DATABASE_RESTRICTED` | Set to `true` when the MCP connection uses a database user that can read only the tables it should see. Without an engine-enforced read protection (SQLite on Node.js 24+ has one) the `query_database` tool is turned off; the other MCP tools stay on. |
| `KREFT_ALLOWED_ORIGINS` | Full origins (like `https://app.example.com,http://localhost:5173`) whose plain HTML forms may post to your API. A form sent from any other web site, or from the same host on another port, is refused (this stops login CSRF). JSON requests are not affected. |
| `MCP_TOKEN`, `MCP_ALLOWED_ORIGIN`, `MCP_QUERY_TIMEOUT_MS` | MCP endpoint token, one extra allowed browser origin, and the query time limit. |
| `MAIL_URL`, `MAIL_FROM` | `smtp://user:password@host:587` sends real email (needs `kreft add nodemailer`). |
| `LOG_LEVEL`, `LOG_CHANNEL` | `debug`, `info`, `notice`, `warning`, `error`, `critical`. |
| `AUTO_GC`, `AUTO_GC_THRESHOLD_MB`, `AUTO_GC_INTERVAL_MS` | The memory watchdog. |

## API cheat sheet

| Group | Names |
|---|---|
| `.kreft` keywords | `state` `derive` `action` `when` `watch` `on` `every` `after` `prop` `event` `use` `shared` `share` `receive` `import` `saved` `secure` `load` `layout` |
| In the script | `send` `props` `bus` `store` `$route` `$router` `tick` and every `Kreft` function |
| In the view | `{expr}` `attr={expr}` `@event` `k-if` `k-elif` `k-else` `k-each` `k-key` `k-match` `k-case` `k-default` `k-model` `k-show` `k-text` `k-html` `k-ref` `k-skip` `k-once` `k-memo` `k-animate` `{for}` |
| App | `Kreftjs.app(rootOrPath)` then `.component()` `.directive()` `.share()` `.use()` `.mount()` `.unmount()` |
| Data | `store` (`$patch` `$reset` `$watch`) `state` `signal` `derived` `readonly` `saved` `storage` `secure` (`get` `set` `delete` `has`) |
| Reacting | `watch` `effect` `tick` `onCleanup` `onReady` `onUpdate` `onShow` `onHide` `onDestroy` |
| Sharing | `bus` (`on` `once` `off` `send`) `shared` `share` `receive` |
| Forms | `form(values, rules)` (`$error` `$errors` `$valid` `$busy` `$submit` `$check` `$reset` `$setErrors`) and `validate(values, rules)` |
| Server data | `table(name)` and `api` (`get` `post` `put` `patch` `delete` `setup` `create` `onError`) |
| Languages | `$t` `$choice` `$locale` `$dir`, `Kreftjs.locale()` `Kreftjs.translations()` |
| Router | `Kreftjs.router()` with `.go` `.replace` `.back` `.before` `.after` `.route`, and `children` for nested routes |
| Engine | `Kreftjs.render(view, data, options)` |
| Phone apps | `Kreftjs.native` (`device` `haptics` `file` `system` `position` `dialog` `on` `pushBack` `safeArea` `asset`), the `edge` store (`setup` `title` `setTop` `setBottom` `setBg` `setGlass` `setMenu` `setTheme` `toast` `buzz` `reset` `hideBars`), `Kreftjs.edgeIcons`, the `edge-` components, and the touch events `@tap` `@longpress` `@swipe` `@swipeleft` `@swiperight` `@swipeup` `@swipedown` |
| Server | `Route` `Model` `DB` `Seeder` `Hash` `Str` `Url` `Mail` `Crypt` `Cache` `Storage` `Schedule` `config` `response` `abort` and the helpers in `require('kreftjs/server')` |

## Compared with other frameworks

Kreft is one framework for the browser and the server. The others below each cover part of that, so the honest comparison is "what do you put next to them". This is a map to help you choose, not a ranking: all of them are good, and most are older, bigger and better known than Kreft.

![Kreft compared with other JavaScript frameworks and stacks](images/kreft-comparison.png)

| | **Kreft** | **Next.js** | **Nuxt** | **SvelteKit** | **Astro** | **AdonisJS** | **NestJS** |
|---|---|---|---|---|---|---|---|
| **What it is** | Frontend and backend in one | React framework | Vue framework | Svelte framework | Content sites with islands of interactivity | Backend (MVC, Laravel style) | Backend (modules, dependency injection) |
| **Components** | `.kreft` files, no Virtual DOM | React | Vue | Svelte (compiled) | Astro files; React, Vue, Svelte … inside | none (Edge templates, or React/Vue/Svelte through Inertia) | none |
| **Pages drawn on the server** | Yes, for every visitor (`KREFT_SSR=all`, with the data loaded on the server and the signed-in user's own page), or at build time (`--prerender`) | Yes, for every visitor | Yes, for every visitor | Yes, for every visitor, or prerendered | Yes, mostly at build time | Edge templates, or SSR with Inertia | no |
| **Database layer** | Active Record `Model`, migrations, seeders, factories | none (use Prisma, Drizzle …) | none | none | none | Lucid (Active Record) | none (TypeORM, Prisma, MikroORM …) |
| **Sign-in, 2FA, API tokens** | All three built in, in every new project | none (Auth.js …) | none (a module) | none (Better Auth …) | none | Sign-in and API tokens official; 2FA through packages | none (Passport, your own) |
| **Queues, mail, scheduler, cache** | Built in | none | none | none | none | Mail and cache official; queues and scheduler through packages | Modules |
| **Phone and desktop apps** | Ready commands: Capacitor, Electron, Tauri, HarmonyOS | none | none | none (wire Capacitor or Tauri yourself) | none | none | none |
| **AI agent access (MCP)** | Built in | none | none | none | none | none | none |
| **Installing npm packages** | `kreft add` checks signature, provenance, release age, look-alike names and the code before anything is installed | npm/pnpm as they are | npm/pnpm as they are | npm/pnpm as they are | npm/pnpm as they are | npm/pnpm as they are | npm/pnpm as they are |
| **Runtime dependencies** | None | Many | Many | Few | Many | Some | Some |
| **Language** | JavaScript or TypeScript | TypeScript first | TypeScript first | JavaScript or TypeScript | TypeScript first | TypeScript first | TypeScript first |
| **Ecosystem and hiring** | Small, new | Very large | Large | Medium, growing | Large | Medium | Large |

On its own, in the browser, Kreft sits next to the UI libraries:

| | **Kreft** | **React** | **Vue** | **Svelte** | **Angular** |
|---|---|---|---|---|---|
| **Component** | `.kreft` file | function returning JSX | `.vue` file | `.svelte` file | TypeScript class + template |
| **Reactivity** | `state`, `derive`, `action` | `useState`, the function runs again | `ref`, `reactive` | runes: `$state`, `$derived` | signals (and RxJS) |
| **Virtual DOM** | no | yes | yes | no | no |
| **Router, stores, forms and validation, i18n with RTL** | all built in | separate libraries | official router and Pinia; forms and i18n separate | with SvelteKit; forms and i18n separate | router, forms and i18n built in |
| **Build step** | none needed (`kreft build` optional) | needed (JSX) | optional | needed (compiler) | needed |
| **Ecosystem and hiring** | small, new | the largest | large | medium | very large, mostly companies |

![List-rendering speed: geometric mean compared with vanilla JS, lower is better](images/charts/benchmark-speed.png)

![Memory after creating 1,000 rows, lower is better](images/charts/benchmark-memory.png)

**Choose Kreft when** you want a whole application (screens, database, sign-in, jobs, mail) from one tool with almost no dependencies, in the Laravel style, and your team is small enough to learn one framework.

**Choose something else when:**

- **Next.js or Nuxt:** your team already knows React or Vue, you need the libraries of that ecosystem, or you need streaming, or a browser that attaches to the server's HTML instead of drawing it again. Kreft draws every page on the server with its data, refreshes cached pages like ISR (see "Pages drawn on the server"), and splits the app by page, but does not stream.
- **Astro:** the site is mostly content (blog, documentation, marketing) and ships almost no JavaScript. Kreft apps always ship the framework.
- **SvelteKit:** you want server-drawn pages for every visitor with very little JavaScript in the browser, and you like Svelte.
- **AdonisJS:** you want the same Laravel-like backend with a larger community and years of production use, and you will bring your own frontend.
- **NestJS:** you build a large API or microservices with many teams, and you want strict structure and dependency injection.
- **React, Vue, Svelte or Angular on their own:** you only need the browser part, already have a backend, or want the largest library and hiring market (React, Angular).

**Things to weigh before choosing Kreft:** it is young and has one small community, few third-party packages are made for `.kreft` files, and nobody has run it at large scale yet. See [Known limits](#known-limits).

## Coming from Vue

| Vue | Kreft |
|---|---|
| `.vue` single-file component | `.kreft` file: script, `<view>`, `<style scoped>` |
| `ref()`, `reactive()`, `computed()` | `state`, `derive` (JS: `Kreftjs.signal`, `Kreftjs.state`, `Kreftjs.derived`) |
| `watch`, `watchEffect` | `watch x { }`, `when cond { }` (JS: `Kreftjs.watch`, `Kreftjs.effect`) |
| `{{ x }}`, `:attr`, `@click` | `{x}`, `attr={x}`, `@click={fn}` |
| `v-if`, `v-else-if`, `v-else`, `v-show` | `k-if`, `k-elif`, `k-else`, `k-show` |
| `v-for` with `:key` | `{for x in list key x.id}` … `{/for}`, or `k-each` + `k-key` |
| `v-model`, `v-once`, `v-memo` | `k-model`, `k-once`, `k-memo` |
| `defineProps`, `defineEmits`, `emit` | `prop`, `event`, `send()` |
| slots, scoped slots | `<slot>`, `<template k-slot:name="{ item }">` |
| `provide`, `inject` | `shared` / `share`, `receive` |
| `onMounted`, `onUpdated`, `onUnmounted` | `on ready`, `on update`, `on destroy` |
| `<KeepAlive>`, `<Teleport>`, `<Suspense>` | `keep`, `<kreft-portal>`, `<kreft-wait>` |
| `<Transition>` | `k-animate="fade"` |
| Vue Router with nested routes | `Kreftjs.router()`, `<kreft-view>`, `<kreft-link>`, `children` |
| Pinia | `Kreftjs.store()` + `use`, with `{ saved: true }` |
| Vite dev server | `kreft dev` (or `kreft vite:dev`) |
| Nuxt static generation | `kreft build --prerender` |
| Nuxt `server/api` | `server/*.js` served at `/api/*` |

## Glossary

| Term | Meaning |
|---|---|
| **Component** | A `.kreft` file: script, view and style together. |
| **State** | A value that can change; the view follows it. |
| **Derived value** | A value calculated from other values; stays up to date by itself. |
| **Store** | State shared by many components. |
| **Layout** | The frame around pages: header, menu, footer. |
| **Middleware** | A check that runs before a route (client side) or a controller (server side). |
| **Migration** | A file that describes a change to the database schema. |
| **Seeder / Factory** | Fills the database with starting data / makes fake rows. |
| **Policy** | A class that decides whether a user may do something to a model. |
| **MCP** | Model Context Protocol: how AI agents read your project through tools. |

## Credits

Kreft was created by [Mohamoud Hussen Abdi](https://github.com/gadhyare) with Claude AI.
