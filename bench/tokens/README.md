# Tokens: the same apps in Kreft, React, Vue and Svelte, and a whole feature in Kreft, Next.js and Nuxt

How much code an AI agent writes, and reads back, for the same apps: five small components (`apps/`), and one whole
feature with a database, an API, pages and sign-in (`fullstack/`). Fewer tokens means a cheaper and faster agent, and less
room for mistakes.

```bash
node bench/tokens/count.js          # the tables
node bench/tokens/count.js --json   # the numbers
```

## The result

| App | Kreft | React | Vue | Svelte |
|---|---:|---:|---:|---:|
| counter | 45 | 76 | 76 | 56 |
| todos | 199 | 328 | 242 | 227 |
| search | 165 | 391 | 280 | 335 |
| refresh | 76 | 157 | 141 | 112 |
| shared | 76 | 125 | 109 | 121 |
| **Total** | **561** | **1077** | **848** | **851** |

React takes 1.92 times Kreft's code tokens, Vue 1.51 times and Svelte 1.52 times.

## The apps

1. **counter**: a count and its double.
2. **todos**: add, tick, remove, how many are left, and a line when the list is empty.
3. **search**: posts from the server with loading, an error and a retry button, and a search box that asks again once the
   typing has stopped for 300 ms.
4. **refresh**: numbers from the server, loaded again every 30 seconds, stopping when the component goes.
5. **shared**: a layout that shares a theme with a button inside it, which changes it.

## How it is fair

- Each version is written the way that framework's own documentation writes it (React function components and hooks,
  Vue 3 `<script setup>`, Svelte 5 runes), with no extra library on any side (no React Query, no VueUse), since an agent
  starting a project uses what the framework gives.
- Each version does the same work, including the cleanup (a timer cleared, a request cancelled) that Kreft does by itself.
- The Kreft versions are checked: `kreft check` finds no problem, and the test suite mounts each one and uses it.

## What is counted

**Code tokens**: names, numbers, strings, operators and brackets, the way a parser splits code, comments left out. This is a
close stand-in for what a model reads; no model company's tokenizer is used, so anyone can check the numbers. The table also
gives lines and an estimate of model tokens (characters / 4).

## A whole feature: categories, in Kreft, Next.js and Nuxt

`fullstack/categories/` is the same feature three times, with a database, an API, pages and sign-in:

1. **auth**: register (name, email, password and its confirmation), log in, log out, a dashboard only signed-in users can
   open, and a menu that shows who is signed in. Signed-out visitors are sent to `/login`; the API answers them 401.
2. **categories**, the whole stack: a migration, a seeder (5 categories with 3 under each), a factory, a model with a parent
   and its subcategories, an API (list, one, create, update, delete), and pages: the list, the detail (parent and
   subcategories), and one form for new and edit that shows the server's message under each field.
3. **validation and slug**: a name (required, up to 100), a slug that is optional (made unique from the name when empty, kept
   on an edit, otherwise checked for letters, numbers, dashes and taken ones), a status (active or hidden), a parent that must
   exist and cannot be the category itself.
4. **filters**: search by name (300 ms after the typing stops), status, parent (any, none, or one), sort (newest, oldest,
   name A–Z and Z–A) and pages of 10, all kept in the address (`?q=&status=&parent_id=&sort=&page=`; `parentId` in
   Next.js and Nuxt), so a list can be shared and the back button works. A filter that changes goes back to page 1.

| Part | Kreft | Next.js | Nuxt |
|---|---:|---:|---:|
| auth | 668 | 1207 | 1237 |
| migration | 111 | 0 | 0 |
| seeder | 80 | 95 | 95 |
| factory | 85 | 70 | 70 |
| model | 62 | 138 | 114 |
| api | 318 | 797 | 785 |
| pages | 1343 | 1577 | 1370 |
| filters | 602 | 761 | 557 |
| **Total** | **3269** | **4645** | **4228** |
| Files | 14 | 24 | 26 |
| Lines | 359 | 540 | 488 |

Next.js takes 1.42 times Kreft's code tokens, Nuxt 1.29 times. Kreft is not shorter in every part: Prisma writes the
migration from the model (0 tokens), so its model and migration together are shorter than Kreft's; the factory is shorter
with faker; Nuxt's filters are a little shorter, and both others write a shorter detail page (`category.data.name` in a
Kreft `load` against `category.name`). Kreft saves the most in auth and in the API.

### The stacks

- **Kreft**: a project from `kreft new` (its sign-in and register API, sessions and users table), then
  `npx kreft make:model Category --all`, with the generated files filled in.
- **Next.js 15**, App Router, JavaScript: Auth.js (`next-auth` v5) with email and password (Credentials) and a JWT
  session; `middleware.js` keeps signed-out visitors out. Server actions for register, log in and log out; route handlers
  for the API; server components read the database for the pages; client components for the filters, the form and delete.
- **Nuxt 4**, JavaScript: `nuxt-auth-utils` (a sealed cookie session, `hashPassword`, `useUserSession`), a route middleware
  for the pages and a server middleware for the API; server routes for the API; `useFetch` in the pages.
- Next.js and Nuxt both use **Prisma** (the ORM most used with either), on SQLite like Kreft, `zod` for validation,
  `slugify` for slugs, `bcryptjs` (Next.js) for passwords and `@faker-js/faker` for the factory.

### How it is fair

- The same features, the same texts on the pages, the same plain markup (no CSS, no UI library) in all three. Libraries
  are used where the framework has nothing of its own (auth, ORM, validation); no helper library for the UI (no
  `use-debounce`, no VueUse).
- **Counted**: every file each app adds, in full, including what a generator wrote into it. Where an app adds lines to a
  file the starter made (`routes/api.js` and `routes/web.kreft` in Kreft), only those lines are in the folder.
- **Not counted, on any side**: what the starter or a tool writes without being touched (Kreft: `kreft new`'s sign-in and
  register API, its users table and `App.kreft`; Next.js and Nuxt: `jsconfig.json`, `package.json`, Prisma's generated
  migration), and the one line that runs the seeder (`this.call(CategorySeeder)` in Kreft, `"prisma": { "seed" }` in
  `package.json`). The login and register pages that `kreft new` writes are counted anyway, rewritten with the same
  features as the others, so the result is not won by a generator.
- Kreft's sign-in API does more than the code counted for Next.js and Nuxt (a limit of 6 tries a minute, CSRF tokens),
  and the others' would need more code to match it; that is not counted against them.
- `parts.json` puts each file in a part; a comment `part: filters` … `/part` moves a piece of a file to another part
  (comments are not counted). `count.js` stops on a file with no part, so nothing is left out.

### How it was checked

- **Kreft**: `kreft check` finds no problem (the test suite runs it in a project made around the app). It was also run in a
  project from `kreft new`: the migration and the seeder ran, and in the browser: register, log in (and a wrong password),
  log out, the dashboard sending a signed-out visitor to `/login`, every filter, the pages, create (with a slug made from the
  name), edit, delete, and from the API: a taken slug, a parent that is the category itself or does not exist, a wrong
  status (422 each), an unknown id (404), signed out (401).
- **Next.js and Nuxt**: each was installed (Next.js 15, next-auth 5 beta, Nuxt 4, nuxt-auth-utils 0.6, Prisma 6), Prisma
  wrote and ran the migration, the seeder ran, `next build` and `nuxt build` passed, and the same checks as Kreft's were
  made in the browser and on the API, with the same results.

## What it does not show

The reading an agent does to find its way around a project (for that, see `kreft map --json`), and how often each version
is right the first time. A test with real agents building the same feature in each framework would measure the whole cost.

## A small code editor: Kreft, Next.js and Nuxt

`editor/` has the same small code editor in the three frameworks (textarea with line numbers, language, save to
localStorage, download, reset and a theme toggle). Run `node bench/tokens/editor/count.js`. Kreft and Next.js tie at
1,563 code tokens; Nuxt uses 1,506. See `editor/README.md` for the full table and what was checked.

## A mobile app: Kreft (Expo target) and React Native with Expo Router

`expo/` has the same small phone app twice: Kreft compiled with `kreft build --target expo`, and React Native written by
hand with Expo Router. Run `node bench/tokens/expo/count.js` (`--json` for the numbers).

1. **shell**: two bottom tabs with icons (List, Posts) and a details screen opened from a row.
2. **list**: a shopping list kept on the device after a restart: add (button or the keyboard's return key), tick, remove,
   how many are left, and a line when it is empty.
3. **posts**: posts from the server, with loading, an error and a retry button, a search that asks again 300 ms after the
   typing stops, pull to refresh, and a tap on a row that opens it.
4. **detail**: one post from its id in the address (`/posts/:id`), with loading and an error.

| Part | Kreft | React Native |
|---|---:|---:|
| shell | 99 | 187 |
| list | 205 | 608 |
| posts | 189 | 517 |
| detail | 116 | 254 |
| **Total** | **609** | **1566** |
| Files | 5 | 5 |
| Lines | 68 | 160 |
| Model tokens (chars / 4) | 487 | 1274 |

React Native takes 2.57 times Kreft's code tokens. The React Native version is written the way the Expo docs write it
(function components and hooks, `StyleSheet`, `FlatList`, `@react-native-async-storage/async-storage` for the device store,
`expo-router` `Stack`, `Tabs`, `Link` and `useLocalSearchParams`), with no state or data library, and with the same
cleanup Kreft does by itself (the debounce timer cleared, a request cancelled when the search changes).

What the numbers do not show, in both directions:

- **React Native does more in a few places, for no extra code**: `FlatList` renders only the rows on screen, where a Kreft
  `{for}` renders every row; the `Stack` gives the details screen a native header with a title, the iOS swipe back and the
  Android back button, where the Kreft page has a Back button only and the bottom bar stays visible on it.
- **Kreft's code is checked, and was used, but not on a phone**: `kreft check` and `kreft expo:check --strict` pass with no
  problem. Before 0.1.13 several of these lines compiled for Expo without working (a form's submit, a checkbox in a row, the
  `{empty}` line, a list changed with `push` never saved, `watch … after 300ms`, a `load` that asks again, `posts.error.message`).
  In 0.1.13 the compiled app was mounted with React 19 and react-dom, `react-native` replaced by plain elements, and used:
  every one of those works, as do Android's back button and a keyed details screen. That run is not a phone or a simulator,
  and `FlatList`'s virtualization and the native stack above are still things the Kreft version does not have.
