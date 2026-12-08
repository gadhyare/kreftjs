'use strict';
// `kreft init laravel --auth` in a Laravel for Go or Rust app: log in, register, password reset, email verification,
// dashboard and profile pages, and the admin area when asked for (bin/integrations/laravel-auth.js, laravel-go-auth.js,
// laravel-rust-auth.js). The apps are the files `laravel new --go` and `laravel new --rust` make (test/fixtures/).
// The Go and Rust code itself was built, run and clicked through in real apps; `go build` and `cargo build` are not run here.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { inspectKreft } = require('../bin/build.js');
const { withStructField, withSliceItem } = require('../bin/integrations/laravel-go-source.js');
const { withSeederModule } = require('../bin/integrations/laravel-rust-source.js');
const { addAdminEnvKeys } = require('../bin/integrations/laravel-auth.js');

const ROOT = path.join(__dirname, '..');
const CLI = path.join(ROOT, 'bin', 'kreftjs.js');
const PAGES = path.join(ROOT, 'templates', 'integrations', 'laravel-auth', 'public', 'kreft');

function makeApp(t, fixture) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-laravel-auth-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.cpSync(path.join(__dirname, 'fixtures', fixture), dir, { recursive: true });
  return dir;
}

// Runs kreft without a terminal, as CI does: the admin question is never asked there.
function kreft(dir, ...args) {
  const result = spawnSync(process.execPath, [CLI, 'init', 'laravel', ...args], { cwd: dir, encoding: 'utf8', input: '' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  return result.stdout;
}

const read = (dir, file) => fs.readFileSync(path.join(dir, file), 'utf8');
const exists = (dir, file) => fs.existsSync(path.join(dir, file));
const count = (text, part) => text.split(part).length - 1;
const snapshot = (dir) => Object.fromEntries(fs.readdirSync(dir, { recursive: true })
  .filter((file) => fs.statSync(path.join(dir, file)).isFile()).map((file) => [file, read(dir, file)]));

test('every page --auth adds compiles', () => {
  for (const dir of ['auth', 'admin']) {
    for (const file of fs.readdirSync(path.join(PAGES, dir)).filter((f) => f.endsWith('.kreft'))) {
      assert.deepEqual(inspectKreft(path.join(PAGES, dir, file), `${dir}/${file}`, PAGES), [], `${dir}/${file}`);
    }
  }
});

test('Laravel for Go: --auth --admin adds the accounts and admin packages, the pages, and the lines a new app needs', (t) => {
  const dir = makeApp(t, 'laravel-go-app');
  const out = kreft(dir, '--auth', '--admin');
  for (const file of ['kreft/accounts/accounts.go', 'kreft/admin/admin.go', 'public/kreft/auth/Login.kreft',
    'public/kreft/auth/Profile.kreft', 'public/kreft/auth/kreft-auth.css', 'public/kreft/admin/Users.kreft']) {
    assert.ok(exists(dir, file), file);
  }
  assert.match(read(dir, 'kreft/accounts/accounts.go'), /"is_admin": user\.IsAdmin,/, 'the pages see who is an admin');

  const web = read(dir, 'routes/web.go');
  assert.match(web, /\t"app\/handlers\/welcome"\n\t"app\/kreft\/accounts"\n\t"app\/kreft\/admin"\n\)/, 'imports where gofmt keeps them');
  assert.match(web, /func Web\(route \*routing\.Router, cfg \*config\.Config\) \{\n\taccounts\.Routes\(route\)\n\tadmin\.Routes\(route\)\n\n/);

  const user = read(dir, 'models/user.go');
  assert.match(user, /\tEmailVerifiedAt \*time\.Time `json:"email_verified_at"`\n\tIsAdmin         bool       `json:"is_admin"`\n/, 'lined up as gofmt does');
  assert.match(user, /\t"go\.laravel\.com\/auth"\n\t"go\.laravel\.com\/mail"\n/);
  assert.match(user, /func \(u User\) MailAddress\(\) mail\.Address \{/);

  const migration = fs.readdirSync(path.join(dir, 'database', 'migrations')).find((f) => /^\d{4}_\d\d_\d\d_\d{6}_add_is_admin_to_users_table\.go$/.test(f));
  assert.ok(migration, 'a dated migration');
  assert.match(read(dir, 'database/migrations/migrations.go'), new RegExp(`\\t\\{Name: "${migration.replace('.go', '')}", Run: addIsAdminToUsersTable\\},\\n\\}`));
  assert.match(read(dir, 'commands/commands.go'), /import \(\n\tlaravel "go\.laravel\.com"\n\n\t"app\/kreft\/admin"\n\)\n\nvar All = \[\]laravel\.Command\{\n\t&Inspire\{\},\n\t&admin\.MakeAdmin\{\},\n\}/);
  assert.match(out, /laravel kreft:admin you@example\.com/);
  assert.match(read(dir, 'kreft/admin/admin.go'), /email := strings\.ToLower\(c\.Args\[0\]\)/, 'kreft:admin finds Jane@Example.com as the register page saved it');

  // the kreft_admin seeder: the first administrator from ADMIN_EMAIL and ADMIN_PASSWORD (laravel db:seed kreft_admin)
  const seeder = read(dir, 'database/seeders/kreft_admin.go');
  assert.match(seeder, /\t"app\/models"\n/, 'imports the app\'s own module');
  assert.match(seeder, /^func kreftAdmin\(ctx context\.Context\) error \{/m);
  assert.match(seeder, /\.Lookup\("ADMIN_PASSWORD"\)/, 'trimmed and unquoted as the framework reads .env');
  assert.match(seeder, /slog\.WarnContext\(ctx, [^\n]*\)\n\t\treturn nil\n/, 'a plain db:seed without the keys still works');
  assert.doesNotMatch(seeder, /errors\.New\("set ADMIN_EMAIL/);
  assert.match(seeder, /email = strings\.ToLower\(email\)/, 'saved in lowercase, as the register page saves it');
  assert.match(seeder, /rule\.Field\(&values\.Email, rule\.Email, rule\.Max\(255\)\)/, 'the register page\'s rules');
  assert.match(seeder, /rule\.Field\(&values\.Password, rule\.Min\(8\), hash\.Password\)/);
  assert.match(seeder, /problems = append\(problems, adminEnvKey\(field\)\+" in \.env: "/, 'the error names the key');
  assert.match(seeder, /if key, ok := adminEnvKeys\[field\]; ok \{\n\t\treturn key\n\t\}\n\n\treturn field\n/, 'a field with no key shows its own name');
  assert.match(seeder, /hash\.Make\(ctx, values\.Password\)[\s\S]*model\.FirstOrCreate\[models\.User\]/, 'hashed, and made only when missing');
  assert.doesNotMatch(seeder, /UpdateOrCreate/, 'an existing account keeps its name and password');
  assert.match(read(dir, 'database/seeders/seeders.go'), /var All = \[\]laravel\.Seeder\{\n\t\{Name: "database", Run: database\},\n\t\{Name: "kreft_admin", Run: kreftAdmin\},\n\}/);
  assert.match(read(dir, '.env.example'), /\n# The first administrator: laravel db:seed kreft_admin\nADMIN_EMAIL=\nADMIN_PASSWORD=\n$/);
  assert.ok(!exists(dir, '.env'), '.env is the developer\'s own');
  assert.match(out, /laravel db:seed kreft_admin /);

  const before = snapshot(dir);
  kreft(dir, '--auth', '--admin');
  assert.deepEqual(snapshot(dir), before, 'a second run changes nothing');
});

test('Laravel for Go: without --admin and without a terminal there is no admin area; --admin adds it later', (t) => {
  const dir = makeApp(t, 'laravel-go-app');
  kreft(dir, '--auth');
  assert.ok(exists(dir, 'kreft/accounts/accounts.go') && !exists(dir, 'kreft/admin'));
  assert.ok(!exists(dir, 'public/kreft/admin'));
  assert.match(read(dir, 'kreft/accounts/accounts.go'), /"is_admin": false, \/\/ kreft:is-admin/);
  assert.doesNotMatch(read(dir, 'models/user.go'), /IsAdmin/);
  assert.doesNotMatch(read(dir, 'commands/commands.go'), /admin/);
  assert.ok(!exists(dir, 'database/seeders/kreft_admin.go'), 'no admin seeder without the admin area');
  assert.doesNotMatch(read(dir, '.env.example'), /ADMIN_EMAIL/);

  kreft(dir, '--auth', '--admin');
  assert.match(read(dir, 'database/seeders/seeders.go'), /\{Name: "kreft_admin", Run: kreftAdmin\},/);
  assert.ok(exists(dir, 'kreft/admin/admin.go'));
  assert.match(read(dir, 'kreft/accounts/accounts.go'), /"is_admin": user\.IsAdmin,/, 'the kept accounts.go now shows the Admin link');
  const web = read(dir, 'routes/web.go');
  assert.equal(count(web, 'accounts.Routes(route)'), 1);
  assert.equal(count(web, 'admin.Routes(route)'), 1);
});

test('Laravel for Go: an app with its own admin area is not given another one, and an unusual file is left alone', (t) => {
  const dir = makeApp(t, 'laravel-go-app');
  const routes = 'package routes\n\nfunc Register(r *routing.Router) {\n\tr.Get("/admin", panel.Show)\n}\n';
  fs.writeFileSync(path.join(dir, 'routes', 'web.go'), routes);
  const out = kreft(dir, '--auth');
  assert.ok(!exists(dir, 'kreft/admin'), 'it has /admin already');
  assert.equal(read(dir, 'routes/web.go'), routes, 'not in the shape of a new app: unchanged');
  assert.match(out, /Add these by hand[\s\S]*routes\/web\.go: import "app\/kreft\/accounts", then in func Web: accounts\.Routes\(route\)/);
});

test('Laravel for Go: an app with its own admin seeder keeps it, and the Kreft one does not clash with it', (t) => {
  const dir = makeApp(t, 'laravel-go-app');
  const file = path.join(dir, 'database', 'seeders', 'seeders.go');
  const own = fs.readFileSync(file, 'utf8')
    .replace('\t{Name: "database", Run: database},\n', '\t{Name: "database", Run: database},\n\t{Name: "admin", Run: admin},\n')
    + '\nfunc admin(ctx context.Context) error {\n\treturn nil\n}\n';
  fs.writeFileSync(file, own);
  kreft(dir, '--auth', '--admin');
  const seeders = read(dir, 'database/seeders/seeders.go');
  assert.match(seeders, /\t\{Name: "admin", Run: admin\},\n\t\{Name: "kreft_admin", Run: kreftAdmin\},\n\}/);
  assert.equal(count(seeders, 'func admin('), 1);
  assert.doesNotMatch(read(dir, 'database/seeders/kreft_admin.go'), /func admin\(/);
});

test('Laravel for Go: a seeder list written on one line is left alone, and the line to add is printed', (t) => {
  const dir = makeApp(t, 'laravel-go-app');
  const file = path.join(dir, 'database', 'seeders', 'seeders.go');
  const list = 'var All = []laravel.Seeder{\n\t{Name: "database", Run: database},\n}\n';
  const own = fs.readFileSync(file, 'utf8').replace(list, 'var All = []laravel.Seeder{}\n');
  assert.ok(own.includes('var All = []laravel.Seeder{}\n'));
  fs.writeFileSync(file, own);
  const out = kreft(dir, '--auth', '--admin');
  assert.equal(read(dir, 'database/seeders/seeders.go'), own, 'not pasted into the next function');
  assert.match(out, /database\/seeders\/seeders\.go: add \{Name: "kreft_admin", Run: kreftAdmin\}, to All/);
});

test('Laravel for Rust: --auth --admin adds the two modules, the pages, the routes and what User needs', (t) => {
  const dir = makeApp(t, 'laravel-rust-app');
  const out = kreft(dir, '--auth', '--admin');
  for (const file of ['src/kreft_accounts.rs', 'src/kreft_admin.rs', 'public/kreft/auth/Dashboard.kreft', 'public/kreft/admin/Overview.kreft']) {
    assert.ok(exists(dir, file), file);
  }
  assert.match(read(dir, 'src/kreft_accounts.rs'), /"is_admin": user\.is_admin,/);
  assert.match(read(dir, 'src/lib.rs'), /pub mod http;\npub mod kreft;\npub mod kreft_accounts;\npub mod kreft_admin;\npub mod listeners;/, 'in the order rustfmt keeps');
  assert.match(read(dir, 'src/routes/web.rs'), /pub fn routes\(route: &mut Router\) \{\n {4}crate::kreft_accounts::routes\(route\);\n {4}crate::kreft_admin::routes\(route\);\n\n/);
  const user = read(dir, 'src/models/user.rs');
  assert.match(user, /use laravel::auth::\{Authenticatable, MustVerifyEmail, RememberToken\};/);
  assert.match(user, /#\[derive\(Authenticatable, MustVerifyEmail\)\]/);
  assert.match(user, /pub email_verified_at: Option<Timestamp>,\n {4}#\[default\]\n {4}pub is_admin: bool,\n/, 'create! may leave it out');
  assert.match(user, /impl From<&User> for laravel::mail::Address \{/);
  assert.ok(fs.readdirSync(path.join(dir, 'database', 'migrations')).some((f) => f.endsWith('_add_is_admin_to_users_table.rs')));
  assert.match(out, /laravel migrate/);

  assert.match(read(dir, 'src/kreft_admin.rs'), /let email = email\.to_lowercase\(\);\n {4}let Some\(mut user\) = User::first_where/, 'kreft:admin finds Jane@Example.com');

  // the kreft_admin seeder, declared where rustfmt keeps it; the app finds #[seeder] functions by itself
  const seeder = read(dir, 'database/seeders/kreft_admin.rs');
  assert.match(seeder, /#\[seeder\]\npub async fn kreft_admin\(\)/);
  assert.match(seeder, /let email = email\.to_lowercase\(\);/, 'saved in lowercase, as the register page saves it');
  assert.match(seeder, /Rule::email\(\), Rule::max_length\(255\)/, 'the register page\'s rules');
  assert.match(seeder, /Rule::password\(\)/);
  assert.match(seeder, /password\.len\(\) > MAX_PASSWORD_BYTES/, 'the 72-byte limit the register page gets from its Password type');
  assert.match(seeder, /\.entry\("ADMIN_PASSWORD"\.to_owned\(\)\)\s*\.or_default\(\)\s*\.push\(PasswordTooLong\.to_string\(\)\)/, 'the limit joins the key\'s own line, before any hashing');
  assert.match(seeder, /format!\("\{key\} in \.env: \{\}", messages\.join\(" "\)\)/, 'one line per .env key, which names it');
  assert.match(seeder, /User::first_or_create\(/, 'made only when missing');
  assert.doesNotMatch(seeder, /update_or_create/, 'an existing account keeps its name and password');
  assert.match(read(dir, 'database/seeders/mod.rs'), /use crate::models::User;\n\nmod kreft_admin;\n\npub use kreft_admin::kreft_admin;\n\n#\[seeder\(default, without_events\)\]/);
  assert.match(read(dir, '.env.example'), /\n# The first administrator: laravel db:seed kreft_admin\nADMIN_EMAIL=\nADMIN_PASSWORD=\n$/);
  assert.match(out, /laravel db:seed kreft_admin /);

  const before = snapshot(dir);
  kreft(dir, '--auth', '--admin');
  assert.deepEqual(snapshot(dir), before, 'a second run changes nothing');
});

test('Laravel for Rust: --auth --no-admin adds only the accounts', (t) => {
  const dir = makeApp(t, 'laravel-rust-app');
  kreft(dir, '--auth', '--no-admin');
  assert.ok(exists(dir, 'src/kreft_accounts.rs') && !exists(dir, 'src/kreft_admin.rs'));
  assert.doesNotMatch(read(dir, 'src/lib.rs'), /kreft_admin/);
  assert.doesNotMatch(read(dir, 'src/models/user.rs'), /is_admin/);
  assert.ok(!exists(dir, 'database/seeders/kreft_admin.rs'));
  assert.doesNotMatch(read(dir, 'database/seeders/mod.rs'), /kreft_admin/);
});

test('the Rust seeder edit keeps `mod` and `pub use` lines in rustfmt\'s order, and leaves an unusual mod.rs alone', () => {
  const own = 'use laravel::db::seeder;\n\nmod posts;\nmod users;\n\npub use posts::posts;\npub use users::users;\n\n#[seeder(default)]\n';
  assert.equal(withSeederModule(own, 'kreft_admin', 'kreft_admin'),
    'use laravel::db::seeder;\n\nmod kreft_admin;\nmod posts;\nmod users;\n\npub use kreft_admin::kreft_admin;\npub use posts::posts;\npub use users::users;\n\n#[seeder(default)]\n');
  assert.equal(withSeederModule('mod posts;\n\n#[seeder]\n', 'kreft_admin', 'kreft_admin'), null, '`mod` lines without `pub use` lines');
  assert.equal(withSeederModule('#[seeder]\npub async fn database() {}\n', 'kreft_admin', 'kreft_admin'), null, 'no `use` lines to go under');
});

test('the Rust seeder edit does not clash with an app\'s own admin seeder', () => {
  const own = 'use laravel::db::seeder;\n\nmod users;\n\npub use users::admin;\n\n#[seeder(default)]\n';
  assert.equal(withSeederModule(own, 'kreft_admin', 'kreft_admin'),
    'use laravel::db::seeder;\n\nmod kreft_admin;\nmod users;\n\npub use kreft_admin::kreft_admin;\npub use users::admin;\n\n#[seeder(default)]\n');
});

test('the Rust seeder edit leaves a mod.rs alone when its lines are not in one sorted run each', () => {
  const testsModule = 'use x::y;\n\nmod alpha;\nmod beta;\n\npub use alpha::alpha;\npub use beta::beta;\n\n#[cfg(test)]\nmod tests;\n';
  assert.equal(withSeederModule(testsModule, 'kreft_admin', 'kreft_admin'), null, 'a #[cfg(test)] module after the re-exports');
  const reexportsFirst = 'use x::y;\n\npub use alpha::alpha;\npub use beta::beta;\n\nmod alpha;\nmod beta;\n';
  assert.equal(withSeederModule(reexportsFirst, 'kreft_admin', 'kreft_admin'), null, '`pub use` lines above the `mod` lines');
  const attribute = 'use x::y;\n\n#[path = "a.rs"]\nmod alpha;\nmod beta;\n\npub use alpha::alpha;\npub use beta::beta;\n';
  assert.equal(withSeederModule(attribute, 'kreft_admin', 'kreft_admin'), null, 'an attribute above the first `mod` line');
});

test('Laravel (PHP): --auth points to the starter kits, which already have these pages', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-laravel-auth-php-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, 'artisan'), '');
  fs.writeFileSync(path.join(dir, 'composer.json'), '{}');
  assert.match(kreft(dir, '--auth'), /--auth is for Laravel for Go and Rust[\s\S]*laravel new my-app --livewire/);
  assert.ok(!exists(dir, 'public/kreft/auth'));
});

test('the Go edits line a struct field up as gofmt does, and add to the end of a list', () => {
  const struct = 'type T struct {\n\tA    string `json:"a"`\n\tLong int    `json:"long"`\n}\n';
  assert.equal(withStructField(struct, 'T', 'Long', 'B', 'bool', '`json:"b"`'),
    'type T struct {\n\tA    string `json:"a"`\n\tB    bool   `json:"b"`\n\tLong int    `json:"long"`\n}\n');
  assert.equal(withStructField(struct, 'T', 'Missing', 'B', 'bool', '`json:"b"`'), null, 'no such field: nothing to line up with');
  assert.equal(withSliceItem('var All = []X{\n\ta,\n}\n', 'var All = []X{', 'b,'), 'var All = []X{\n\ta,\n\tb,\n}\n');
  assert.equal(withSliceItem('var All = []X{}\n\nfunc f() {\n}\n', 'var All = []X{', 'b,'), null, 'a list on one line: not into the next function');
});

// a folder with only .env.example (or none, for null), for addAdminEnvKeys; returns the folder
function withEnvExample(t, text) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-laravel-env-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  if (text !== null) fs.writeFileSync(path.join(dir, '.env.example'), text);
  return dir;
}

test('.env.example gets the admin keys in its own line endings, once, and only the ones it lacks', (t) => {
  const crlf = withEnvExample(t, 'APP_NAME=Laravel\r\nAPP_ENV=local\r\n');
  addAdminEnvKeys(crlf, { created: [], updated: [] });
  const crlfText = read(crlf, '.env.example');
  assert.equal(crlfText, 'APP_NAME=Laravel\r\nAPP_ENV=local\r\n\r\n# The first administrator: laravel db:seed kreft_admin\r\nADMIN_EMAIL=\r\nADMIN_PASSWORD=\r\n');
  assert.doesNotMatch(crlfText, /[^\r]\n/, 'no bare \\n in a CRLF file');

  const half = withEnvExample(t, 'APP_NAME=Laravel\nADMIN_PASSWORD=\n');
  const ctx = { created: [], updated: [] };
  addAdminEnvKeys(half, ctx);
  const halfText = read(half, '.env.example');
  assert.match(halfText, /^ADMIN_EMAIL=$/m);
  assert.equal(count(halfText, 'ADMIN_PASSWORD='), 1);
  assert.deepEqual(ctx.updated, ['.env.example']);

  addAdminEnvKeys(half, ctx);
  assert.equal(read(half, '.env.example'), halfText, 'a second call changes nothing');

  const none = withEnvExample(t, null);
  addAdminEnvKeys(none, { created: [], updated: [] });
  assert.ok(!exists(none, '.env.example'), 'no .env.example: nothing is written');
});
