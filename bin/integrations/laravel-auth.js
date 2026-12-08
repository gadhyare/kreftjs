// What `kreft init laravel --auth` does the same way in Laravel for Go and Laravel for Rust: decide whether to add the
// admin area, and copy the .kreft pages (templates/integrations/laravel-auth/), which both ports serve at the same URLs.
// Each port adds its own server code: laravel-go-auth.js, laravel-rust-auth.js. Laravel (PHP) has this already in its
// starter kits.
'use strict';

const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { copyTemplate, readTemplate, writeSafe } = require('./shared.js');

// AppLogo is written apart: it names the app's runtime. AuthShell frames the pages for guests, AppShell the signed-in ones.
const ACCOUNT_PAGES = ['AppShell', 'AuthShell', 'Dashboard', 'ForgotPassword', 'Login', 'Profile', 'Register', 'ResetPassword', 'VerifyEmail'];
const ADMIN_PAGES = ['Overview', 'Users'];

// Whether the app already has an admin area of its own (or the one Kreft added): files or routes under admin.
function hasAdminArea(root, { folders, routeFiles }) {
  if (folders.some((folder) => fs.existsSync(path.join(root, folder)))) return true;
  return routeFiles.some((file) => {
    const file_ = path.join(root, file);
    return fs.existsSync(file_) && /["'`]\/admin\b|\badmin\.[a-z]/.test(fs.readFileSync(file_, 'utf8'));
  });
}

function askYesNo(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => rl.question(`${question} [y/N] `, (answer) => { rl.close(); resolve(/^y(es)?$/i.test(answer.trim())); }));
}

// Whether to add the admin area: --admin or --no-admin decide; an app with an admin area keeps it as it is; otherwise the
// question is asked in a terminal, and the answer is no without one (CI, scripts).
async function wantsAdmin(args, appHasAdmin) {
  if (args.includes('--no-admin')) return false;
  if (args.includes('--admin')) return true;
  if (appHasAdmin) return false;
  if (!process.stdin.isTTY) return false;
  return askYesNo('\n  This app has no admin dashboard. Add one (users, admins, verify, delete)?');
}

// The pages in public/kreft/auth/ and, with the admin area, public/kreft/admin/. runtime ('go' or 'rust') is the tag in
// the logo.
function installPages(root, ctx, { admin, runtime }) {
  copyTemplate(['laravel-auth', 'public', 'kreft', 'auth', 'kreft-auth.css'], path.join(root, 'public', 'kreft', 'auth', 'kreft-auth.css'), ctx, root);
  const logo = readTemplate('laravel-auth', 'public', 'kreft', 'auth', 'AppLogo.kreft').replace("prop runtime = 'go'", `prop runtime = '${runtime}'`);
  writeSafe(path.join(root, 'public', 'kreft', 'auth', 'AppLogo.kreft'), logo, ctx, root);
  for (const page of ACCOUNT_PAGES) {
    copyTemplate(['laravel-auth', 'public', 'kreft', 'auth', `${page}.kreft`], path.join(root, 'public', 'kreft', 'auth', `${page}.kreft`), ctx, root);
  }
  if (!admin) return;
  for (const page of ADMIN_PAGES) {
    copyTemplate(['laravel-auth', 'public', 'kreft', 'admin', `${page}.kreft`], path.join(root, 'public', 'kreft', 'admin', `${page}.kreft`), ctx, root);
  }
}

// A migration's file name, as `make:migration` writes it: the UTC time, then the name.
function migrationStamp(now = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getUTCFullYear()}_${pad(now.getUTCMonth() + 1)}_${pad(now.getUTCDate())}_${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}`;
}

const ADMIN_ENV_KEYS = ['ADMIN_EMAIL', 'ADMIN_PASSWORD'];

// .env.example gets ADMIN_EMAIL and ADMIN_PASSWORD, empty, for the kreft_admin seeder (laravel db:seed kreft_admin).
// Only the keys it lacks are added, in the file's own line endings. .env is the developer's own and is not touched.
function addAdminEnvKeys(root, ctx) {
  const file = path.join(root, '.env.example');
  if (!fs.existsSync(file)) return;
  const source = fs.readFileSync(file, 'utf8');
  const missing = ADMIN_ENV_KEYS.filter((key) => !new RegExp(`^${key}=`, 'm').test(source));
  if (!missing.length) return;
  const newline = source.includes('\r\n') ? '\r\n' : '\n';
  const added = missing.map((key) => `${key}=`);
  // a file that has one of the keys already explains it in its own words
  const hasNeither = missing.length === ADMIN_ENV_KEYS.length;
  if (hasNeither) added.unshift('', '# The first administrator: laravel db:seed kreft_admin');
  const withoutLastNewlines = source.replace(/(\r?\n)*$/, '');
  fs.writeFileSync(file, [withoutLastNewlines, ...added, ''].join(newline), 'utf8');
  if (!ctx.updated.includes('.env.example') && !ctx.created.includes('.env.example')) ctx.updated.push('.env.example');
}

// What to do after the files are in, the same in both ports. cli runs the app's commands (`laravel`).
function printAuthSteps(cli, { admin, manual }) {
  if (manual.length) {
    console.log('\n  Add these by hand (the file was not in the shape a new app has):');
    for (const step of manual) console.log(`    ${step}`);
  }
  console.log(`
  Accounts: /login, /register, /forgot-password, /dashboard and /profile. Next:
    ${cli} migrate${admin ? '                       (adds users.is_admin)' : ''}
    ${cli} queue:work                    (sends the password reset and verification emails)`);
  if (admin) {
    console.log(`    ${cli} db:seed kreft_admin           (creates the administrator from ADMIN_EMAIL and ADMIN_PASSWORD in .env)`);
    console.log(`    ${cli} kreft:admin you@example.com   (or lets a user who registered open /admin; --remove takes it away)`);
  }
  console.log('  The pages are in public/kreft/auth/' + (admin ? ' and public/kreft/admin/' : '') + ': they are yours to change.');
}

module.exports = { hasAdminArea, wantsAdmin, installPages, migrationStamp, addAdminEnvKeys, printAuthSteps };
