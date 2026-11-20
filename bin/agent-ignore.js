'use strict';
/*
 * .ignore: Kreft's own files in a project (frontend/kreftjs.js, its .d.ts, backend/server.d.ts: about 115,000 tokens)
 * are left out of searches. ripgrep, and the AI agents that search with it (Claude Code, Cursor, Codex…), read .ignore
 * as well as .gitignore, so a search for `route` finds the app's code, not a thousand lines of the framework. The
 * browser, the build and git are not affected, and the files can still be opened by name.
 * Written by `kreft new` and `kreft update`; lines the person added are kept.
 */
const fs = require('fs');
const path = require('path');

const HEADER = "# Kreft's own files: left out of searches (ripgrep and AI agents read this file). Never edit them.";

// adds what is missing to <project>/.ignore; `files` are paths in the project. Returns the lines it added.
function ensureIgnore(project, files) {
  const file = path.join(project, '.ignore');
  let text = '';
  try { text = fs.readFileSync(file, 'utf8'); } catch (_) { /* none yet */ }
  const have = new Set(text.split(/\r?\n/).map((l) => l.trim()));
  const lines = files
    .map((f) => '/' + path.relative(project, f).split(path.sep).join('/'))
    .filter((l) => !l.startsWith('/..') && !have.has(l));
  if (!lines.length) return [];
  const add = (have.has(HEADER) ? [] : [HEADER]).concat(lines);
  const sep = !text ? '' : text.endsWith('\n') ? '\n' : '\n\n';
  fs.writeFileSync(file, text + sep + add.join('\n') + '\n');
  return lines;
}

module.exports = { ensureIgnore, HEADER };
