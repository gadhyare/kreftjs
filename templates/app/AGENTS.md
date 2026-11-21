# AGENTS.md

A Kreft app (npm package `kreftjs`): pages are `.kreft` files in a small language that reads like English; the backend is Node.js.

## Work like this

- Start with `npx kreft map --json`: every page, component, API route (`L12` is its line in the route file), model and table, one line each. Read it instead of opening files one by one. For one part only: `npx kreft map --json api` (or `pages`, `components`, `models`, `tables`).
- `frontend/kreftjs.js` and the `.d.ts` files are Kreft itself: `.ignore` leaves them out of searches. Open them only to look up how Kreft does something.
- To check your work, run `npm run build`: it stops on a mistake, and prints a `⚠ file:line` for each expression that would fail in the browser. Fix them all before you stop. (`npx kreft check --json` runs the same checks without building.)
- `npm run dev` serves http://localhost:8000. Generators: `npx kreft make:model Post --all`, `make:page`, `make:controller`, `make:migration` (`npx kreft help`).

## Files

- `frontend/` is public: `routes/web.kreft` (`Route.view('/path', 'pages/Name.kreft')`), `pages/`, `layouts/`, `components/`. `frontend/kreftjs.js` is the framework itself: never edit it.
- `backend/` is the server: `routes/api.js` (every address starts with /api), `app/Http/Controllers/`, `app/Models/`, `database/migrations/`.
- `.env` holds the secrets: never print, commit or upload it. `dist/` and `deploy/` are build output: never edit them.

## .kreft files

Declarations, then one `<view>`, then an optional `<style scoped>`. Use names directly: `count++`, never `this.count`.

```text
state count = 0                       a value that can change
derive double = count * 2             calculated from others, always up to date
action add(n) { count += n }          a function (await inside makes it async)
saved todos = []                      state kept in the browser (localStorage)
load posts = api.get('/api/posts')    posts.data, posts.loading, posts.error, posts.reload()
prop title = ''                       from the parent;  event save  →  send('save', data)
shared settings = { theme: 'dark' }   state that components inside can `receive settings`
import Card from '../components/Card.kreft'
watch query after 300ms { … }   when total > 10 { … }   every 30 seconds { … }   on ready { … }
watch draft after 1 second, at most 5 seconds { save() }   a run still waiting runs when the page is left
```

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

In `<view>`: `{expression}`; `@click={add}` or `@click="add(1)"`, `@submit.prevent={save}`; `k-model="text"`; `k-show`;
`{for item in list key item.id} … {empty} … {/for}`; `{if a} … {elif b} … {else} … {/if}`;
`<kreft-link to="/path">` between pages; literal braces as `{ "{ text }" }`.

## Rules

- A page = a file in `frontend/pages/` + a line in `frontend/routes/web.kreft`.
- Never put a secret or a database query in `frontend/`: it is public. Call the API with `api.get/post/put/delete('/api/…')`.
- Backend code is CommonJS: `const { Route, Model } = require('kreftjs/server')`.
- Desktop (Electron or Tauri): pages call `kreftDesktop.notify(…)`, `showOpenDialog(…)`, `onMenu(…)`; Rust commands (`#[tauri::command]` in `src-tauri/src/`, registered by Kreft) are `kreftDesktop.commands.name(…)`. Tauri plugins are words in `plugins` of `config/tauri.config.js`; never edit `src-tauri/tauri.conf.json`, the capabilities or `kreft_generated.rs`. `npx kreft map --json desktop` lists the commands with their types.
- A desktop, phone or TV build (`electron:build`, `tauri:build`, `mobile:build`, `harmony:build`, or `kreft build --target …`) does not start in a web browser: it shows a page saying what it is for. That is intended; open it in its shell, or preview with `npm run dev -- --target electron` (runs under a notice). Only a web build runs in a browser.
- A field that holds a link (website, map, social profile) is validated with `nullable|url`: it accepts only http(s) addresses, never `javascript:`.
- Pages only for the developer (the error monitor, `tests/`) go inside `Route.dev(() => { … })` in `routes/web.kreft`: a built app leaves them out.
- Change the database only with a new migration. Never delete `backend/database/*.db`, `backend/storage/` or `.env`.
- The public manual is https://kreftjs.com/docs. It is not copied into the project; search the site for the chapter you need.
