// Kreft for Laravel for Rust (`kreft init laravel` in a Cargo project that depends on laravel-rust).
// The server half of the page protocol is src/kreft.rs (templates/integrations/laravel-rust/); the browser half is
// the same kreft-bridge.js the PHP integration uses. docs/PAGE_PROTOCOL.md describes how the two talk.
'use strict';

const fs = require('fs');
const path = require('path');
const { readTemplate, writeSafe, copyTemplate } = require('./shared.js');
const {
  readText, hasViteCss, installBrowserFiles, ignoreRuntimeFormatting, printFiles, printViteNote,
} = require('./laravel-ports.js');
const { useFolder } = require('./laravel-assets.js');
const { crateRoot, registerModule } = require('./laravel-rust-source.js');
const { installPages, printAuthSteps } = require('./laravel-auth.js');
const { installRustAuth } = require('./laravel-rust-auth.js');

const MODULE_LINE = 'pub mod kreft;';

// A dependency line in Cargo.toml (`laravel-rust = "0.2"` or `laravel-rust = { version = … }`).
function hasCargoDependency(cargoToml, crate) {
  return new RegExp(`^\\s*${crate.replace(/[-]/g, '\\-')}\\s*=`, 'm').test(cargoToml);
}

function isLaravelRustApp(root) {
  return hasCargoDependency(readText(path.join(root, 'Cargo.toml')), 'laravel-rust');
}

// The HTML page a first visit gets, with the app's own CSS when it builds one with Vite.
function buildShell(root) {
  const shell = readTemplate('laravel-rust', 'resources', 'views', 'kreft.html');
  if (!hasViteCss(root)) return shell;
  return shell.replace('</head>', '  {{ vite("resources/css/app.css") }}\n</head>');
}

// The crates src/kreft.rs uses directly. A new Laravel for Rust app has both.
function missingCrates(root) {
  const cargoToml = readText(path.join(root, 'Cargo.toml'));
  return ['serde', 'serde_json'].filter((crate) => !hasCargoDependency(cargoToml, crate));
}

function installFiles(root, ctx, folder) {
  installBrowserFiles(root, ctx, 'laravel-rust', folder);
  copyTemplate(['laravel-rust', 'src', 'kreft.rs'], path.join(root, 'src', 'kreft.rs'), ctx, root);
  writeSafe(path.join(root, 'resources', 'views', 'kreft.html'), buildShell(root), ctx, root);
}

function printNextSteps(root, ctx, missing) {
  printFiles('Kreft configured for Laravel for Rust', ctx);
  if (!crateRoot(root)) {
    console.log(`\n  No src/lib.rs or src/main.rs was found. Add \`${MODULE_LINE}\` to your crate root yourself.`);
  }
  if (missing.length) {
    console.log(`\n  src/kreft.rs needs ${missing.join(' and ')}. Add them with:\n    cargo add ${missing.join(' ')}`);
  }
  printViteNote(root);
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

// folder: where the runtime goes in public/ (laravel-assets.js). auth: null, or { admin } for the account pages and,
// with admin, the admin area (laravel-rust-auth.js).
function initLaravelRust(root, { force, folder, auth = null }) {
  const ctx = { force, created: [], skipped: [], updated: [], removed: [] };
  installFiles(root, ctx, folder);
  let manual = [];
  if (auth) {
    installPages(root, ctx, { ...auth, runtime: 'rust' });
    manual = installRustAuth(root, ctx, auth);
  }
  useFolder(root, folder, ctx);
  registerModule(root, ctx);
  ignoreRuntimeFormatting(root, ctx, folder);
  const missing = missingCrates(root);
  printNextSteps(root, ctx, missing);
  if (auth) printAuthSteps('laravel', { admin: auth.admin, manual });
  return { mode: 'laravel-rust', root, folder, auth, manual, created: ctx.created, skipped: ctx.skipped, updated: ctx.updated, removed: ctx.removed, missing };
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
