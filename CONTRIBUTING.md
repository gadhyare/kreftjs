# Contributing to Kreft

Thank you for helping. Kreft is built in the open, for developers everywhere, and every kind of help counts: a bug
report, a clearer sentence in the manual, a test, a translation, a fix or a new feature.

You do not need permission to start, and you do not need an AI tool to take part. If you can read JavaScript, you can
work on Kreft.

## Before you start

- Read [CODE_STANDARDS.md](CODE_STANDARDS.md). Every pull request is reviewed against it.
- Read [ARCHITECTURE.md](ARCHITECTURE.md) for a map of where things live.
- For anything bigger than a small fix, **open an issue first** and say what you want to change and why. Agreeing on
  the idea before the code saves your time.
- Look for issues labelled `good first issue` if you are new.

## Set up

You need Node.js **22.5 or newer** and git.

```bash
git clone https://github.com/gadhyare/kreftjs.git
```

```bash
cd kreftjs && npm install
```

```bash
npm test
```

All tests should pass before you change anything. If they do not, open an issue with the output.

To try your change in a real app, create one with your copy of Kreft:

```bash
node bin/kreftjs.js new ../try-app
```

Then, inside `../try-app`, point it at your copy (`npm install ../kreftjs`) and run `npm run dev`.

## Make a change

1. **Fork** the repository and create a branch from `main`: `fix/watch-at-most`, `feat/router-query`, `docs/install`.
2. **Write a test first** when you fix a bug: it fails before your fix and passes after it.
3. **Keep the change small** and about one thing. Two unrelated fixes are two pull requests.
4. **Keep the copies in step** (see section 7 of [CODE_STANDARDS.md](CODE_STANDARDS.md)). For the runtime that means:

   ```bash
   cp kreftjs.js templates/app/frontend/kreftjs.js && node bin/esm.js
   ```

5. **Update the docs**: `docs/README.md` for users, `templates/app/AGENTS.md` for AI agents, and a line in
   `CHANGELOG.md` under the next version.
6. Run everything:

   ```bash
   node bin/esm.js --check && npm test
   ```

## Commit messages

One line that says what changed for the user, in the form `type(area): what`:

```text
fix(router): replace({ query }) keeps the current page
feat(watch): a longest wait with "at most"
docs(manual): how to deploy to a Node.js host
test(build): a desktop app does not start in a browser
```

Types: `feat`, `fix`, `docs`, `test`, `refactor`, `perf`, `chore`. Add a body when the reason is not obvious.

## Open a pull request

Fill in the pull request template. A good pull request:

- says what problem it solves and how you checked it,
- links the issue it closes,
- contains tests and docs for what it changes,
- passes `npm test`.

A maintainer will review it. Reviews are about the code, never the person. Expect questions and requests for changes;
they are normal and not a rejection.

## Using AI tools

You may use AI tools to help you. You are still the author: you must understand every line you submit and be able to
explain it in the review. Code that follows [CODE_STANDARDS.md](CODE_STANDARDS.md) looks the same whoever wrote it.

## Report a security problem

Do **not** open a public issue for a security problem. Write to the maintainer privately through GitHub's
[private vulnerability reporting](https://github.com/gadhyare/kreftjs/security/advisories/new), with the steps to
reproduce it. You will get an answer, and credit in the release notes if you want it.

## Language

Code, comments, commit messages and the manual are in English. Issues and discussions are welcome in any language,
including Arabic; someone will help translate.

## License of contributions

Kreft is released under the [Elastic License 2.0](LICENSE). By sending a pull request, you agree that your
contribution is released under the same license.

## Code of conduct

Everyone taking part follows the [Code of Conduct](CODE_OF_CONDUCT.md).
