// What `kreft init laravel` does the same way in every Laravel port that is not PHP (laravel-rust.js,
// laravel-go.js): the browser files, the app CSS check, the formatter ignore list and the file report.
// Each port adds its own server helper and the code that registers it.
'use strict';

const fs = require('fs');
const path = require('path');
const { copyTemplate } = require('./shared.js');
const { installRuntime, runtimeFiles } = require('./laravel-assets.js');

function readText(file) {
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
}

function hasViteCss(root) {
  const hasCss = fs.existsSync(path.join(root, 'resources', 'css', 'app.css'));
  const hasViteConfig = ['vite.config.ts', 'vite.config.js', 'vite.config.mjs']
    .some((file) => fs.existsSync(path.join(root, file)));
  return hasCss && hasViteConfig;
}

// The runtime and the bridge (the same file the PHP integration uses) in public/<folder>/, a starter page and the port's
// agent guide.
function installBrowserFiles(root, ctx, port, folder) {
  installRuntime(root, folder, ctx);
  copyTemplate(['laravel', 'public', 'kreft', 'Counter.kreft'], path.join(root, 'public', 'kreft', 'Counter.kreft'), ctx, root);
  copyTemplate([port, 'public', 'kreft', 'AGENTS.md'], path.join(root, 'public', 'kreft', 'AGENTS.md'), ctx, root);
}

// The app's formatter (Vite+ in a new Laravel for Rust or Go app; it reads .prettierignore) would reformat the
// copied runtime files, and `npm run check` in CI fails on them. They are kept byte for byte, so `kreft init` can
// replace them.
function ignoreRuntimeFormatting(root, ctx, folder) {
  if (!fs.existsSync(path.join(root, 'package.json'))) return false;
  const file = path.join(root, '.prettierignore');
  const existing = readText(file);
  const listed = new Set(existing.split('\n').map((line) => line.trim()));
  const missing = runtimeFiles(folder).filter((runtimeFile) => !listed.has(runtimeFile));
  if (!missing.length) return false;

  const separator = existing && !existing.endsWith('\n') ? '\n' : '';
  const heading = '# Kreft runtime files, copied by `kreft init`: keep them byte for byte.\n';
  fs.writeFileSync(file, existing + separator + heading + missing.join('\n') + '\n', 'utf8');
  if (!ctx.updated.includes('.prettierignore')) (existing ? ctx.updated : ctx.created).push('.prettierignore');
  return true;
}

function printFiles(title, ctx) {
  console.log(`\n  ${title}:`);
  for (const file of ctx.created) console.log(`    CREATED  ${file}`);
  for (const file of ctx.updated) console.log(`    UPDATED  ${file}`);
  for (const file of ctx.removed) console.log(`    REMOVED  ${file}  (the runtime moved)`);
  for (const file of ctx.skipped) console.log(`    KEPT     ${file}  (pass --force to overwrite)`);
}

function printViteNote(root) {
  if (!hasViteCss(root)) return;
  console.log('\n  resources/views/kreft.html links resources/css/app.css. For `npm run build`, add it to `input` in'
    + '\n  vite.config.ts, and for Tailwind classes in pages add `@source "../../public/kreft";` to app.css.');
}

module.exports = { readText, hasViteCss, installBrowserFiles, ignoreRuntimeFormatting, printFiles, printViteNote };
