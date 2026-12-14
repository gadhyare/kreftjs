'use strict';
// `kreft init laravel` in a Laravel for Rust app installs src/kreft.rs (the server half of docs/PAGE_PROTOCOL.md),
// its HTML page and the same kreft-bridge.js the PHP integration uses.
// The Rust code itself is checked by its own #[cfg(test)] tests, which run with `cargo test` in the app.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const { filesIn, fileToCopy } = require('../bin/integrations/minified.js');
const CLI = path.join(ROOT, 'bin', 'kreftjs.js');
const RUST = path.join(ROOT, 'templates', 'integrations', 'laravel-rust');

const CARGO_TOML = `[package]
name = "shop"
edition = "2024"

[dependencies]
laravel-rust = { version = "0.2", features = ["database-postgres"] }
serde = { version = "1", features = ["derive"] }
serde_json = "1"
`;

const LIB_RS = `mod app;
pub mod config;
pub mod http;
#[path = "../database/seeders/mod.rs"]
pub mod seeders;

pub use app::{configure, create};
`;

// A folder that looks like a new Laravel for Rust app. `files` adds or replaces files in it.
function makeRustApp(t, files = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-laravel-rust-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const all = { 'Cargo.toml': CARGO_TOML, 'src/lib.rs': LIB_RS, ...files };
  for (const [name, content] of Object.entries(all)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), content);
  }
  return dir;
}

function kreft(dir, ...args) {
  const result = spawnSync(process.execPath, [CLI, ...args], { cwd: dir, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

function read(dir, file) {
  return fs.readFileSync(path.join(dir, file), 'utf8');
}

test('kreft init laravel in a Laravel for Rust app installs the Rust helper, its page and the bridge', (t) => {
  const dir = makeRustApp(t);
  const out = kreft(dir, 'init', 'laravel');

  assert.match(out, /Kreft configured for Laravel for Rust/);
  for (const file of ['src/kreft.rs', 'resources/views/kreft.html', 'public/js/kreftjs.js', 'public/js/kreft-bridge.js',
    'public/kreft/Counter.kreft', 'public/kreft/AGENTS.md']) {
    assert.ok(fs.existsSync(path.join(dir, file)), `${file} is installed`);
  }
  assert.equal(read(dir, 'src/kreft.rs'), fs.readFileSync(path.join(RUST, 'src', 'kreft.rs'), 'utf8'));
  // the bridge, minified when this checkout has an up-to-date minified copy (test/laravel-minified.test.js)
  assert.equal(read(dir, 'public/js/kreft-bridge.js'), fs.readFileSync(fileToCopy(filesIn()['kreft-bridge.js']), 'utf8'));
  assert.ok(!fs.existsSync(path.join(dir, 'app', 'Support', 'Kreft.php')), 'no PHP helper in a Rust app');
  assert.ok(!fs.existsSync(path.join(dir, 'lib', 'laravel.js')), 'no Sanctum client in a Rust app');
});

// A new Laravel for Rust app runs `cargo fmt --check` in CI, and rustfmt keeps module lines in alphabetical order.
test('the kreft module is declared once, in the alphabetical place rustfmt keeps it', (t) => {
  const dir = makeRustApp(t);
  kreft(dir, 'init', 'laravel');
  const lib = read(dir, 'src/lib.rs');
  assert.match(lib, /pub mod http;\npub mod kreft;\n#\[path = "\.\.\/database\/seeders\/mod\.rs"\]\npub mod seeders;/);

  const again = kreft(dir, 'init', 'laravel');
  assert.equal(read(dir, 'src/lib.rs'), lib, 'a second run does not add the line again');
  assert.match(again, /KEPT\s+src\/kreft\.rs/);
});

test('the kreft module goes last when every other module sorts before it', (t) => {
  const dir = makeRustApp(t, { 'src/lib.rs': 'mod app;\npub mod http;\n\npub use app::create;\n' });
  kreft(dir, 'init', 'laravel');
  assert.equal(read(dir, 'src/lib.rs'), 'mod app;\npub mod http;\npub mod kreft;\n\npub use app::create;\n');
});

test('a plain kreft init finds a Laravel for Rust app by its Cargo.toml', (t) => {
  const dir = makeRustApp(t);
  const out = kreft(dir, 'init');
  assert.match(out, /Kreft configured for Laravel for Rust/);
  assert.ok(fs.existsSync(path.join(dir, 'src', 'kreft.rs')));
});

test('a Rust project that does not use laravel-rust is not taken for a Laravel app', (t) => {
  const dir = makeRustApp(t, { 'Cargo.toml': '[package]\nname = "cli"\n\n[dependencies]\nlaravel-rustish = "1"\n' });
  kreft(dir, 'init', 'laravel');
  assert.ok(!fs.existsSync(path.join(dir, 'src', 'kreft.rs')));
  assert.equal(read(dir, 'src/lib.rs'), LIB_RS);
});

test('the page links the app CSS only when the app builds resources/css/app.css with Vite', (t) => {
  const plain = makeRustApp(t);
  kreft(plain, 'init', 'laravel');
  assert.doesNotMatch(read(plain, 'resources/views/kreft.html'), /vite\(/);

  const withVite = makeRustApp(t, { 'resources/css/app.css': '@import "tailwindcss";\n', 'vite.config.ts': '' });
  const out = kreft(withVite, 'init', 'laravel');
  assert.match(read(withVite, 'resources/views/kreft.html'), /\{\{ vite\("resources\/css\/app\.css"\) \}\}\n<\/head>/);
  assert.match(out, /add it to `input` in\s+vite\.config\.ts/);
  assert.match(out, /@source "\.\.\/\.\.\/public\/kreft";/);
});

// A new Laravel for Rust app runs `npm run check` (Vite+), which reads .prettierignore and would reformat the copies.
test('the copied Kreft runtime files are kept out of the frontend formatter', (t) => {
  const dir = makeRustApp(t, { 'package.json': '{}', '.prettierignore': 'storage/\n' });
  const out = kreft(dir, 'init', 'laravel');
  const ignore = read(dir, '.prettierignore');
  assert.match(ignore, /^storage\/\n/, 'the lines already there are kept');
  assert.match(ignore, /\npublic\/js\/kreftjs\.js\npublic\/js\/kreft-bridge\.js\n$/);
  assert.match(out, /UPDATED\s+\.prettierignore/);

  kreft(dir, 'init', 'laravel');
  assert.equal(read(dir, '.prettierignore'), ignore, 'a second run does not add the lines again');

  const withoutNode = makeRustApp(t);
  kreft(withoutNode, 'init', 'laravel');
  assert.ok(!fs.existsSync(path.join(withoutNode, '.prettierignore')), 'no frontend tooling, no ignore file');
});

test('a missing serde_json is named with the cargo command that adds it', (t) => {
  const dir = makeRustApp(t, { 'Cargo.toml': '[package]\nname = "shop"\n\n[dependencies]\nlaravel-rust = "0.2"\nserde = "1"\n' });
  const out = kreft(dir, 'init', 'laravel');
  assert.match(out, /src\/kreft\.rs needs serde_json\. Add them with:\n\s+cargo add serde_json/);
});

test('kreft laravel:page in a Laravel for Rust app shows the Rust handler code', (t) => {
  const dir = makeRustApp(t);
  const out = kreft(dir, 'laravel:page', 'Users');
  assert.ok(fs.existsSync(path.join(dir, 'public', 'kreft', 'Users.kreft')));
  assert.match(out, /kreft::page\("Users"\)/);
  assert.doesNotMatch(out, /Kreft::render/);
});

// The Rust helper is written from docs/PAGE_PROTOCOL.md: it must keep speaking the same headers and fields.
test('the Rust helper and its page use every header, field and marker of the page protocol', () => {
  const helper = fs.readFileSync(path.join(RUST, 'src', 'kreft.rs'), 'utf8');
  const shell = fs.readFileSync(path.join(RUST, 'resources', 'views', 'kreft.html'), 'utf8');

  for (const header of ['x-kreft', 'x-kreft-location', 'x-kreft-partial-data', 'x-kreft-partial-except']) {
    assert.ok(helper.includes(`"${header}"`), `kreft.rs uses the header ${header}`);
  }
  for (const field of ['component', 'src', 'props', 'title', 'url', 'deferred', 'merge']) {
    assert.ok(helper.includes(`"${field}":`), `kreft.rs sends the field ${field}`);
  }
  assert.match(helper, /"__deferred"/);
  assert.match(helper, /StatusCode::CONFLICT/);
  assert.match(helper, /\.replace\('<', "\\\\u003c"\)\.replace\('>', "\\\\u003e"\)/, 'props are escaped for <script>');
  for (const marker of ['data-kreft-page', 'data-kreft-props', '__KREFT_ROUTES__', 'name="csrf-token"']) {
    assert.ok(shell.includes(marker), `kreft.html writes ${marker}`);
  }
});
