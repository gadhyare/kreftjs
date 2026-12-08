// `kreft init laravel --auth` in a Laravel for Rust app: src/kreft_accounts.rs (log in, register, password reset,
// email verification, dashboard, profile) and, when asked for, src/kreft_admin.rs (the admin area and the kreft:admin
// command) and the kreft_admin seeder, from templates/integrations/laravel-rust/. The pages come from laravel-auth.js.
// The app's own files are edited where a new app has the lines (src/lib.rs, src/routes/web.rs, src/models/user.rs,
// and for the admin area database/seeders/mod.rs); a file in another shape is left alone and the line to add is
// printed. The is_admin migration needs no registration: the app finds database/migrations/ itself.
'use strict';

const fs = require('fs');
const path = require('path');
const { readTemplate, writeSafe } = require('./shared.js');
const { readText } = require('./laravel-ports.js');
const { registerModule, withRoutesFirst, withSeederModule } = require('./laravel-rust-source.js');
const { migrationStamp, addAdminEnvKeys } = require('./laravel-auth.js');

const IS_ADMIN_MARKER = '"is_admin": false, // kreft:is-admin';
const MIGRATION_NAME = 'add_is_admin_to_users_table';

// Applies `edit` to the app's file `rel` and records it; false when the edit is not possible.
function editFile(root, rel, ctx, alreadyThere, edit) {
  const file = path.join(root, rel);
  const source = readText(file);
  if (source && alreadyThere(source)) return true;
  const updated = source ? edit(source) : null;
  if (!updated) return false;
  fs.writeFileSync(file, updated, 'utf8');
  if (!ctx.updated.includes(rel) && !ctx.created.includes(rel)) ctx.updated.push(rel);
  return true;
}

function installCode(root, ctx, admin, manual) {
  let accounts = readTemplate('laravel-rust', 'src', 'kreft_accounts.rs');
  if (admin) accounts = accounts.replace(IS_ADMIN_MARKER, '"is_admin": user.is_admin,');
  writeSafe(path.join(root, 'src', 'kreft_accounts.rs'), accounts, ctx, root);
  const modules = ['kreft_accounts'];
  if (admin) {
    writeSafe(path.join(root, 'src', 'kreft_admin.rs'), readTemplate('laravel-rust', 'src', 'kreft_admin.rs'), ctx, root);
    // a kreft_accounts.rs kept from a run without the admin area: let the pages show the Admin link now
    editFile(root, 'src/kreft_accounts.rs', ctx, (s) => !s.includes(IS_ADMIN_MARKER), (s) => s.replace(IS_ADMIN_MARKER, '"is_admin": user.is_admin,'));
    modules.push('kreft_admin');
  }
  for (const name of modules) {
    if (!fs.existsSync(path.join(root, 'src', 'lib.rs')) && !fs.existsSync(path.join(root, 'src', 'main.rs'))) {
      manual.push(`your crate root: pub mod ${name};`);
    } else {
      registerModule(root, ctx, name);
    }
  }
}

// src/routes/web.rs: crate::kreft_accounts::routes(route) (and crate::kreft_admin::routes(route)) first in routes().
function addRoutes(root, ctx, admin, manual) {
  const calls = (route) => [`crate::kreft_accounts::routes(${route});`, ...(admin ? [`crate::kreft_admin::routes(${route});`] : [])];
  const done = editFile(root, 'src/routes/web.rs', ctx,
    (s) => s.includes('kreft_accounts::routes(') && (!admin || s.includes('kreft_admin::routes(')),
    (s) => withRoutesFirst(s.replace(/^ {4}crate::kreft_accounts::routes\(\w+\);\n\n?/m, ''), calls));
  if (!done) manual.push(`src/routes/web.rs, first in pub fn routes: ${calls('route').join(' ')}`);
}

// src/models/user.rs: MustVerifyEmail (for verification links), where emails go and, for the admin area, is_admin.
function editUserModel(root, ctx, admin, manual) {
  const rel = 'src/models/user.rs';
  const verifyDone = editFile(root, rel, ctx, (s) => s.includes('MustVerifyEmail'), (s) => {
    if (!/^#\[derive\(Authenticatable\)\]$/m.test(s) || !s.includes('use laravel::auth::{Authenticatable, RememberToken};')) return null;
    return s.replace('use laravel::auth::{Authenticatable, RememberToken};', 'use laravel::auth::{Authenticatable, MustVerifyEmail, RememberToken};')
      .replace(/^#\[derive\(Authenticatable\)\]$/m, '#[derive(Authenticatable, MustVerifyEmail)]');
  });
  if (!verifyDone) manual.push(`${rel}: derive MustVerifyEmail on User (use laravel::auth::MustVerifyEmail)`);

  const mailDone = editFile(root, rel, ctx, (s) => /impl From<&User> for (laravel::mail::)?Address/.test(s), (s) => s.replace(/\n*$/, '\n')
    + '\n/// Where password reset and verification emails go.\nimpl From<&User> for laravel::mail::Address {\n'
    + '    fn from(user: &User) -> Self {\n        laravel::mail::Address::new(&user.email).with_name(&user.name)\n    }\n}\n');
  if (!mailDone) manual.push(`${rel}: impl From<&User> for laravel::mail::Address`);

  if (!admin) return;
  const fieldDone = editFile(root, rel, ctx, (s) => /pub is_admin: bool/.test(s), (s) => {
    const line = '    pub email_verified_at: Option<Timestamp>,\n';
    return s.includes(line) ? s.replace(line, `${line}    #[default]\n    pub is_admin: bool,\n`) : null;
  });
  if (!fieldDone) manual.push(`${rel}: add  #[default] pub is_admin: bool,  to User`);
}

// database/migrations: a dated file that adds users.is_admin (the app finds it by itself).
function addMigration(root, ctx) {
  const dir = path.join(root, 'database', 'migrations');
  if (fs.existsSync(dir) && fs.readdirSync(dir).some((f) => f.endsWith(`_${MIGRATION_NAME}.rs`))) return;
  writeSafe(path.join(dir, `${migrationStamp()}_${MIGRATION_NAME}.rs`), readTemplate('laravel-rust', 'database', 'migrations', `${MIGRATION_NAME}.rs`), ctx, root);
}

// database/seeders: kreft_admin.rs, the kreft_admin seeder (the first administrator from ADMIN_EMAIL and
// ADMIN_PASSWORD), declared in the seeders' mod.rs; the app finds #[seeder] functions by itself, so
// `laravel db:seed kreft_admin` runs it. The kreft_ prefix keeps it clear of a seeder the app has of its own.
function addSeeder(root, ctx, manual) {
  writeSafe(path.join(root, 'database', 'seeders', 'kreft_admin.rs'), readTemplate('laravel-rust', 'database', 'seeders', 'kreft_admin.rs'), ctx, root);
  const done = editFile(root, 'database/seeders/mod.rs', ctx, (s) => /^mod kreft_admin;/m.test(s),
    (s) => withSeederModule(s, 'kreft_admin', 'kreft_admin'));
  if (!done) manual.push('database/seeders/mod.rs: mod kreft_admin; and pub use kreft_admin::kreft_admin;');
  addAdminEnvKeys(root, ctx);
}

// Returns the lines to add by hand (empty when every file was in the expected shape).
function installRustAuth(root, ctx, { admin }) {
  const manual = [];
  installCode(root, ctx, admin, manual);
  addRoutes(root, ctx, admin, manual);
  editUserModel(root, ctx, admin, manual);
  if (admin) {
    addMigration(root, ctx);
    addSeeder(root, ctx, manual);
  }
  return manual;
}

module.exports = { installRustAuth };
