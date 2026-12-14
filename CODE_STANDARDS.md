# Kreft code standards

Kreft is written so that **an ordinary developer can read it, fix it and grow it**. An AI agent can help, but it is
not needed: if a change can only be understood or maintained with an AI in the loop, the change is not finished.

These rules are for everyone who changes Kreft: people and AI agents alike. A pull request is reviewed against them.

Some older parts of Kreft do not meet every rule yet. You do not have to rewrite them. But the code you touch should
be easier to read when you leave than when you came.

---

## 1. Read like English

The code should say what it does in words a reader already knows.

- **Names say what a thing is or does**, in full words: `sectionPieces`, `flushCache`, `isOmitted`. Avoid
  abbreviations (`tmp2`, `cb`, `hndlr`). Loop counters (`i`) and very short lambdas (`(x) => x.id`) are fine.
- **A function's name is a verb when it acts** (`readBody`, `sendFile`), a noun when it returns a value (`routeFiles`), and
  `is…` / `has…` when it answers yes or no.
- **Comments say why**, not what. The code already says what. A comment earns its place when it explains a reason,
  a trap or a decision:

  ```js
  // a screen tall while the page loads, so the footer does not jump (a layout shift)
  main { min-height: 100vh; }
  ```

- Use plain English in comments and messages: short sentences, simple words. Many contributors do not have English as
  their first language.

## 2. No spaghetti

Spaghetti code is code where you must hold many things in your head at once to follow it. Avoid it like this:

- **One function, one job.** If you need "and" to describe it, split it. A function longer than about **40 lines** is a
  sign it does too much; above **80 lines** it needs a reason in the pull request.
- **Shallow nesting.** No more than **3 levels** of `if` / `for` inside each other. Return early instead:

  ```js
  // good
  function tokenOf(req) {
    const header = req.headers.authorization;
    if (!header) return null;
    if (!header.startsWith('Bearer ')) return null;
    return header.slice(7);
  }
  ```

- **One decision per line.** Do not pack several conditions, assignments and calls into one long line or one long
  `? :` chain. Keep a line under about **120 characters**.
- **No hidden state.** A function gets what it needs as arguments and gives its result back. Module-level variables
  that many functions change are allowed only when unavoidable (a cache, a registry), and need a comment saying who
  changes them.
- **Data over branches.** When many cases differ only in values, write a table (an object or array) and one small
  function that reads it, not a long `if / else if` ladder. `bin/release.js` builds its steps as data for this reason.
- **No clever tricks.** Choose the plain way over the short way. `x != null` is fine; chained `&&`/`||` that hide
  control flow are not.

## 3. Errors that help

Every error message is written for a person who has to act on it.

- **Say what went wrong, and what to do next.**

  ```text
  APP_KEY is not set. Make one with `npx kreft key:generate --show` and add it as APP_KEY=base64:… to .env.
  ```

- **Name the thing**: the file, the line, the setting, the route. "Invalid input" helps nobody.
- **Users vs. developers.** In production, a visitor sees a short, safe message (no file paths, stack traces or
  settings). The developer sees the details in the terminal or the log, and in development mode.
- **Never swallow an error silently.** If you catch one on purpose, write why in a comment (`catch (_) { /* the file
  is gone: no line number */ }`).

## 4. Small, few dependencies

- The browser runtime (`kreftjs.js`) has **no dependencies**. Keep it that way.
- The CLI and backend use Node.js built-ins first. A new npm dependency needs a reason in the pull request: what it
  does that a small piece of our own code cannot, its size, its license and who maintains it.
- Optional heavy tools (Electron, Capacitor, a database driver) are loaded only when the feature that needs them runs.

## 5. Safe by default

- Escape everything that goes into HTML. Use `cleanHtml` for HTML that must stay HTML.
- Validate input on the server, never only in the browser. Links stored from users accept only `http://` and
  `https://` (the `url` rule).
- Read JSON from requests through `bin/safe-json.js` (it drops `__proto__` and similar keys).
- Development-only features (DevTools, the error inspector, test pages) must never reach a production build.
- Secrets live in `.env`, never in the code, the build output or a log.
- A security fix comes with a test in `test/` that fails without the fix.

## 6. Tests

- Every bug fix comes with a test that fails before the fix and passes after it.
- Every new feature comes with tests for its normal use and for its errors.
- Tests run with Node's own runner: `npm test`. A new test file must be added to the `test` script in
  `package.json`, or it will not run.
- A test name is a sentence that says what must be true:
  `test('a watch with "at most" runs after the longest wait even while the value keeps changing', …)`.

## 7. Keep the copies in step

Some files are generated from others. Change the source, then regenerate:

| You changed           | Then run / copy                                                                                    |
| --------------------- | -------------------------------------------------------------------------------------------------- |
| `kreftjs.js`          | `cp kreftjs.js templates/app/frontend/kreftjs.js` and `node bin/esm.js` (writes `kreftjs.mjs` and the exports in `kreftjs.d.ts`) |
| a public API          | its types in `kreftjs.d.ts` / `server.d.ts`, and their copies under `templates/app/`               |
| `kreftjs.js` or `templates/integrations/laravel/public/js/kreft-bridge.js` | nothing: their minified copies (`*.min.js` in `templates/integrations/laravel/public/js/`) are not in git, and `npm pack` writes them (`scripts/minify-runtime.js`). To try one in a checkout, run that script |
| a feature users see   | the manual (`docs/README.md`), the agent guide (`templates/app/AGENTS.md`) and `CHANGELOG.md`      |
| `.kreft` syntax       | the editor grammars in `editors/` (at least `editors/vscode/syntaxes/kreftjs.tmLanguage.json`)    |

`node bin/esm.js --check && npm test` must pass before a pull request is merged.

## 8. Compatibility

- Kreft runs on **Node.js 22.5 or newer** and in current browsers. Do not use a feature older targets lack without a
  fallback.
- Do not break an app that works today. If a change must break something, it says so in `CHANGELOG.md` with the way to
  update the app.

## 9. Written for the world

- Code, comments, commit messages and the manual are in **English**, so every contributor can read them.
- Text that an app's visitors see goes through Kreft's translations (`bin/lang.js` and the app's `lang/` files), so
  it can be shown in their language.
- Issues and discussions are welcome in any language; a maintainer or a contributor will help translate.
