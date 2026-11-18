# AGENTS.md: working on this Kreft app

This app uses **Kreft** (npm package `kreftjs`): pages and components are `.kreft` files written in a small language
that reads like English, and the backend is Node.js. Read this file before changing anything.

## Before you start

```bash
npx kreft map --json
```

The whole project in one line of JSON: every page (path, file, middleware), component (props, events), layout, API route
(method, path, handler, middleware, file:line), server action, model, database table with its columns, the setting names
and the commands. Read it instead of opening the files one by one.

## After every change

```bash
npx kreft check --json
```

It checks every `.kreft` file (script, template blocks, every `{ }` expression), the route files and the backend's
JavaScript, in well under a second, without building. Each problem has `file`, `line`, `message` and a `fix`. Exit code 1
means there is a problem. Fix them all before you stop. The browser is the only other place a broken expression shows up.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Development server with hot reload, the API and a seeded database: http://localhost:8000 |
| `npm run build` | Production build: `dist/` (the website) and `deploy/` (the whole app, ready to upload) |
| `npm start` | Production server: `dist/` and the API, with `.env` from this folder |
| `npx kreft map --json` | The whole project in one answer |
| `npx kreft check --json` | Find mistakes without building |
| `npx kreft route:list` | Every backend API route |
| `npx kreft make:model Post --all` | Model, migration, factory, seeder, controller, page and route in one go |
| `npx kreft make:controller` / `make:page` / `make:action` / `make:middleware` … | One piece at a time (`npx kreft help` lists them) |
| `npx kreft migrate` | Run new database migrations |

## Where things are

```text
frontend/                 everything the browser gets
  index.html              starts the app: the router, App.kreft, mount('#app'). Rarely changed
  App.kreft               the root component
  routes/web.kreft        the page routes: Route.view('/path', 'pages/Name.kreft')
  pages/                  one .kreft file per page
  layouts/                the shells pages go inside (app.kreft …)
  components/             reusable .kreft components
  errors/                 404.kreft, 500.kreft …
  kreftjs.js              the framework itself: never edit it
backend/                  the server, never sent to the browser
  routes/api.js           API routes, every address starts with /api
  app/Http/Controllers/   request handlers
  app/Models/             database models
  database/migrations/    the database tables
.env                      settings and secrets: never print, commit or upload it
dist/ and deploy/         build output: never edit, build again instead
```

## The .kreft language

A `.kreft` file is declarations at the top, then one `<view>` with the HTML, then an optional `<style>`.
Inside the script, use names directly: `count++`, never `this.count`.

| Write | Meaning |
|---|---|
| `state count = 0` | A value that can change; the view updates when it does |
| `derive double = count * 2` | A value calculated from others, always up to date |
| `action add(n) { count += n }` | A function for the view and for other actions (`await` inside makes it async) |
| `load posts = api.get('/api/posts')` | Loads data: `posts.data`, `posts.loading`, `posts.error`, `posts.reload()` |
| `prop title = 'Hello'` | A value the parent passes in (`= …` is the default) |
| `event save` | An event for the parent: `send('save', data)` |
| `shared settings = { theme: 'dark' }` | State that everything inside this component can `receive settings` |
| `receive settings` | Take what a parent shared |
| `saved todos = []` | State kept in the browser (localStorage) |
| `use cart` | A store shared by the whole app |
| `import Card from '../components/Card.kreft'` | Use another component (or a JavaScript module) |
| `when count > 10 { … }` | Runs each time the condition becomes true |
| `watch count { … }` | Runs each time the value changes (`value`, `old`); `watch query after 300ms { … }` waits until it stops changing |
| `every 30 seconds { … }` / `after 2 seconds { … }` | Timers that stop by themselves when the component goes (also `every minute { … }`): never use `setInterval` |
| `on ready { … }` | Lifecycle: `start`, `ready`, `update`, `show`, `hide`, `destroy` |

A line that starts with no keyword is plain JavaScript (`const max = 10`): actions can use it, the view cannot.

```html
state todos = []
state text = ''
derive left = todos.filter((t) => !t.done).length

action add() {
  if (!text.trim()) return
  todos.push({ id: Date.now(), text, done: false })
  text = ''
}

<view>
  <form @submit.prevent={add}>
    <input k-model="text" placeholder="New todo">
  </form>
  <ul>
    {for todo in todos key todo.id}
      <li><input type="checkbox" k-model="todo.done"> {todo.text}</li>
    {empty}
      <li>Nothing yet</li>
    {/for}
  </ul>
  {if left > 0}<p>{left} left</p>{else}<p>All done</p>{/if}
</view>
```

In the view:

- **Values:** `{ expression }` in text and attributes. `disabled={count === 0}` removes the attribute when false.
- **Events:** `@click={add}` or `@click="add(5)"`, with modifiers like `@submit.prevent` and `@keyup.enter`.
- **Directives:** `k-if` / `k-elif` / `k-else`, `k-show`, `k-model` (`.trim` `.number` `.lazy`), and
  `k-each="item in list"` with `k-key`.
- **Loops:** `{for item in list key item.id} … {empty} … {/for}`. Every `{for}` needs its `{/for}`.
- **Conditions:** `{if user} … {elif other} … {else} … {/if}` (or `k-if` on one element). Every `{if}` needs its `{/if}`.
- **Links:** `<kreft-link to="/posts/{post.id}">` (not `<a href>`) between pages.
- **Literal braces:** to show `{ }` as text, write `{ "{ like this }" }` or put the element in `k-skip`.

## Rules that save time

- One page = one file in `frontend/pages/` plus one line in `frontend/routes/web.kreft`.
- Talk to the backend with `api.get/post/put/delete('/api/…')` from a page. Never put a secret or a database query
  in a `.kreft` file: everything in `frontend/` is public.
- Backend code is CommonJS: `const { Route, Model } = require('kreftjs/server')`.
- Change the database only with a new migration (`npx kreft make:migration add_x_to_posts`), never by editing an old one.
- Keep the user's data: never delete `backend/database/*.db`, `backend/storage/` or `.env`.
- When a build or `kreft check` reports a problem, fix the cause in the source file it names.

The full manual is in `frontend/docs/README.md` (and at https://kreftjs.com/docs).
