'use strict';
// kreft publish: clone or inherit theme.css, colors.css, Edge components, layouts, error pages, or extend any file.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const KREFT = path.join(__dirname, '..', 'bin', 'kreftjs.js');
const run = (args, cwd) => spawnSync(process.execPath, [KREFT, ...args], { cwd, encoding: 'utf8', input: '' });

function newApp(t, flags = ['--js', '--no-auth']) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-pub-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const r = run(['new', 'app', ...flags], dir);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  return path.join(dir, 'app');
}

test('kreft publish theme & colors create override stylesheets and wire them into index.html', (t) => {
  const app = newApp(t);
  const r1 = run(['publish', 'theme'], app);
  assert.equal(r1.status, 0, r1.stdout + r1.stderr);
  const themeFile = path.join(app, 'frontend', 'theme.css');
  assert.ok(fs.existsSync(themeFile));
  assert.match(fs.readFileSync(themeFile, 'utf8'), /--edge-accent:/);
  const html = fs.readFileSync(path.join(app, 'frontend', 'index.html'), 'utf8');
  assert.match(html, /href="theme\.css"/);

  // Never overwrites without --force
  fs.writeFileSync(themeFile, '/* custom */');
  const r2 = run(['publish', 'theme'], app);
  assert.equal(r2.status, 0);
  assert.equal(fs.readFileSync(themeFile, 'utf8'), '/* custom */');

  // --force overwrites cleanly
  const r3 = run(['publish', 'theme', '--force'], app);
  assert.equal(r3.status, 0);
  assert.match(fs.readFileSync(themeFile, 'utf8'), /inherits every token/);

  // colors alias creates colors.css
  const r4 = run(['publish', 'colors'], app);
  assert.equal(r4.status, 0);
  assert.ok(fs.existsSync(path.join(app, 'frontend', 'colors.css')));
});

test('kreft publish edge <Component> clones a single mobile component and extend inherits CSS files', (t) => {
  const app = newApp(t);
  const r1 = run(['publish', 'edge', 'EdgeButton'], app);
  assert.equal(r1.status, 0, r1.stdout + r1.stderr);
  assert.ok(fs.existsSync(path.join(app, 'frontend', 'components', 'edge', 'EdgeButton.kreft')));

  const r2 = run(['publish', 'extend', 'frontend/ui.css', 'frontend/brand-colors.css'], app);
  assert.equal(r2.status, 0, r2.stdout + r2.stderr);
  const inherited = fs.readFileSync(path.join(app, 'frontend', 'brand-colors.css'), 'utf8');
  assert.match(inherited, /@import '\.\/ui\.css';/);
  assert.match(fs.readFileSync(path.join(app, 'frontend', 'index.html'), 'utf8'), /href="brand-colors\.css"/);
});
