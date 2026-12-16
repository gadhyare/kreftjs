# KreftJS — Comprehensive Architecture & Investment Deep-Dive Guide

This reference combines an **executive & investment overview** tailored for companies and investors with a **line-by-line engineering walkthrough** of the core **KreftJS** (`v0.1.19`) codebase for contributors and technical architects.

### Table of Contents

- [1. Executive Summary & Investment Value Proposition](#1-executive-summary--investment-value-proposition)
- [2. Design Philosophy, High-Level Architecture & Repository Tree](#2-design-philosophy-high-level-architecture--repository-tree)
- [3. Browser Runtime (`kreftjs.js`) — Deep Internal Walkthrough](#3-browser-runtime-kreftjsjs--deep-internal-walkthrough)
- [4. CLI & Development Server (`bin/`)](#4-cli--development-server-bin)
- [5. Production AOT Build System (`bin/build.js`)](#5-production-aot-build-system-binbuildjs)
- [6. Backend Server & Enterprise ORM (`server.js` & `bin/backend/`)](#6-backend-server--enterprise-orm-serverjs--binbackend)
- [7. Practical Contributor Guide & Engineering Workflow](#7-practical-contributor-guide--engineering-workflow)

---

# 1. Executive Summary & Investment Value Proposition

## 1.1 Why KreftJS? (The Problem & The Solution)

Modern engineering teams pay a steep complexity tax: a frontend framework, a separate bundler, a separate backend framework, a separate mobile codebase, a separate desktop project, and hundreds of transitive `node_modules` dependencies carrying supply-chain risk.

**KreftJS** offers a unified, zero-bloat alternative: a **single, secure-by-default full-stack framework** that lets a small team build and ship **Web, iOS, Android, HarmonyOS, Electron, and Tauri** applications alongside a Laravel-style Node.js backend from **one readable `.kreft` codebase**.

> [!IMPORTANT]
> **Core Value for Companies & Investors:** Dramatically shorter time-to-market and lower maintenance cost by consolidating the entire stack into one zero-dependency browser runtime + standard-library Node.js CLI and backend, with enterprise CSP security and native AI-agent readiness out of the box.

## 1.2 Measurable Technical KPIs

| Metric | Actual Value in Codebase | Commercial & Engineering Impact |
| :--- | :--- | :--- |
| **Browser Runtime Dependencies** | **0 external dependencies** (`kreftjs.js`) | Zero frontend supply-chain risk; loads with a single `<script>` tag. |
| **Core Runtime Size** | `10,550` structured lines | Includes Proxy reactivity, `.kreft` compiler, 13-stage TS stripper, router, stores, API client, and i18n/RTL. |
| **Backend Modules** | **35+ modules** in `bin/backend/` | Enterprise ORM (beyond Eloquent), migrations, queues, WebSockets, 2FA/CSRF auth, media streaming, and MCP server. |
| **Target Platforms** | **6 platforms** from one codebase | Web · Android · iOS · HarmonyOS · Electron · Tauri · Kreft Native (Expo) (plus zero-build Laravel PHP/Rust/Go & WordPress). |
| **Automated Tests** | **88+ test suites (780+ tests)** (`npm test`) | Covers security, memory, performance, builds, ORM, Laravel integrations, and platforms using Node's native `node --test`. |
| **Commercial License** | **Elastic License 2.0** | Free for developers and companies to build and sell apps, while protecting Kreft itself from competing managed-service hosting. |

## 1.3 Competitive Moat

1. **Zero-Build Adoption Inside Existing Stacks**: A single `kreft init` attaches KreftJS to any existing **Laravel** (PHP, Rust, or Go — including `--vendor` and `--auth`) or **WordPress** project without Composer, Vite, or a rewrite — unlocking immediate enterprise adoption across millions of existing sites, alongside **Kreft Native (Expo)** compilation for WebView-free React Native apps.
2. **Enterprise Security by Default**:
   - `kreft build` compiles all `.kreft` templates and expressions ahead-of-time (AOT) into real JS functions so production apps run under **strict Content-Security-Policy (CSP) with zero `eval` or `new Function`**.
   - `kreft add` (`bin/security/`) gates npm installs with publisher trust checks, typosquatting detection, license/advisory policies, and install-script protection.
   - Built-in defenses against XSS (`cleanHtml`), CSRF, Prototype Pollution (`safe-json.js`), Path Traversal (`isInsideDir`), and `scrypt` password hashing.
3. **AI-Native by Design**:
   - Concise `.kreft` syntax cuts token consumption significantly compared to React/Next.js (measured in `bench/tokens/`).
   - Ships with a built-in **MCP server** (`kreft mcp`), `--json` output on `kreft make:*` generators, and an auto-generated `AGENTS.md` in every project.
4. **First-Class Internationalization & RTL**: Native `$dir()`, `isRtl()`, locale formatting, and official English and Arabic manuals and books.

![KreftJS vs. Other Frameworks — Size, Simplicity, and Efficiency](assets/kreft-comparison.png)

## 1.4 Business Model & Investment Opportunities

- **Enterprise Support & SLA**: Dedicated support, security audits, and custom consulting for companies running mission-critical KreftJS workloads.
- **Kreft Cloud (Managed Hosting)**: One-click deployment powered by the built-in `deploy/` bundle — commercially protected under Elastic License 2.0.
- **Official Pro UI Kits & Templates**: Production-ready `.kreft` dashboards, e-commerce starters, and mobile/desktop kits.
- **Training & Certification**: Official corporate training programs across English- and Arabic-speaking markets.

---

# 2. Design Philosophy, High-Level Architecture & Repository Tree

## 2.1 The Three Pillars & Data Flow

KreftJS is architected around three tightly integrated pillars with minimal dependencies:

![Figure 1: KreftJS High-Level Architecture — Three Pillars & Six Platforms](diagrams-en/fig1-overview-en.png)

| Pillar | Entry Point | Size | Core Responsibility |
| :--- | :--- | :--- | :--- |
| **1. Browser Runtime** | `kreftjs.js` | `10,550` lines | Reactivity, `.kreft` compiler, zero-dep TypeScript stripper, direct DOM compiler, components, router, stores, API client, validation, i18n, and DevTools. |
| **2. CLI & Dev Server** | `bin/kreftjs.js` | `1,508` lines (+ `bin/` modules) | Command dispatch, `kreft new`, `kreft dev` (with SSE HMR), `kreft serve`, package security gatekeeper, and native platform toolchains. |
| **3. AOT Build System** | `bin/build.js` | `938` lines | Ahead-of-time `.kreft` compilation, CSP-safe precompiled expressions, page code splitting, scoped CSS extraction, target stamping, and prerendering. |
| **4. Backend Server** | `server.js` → `bin/backend/index.js` | `507` lines (+ 35+ modules) | `/api/*` routing, dev hot-reload, middleware pipeline, controllers, Enterprise ORM, query builder, migrations, queues, and WebSockets. |

## 2.2 Hierarchical Repository Tree

![Figure 2: Hierarchical Repository Tree Map of KreftJS](diagrams-en/fig2-repo-tree-en.png)

```text
kreftjs/
├── kreftjs.js              <- Browser runtime (10,550 lines — single source of truth)
├── kreftjs.mjs             <- Auto-generated ESM build via `node bin/esm.js` (do not hand-edit)
├── kreftjs.d.ts            <- Browser TypeScript definitions
├── server.js / server.d.ts <- Backend entry point: require('kreftjs/server')
├── bin/
│   ├── kreftjs.js          <- Main CLI dispatcher + devServer (`kreft dev` / `kreft serve`)
│   ├── build.js            <- AOT CSP-safe production bundler
│   ├── artisan.js          <- Generators & database commands (make:*, migrate, route:list...)
│   ├── db.js / db-api.js   <- SQLite / MySQL / PostgreSQL drivers & table API
│   ├── security/           <- Package gatekeeper (typosquat, trust, scan, policy)
│   ├── desktop/            <- Electron & Tauri adapters and config validators
│   ├── integrations/       <- Laravel, WordPress, and 7 BaaS integrations
│   └── backend/            <- Backend core (35+ modules: http, query, model, model-extras, queue...)
├── tools/                  <- Hot-reload client, DevTools panel, Vite plugin
├── templates/              <- Project starters (`templates/app/` + `AGENTS.md`)
├── editors/                <- Syntax & Emmet plugins for VS Code, Zed, Sublime, JetBrains, Vim
├── test/                   <- 88+ automated test suites (780+ tests, `node --test`)
├── bench/                  <- Speed, bundle size, and AI token benchmarks
└── docs/ & book/           <- Manuals, books, architecture guides, and presentation decks
```

---

# 3. Browser Runtime (`kreftjs.js`) — Deep Internal Walkthrough

`kreftjs.js` is wrapped in a single IIFE (`(function (global) { 'use strict'; ... })`) exposing `Kreftjs` (and alias `Kreft`) globally in browsers, plus `module.exports = Kreftjs` in Node.js so `bin/build.js` and `bin/ssr.js` reuse the exact same parser and compiler helpers via `Kreftjs.__internal`.

## 3.1 Section Map of `kreftjs.js`

| Section | Line Range | Engineering Responsibility |
| :--- | :--- | :--- |
| Polyfills & Utilities | `L1–L117` | Older mobile browser polyfills (`fromEntries`, `flat`, `flatMap`, `matchAll`), prototype-safe `getPath` (`BAD_PATH_KEYS`), `safeCall`, `looseEqual`. |
| **Reactivity Engine** | `L118–L512` | `ReactiveEffect`, `targetMap`, `track`/`trigger`, `reactiveHandlers`, `arrayInstrumentations`, `ref` (`signal`), `computed` (`derived`), `readonly`. |
| **Effect Scopes** | `L513–L553` | `EffectScope` & `onScopeDispose`: hierarchical cleanup preventing memory leaks when blocks or components unmount. |
| **Microtask Scheduler** | `L554–L743` | `queueJob`, `queuePostJob`, `flushJobs`, `nextTick`: batches updates into one microtask, parents before children. |
| Watchers & Localization | `L744–L1096` | `watch` / `watchEffect` (`L744`), i18n, RTL direction, number/currency/date formatting (`L882`). |
| **Expressions & SEO** | `L1097–L1474` | `compileFn`, `precompiled`, zero-eval `walkPath`, `evaluate`, `invokeHandler`, `assign`, and `applySEO` (`L1265`). |
| **Direct DOM Compiler** | `L1475–L4324` | `compile`, `analyzeNode`, `pipes`, `propTypes`, `{ expr }`, attributes, events & touch gestures, `k-model`, `rowPlans`, `k-match`, `k-if`, `k-each`, `<slot>`, `k-animate`, `keep`, `<kreft-view>`, `<kreft-wait>`, `<kreft-portal>`. |
| **Components & App** | `L4325–L5664` | `resolveComponent`, `prepareTemplate`, `createCtx`, `setupComponent`, `share`/`receive`, shell target enforcement (`BUILD_TARGET`), `Kreftjs.app`. |
| Stores, Persistence & I/O | `L5665–L6779` | `store`, `saved` (`localStorage`), `api`, `realtime` (WebSocket + SSE fallback), `actions` (Server Actions), `load`, `bus`, `lazy`. |
| **`.kreft` Compiler & TS Stripper** | `L6780–L7887` | Lexical scanner (`L6920`), 13-stage `stripTypeScript` (`L7046`), `parseKreftScript` (`L7446`), and `resolveImports` (`L7841`). |
| Theme, Templates & Router | `L7888–L9181` | `theme`, `render`, `router` & `routes/web.kreft` (`L8464–L9181`). |
| Validation, Tables & DevTools | `L9182–L10001` | `validate`, `table`, `selection`, `hotUpdate` & `devtools` (`L9648`), public `Kreftjs` & `Kreftjs.__internal` exports. |

## 3.2 Fine-Grained Reactivity & Direct DOM Updates (No Virtual DOM)

![Figure 3: Fine-Grained Reactivity & Direct DOM Update Pipeline](diagrams-en/fig3-reactivity-en.png)

### 3.2.1 `ReactiveEffect` & `targetMap` (`L138–L248`)
- Every dynamic DOM node, attribute, or derived value is wrapped in a `ReactiveEffect` with a monotonically increasing `id` (`effectUid++`) and a `deps` list.
- Each `effect.run()` invokes `cleanupEffect(this)` first so inactive conditional branches stop triggering updates.
- Dependencies live in `targetMap = new WeakMap()` (`WeakMap<Object, DepsByKey>`, where `DepsByKey` is a small prototype-less object mapping each key to a `Set<ReactiveEffect>`), enabling automatic garbage collection when state objects are discarded.
- `trigger(target, key, type)` handles additions/deletions (`ITERATE_KEY` & `length`), array shrinking, and guards against self-retriggering (`effect === activeEffect`).

### 3.2.2 Lazy Proxies & Array Instrumentations (`L250–L360`)
- Nested plain objects and arrays are wrapped lazily in `reactive()` only when accessed (`L299`), leaving DOM nodes, `Date`, and `Map` untouched.
- `arrayInstrumentations` retries search methods (`includes`, `indexOf`, `lastIndexOf`) on raw targets and wraps mutators (`push`, `pop`, `splice`, `sort`, `reverse`) in `pauseTracking()` / `resetTracking()` to prevent `.length` feedback loops.

### 3.2.3 `EffectScope` & Microtask Scheduler (`L513–L743`)
- Every component and `k-if`/`k-each` block creates a child `EffectScope`; calling `scope.stop()` tears down all nested scopes, effects, timers, and listeners in one pass.
- `queueJob` deduplicates pending updates in **$O(1)$** via `job.queued`, sorts by ascending `job.id` in `Promise.resolve().then(flushJobs)` so **parent components update before children**, and halts infinite loops at 100 iterations.

## 3.3 Expression Engine & Security (`L1097–L1264`)

1. **Prototype Poisoning Defense**: `FORBIDDEN_EXP_RE` immediately blocks `constructor`, `__proto__`, and `prototype`.
2. **Zero-Eval Fast Path (`walkPath`)**: Simple dotted paths (`user.profile.name`) bypass `new Function` completely — fast and CSP-safe even without a build step.
3. **Precompiled Table & Bounded Cache**: Production builds populate `Kreftjs.__precompiled`; `fnCache` evicts oldest entries past `3000`.

## 3.4 Direct DOM Compiler & Keyed `k-each` LIS Algorithm (`L1475–L4324`)

- **Template Normalization (`prepareTemplate`, `L4656`)**: `expandSelfClosing` expands `<MyCard />`, `expandBlocks` converts `{if}`/`{elif}`/`{else}`/`{for ... key ... animate ...}`/`{empty}` into `<template k-if>`/`<template k-each>`, and `quoteBraceAttrs` quotes `{...}` attributes and rewrites validated SVG attributes (`d`, `viewBox`, `points`...) to `:d="..."`.
- **Template Pre-Analysis (`analyzeNode`, `L1533`)**: Scans a row template once and caches fast ASCII attribute flags (`hasK`, `needAttrs`, `hasAnim`, `brace`) so cloning thousands of rows avoids repeated DOM attribute inspection.
- **Keyed `k-each` Diffing (`L3376–L3627`)**:
  - Direct loop-local key lookup (`keyDirect`) via `walkPath` without allocating a Proxy per row.
  - Fast bulk clear (`clearAllListBlocks`) using `parent.textContent = ''` when clearing >16 rows that own their container.
  - **Longest Increasing Subsequence (LIS)** via `stayMask()` (`L3391`) in $O(n \log n)$ using `Int32Array` & `Uint8Array` so already-ordered DOM blocks never move, combined with automatic FLIP animations via `getBoundingClientRect()`.

## 3.5 Component Context Proxy & `.kreft` Compiler (`L4325–L7887`)

- **`createCtx(instance)` (`L4705`)** resolves identifiers in strict order: `setupState` → `data` → `opts` → `props` (readonly) → `publicGetters` (`$el`, `$props`, `$refs`, `$t`, `$dir`, `env`, `abort`...) → `globals` → `Kreftjs`.
- **13-Stage Zero-Dependency TypeScript Stripper (`stripTypeScript`, `L7149–L7444`)**: Masks strings, regexes, and comments (`__KREFT_LIT_N__`) while preserving newlines so error line numbers stay exact, strips types/interfaces/generics/`as`/`satisfies`/`!`, and compiles `enum` into a bidirectional runtime object.
- **`.kreft` Script Compiler (`parseKreftScript`, `L7447–L7824`)**: Compiles `state`, `derive`, `action` (auto-detecting `await` for `async`), `saved`, `load`, `watch ... after ... at most ...`, `when`, `every`, `after`, `shared`, `receive`, and page metadata (`layout`, `title`, `middleware`) into `$h.*` calls.

---

# 4. CLI & Development Server (`bin/`)

## 4.1 Command Dispatcher (`bin/kreftjs.js`)

- Lazy-loaded `commands` table (`L46–L127`) keeps CLI startup instant.
- Automatic `--expose-gc` respawn when `--gc` or `AUTO_GC=1` is set (`L30–L41`), deleted-folder guard (`bin/guard.js`), structured `--json` output on `kreft make:*` for AI agents (`runMakeJson`), and custom project commands via `bin/artisan-more.js`.

## 4.2 Development & Production Server (`devServer`, `bin/kreftjs.js:L693–L1416`)

1. Cleanly separates `frontend/` from `backend/` (`bin/layout.js`) and verifies project directories (`bin/project-check.js`).
2. Loads `.env` and exposes only `PUBLIC_*` keys to the browser (`window.__KREFT_ENV__`).
3. Connects SQLite / MySQL / PostgreSQL (`bin/db.js`), auto-runs migrations in `kreft dev`, and enforces strict startup checks (`bin/production.js`) in `kreft serve`.
4. Runs background queue workers (`queue.workOne`), task scheduler (`startScheduler`), health endpoint `GET /up`, browser npm import maps (`/__kreft/npm/*`), and **state-preserving SSE Hot Reload** (`tools/dev-client.js`).

## 4.3 Package Security Gatekeeper (`bin/add.js` & `bin/security/`)

Every `kreft add <pkg>` runs staged verification before install: publisher trust (`trust.js`), typosquatting detection (`typosquat.js`), advisory/license scanning (`scan.js`, `rules.js`, `policy.js`), and install-script gating.

---

# 5. Production AOT Build System (`bin/build.js`)

![Figure 4: AOT Production Build Pipeline & Strict CSP Enforcement](diagrams-en/fig4-build-pipeline-en.png)

## 5.1 The Five AOT Build Stages

1. **Runtime Parity (`Kreftjs.__internal`)**: Reuses the exact template and script compiler functions from `kreftjs.js` so dev and production behave identically.
2. **Secret & Server Isolation**: Excludes `SERVER_DIRS` and native shell folders (`SKIP`: `android/`, `ios/`, `src-tauri/`, `backend/`) from `dist/`.
3. **Strict CSP (Zero `eval`)**: Compiles every template expression into real JS functions registered in `Kreftjs.__precompiled`.
4. **Automatic Code Splitting & CSS Bundling**: Splits `pages/` into lazy `__chunks` and extracts scoped `<style>` blocks into `app.css`.
5. **Target Shell Stamping (`stampTarget`, `L46–L52`)**: Stamps `BUILD_TARGET` (`web`, `electron`, `tauri`, `mobile`, `harmony`, `tv`) into the built runtime so native builds refuse to mount in a plain web browser.

## 5.2 Advanced Deployment Outputs

- `--prerender` (`bin/prerender.js`): Generates static SEO HTML via `jsdom`.
- `--pwa` (`bin/pwa.js`): Generates `manifest.webmanifest` and offline `sw.js`.
- `deploy/` (`bin/deploy.js`): Packages `public/` + `backend/` + `package.json` ready to upload to any Node.js host.

---

# 6. Backend Server & Enterprise ORM (`server.js` & `bin/backend/`)

![Figure 5: Backend Request Pipeline & Enterprise ORM Architecture](diagrams-en/fig5-backend-flow-en.png)

## 6.1 HTTP Engine & Request Lifecycle (`bin/backend/index.js`, `507` lines)

- **`installAlias` & `MissingController` Resilience (`L29–L54`)**: Resolves `require('kreftjs/server')` globally, registers TypeScript, and intercepts deleted/missing controllers so one broken controller never brings down the rest of the API (such as login).
- **Dev Hot Reload (`fresh` / `load`, `L135–L179`)**: Watches `app/` and `routes/` mtimes (300ms throttle) to reload routes, channels, and Server Actions automatically.
- **Safe Body Parsing & Security**: `readBody` enforces `MAX_BODY_KB` (5MB default), parses JSON via `safe-json.js` (stripping `__proto__`), handles multipart uploads (`storage.js`), enforces `isInsideDir` against path traversal, attaches `SECURITY_HEADERS` automatically, and maps `ValidationError` (`422`), `ModelNotFoundError` (`404`), `OptimisticLockError`/`MultipleRecordsFoundError` (`409`), and DB constraint errors (`409`) cleanly.

## 6.2 Query Builder & `DB` Facade (`bin/backend/query.js`, `778` lines)

- Strictly parameterized (`?`) SQL across SQLite, MySQL, and PostgreSQL.
- **`AsyncLocalStorage` Transaction & Connection Isolation (`L23–L24`)**: `DB.transaction()` and `DB.using('analytics', fn)` propagate automatically across nested async calls without passing a transaction handle.
- **Read/Write Replicas (`L81–L85`)**, slow-query telemetry hooks (`instrumentConnection`), CTEs, joins, unions, row locking, and built-in TTL query caching (`remember()`).

## 6.3 Enterprise ORM (`bin/backend/model.js` & `bin/backend/model-extras.js`)

KreftJS's ORM matches Laravel Eloquent and adds enterprise safeguards out of the box:
- **Built-In Optimistic Locking (`static optimisticLock = true`)**: Automatically guards updates with `WHERE id = ? AND version = ?` and increments `version`, throwing `OptimisticLockError` (`409 Conflict`) on concurrent conflicts.
- **Built-In Field-Level Audit Trail (`static auditable = true`)**: Captures `old_values` / `new_values` diffs on `created`, `updated`, `deleted`, and `restored` to `audit_logs` and `Model.onAudit(fn)`, automatically scrubbing `password` and `hidden` fields.
- **UUIDv4 & Monotonic Sortable ULID Primary Keys (`static usesUuids` / `static usesUlids`)**: Auto-generates RFC UUIDv4 or millisecond-monotonic 26-char ULIDs (`generateUlid`).
- **Encrypted & Custom Casts**: Transparent AES-256-GCM `'encrypted'` / `'encrypted:json'` casts (via `APP_KEY`), string normalizers (`'lowercase'`, `'uppercase'`, `'trim'`, `'slug'`), and custom `{ get, set }` casters.
- **N+1 Lazy-Loading Guard (`Model.preventLazyLoading(true)`)**: Throws `LazyLoadingViolationError` on accidental lazy queries, paired with `static defaultWith`, `.without()`, and `model.loadMissing()`.
- **Full Relation Matrix & Scopes**: `hasOne`, `hasMany`, `belongsTo`, `belongsToMany` (with `sync`/`toggle`), `hasManyThrough`, `hasOneThrough`, polymorphic `morphOne`/`morphMany`/`morphTo` (`Model.morphMap`), `withWhereHas`, `whereRelation`, `static globalScopes`, `sole()` (`MultipleRecordsFoundError`), `firstWhere()`, `getChanges()` / `wasChanged()`, `Model.prune()`, and multi-tenant isolation (`tenant.js`).

## 6.4 Other Core Backend Modules

| Module | Responsibility |
| :--- | :--- |
| `http.js` & `actions.js` | Router, Request/Response, built-in middleware, and Server Actions (`/api/_actions/*`). |
| `schema.js` & `migrator.js` | Schema builder, migrations, rollbacks, and seeders. |
| `shield.js`, `html.js`, `support.js` | Rate limiting, `cleanHtml` sanitization, `scrypt` hashing, `Crypt`, and signed URLs. |
| `queue.js`, `schedule.js`, `events.js` | Background job queues (DB/Redis/Memory), cron scheduler, and event bus. |
| `broadcast.js`, `websocket.js`, `stream.js` | WebSocket/SSE real-time channels with private auth, and Byte-Range media streaming. |
| `mcp.js` & `mcp-client.js` | Model Context Protocol server (`kreft mcp`) and client for AI agent workflows. |

---

# 7. Practical Contributor Guide & Engineering Workflow

## 7.1 Local Setup & Tests (Requires Node.js 22.5+)

```bash
git clone https://github.com/gadhyare/kreftjs.git
cd kreftjs
npm install
npm test
```

## 7.2 Code Standards (`CODE_STANDARDS.md`)

1. **Read like plain English**: Full, descriptive names (`flushCache`, not `fc`); comments explain **why**, not **what**.
2. **No spaghetti**: One job per function (~40 lines target), max 3 nesting levels (prefer early returns), data tables over long `if/else if` chains.
3. **Helpful errors**: Name the file, line, route, or setting and state the next action.
4. **Tests required**: Add a test for every fix/feature and register new test files in `package.json`'s `"test"` script.

## 7.3 Keeping Generated Copies in Step

| If you changed... | You MUST run / update... |
| :--- | :--- |
| `kreftjs.js` | `cp kreftjs.js templates/app/frontend/kreftjs.js && node bin/esm.js` |
| Any public API | `kreftjs.d.ts` or `server.d.ts` and their copies under `templates/app/` |
| `.kreft` syntax | Editor grammars under `editors/` (at least VS Code's `kreftjs.tmLanguage.json`) |
| User-facing feature | `docs/README.md`, `templates/app/AGENTS.md`, and `CHANGELOG.md` |

Always verify before opening a pull request:
```bash
node bin/esm.js --check && npm test
```
