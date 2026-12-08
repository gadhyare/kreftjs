// Small, careful edits to a Laravel for Rust app's own files, for `kreft init laravel` (laravel-rust.js) and
// `kreft init laravel --auth` (laravel-rust-auth.js). Each edit writes Rust the way rustfmt keeps it, so `cargo fmt --check`
// in the app's CI stays quiet, and returns null (or false) when the file is not in the shape a new app has: the caller then
// says what to add by hand.
'use strict';

const fs = require('fs');
const path = require('path');

// The crate root that declares the app's modules: src/lib.rs in a Laravel for Rust app, src/main.rs otherwise.
function crateRoot(root) {
  const candidates = [path.join(root, 'src', 'lib.rs'), path.join(root, 'src', 'main.rs')];
  return candidates.find((file) => fs.existsSync(file)) || null;
}

const MODULE_DECLARATION = /^(pub(\([^)]*\))?\s+)?mod\s+(\w+)\s*;/;

// The line number at which `pub mod <name>;` keeps the module lines in alphabetical order. rustfmt sorts them, and a
// new Laravel for Rust app runs `cargo fmt --check` in CI, so the line must go where rustfmt would put it.
function moduleLinePosition(lines, name) {
  let lastModuleLine = -1;
  for (let index = 0; index < lines.length; index++) {
    const match = MODULE_DECLARATION.exec(lines[index]);
    if (!match) continue;
    if (match[3] > name) return lineBeforeAttributes(lines, index);
    lastModuleLine = index;
  }
  return lastModuleLine + 1;
}

// An attribute such as #[path = "…"] belongs to the module line under it: insert above the attribute.
function lineBeforeAttributes(lines, index) {
  let position = index;
  while (position > 0 && lines[position - 1].trim().startsWith('#[')) position--;
  return position;
}

// Adds `pub mod <name>;` to the crate root, so src/<name>.rs is compiled. Does nothing when it is there.
function registerModule(root, ctx, name = 'kreft') {
  const file = crateRoot(root);
  if (!file) return false;
  const source = fs.readFileSync(file, 'utf8');
  if (new RegExp(`^\\s*(pub(\\([^)]*\\))?\\s+)?mod\\s+${name}\\s*;`, 'm').test(source)) return false;

  const lines = source.split('\n');
  lines.splice(moduleLinePosition(lines, name), 0, `pub mod ${name};`);
  fs.writeFileSync(file, lines.join('\n'), 'utf8');
  const rel = path.relative(root, file).replace(/\\/g, '/');
  if (!ctx.updated.includes(rel)) ctx.updated.push(rel);
  return true;
}

// Puts `lines` (Rust statements, without the indent) first in the body of `pub fn routes(route: &mut Router)`, the function
// a new app's src/routes/web.rs has.
function withRoutesFirst(source, lines) {
  const match = /^pub fn routes\((\w+): &mut Router\) \{\n/m.exec(source);
  if (!match) return null;
  const at = match.index + match[0].length;
  return source.slice(0, at) + lines(match[1]).map((line) => `    ${line}\n`).join('') + '\n' + source.slice(at);
}

// Puts `line` among the lines at `indexes`, before the first one that sorts after it, or after the last. The caller
// makes sure the indexes are one run of lines of one kind (such as `mod` lines), so this is where rustfmt keeps it.
function insertSorted(lines, indexes, line) {
  const at = indexes.find((index) => lines[index] > line);
  lines.splice(at === undefined ? indexes[indexes.length - 1] + 1 : at, 0, line);
}

// Whether the line numbers follow each other with no line between them.
function isOneRun(indexes) {
  return indexes.every((index, i) => i === 0 || index === indexes[i - 1] + 1);
}

// Whether the `mod` and `pub use` lines are as rustfmt keeps a new seeder's: one run of `mod` lines, then one run of
// `pub use` lines, and no attribute (such as #[cfg(test)]) on the first `mod` line. Otherwise a line added in sorted
// order could land under an attribute or between two groups.
function isPlainModuleList(lines, mods, reexports) {
  if (!isOneRun(mods) || !isOneRun(reexports)) return false;
  if (mods[mods.length - 1] > reexports[0]) return false;
  const lineAbove = mods[0] > 0 ? lines[mods[0] - 1].trim() : '';
  return !lineAbove.startsWith('#[');
}

// Declares database/seeders/<module>.rs in the seeders' mod.rs and re-exports its seeder, as rustfmt keeps them:
// `mod` lines, then `pub use` lines, each in alphabetical order, under the `use` lines. A new app's mod.rs has only
// `use` lines and the default seeder; null when the file is in another shape.
function withSeederModule(source, module, seeder) {
  const lines = source.split('\n');
  const indexesOf = (pattern) => lines.flatMap((line, index) => (pattern.test(line) ? [index] : []));
  const mods = indexesOf(/^mod \w+;$/);
  const reexports = indexesOf(/^pub use \w+::/);
  if (mods.length && reexports.length) {
    if (!isPlainModuleList(lines, mods, reexports)) return null;
    insertSorted(lines, reexports, `pub use ${module}::${seeder};`); // the later lines first, so `mods` stays right
    insertSorted(lines, mods, `mod ${module};`);
    return lines.join('\n');
  }
  if (mods.length || reexports.length) return null;
  let lastUse = -1;
  for (let index = 0; index < lines.length; index++) {
    if (/^use [^;]+;$/.test(lines[index])) lastUse = index;
    else if (lines[index].trim() && !lines[index].startsWith('//')) break;
  }
  if (lastUse < 0) return null;
  lines.splice(lastUse + 1, 0, '', `mod ${module};`, '', `pub use ${module}::${seeder};`);
  return lines.join('\n');
}

module.exports = { crateRoot, registerModule, withRoutesFirst, withSeederModule };
