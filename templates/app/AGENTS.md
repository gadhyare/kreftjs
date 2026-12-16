# AGENTS.md

A Kreft app (npm package `kreftjs`): pages are `.kreft` files in a small language that reads like English; the backend is Node.js.

## Work like this

- Start with `npx kreft ai context --json` (one-call snapshot of platforms, project map, health, and syntax) or `npx kreft map --json` for the route/page/model map. Read it instead of opening files one by one. For one part only: `npx kreft map --json api` (or `pages`, `components`, `models`, `tables`).
- `frontend/kreftjs.js` and the `.d.ts` files are Kreft itself: `.ignore` leaves them out of searches. Open them only to look up how Kreft does something.
- To check & auto-fix your work in one step, run `npx kreft ai doctor --fix --json` (or `npx kreft check --json` / `npx kreft check --fix` — auto-fixes Vue/React typos like `v-model`/`onClick`/`this.<state>`, checks routes, and verifies expressions) or `npm run build`. (`npx kreft types` generates end-to-end API types in `frontend/kreft-api.d.ts`; `npx kreft ai setup` writes rules for Cursor, Copilot, Windsurf, Claude Code & `.mcp.json`.)
- `npm run dev` serves http://localhost:8000. Generators (pass `--json` for compact file-list output): `npx kreft make:model Post --all --json`, `make:auth`, `make:teams`, `make:page`, `make:controller`, `make:migration`, and BaaS clients `npx kreft add supabase|firebase|appwrite|pocketbase|nhost|convex|directus` (`npx kreft help`).

## Files

- `frontend/` is public: `routes/web.kreft` (`Route.view('/path', 'pages/Name.kreft')`), `pages/`, `layouts/`, `components/`. `frontend/kreftjs.js` is the framework itself: never edit it.
- `backend/` is the server: `routes/api.js` (every address starts with /api), `app/Http/Controllers/`, `app/Models/`, `database/migrations/`.
- `.env` holds the secrets: never print, commit or upload it. `dist/` and `deploy/` are build output: never edit them.
- Many users at once: set `BROADCAST_CONNECTION=redis`, `CACHE_STORE=redis` and `QUEUE_CONNECTION=redis` in `.env`. Then `deploy/ecosystem.config.cjs` runs one pm2 copy of the website per CPU core (`WEB_INSTANCES` picks the number) and the copies share broadcasts, the cache, jobs and `throttle` counts.

## .kreft files

Declarations, then one `<view>`, then an optional `<style scoped>`. Use names directly: `count++`, never `this.count`.

```text
state count = 0                       a value that can change
derive double = count * 2             calculated from others, always up to date
action add(n) { count += n }          a function (await inside makes it async)
saved todos = []                      state kept in localStorage (`as 'key'` to share)
session draft = ''                    state kept in sessionStorage for this tab (`as 'key'` optional)
secure token = '' as 'auth.token'     a secret: Keychain/Keystore on a phone (expo), memory only in a browser;
                                      api.setup({ secureToken: 'auth.token' }) sends it as the Bearer token
query search = ''                     state synced with URL `?search=` (`as 'q'` optional)
load posts = api.get('/api/posts')    posts.data, posts.loading, posts.error, posts.reload()
prop title = ''                       from the parent;  event save  →  send('save', data)
shared settings = { theme: 'dark' }   state that components inside can `receive settings` (read only)
receive mut settings                  a component that changes it says `mut`; without it a change warns
import Card from '../components/Card.kreft'
watch query after 300ms { … }   when total > 10 { … }   every 30 seconds { … }   on ready { … }
watch draft after 1 second, at most 5 seconds { save() }   a run still waiting runs when the page is left
setInterval / setTimeout / fetch / api.* / new WebSocket / new ResizeObserver …   owned: stopped or aborted when the component goes away
window.addEventListener('resize', fit)   NOT owned: remove it in on destroy { … }; kreft dev reports it if you don't
```

Built-in browser helpers (no boilerplate `try/catch`): `toggle(list, item, key?)`, `await copy(text)`, `online` (reactive boolean), `media('(max-width: 768px)')` (reactive signal).

A list kept after a reload, with a checkbox per row, a filter and a remove button:

```html
saved items = []
state name = ''
state show = 'all'
derive shown = items.filter((i) => show === 'all' || (show === 'picked') === i.picked)

action add() {
  if (!name.trim()) return
  items.push({ id: Date.now(), name, picked: false })
  name = ''
}

<view>
  <form @submit.prevent={add}><input k-model="name"> <button>Add</button></form>
  <ul>
    {for item in shown key item.id}
      <li><input type="checkbox" k-model="item.picked"> {item.name} <button @click="items = items.filter((i) => i !== item)">Remove</button></li>
    {empty}
      <li>Nothing yet</li>
    {/for}
  </ul>
  <button @click="show = 'all'">All</button> <button @click="show = 'picked'">Picked</button>
  <p>{items.filter((i) => !i.picked).length} to buy</p>
</view>
```

In `<view>`: `{expression}`; `@click={add}` or `@click="add(1)"`, `@submit.prevent={save}`; `k-model="text"` (always updates state before `@input`/`@change`); `k-show`;
`{for item in list key item.id} … {empty} … {/for}` (also supports `{for item, i of list | search:q | sortBy:'name.asc'}`); `{if a} … {elif b} … {else} … {/if}`;
(in a table, the blank text between the cells of a `{for}` row is not copied into each row: if CSS makes cells inline blocks, space them with a margin; a plain `@click` in a row is heard once by the list's element, and `$event.currentTarget` is still the row's element);
`<kreft-link to="/path">` between pages; literal braces as `{ "{ text }" }`.

**Write Kreft, not React/Vue:**
| Instead of React / Vue | Write in `.kreft` |
|---|---|
| `useState` + `localStorage` | `saved items = []` |
| `useEffect` + `fetch` + loading/error | `load posts = api.get('/api/posts')` |
| `useMemo` / `computed()` | `derive total = items.length` |
| `v-model` / `v-if` / `v-show` / `onClick=` / `className=` | `k-model` / `k-if` / `k-show` / `@click={fn}` / `class=` |
| `this.count++` | `count++` |
| custom debounce hook | `watch q after 300ms { ... }` |

## Rules

- A page = a file in `frontend/pages/` + a line in `frontend/routes/web.kreft`.
- Mobile apps (iOS, Android, HarmonyOS): always build screens, layouts, and UI elements using `.kreft` files, `<edge-*>` components, and `Kreftjs.native` — never edit native Swift, Kotlin, or ArkTS code except in extreme necessity (e.g. a custom hardware SDK not covered by `Kreftjs.native` or Capacitor plugins). For **100% native React Native (Expo)** apps (no WebView), use `kreft new my-app --expo`, `kreft expo:dev`, `kreft expo:check --strict --json`, and `kreft expo:build` (see `AGENTS.md` in the Expo starter). Keep pages short and readable in plain English: use `edge.setup({ bg, top, bottom, menu })`, `edge.title(title, subtitle)`, `edge.setBg(color)`, `edge.setTheme(vars)`, `toast(msg, tone)`, `buzz()`, `<edge-card>` (with `hero` / `trailing`), bottom-bar `variant` (`minimal|glass|floating|center-action|pill|dark|gradient|line`), and `frontend/theme.css` instead of boilerplate CSS or `if (Kreftjs.native)` checks.
- Never put a secret or a database query in `frontend/`: it is public. Call the API with `api.get/post/put/delete('/api/…')`.
- Backend code is CommonJS: `const { Route, Model } = require('kreftjs/server')`. Models support `morphOne`/`morphMany`/`morphTo` (`Model.morphMap`), `hasOneThrough`, `static optimisticLock = true` (`OptimisticLockError` 409), `static auditable = true`, `static usesUuids`/`usesUlids`, `encrypted`/`encrypted:json` and custom `{ get, set }` casts, `static globalScopes`, `static defaultWith`, `Model.preventLazyLoading(true)`, `loadMissing`, `withWhereHas`, `whereRelation`, `sole`, `firstWhere`, `getChanges`/`wasChanged`, and `Model.prune()`.
- Desktop (Tauri default, or Electron): pages call `kreftDesktop.notify(…)`, `showOpenDialog(…)`, `onMenu(…)`; Rust commands (`#[tauri::command]` in `src-tauri/src/`, registered by Kreft) are `kreftDesktop.commands.name(…)`. Tauri plugins are words in `plugins` of `config/tauri.config.js`; never edit `src-tauri/tauri.conf.json`, the capabilities or `kreft_generated.rs`. `npx kreft map --json desktop` lists the commands with their types.
- Browser extension (Chrome, Edge, Firefox): `kreft add extension`, then `kreft extension:build [--zip]`. The popup and options pages are normal pages (`frontend/pages/Popup.kreft`, `Options.kreft`); `extension/pages.json` says which route each opens, and `extension/manifest.json` is the manifest to edit (leave `version` out). Use `const browserApi = globalThis.browser || globalThis.chrome`; keep data the background shares in `browserApi.storage.local` (the background has no `localStorage`). Never load a script from a CDN: Manifest V3 refuses it and the build stops.
- A desktop, phone, TV or extension build (`tauri:build`, `electron:build`, `mobile:build`, `harmony:build`, `extension:build`, or `kreft build --target …`) does not start in a web browser: it shows a page saying what it is for. That is intended; open it in its shell, or preview with `npm run dev -- --target tauri` (runs under a notice). Only a web build runs in a browser.
- A field that holds a link (website, map, social profile) is validated with `nullable|url`: it accepts only http(s) addresses, never `javascript:`.
- Pages only for the developer (the error monitor, `tests/`) go inside `Route.dev(() => { … })` in `routes/web.kreft`: a built app leaves them out.
- Change the database only with a new migration. Never delete `backend/database/*.db`, `backend/storage/` or `.env`.
- The public manual is https://kreftjs.com/docs. It is not copied into the project; search the site for the chapter you need.
