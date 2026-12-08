// `kreft init laravel --auth` in a Laravel for Go app: the accounts package (log in, register, password reset, email
// verification, dashboard, profile) and, when asked for, the admin area, from templates/integrations/laravel-go/kreft/.
// The pages come from laravel-auth.js. The app's own files are edited where a new app has the lines (routes/web.go,
// models/user.go, and for the admin area database/migrations/migrations.go, database/seeders/seeders.go and
// commands/commands.go); a file in another shape is left alone and the line to add is printed.
'use strict';

const fs = require('fs');
const path = require('path');
const { readTemplate, writeSafe } = require('./shared.js');
const { readText, modulePath, withImportBlock, withImport, withCallsFirst, withStructField, withSliceItem } = require('./laravel-go-source.js');
const { migrationStamp, addAdminEnvKeys } = require('./laravel-auth.js');

const IS_ADMIN_MARKER = '"is_admin": false, // kreft:is-admin';
const MIGRATION_NAME = 'add_is_admin_to_users_table';

// Applies `edit` to the app's file `rel` and records it. Returns false (and nothing is written) when the edit is not
// possible; true when the file changed or already had it.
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

function installCode(root, ctx, admin) {
  const own = modulePath(root);
  const fromTemplate = (...segments) => readTemplate('laravel-go', ...segments).replace(/"app\//g, `"${own}/`);
  let accounts = fromTemplate('kreft', 'accounts', 'accounts.go');
  if (admin) accounts = accounts.replace(IS_ADMIN_MARKER, '"is_admin": user.IsAdmin,');
  writeSafe(path.join(root, 'kreft', 'accounts', 'accounts.go'), accounts, ctx, root);
  if (admin) {
    writeSafe(path.join(root, 'kreft', 'admin', 'admin.go'), fromTemplate('kreft', 'admin', 'admin.go'), ctx, root);
    // an accounts.go kept from a run without the admin area: let the pages show the Admin link now
    editFile(root, 'kreft/accounts/accounts.go', ctx, (s) => !s.includes(IS_ADMIN_MARKER), (s) => s.replace(IS_ADMIN_MARKER, '"is_admin": user.IsAdmin,'));
  }
}

// routes/web.go: accounts.Routes(route) (and admin.Routes(route)) first in func Web.
function addRoutes(root, ctx, admin, manual) {
  const own = modulePath(root);
  const calls = (route) => [`accounts.Routes(${route})`, ...(admin ? [`admin.Routes(${route})`] : [])];
  const done = editFile(root, 'routes/web.go', ctx,
    (s) => s.includes('accounts.Routes(') && (!admin || s.includes('admin.Routes(')),
    (s) => {
      const withoutCalls = s.includes('accounts.Routes(') ? s.replace(/^\taccounts\.Routes\(\w+\)\n\n?/m, '') : s;
      let out = withCallsFirst(withoutCalls, /^func Web\((\w+) \*routing\.Router/m, calls);
      out = out && withImport(out, `${own}/kreft/accounts`);
      return out && admin ? withImport(out, `${own}/kreft/admin`) : out;
    });
  if (!done) manual.push(`routes/web.go: import "${own}/kreft/accounts"${admin ? ` and "${own}/kreft/admin"` : ''}, then in func Web: ${calls('route').join('; ')}`);
}

// models/user.go: MailAddress (where reset and verification emails go) and, for the admin area, the IsAdmin field.
function editUserModel(root, ctx, admin, manual) {
  const mailDone = editFile(root, 'models/user.go', ctx, (s) => /\) MailAddress\(\)/.test(s), (s) => {
    const out = withImport(withImportBlock(s), 'go.laravel.com/mail');
    return out && out.replace(/\n*$/, '\n') + '\n// MailAddress is where password reset and verification emails go.\n'
      + 'func (u User) MailAddress() mail.Address {\n\treturn mail.Address{Name: u.Name, Email: u.Email}\n}\n';
  });
  if (!mailDone) manual.push('models/user.go: func (u User) MailAddress() mail.Address { return mail.Address{Name: u.Name, Email: u.Email} }');
  if (!admin) return;
  const fieldDone = editFile(root, 'models/user.go', ctx, (s) => /^\tIsAdmin\s/m.test(s),
    (s) => withStructField(s, 'User', 'Password', 'IsAdmin', 'bool', '`json:"is_admin"`'));
  if (!fieldDone) manual.push('models/user.go: add the field  IsAdmin bool `json:"is_admin"`  to type User');
}

// database/migrations: a dated file that adds users.is_admin, and its line in the All list.
function addMigration(root, ctx, manual) {
  const dir = path.join(root, 'database', 'migrations');
  const existing = fs.existsSync(dir) && fs.readdirSync(dir).find((f) => f.endsWith(`_${MIGRATION_NAME}.go`));
  const name = existing ? existing.replace(/\.go$/, '') : `${migrationStamp()}_${MIGRATION_NAME}`;
  if (!existing) writeSafe(path.join(dir, `${name}.go`), readTemplate('laravel-go', 'database', 'migrations', `${MIGRATION_NAME}.go`), ctx, root);
  const entry = `{Name: "${name}", Run: addIsAdminToUsersTable},`;
  const done = editFile(root, 'database/migrations/migrations.go', ctx, (s) => s.includes('addIsAdminToUsersTable'),
    (s) => withSliceItem(s, 'var All = []db.Migration{', entry));
  if (!done) manual.push(`database/migrations/migrations.go: add ${entry} to All`);
}

// commands/commands.go: the kreft:admin command.
function addCommand(root, ctx, manual) {
  const own = modulePath(root);
  const done = editFile(root, 'commands/commands.go', ctx, (s) => s.includes('admin.MakeAdmin'), (s) => {
    const out = withSliceItem(s, 'var All = []laravel.Command{', '&admin.MakeAdmin{},');
    return out && withImport(withImportBlock(out), `${own}/kreft/admin`);
  });
  if (!done) manual.push(`commands/commands.go: import "${own}/kreft/admin" and add &admin.MakeAdmin{} to All`);
}

// database/seeders: kreft_admin.go, the kreft_admin seeder (the first administrator from ADMIN_EMAIL and
// ADMIN_PASSWORD), and its line in the All list, so `laravel db:seed kreft_admin` runs it. The kreft_ prefix keeps it
// clear of a seeder the app has of its own, such as `admin`.
function addSeeder(root, ctx, manual) {
  const own = modulePath(root);
  const seeder = readTemplate('laravel-go', 'database', 'seeders', 'kreft_admin.go').replace(/"app\//g, `"${own}/`);
  writeSafe(path.join(root, 'database', 'seeders', 'kreft_admin.go'), seeder, ctx, root);
  const entry = '{Name: "kreft_admin", Run: kreftAdmin},';
  const done = editFile(root, 'database/seeders/seeders.go', ctx, (s) => s.includes('Run: kreftAdmin}'),
    (s) => withSliceItem(s, 'var All = []laravel.Seeder{', entry));
  if (!done) manual.push(`database/seeders/seeders.go: add ${entry} to All`);
  addAdminEnvKeys(root, ctx);
}

// Returns the lines to add by hand (empty when every file was in the expected shape).
function installGoAuth(root, ctx, { admin }) {
  const manual = [];
  installCode(root, ctx, admin);
  addRoutes(root, ctx, admin, manual);
  editUserModel(root, ctx, admin, manual);
  if (admin) {
    addMigration(root, ctx, manual);
    addSeeder(root, ctx, manual);
    addCommand(root, ctx, manual);
  }
  return manual;
}

module.exports = { installGoAuth };
