## What this changes

<!-- One or two sentences: the problem, and what this pull request does about it. -->

Closes #

## How I checked it

<!-- The test you added, and anything you tried by hand (a page, a command, a platform). -->

## Checklist

- [ ] It follows [CODE_STANDARDS.md](../CODE_STANDARDS.md): small functions with one job, clear names, no deep nesting.
- [ ] Error messages say what went wrong and what to do next.
- [ ] A test in `test/` covers it (and the new file is in the `test` script in `package.json`).
- [ ] The copies are in step: `cp kreftjs.js templates/app/frontend/kreftjs.js && node bin/esm.js` (if the runtime changed).
- [ ] The docs are updated: `docs/README.md`, `templates/app/AGENTS.md`, `CHANGELOG.md`.
- [ ] `node bin/esm.js --check && npm test` passes.
- [ ] I understand every line of this change and can explain it in the review.
