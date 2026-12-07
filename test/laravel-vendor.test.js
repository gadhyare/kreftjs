'use strict';
// `kreft init laravel --vendor` puts kreftjs.js and kreft-bridge.js in public/vendor/kreft/ instead of public/js/, apart
// from the app's own JavaScript, in a Laravel (PHP), Laravel for Rust or Laravel for Go app (bin/integrations/laravel-assets.js).
// The pages load them from there, the helpers version them there, a later run keeps the folder, and --js moves them back.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { withFolder } = require('../bin/integrations/laravel-assets.js');

const CLI = path.join(__dirname, '..', 'bin', 'kreftjs.js');

function makeApp(t, files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-laravel-vendor-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const [name, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), content);
  }
  return dir;
}

function kreft(dir, ...args) {
  const result = spawnSync(process.execPath, [CLI, 'init', 'laravel', ...args], { cwd: dir, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  return result.stdout;
}

const exists = (dir, file) => fs.existsSync(path.join(dir, file));
const read = (dir, file) => fs.readFileSync(path.join(dir, file), 'utf8');

const PHP_APP = { artisan: '#!/usr/bin/env php\n', 'composer.json': '{"name":"laravel/laravel"}' };
const RUST_APP = {
  'Cargo.toml': '[package]\nname = "app"\nversion = "0.1.0"\n\n[dependencies]\nlaravel-rust = "0.2"\nserde = "1"\nserde_json = "1"\n',
  'src/lib.rs': 'mod app;\n',
  'package.json': '{"name":"app"}',
};
const GO_APP = {
  'go.mod': 'module app\n\ngo 1.27\n\nrequire go.laravel.com v0.2.0\n',
  'services/services.go': 'package services\n\nimport (\n\tlaravel "go.laravel.com"\n\t"go.laravel.com/config"\n)\n\ntype Services struct{}\n\nfunc New(env *config.Env, app *laravel.App) Services {\n\treturn Services{}\n}\n',
};

test('the folder is rewritten only in the runtime\'s own paths', () => {
  assert.equal(withFolder("asset('js/kreftjs.js') public_path('js/kreft-bridge.js')", 'vendor/kreft'),
    "asset('vendor/kreft/kreftjs.js') public_path('vendor/kreft/kreft-bridge.js')");
  assert.equal(withFolder('src="/vendor/kreft/kreftjs.js?v=1"', 'js'), 'src="/js/kreftjs.js?v=1"');
  assert.equal(withFolder("asset('js/app.js') 'js/kreftjs.json' 'js/kreftjs.js.map'", 'vendor/kreft'), "asset('js/app.js') 'js/kreftjs.json' 'js/kreftjs.js.map'", 'the app\'s own files are left alone');
  assert.equal(withFolder('in public/js/kreftjs.js.', 'vendor/kreft'), 'in public/vendor/kreft/kreftjs.js.', 'a sentence may end after the name');
});

test('Laravel (PHP): --vendor puts the runtime in public/vendor/kreft, a later run keeps it there, --js moves it back', (t) => {
  const dir = makeApp(t, PHP_APP);
  kreft(dir, '--vendor');
  assert.ok(exists(dir, 'public/vendor/kreft/kreftjs.js') && exists(dir, 'public/vendor/kreft/kreft-bridge.js'));
  assert.ok(!exists(dir, 'public/js'), 'nothing in public/js');
  for (const view of ['resources/views/kreft.blade.php', 'resources/views/components/kreft.blade.php']) {
    const blade = read(dir, view);
    assert.match(blade, /asset\('vendor\/kreft\/kreftjs\.js'\) \}\}\?v=\{\{ @filemtime\(public_path\('vendor\/kreft\/kreftjs\.js'\)\)/, view);
    assert.match(blade, /asset\('vendor\/kreft\/kreft-bridge\.js'\)/, view);
    assert.doesNotMatch(blade, /'js\//, view);
  }

  const again = kreft(dir);
  assert.doesNotMatch(again, /UPDATED|REMOVED/, 'without a flag the folder in use is kept');
  assert.ok(exists(dir, 'public/vendor/kreft/kreftjs.js') && !exists(dir, 'public/js'));

  const back = kreft(dir, '--js');
  assert.match(back, /REMOVED {2}public\/vendor\/kreft\/kreftjs\.js/);
  assert.ok(exists(dir, 'public/js/kreftjs.js') && exists(dir, 'public/js/kreft-bridge.js'));
  assert.ok(!exists(dir, 'public/vendor'), 'the empty vendor folders are removed');
  assert.match(read(dir, 'resources/views/kreft.blade.php'), /asset\('js\/kreftjs\.js'\)/);
});

test('Laravel (PHP): an app installed in public/js moves to public/vendor/kreft, and a folder with other files stays', (t) => {
  const dir = makeApp(t, PHP_APP);
  kreft(dir);
  fs.writeFileSync(path.join(dir, 'public', 'js', 'app.js'), '// the app\'s own\n');
  const out = kreft(dir, '--vendor');
  assert.match(out, /UPDATED {2}resources\/views\/kreft\.blade\.php {2}\(loads the runtime from public\/vendor\/kreft\/\)/);
  assert.match(out, /REMOVED {2}public\/js\/kreft-bridge\.js/);
  assert.ok(!exists(dir, 'public/js/kreftjs.js') && exists(dir, 'public/js/app.js'), 'only Kreft\'s files leave public/js');
  assert.match(read(dir, 'resources/views/components/kreft.blade.php'), /asset\('vendor\/kreft\/kreftjs\.js'\)/);
});

test('Laravel for Rust: --vendor names public/vendor/kreft in the page, in asset_version() and in .prettierignore', (t) => {
  const dir = makeApp(t, RUST_APP);
  kreft(dir, '--vendor');
  assert.ok(exists(dir, 'public/vendor/kreft/kreftjs.js') && !exists(dir, 'public/js'));
  const page = read(dir, 'resources/views/kreft.html');
  assert.match(page, /src="\/vendor\/kreft\/kreftjs\.js\?v=/);
  assert.match(page, /src="\/vendor\/kreft\/kreft-bridge\.js\?v=/);
  assert.match(read(dir, 'src/kreft.rs'), /\["vendor\/kreft\/kreftjs\.js", "vendor\/kreft\/kreft-bridge\.js"\]/);
  const ignore = read(dir, '.prettierignore');
  assert.match(ignore, /^public\/vendor\/kreft\/kreftjs\.js$/m);
  assert.doesNotMatch(ignore, /public\/js\//);
});

test('Laravel for Go: --vendor names public/vendor/kreft in the page and in assetVersion(), and --js moves it back', (t) => {
  const dir = makeApp(t, GO_APP);
  kreft(dir, '--vendor');
  assert.ok(exists(dir, 'public/vendor/kreft/kreft-bridge.js') && !exists(dir, 'public/js'));
  assert.match(read(dir, 'resources/views/kreft.html'), /src="\/vendor\/kreft\/kreftjs\.js\?v=\{\{\.Version\}\}"/);
  assert.match(read(dir, 'kreft/kreft.go'), /\[\]string\{"vendor\/kreft\/kreftjs\.js", "vendor\/kreft\/kreft-bridge\.js"\}/);

  kreft(dir, '--js');
  assert.ok(exists(dir, 'public/js/kreftjs.js') && !exists(dir, 'public/vendor'));
  assert.match(read(dir, 'kreft/kreft.go'), /\[\]string\{"js\/kreftjs\.js", "js\/kreft-bridge\.js"\}/);
});
