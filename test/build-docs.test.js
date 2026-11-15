'use strict';
// kreft new puts the Kreft manual in an app (frontend/docs/, at /docs in kreft dev) for the developer. kreft build must not
// ship it with the app: no docs/ folder in dist, the viewer not compiled into app.js, and no /docs route in the built app.
// --with-docs keeps it, and a site that adds its own manual with --include docs (kreftjs.com) still gets it.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const CLI = path.join(ROOT, 'bin', 'kreftjs.js');

function app() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-docs-'));
  fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html><html><head><base href="/"></head><body><div id="app"></div><script src="kreftjs.js"></script><script>Kreftjs.app("App.kreft").router("routes/web.kreft").mount("#app")</script></body></html>');
  fs.copyFileSync(path.join(ROOT, 'kreftjs.js'), path.join(dir, 'kreftjs.js'));
  fs.writeFileSync(path.join(dir, 'App.kreft'), '<view><kreft-view></kreft-view></view>\n');
  fs.mkdirSync(path.join(dir, 'pages'));
  fs.writeFileSync(path.join(dir, 'pages', 'Home.kreft'), '<view><p>home</p></view>\n');
  fs.mkdirSync(path.join(dir, 'routes'));
  fs.writeFileSync(path.join(dir, 'routes', 'web.kreft'), "Route.view('/', 'pages/Home.kreft')\nRoute.view('/docs', 'docs/Docs.kreft').name('docs')\n");
  // what kreft new copies: the manual, its viewer and its markdown reader
  fs.mkdirSync(path.join(dir, 'docs'));
  for (const f of ['Docs.kreft', 'markdown.js', 'README.md']) fs.copyFileSync(path.join(ROOT, 'docs', f), path.join(dir, 'docs', f));
  return dir;
}
const build = (dir, ...flags) => {
  const out = path.join(dir, 'dist');
  const r = spawnSync(process.execPath, [CLI, 'build', dir, '--out', out, '--no-minify', ...flags], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  return { out, log: r.stdout };
};

test('kreft build leaves the Kreft manual out of an app, and the built app has no /docs route', () => {
  const dir = app();
  try {
    const { out, log } = build(dir);
    assert.equal(fs.existsSync(path.join(out, 'docs')), false, 'no docs/ folder in dist');
    const appJs = fs.readFileSync(path.join(out, 'app.js'), 'utf8');
    assert.doesNotMatch(appJs, /dv-grid/, 'the manual viewer is not compiled into app.js');
    assert.match(appJs, /Kreftjs\.__omit\(\["docs\/"\]\)/);
    assert.match(log, /Left out docs\//);
    assert.ok(fs.existsSync(path.join(out, 'app.js')) && fs.existsSync(path.join(out, 'index.html')));
    // the runtime drops routes into docs/ because of __omit (checked in a browser with an app made by kreft new)
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('--with-docs keeps the manual, and a folder given with --include is never left out', () => {
  const dir = app();
  try {
    let { out } = build(dir, '--with-docs');
    assert.ok(fs.existsSync(path.join(out, 'docs', 'README.md')));
    assert.doesNotMatch(fs.readFileSync(path.join(out, 'app.js'), 'utf8'), /__omit/);
    ({ out } = build(dir, '--include', path.join(dir, 'docs')));
    assert.ok(fs.existsSync(path.join(out, 'docs', 'README.md')));
    // kreftjs.com: the app has a copy of the manual AND the build includes the repository's docs/ from elsewhere.
    // That folder becomes dist/docs, so the site's /docs route must not be dropped.
    const other = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-docs-other-'));
    try {
      fs.mkdirSync(path.join(other, 'docs'));
      fs.writeFileSync(path.join(other, 'docs', 'README.md'), '# Site manual\n');
      ({ out } = build(dir, '--include', path.join(other, 'docs')));
      assert.doesNotMatch(fs.readFileSync(path.join(out, 'app.js'), 'utf8'), /__omit/);
      assert.ok(fs.existsSync(path.join(out, 'docs', 'README.md')));
    } finally { fs.rmSync(other, { recursive: true, force: true }); }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('a docs/ folder of your own (not the Kreft manual) is still copied', () => {
  const dir = app();
  try {
    fs.rmSync(path.join(dir, 'docs', 'markdown.js'));
    fs.writeFileSync(path.join(dir, 'docs', 'guide.pdf'), 'PDF');
    const { out } = build(dir);
    assert.ok(fs.existsSync(path.join(out, 'docs', 'guide.pdf')));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
