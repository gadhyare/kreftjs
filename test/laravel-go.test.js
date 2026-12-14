'use strict';
// `kreft init laravel` in a Laravel for Go app installs the kreft package (the server half of
// docs/PAGE_PROTOCOL.md), its HTML page and the same kreft-bridge.js the PHP integration uses.
// The Go code itself is checked by kreft/kreft_test.go, which runs with `go test ./...` in the app.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { withImport } = require('../bin/integrations/laravel-go.js');

const ROOT = path.join(__dirname, '..');
const { filesIn, fileToCopy } = require('../bin/integrations/minified.js');
const CLI = path.join(ROOT, 'bin', 'kreftjs.js');
const GO = path.join(ROOT, 'templates', 'integrations', 'laravel-go');

const GO_MOD = `module app

go 1.27

require go.laravel.com v0.2.0

require (
\tgithub.com/google/uuid v1.6.0 // indirect
)
`;

// services/services.go as a new Laravel for Go app has it.
const SERVICES_GO = `package services

import (
\t"context"

\tlaravel "go.laravel.com"
\t"go.laravel.com/config"
)

type Services struct{}

func New(env *config.Env, app *laravel.App) Services {
\treturn Services{}
}

func From(ctx context.Context) *Services {
\treturn laravel.ServicesOf[*Services](ctx)
}
`;

function makeGoApp(t, files = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-laravel-go-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const all = { 'go.mod': GO_MOD, 'services/services.go': SERVICES_GO, ...files };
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

test('kreft init laravel in a Laravel for Go app installs the kreft package, its page and the bridge', (t) => {
  const dir = makeGoApp(t);
  const out = kreft(dir, 'init', 'laravel');

  assert.match(out, /Kreft configured for Laravel for Go/);
  for (const file of ['kreft/kreft.go', 'kreft/kreft_test.go', 'resources/views/kreft.html', 'public/js/kreftjs.js',
    'public/js/kreft-bridge.js', 'public/kreft/Counter.kreft', 'public/kreft/AGENTS.md']) {
    assert.ok(fs.existsSync(path.join(dir, file)), `${file} is installed`);
  }
  assert.equal(read(dir, 'kreft/kreft.go'), read(GO, 'kreft/kreft.go'));
  // the bridge, minified when this checkout has an up-to-date minified copy (test/laravel-minified.test.js)
  assert.equal(read(dir, 'public/js/kreft-bridge.js'), fs.readFileSync(fileToCopy(filesIn()['kreft-bridge.js']), 'utf8'));
  assert.ok(!fs.existsSync(path.join(dir, 'src', 'kreft.rs')), 'no Rust helper in a Go app');
  assert.ok(!fs.existsSync(path.join(dir, 'lib', 'laravel.js')), 'no Sanctum client in a Go app');
});

test('services.New registers the app routes once, with the import where gofmt keeps it', (t) => {
  const dir = makeGoApp(t);
  const out = kreft(dir, 'init', 'laravel');
  const services = read(dir, 'services/services.go');
  assert.match(services, /\t"go\.laravel\.com\/config"\n\n\t"app\/kreft"\n\)/);
  assert.match(services, /func New\(env \*config\.Env, app \*laravel\.App\) Services \{\n\tkreft\.Register\(app\)\n\treturn/);
  assert.match(out, /UPDATED\s+services\/services\.go/);

  kreft(dir, 'init', 'laravel');
  assert.equal(read(dir, 'services/services.go'), services, 'a second run does not add the call again');
});

test('the import joins the app\'s own import group in alphabetical order', () => {
  const source = 'package x\n\nimport (\n\t"context"\n\n\t"app/jobs"\n\t"app/models"\n)\n';
  assert.equal(withImport(source, 'app/kreft'),
    'package x\n\nimport (\n\t"context"\n\n\t"app/jobs"\n\t"app/kreft"\n\t"app/models"\n)\n');
});

test('a services.go in another shape is left alone and the two lines to add are printed', (t) => {
  const custom = 'package services\n\nfunc New() Services { return Services{} }\n';
  const dir = makeGoApp(t, { 'services/services.go': custom });
  const out = kreft(dir, 'init', 'laravel');
  assert.equal(read(dir, 'services/services.go'), custom);
  assert.match(out, /import "app\/kreft"/);
  assert.match(out, /kreft\.Register\(app\)/);
});

test('the module name in go.mod is the import path of the kreft package', (t) => {
  const dir = makeGoApp(t, { 'go.mod': GO_MOD.replace('module app', 'module example.com/shop') });
  kreft(dir, 'init', 'laravel');
  assert.match(read(dir, 'services/services.go'), /\t"example\.com\/shop\/kreft"/);
});

test('a plain kreft init finds a Laravel for Go app by its go.mod', (t) => {
  const dir = makeGoApp(t);
  assert.match(kreft(dir, 'init'), /Kreft configured for Laravel for Go/);
});

test('a Go module that does not require go.laravel.com is not taken for a Laravel app', (t) => {
  const dir = makeGoApp(t, { 'go.mod': 'module tool\n\ngo 1.27\n\nrequire go.laravel.community v1.0.0\n' });
  kreft(dir, 'init', 'laravel');
  assert.ok(!fs.existsSync(path.join(dir, 'kreft', 'kreft.go')));
  assert.equal(read(dir, 'services/services.go'), SERVICES_GO);
});

test('the page links the app CSS with Go template syntax when the app builds it with Vite', (t) => {
  const dir = makeGoApp(t, { 'resources/css/app.css': '@import "tailwindcss";\n', 'vite.config.ts': '', 'package.json': '{}' });
  kreft(dir, 'init', 'laravel');
  assert.match(read(dir, 'resources/views/kreft.html'), /\{\{vite "resources\/css\/app\.css"\}\}\n<\/head>/);
  assert.match(read(dir, '.prettierignore'), /public\/js\/kreftjs\.js\npublic\/js\/kreft-bridge\.js\n$/);
});

test('kreft laravel:page in a Laravel for Go app shows the Go handler code', (t) => {
  const dir = makeGoApp(t);
  const out = kreft(dir, 'laravel:page', 'Users');
  assert.ok(fs.existsSync(path.join(dir, 'public', 'kreft', 'Users.kreft')));
  assert.match(out, /kreft\.Page\("Users"\)/);
  assert.doesNotMatch(out, /Kreft::render|kreft::page/);
});

// The Go helper is written from docs/PAGE_PROTOCOL.md: it must keep speaking the same headers and fields.
test('the Go helper and its page use every header, field and marker of the page protocol', () => {
  const helper = read(GO, 'kreft/kreft.go');
  const shell = read(GO, 'resources/views/kreft.html');

  for (const header of ['X-Kreft', 'X-Kreft-Location', 'X-Kreft-Partial-Data', 'X-Kreft-Partial-Except']) {
    assert.ok(helper.includes(`"${header}"`), `kreft.go uses the header ${header}`);
  }
  for (const field of ['component', 'src', 'props', 'title', 'url', 'deferred', 'merge']) {
    assert.ok(helper.includes(`"${field}":`), `kreft.go sends the field ${field}`);
  }
  assert.match(helper, /"__deferred"/);
  assert.match(helper, /http\.StatusConflict/);
  assert.match(helper, /json\.Marshal/, 'props are written with encoding/json, which escapes < and >');
  for (const marker of ['data-kreft-page', 'data-kreft-props', '__KREFT_ROUTES__', 'name="csrf-token"']) {
    assert.ok(shell.includes(marker), `kreft.html writes ${marker}`);
  }
});
