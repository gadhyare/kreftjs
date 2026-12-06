// Kreft for Laravel for Rust (`kreft init laravel` in a Cargo project that depends on laravel-rust).
// The server half of the page protocol is src/kreft.rs (templates/integrations/laravel-rust/); the browser half is
// the same kreft-bridge.js the PHP integration uses. docs/PAGE_PROTOCOL.md describes how the two talk.
'use strict';

const fs = require('fs');
const path = require('path');
const { readTemplate, writeSafe, copyTemplate, copyRuntime } = require('./shared.js');

const MODULE_LINE = 'pub mod kreft;';

function readText(file) {
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
}

// A dependency line in Cargo.toml (`laravel-rust = "0.2"` or `laravel-rust = { version = … }`).
function hasCargoDependency(cargoToml, crate) {
  return new RegExp(`^\\s*${crate.replace(/[-]/g, '\\-')}\\s*=`, 'm').test(cargoToml);
}

function isLaravelRustApp(root) {
  return hasCargoDependency(readText(path.join(root, 'Cargo.toml')), 'laravel-rust');
}

function hasViteCss(root) {
  const hasCss = fs.existsSync(path.join(root, 'resources', 'css', 'app.css'));
  const hasViteConfig = ['vite.config.ts', 'vite.config.js', 'vite.config.mjs']
    .some((file) => fs.existsSync(path.join(root, file)));
  return hasCss && hasViteConfig;
}

// The HTML page a first visit gets, with the app's own CSS when it builds one with Vite.
function buildShell(root) {
  const shell = readTemplate('laravel-rust', 'resources', 'views', 'kreft.html');
  if (!hasViteCss(root)) return shell;
  return shell.replace('</head>', '  {{ vite("resources/css/app.css") }}\n</head>');
}

// The crate root that declares the app's modules: src/lib.rs in a Laravel for Rust app, src/main.rs otherwise.
function crateRoot(root) {
  const candidates = [path.join(root, 'src', 'lib.rs'), path.join(root, 'src', 'main.rs')];
  return candidates.find((file) => fs.existsSync(file)) || null;
}

// Adds `pub mod kreft;` after the last module line, so src/kreft.rs is compiled. Does nothing when it is there.
function registerModule(root, ctx) {
  const file = crateRoot(root);
  if (!file) return false;
  const source = fs.readFileSync(file, 'utf8');
  if (/^\s*(pub(\([^)]*\))?\s+)?mod\s+kreft\s*;/m.test(source)) return false;

  const lines = source.split('\n');
  let lastModLine = -1;
  lines.forEach((line, index) => {
    if (/^(pub(\([^)]*\))?\s+)?mod\s+\w+\s*;/.test(line)) lastModLine = index;
  });
  lines.splice(lastModLine + 1, 0, MODULE_LINE);
  fs.writeFileSync(file, lines.join('\n'), 'utf8');
  ctx.updated.push(path.relative(root, file).replace(/\\/g, '/'));
  return true;
}

// The crates src/kreft.rs uses directly. A new Laravel for Rust app has both.
function missingCrates(root) {
  const cargoToml = readText(path.join(root, 'Cargo.toml'));
  return ['serde', 'serde_json'].filter((crate) => !hasCargoDependency(cargoToml, crate));
}

function installFiles(root, ctx) {
  copyRuntime(path.join(root, 'public', 'js', 'kreftjs.js'), ctx, root);
  copyTemplate(['laravel', 'public', 'js', 'kreft-bridge.js'], path.join(root, 'public', 'js', 'kreft-bridge.js'), ctx, root);
  copyTemplate(['laravel', 'public', 'kreft', 'Counter.kreft'], path.join(root, 'public', 'kreft', 'Counter.kreft'), ctx, root);
  copyTemplate(['laravel-rust', 'public', 'kreft', 'AGENTS.md'], path.join(root, 'public', 'kreft', 'AGENTS.md'), ctx, root);
  copyTemplate(['laravel-rust', 'src', 'kreft.rs'], path.join(root, 'src', 'kreft.rs'), ctx, root);
  writeSafe(path.join(root, 'resources', 'views', 'kreft.html'), buildShell(root), ctx, root);
}

function printNextSteps(root, ctx, missing) {
  console.log('\n  Kreft configured for Laravel for Rust:');
  for (const file of ctx.created) console.log(`    CREATED  ${file}`);
  for (const file of ctx.updated) console.log(`    UPDATED  ${file}  (${MODULE_LINE})`);
  for (const file of ctx.skipped) console.log(`    KEPT     ${file}  (pass --force to overwrite)`);
  if (!crateRoot(root)) {
    console.log(`\n  No src/lib.rs or src/main.rs was found. Add \`${MODULE_LINE}\` to your crate root yourself.`);
  }
  if (missing.length) {
    console.log(`\n  src/kreft.rs needs ${missing.join(' and ')}. Add them with:\n    cargo add ${missing.join(' ')}`);
  }
  if (hasViteCss(root)) {
    console.log('\n  resources/views/kreft.html links resources/css/app.css. For `npm run build`, add it to `input` in'
      + '\n  vite.config.ts, and for Tailwind classes in pages add `@source "../../public/kreft";` to app.css.');
  }
  console.log(`
  Return a .kreft page from a handler:
    use crate::kreft;

    pub async fn index(request: Request) -> laravel::Result<Response> {
        kreft::page("Users").prop("users", users).render(&request).await
    }

  Then put the page in public/kreft/Users.kreft (or run \`kreft laravel:page Users\`).
  Read public/kreft/AGENTS.md for props, flash messages, named routes and forms.
`);
}

function initLaravelRust(root, { force }) {
  const ctx = { force, created: [], skipped: [], updated: [] };
  installFiles(root, ctx);
  registerModule(root, ctx);
  const missing = missingCrates(root);
  printNextSteps(root, ctx, missing);
  return { mode: 'laravel-rust', root, created: ctx.created, skipped: ctx.skipped, updated: ctx.updated, missing };
}

// What `kreft laravel:page` prints for a Laravel for Rust app.
function rustPageUsage(cleanName, baseName, propKey) {
  return `\n  Return it from a handler:
    kreft::page("${cleanName}")
        .title("${baseName}")
        .prop("${propKey}", /* a query, or a Paginator */)
        .render(&request)
        .await\n`;
}

module.exports = { isLaravelRustApp, initLaravelRust, rustPageUsage };
