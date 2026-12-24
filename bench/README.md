# Benchmarks for Kreft's list rendering

Two tools, both for developers of Kreft (nothing here is published to npm).

## 1. js-framework-benchmark (the public benchmark)

`js-framework-benchmark/kreft/` is Kreft's implementation of
[krausest/js-framework-benchmark](https://github.com/krausest/js-framework-benchmark). It is **not** submitted to that project.

```bash
git clone --depth 1 https://github.com/krausest/js-framework-benchmark.git
cp -R bench/js-framework-benchmark/kreft js-framework-benchmark/frameworks/keyed/kreft
cd js-framework-benchmark
(cd server && npm ci --ignore-scripts)                    # scripts of third-party packages are not needed
(cd webdriver-ts && npm ci --ignore-scripts && npx tsc)
(cd frameworks/keyed/kreft && KREFT_CLI=/path/to/kreftjs/bin/kreftjs.js \
  ESBUILD_DIR=/folder/with/node_modules/esbuild npm run build-prod)   # needs esbuild
(cd server && npm start) &                                # http://localhost:8080
cd webdriver-ts
node dist/benchmarkRunner.js --headless true --runner puppeteer \
  --chromeBinary "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
  --framework keyed/kreft keyed/vanillajs keyed/vue keyed/svelte \
  --benchmark 01_ 02_ 03_ 04_ 05_ 06_ 07_ 08_ 09_ --count 8
```

If the puppeteer runner fails with `Requesting main frame too early` (this upstream runner launches Chrome with `headless: false`
plus `--headless=new`, which trips a puppeteer target-attachment race), use `--runner playwright` and point `--chromeBinary` at
Playwright's Chrome for Testing (e.g.
`~/Library/Caches/ms-playwright/chromium-*/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`).
The results above were re-checked this way on 2026-11-05 (Chrome for Testing 153, 8 iterations): Kreft's geomean was
1.62x vanilla vs 1.58x in the table, and per-benchmark medians were within the usual run-to-run spread.

`KREFT_RUNTIME=/path/to/old/kreftjs.js` builds the app with another runtime, to compare two versions of Kreft (copy the folder as
`kreft-before`, change `name` in its `package.json`, and give it its own `package-lock.json`).

### Result of the run on 2026-11-05

Chrome 156 headless, Apple M5, the runner's CPU throttling, 8 iterations, median of the "total" time in ms (lower is better).
Vue 3.5.39, Svelte 5, Preact 11, React 19. Kreft 0.0.19-beta: "before" is the runtime before the list-rendering work, "after" is the
current one (row plans, batch insertion, minimal moves, selector classes, minified runtime).

| Benchmark | vanilla | Svelte | Vue | Preact | React | Kreft before | Kreft after |
|---|---|---|---|---|---|---|---|
| 01 create 1,000 rows | 33.9 | 36.9 | 40.7 | 42.3 | 42.7 | 78.3 | 51.0 |
| 02 replace 1,000 rows | 36.2 | 40.5 | 44.2 | 48.8 | 49.3 | 84.6 | 51.8 |
| 03 update every 10th row | 17.6 | 19.5 | 22.3 | 35.8 | 26.1 | 22.0 | 20.6 |
| 04 select a row | 5.2 | 8.2 | 6.8 | 22.2 | 9.0 | 21.7 | 5.3 |
| 05 swap two rows | 19.9 | 22.4 | 23.0 | 36.8 | 157.5 | 169.3 | 27.1 |
| 06 remove a row | 17.2 | 17.9 | 21.1 | 25.4 | 19.1 | 24.0 | 21.9 |
| 07 create 10,000 rows | 353.0 | 382.6 | 409.9 | 459.1 | 594.2 | 816.4 | 510.4 |
| 08 append 1,000 rows | 39.0 | 42.9 | 45.9 | 51.6 | 49.3 | 100.8 | 64.0 |
| 09 clear | 14.9 | 17.9 | 20.4 | 24.4 | 28.4 | 38.5 | 23.3 |
| **Geometric mean vs vanilla** | 1.00 | 1.15 | 1.23 | 1.69 | 1.75 | 2.58 | **1.36** |

The "select a row" result comes from a special case: a class binding written as `class={a === row.key ? 'x' : 'y'}` on a simple
row. One watcher follows `a`, and a row is told only when its own key is the old or the new value, so a selection touches two rows,
not a thousand. Other ways of writing the same thing still evaluate in every row.

What is left: creating and appending many rows are still clearly behind Vue and Svelte (the rows are bound one effect per
binding). Summed over the nine benchmarks, Kreft's time above vanilla fell from 819 ms to 239 ms.
(An earlier run of the same suite, before the row plans, gave a geomean of 1.58 for Kreft; the re-check described above was of
that earlier version.)

Limits: one machine, one browser, 8 iterations (the project's default is 15), CPU benchmarks only (no memory, startup or size runs),
and the Kreft app was written by the Kreft team, not reviewed upstream. These are local numbers, not published results.

### Memory (run on 2026-12-15)

The runner's memory benchmarks: `--benchmark 21_ 22_ 25_ --count 10` with `--runner playwright` and Chrome for Testing 153
(headless, Apple M5). Each sample is a fresh browser; after a forced garbage collection the page's
`performance.measureUserAgentSpecificMemory()` is read, which counts the JavaScript heap, the DOM and the scripts' source.
Median in MB, lower is better. Vue 3.5.39, Svelte 5.42.1, Solid 1.9.3, Preact 11 (hooks), React 19.2 (hooks).

"Kreft built" is the benchmark app made by `kreft build` (precompiled expressions, the minified runtime of about 185 KB).
"Kreft in browser" is the same app with no build step: the page loads `App.kreft` and the runtime compiles it, as in
`kreft dev`. Build it with `KREFT_IN_BROWSER=1 npm run build-prod` in a copy of the folder with its own `name`.
"0.1.18" is the runtime as published; "first round" is the runtime after the memory work described below (the
second round, further down, has newer numbers).

| Benchmark | vanilla | Solid | Svelte | Preact | Vue | React | Kreft built 0.1.18 | Kreft built, first round | Kreft in browser 0.1.18 | Kreft in browser, first round |
|---|---|---|---|---|---|---|---|---|---|---|
| 21 ready memory | 1.02 | 1.08 | 1.11 | 1.08 | 1.33 | 1.61 | 1.59 | 1.61 | 1.75 | 1.75 |
| 22 run memory (1,000 rows) | 2.30 | 3.17 | 3.37 | 3.83 | 4.41 | 4.93 | 6.15 | **4.26** | 6.32 | **4.42** |
| 25 create and clear 1,000 rows, 5 times | 1.15 | 1.28 | 1.48 | 1.31 | 1.70 | 2.49 | 2.25 | 2.23 | 2.40 | 2.37 |

The spread between samples was 0.04 MB or less (standard deviation). Compiling `App.kreft` in the browser costs about
0.15 MB more than a built app, at every step.

What the numbers say, plainly:

- **After loading (ready)**, Kreft is the heaviest with React. The runtime is one file with the router, stores, the API
  client, validation, i18n, the theme and the `.kreft` compiler, and the browser keeps its source and the compiled code
  of everything that runs at start-up. Vanilla, Solid, Svelte and Preact ship only what the app uses. The work below did
  not change this number; only a smaller runtime (for example a build that leaves out the in-browser compiler and what
  the app does not use) would.
- **With 1,000 rows (run)**, Kreft went from the heaviest of these to the middle: now lighter than Vue and React.
  Vanilla JS, Solid and Svelte are still clearly lighter, and Preact a little: they make one or two objects per
  binding, while Kreft's rows go through proxies, with a Set per key a row reads and an effect object per binding.
  Kreft cannot beat vanilla JS, Solid or Svelte on memory without becoming a compiler that writes plain DOM code,
  which is a different design.
- **After clearing**, the rows are freed (a heap snapshot finds none of their objects), but Kreft stays 0.6 MB above
  "ready", more than Vue (0.4) and Solid (0.2). What stays is code the browser compiled while the rows were made (about
  370 KB) and the tables of the runtime's WeakMaps (`targetMap`, `reactiveMap`), which grew to 1,000 entries and are not
  made smaller when their entries go. This work did not change it; it is the next thing to look at.
- **So "less memory than any framework" is not reached, and not reachable with this design.** Kreft is now lighter than
  Vue and React with rows on the page, and as heavy as React after loading.

More of Kreft, measured the same way with a small Playwright script (3 samples each, median in MB):

| Kreft built | 0.1.18 | first round |
|---|---|---|
| 10,000 rows | 44.13 | 24.91 |
| 1,000 rows, then "update every 10th row" 5 times | 6.20 | 4.31 |
| "create 1,000 rows" 5 times | 6.53 | 4.58 |

What changed in `kreftjs.js` for these numbers, all of it per row of a list:

- Dependencies: a row made seven Sets and now makes three. Reading the `__v_isRef` flag (every `isRef` check on a
  reactive object), the `$d` helper of text bindings (a parameter, but `with ($s)` asked the scope first) and each index of
  the list's array no longer subscribe; a `{for}` depends on its array once (`ARRAY_ITERATE_KEY`).
- An effect keeps its dependencies in an array of exactly the right size (an array grown by `push` reserves 17 places).
- A scope makes its lists of clean-ups, children and effects only when it needs them; effects are chained through
  `previousInScope` instead of an array.
- Rows share code instead of making closures: blocks (`Block`), bindings (`RenderEffect`, `PlannedTextEffect`), events
  without modifiers (`PlainEventListener`), selector classes (`SelectorSubscription`, merged into `SelectorEffect` in
  the second round) and one proxy handler per list scope. In this benchmark a row made seventeen closures, and now makes
  two.
- Rows are cloned from a copy of the template without the attributes they bind, so the browser shares the attribute
  storage of the clones instead of giving each row its own copy.
- Blank text between the cells of a table row template is dropped. A table does not draw it (CSS that makes cells
  inline blocks does: see the CHANGELOG), but it cost five text nodes per row
  here (about 430 KB for 1,000 rows).

Not done in this round: events were still one browser listener per row, each row still had two Maps of dependencies,
and the size of the runtime sets "ready". The second round (below) took up the first two.

`bench/regression/snap.js` (below) gave identical snapshots for 0.1.18 and the new runtime.
Speed did not suffer: in a CPU run (8 samples, same machine), creating 1,000 rows took 40.8 ms instead of 46.2,
10,000 rows 447.9 ms instead of 497.0, swapping two rows 25.5 instead of 27.8, and clearing 18.3 instead of 21.8.

### Memory, second round (run on 2026-12-16)

The same runner and settings, with Chrome for Testing 1243 on macOS 27.4. Vanilla JS and the runtime of the first round
were measured again in the same session, so the three columns compare like with like. Median in MB of 10 samples, standard
deviation 0.035 MB or less.

| Benchmark | vanilla | Kreft built, first round | Kreft built, now |
|---|---|---|---|
| 21 ready memory | 1.06 | 1.62 | 1.62 |
| 22 run memory (1,000 rows) | 2.30 | 4.27 | **4.09** |
| 25 create and clear 1,000 rows, 5 times | 1.16 | 2.25 | 2.23 |

What changed in `kreftjs.js`, per row of a list:

- **One listener for the list.** A plain event of a row (`@click="select(row.id)"`, no modifier) is kept on its element
  under a symbol, and the element the rows go into listens once per event type, in the capture phase (`shareRowEvent`,
  `dispatchSharedEvent`). The benchmark's rows had two listeners each. Handlers still run before those of the list's
  element and its parents, `stopPropagation()` still stops them, and `event.currentTarget` is still the row's element.
- **One object for a selector class.** The effect behind `class={selected === row.id ? 'danger' : ''}` is also the row's
  place in the shared selector (`SelectorEffect`), instead of an effect, a closure, a subscription and a clean-up.
- **No Map per reactive object.** Its dependencies are kept in a small prototype-less object (`DepsByKey`); a row had
  two Maps (its variables and its item).
- **One object for an element's class parts** (`element._cls`), instead of two.

Heap snapshots counted about 0.5 MB less for 1,000 rows; the runner's number fell by 0.18 MB. The difference is in the
listeners: most of their cost is in the browser's own structures, which `measureUserAgentSpecificMemory()` does not count
the same way as a heap snapshot.

What is left, plainly:

- **Ready (0.56 MB above vanilla)** is the runtime itself: the browser keeps its source (about 190 KB), and compiles the
  code that runs while the runtime starts and draws the first view (about 150 KB), plus its names and strings. A
  prototype that let esbuild drop everything the benchmark app does not call left 149 KB of 189 KB and saved 75 KB:
  the template compiler reaches nearly all of the runtime, because Kreft reads its templates in the browser. Getting
  near Solid or Svelte here takes a build that turns templates into DOM code, so that the browser gets no compiler.
- **Run (1.8 MB above vanilla)**: each row still has three proxies, three Sets of dependencies and an effect object per
  binding, about 850 bytes of JavaScript objects.
- **After clearing (1.07 MB above vanilla)**: about 300 KB is code the browser compiled while the rows were made, and
  about 260 KB is the tables of `targetMap` and `reactiveMap`. V8 does not make a WeakMap's table smaller when the
  garbage collector removes its entries, so after 5,000 rows the two tables keep room for 16,384 entries each
  (131 KB). Avoiding that means keeping these on the objects themselves, which changes users' objects; not done.

Speed, from the runner's CPU benchmarks in the same session (8 samples, median in ms, first round / now): create 1,000
rows 41.7 / 40.9, replace 46.9 / 45.3, update every 10th row 21.1 / 22.0, select 5.2 / 5.3, swap 26.7 / 25.9, remove one
23.1 / 22.5, create 10,000 rows 474.4 / 450.6, append 1,000 56.6 / 54.4, clear 19.2 / 20.6. Clearing was run again
with 20 samples: 18.85 / 19.45 ms, so clearing 1,000 rows is about 0.6 ms (3%) slower; the rest is the same or faster
(the spread between samples is 0.5 to 2 ms, up to 15 ms for 10,000 rows).

`bench/regression/snap.js` gave identical snapshots (136) for the first round's runtime and this one.

## 2. Regression test for the list renderer

`regression/snap.js` renders about 100 list situations (keyed and unkeyed lists, moves, big shuffles, nested lists, root `k-if`,
several roots, tables, components with slots, animations, clearing) and prints the HTML after every step.
Run it with the old and the new `kreftjs.js` and compare the files; they must be identical.

```bash
npm i puppeteer-core
node bench/regression/snap.js old/kreftjs.js > old.json
node bench/regression/snap.js kreftjs.js     > new.json
cmp old.json new.json && echo identical
```

Without puppeteer-core, the scenarios (the `String.raw` text in `snap.js`) can be run in any page that has loaded the runtime,
for example with Playwright: `page.evaluate('(async () => { ' + scenarios + ' })()')`.

One difference is allowed: clearing a whole list in a table or list removes the blank text around it. The snapshots ignore the
white space between tags for that reason.

## 3. The server: requests a second

`server/run.js` starts `kreft serve` in production mode on the small app in `server/app/` (200 routes, a SQLite table of 1,000
posts), and asks each route for a few seconds over 64 connections. It needs nothing installed and takes about 20 seconds.

```bash
node bench/server/run.js                                             # 3 seconds per route
KREFT_CLI=/path/to/other/bin/kreftjs.js node bench/server/run.js     # another version of Kreft
```

Run on 2026-12-24 (Apple M5, Node.js 24.18, 2 to 3 seconds per route), in requests a second, higher is better. "Rust" is a
small server written by hand with axum and rusqlite, limited to one thread; it is not in this repository.

| Route | Kreft 0.1.20 | Kreft now | Rust, one thread |
|---|---|---|---|
| a plain route | 51,100 | 48,000 to 52,100 | 100,700 |
| with a middleware | 9,900 | 42,300 to 50,800 | 95,700 |
| one model by id | 12,200 | 21,200 to 21,700 | 47,200 |
| 20 rows | 13,800 | 15,700 to 18,600 | 27,100 |

Node's own HTTP server with no framework answers about 69,700 on the same machine. Kreft runs on it, so one Kreft process cannot
pass that number.

Limits: one machine, and the load generator runs on it too; a run differs from the next by 10% or more. The Rust server does less
than Kreft (no security headers, no models, no global middleware; its "middleware" route has none) and was asked over 192
connections instead of 64, so read that column as a rough distance, not as a contest.

### Several copies: `kreft serve --workers`

`WORKERS=4 LOADERS=4 node bench/server/run.js`. Run on 2026-12-24 on the same machine (10 cores), 2 seconds per route over 128
connections, in requests a second:

| Route | 1 copy | 2 copies | 4 copies |
|---|---|---|---|
| a plain route | 55,400 | 67,100 | 117,700 |
| with a middleware | 53,100 | 71,600 | 123,200 |
| one model by id | 24,300 | 41,600 | 58,600 |
| 20 rows | 17,000 | 32,700 | 50,100 |

The load generator takes four cores of the same machine, so more copies than this could not be measured fairly here. These routes
only read; SQLite lets one copy write at a time, so an app that mostly writes gains less.
