// Small, careful edits to a Laravel for Go app's own .go files, for `kreft init laravel` (laravel-go.js) and
// `kreft init laravel --auth` (laravel-go-auth.js). Each edit writes Go the way gofmt keeps it, so `gofmt -l` and the app's
// CI stay quiet, and returns null when the file is not in the shape a new app has: the caller then says what to add by hand.
'use strict';

const fs = require('fs');
const path = require('path');

const readText = (file) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '');

// The module path the app's own packages are imported under (`module app` makes the helper `app/kreft`).
function modulePath(root) {
  const match = /^module\s+(\S+)/m.exec(readText(path.join(root, 'go.mod')));
  return match ? match[1] : 'app';
}

// Turns `import laravel "go.laravel.com"` into an `import ( … )` block, so withImport can add to it.
function withImportBlock(source) {
  if (/^import \(/m.test(source)) return source;
  return source.replace(/^import (\S+(?: "[^"]+")?)\n/m, (_, spec) => `import (\n\t${spec}\n)\n`);
}

// Adds an import to the `import ( … )` block, the way gofmt keeps it: inside the group of the same module (the app's own,
// or go.laravel.com) in alphabetical order, or as a new group at the end. An import that is there already is kept.
// Returns null when the file has no import block.
function withImport(source, importPath) {
  const block = /^import \(\n([\s\S]*?)^\)/m.exec(source);
  if (!block) return null;
  if (block[1].includes(`"${importPath}"`)) return source;
  const lines = block[1].split('\n').slice(0, -1);
  const line = `\t"${importPath}"`;
  const ownPrefix = `\t"${importPath.split('/')[0]}/`;
  const ownLines = lines.map((text, index) => ({ text, index })).filter(({ text }) => text.startsWith(ownPrefix));
  if (ownLines.length) {
    const after = ownLines.find(({ text }) => text > line);
    const position = after ? after.index : ownLines[ownLines.length - 1].index + 1;
    lines.splice(position, 0, line);
  } else {
    lines.push('', line);
  }
  const start = block.index + 'import (\n'.length;
  return source.slice(0, start) + lines.join('\n') + '\n' + source.slice(start + block[1].length);
}

// Puts `calls` (lines of Go, without the tab) first in the body of the function `signature` matches, whose first parameter
// is named in the match: withCallsFirst(src, /^func Web\((\w+) \*routing\.Router/m, (route) => [`accounts.Routes(${route})`]).
function withCallsFirst(source, signature, calls) {
  const match = signature.exec(source);
  if (!match) return null;
  const bodyStart = source.indexOf('{\n', match.index);
  if (bodyStart < 0) return null;
  const lines = calls(match[1]).map((call) => `\t${call}\n`).join('');
  const at = bodyStart + 2;
  return source.slice(0, at) + lines + '\n' + source.slice(at);
}

// Adds a field to a struct before the field named `before`, lined up the way gofmt lines up that field:
// withStructField(src, 'User', 'Password', 'IsAdmin', 'bool', '`json:"is_admin"`').
function withStructField(source, struct, before, name, type, tag) {
  const body = new RegExp(`^type ${struct} struct \\{\\n([\\s\\S]*?)^\\}`, 'm').exec(source);
  if (!body) return null;
  const neighbour = new RegExp(`^(\\t${before}\\s+)(\\S+\\s+)(\`.*)$`, 'm').exec(body[1]);
  if (!neighbour) return null;
  const nameWidth = neighbour[1].length - 1;
  const typeWidth = neighbour[2].length;
  const field = `\t${name.padEnd(nameWidth)}${type.padEnd(typeWidth)}${tag}\n`;
  const at = body.index + body[0].indexOf(neighbour[0]);
  return source.slice(0, at) + field + source.slice(at);
}

// Appends an item to the slice literal `declaration` opens (`var All = []db.Migration{`), before its closing brace.
// The declaration must end its line, as in a new app: a list written on one line (`var All = []X{}`) has no `\n}` of
// its own, and the item would land in the next function.
function withSliceItem(source, declaration, item) {
  const start = source.indexOf(declaration);
  if (start < 0) return null;
  if (source[start + declaration.length] !== '\n') return null;
  const close = source.indexOf('\n}', start);
  if (close < 0) return null;
  return source.slice(0, close + 1) + `\t${item}\n` + source.slice(close + 1);
}

module.exports = { readText, modulePath, withImportBlock, withImport, withCallsFirst, withStructField, withSliceItem };
