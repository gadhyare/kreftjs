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

module.exports = { crateRoot, registerModule, withRoutesFirst };
