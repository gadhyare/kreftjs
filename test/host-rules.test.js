// kreft build writes the page-address rules for Netlify/Cloudflare (_redirects), IIS (web.config), nginx and a 404.html
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const CLI = path.join(__dirname, '..', 'bin', 'kreftjs.js');

function build(...flags) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-host-rules-'));
  fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html><html><head></head><body><div id="app"></div><script src="kreftjs.js"></script><script>Kreftjs.app("App.kreft").mount("#app")</script></body></html>');
  fs.writeFileSync(path.join(dir, 'App.kreft'), '<view><p>hi</p></view>\n');
  const out = path.join(dir, 'out');
  const r = spawnSync(process.execPath, [CLI, 'build', dir, '--out', out, ...flags], { encoding: 'utf8' });
  assert.strictEqual(r.status, 0, r.stdout + r.stderr);
  return { dir, out };
}

test('build: a domain root gets _redirects, web.config, nginx-kreft.conf and 404.html', () => {
  const { dir, out } = build();
  try {
    assert.match(fs.readFileSync(path.join(out, '_redirects'), 'utf8'), /^\/\*  \/index\.html  200$/m);
    const config = fs.readFileSync(path.join(out, 'web.config'), 'utf8');
    assert.match(config, /<action type="Rewrite" url="\/index\.html" \/>/);
    assert.match(config, /<add input="\{REQUEST_FILENAME\}" matchType="IsFile" negate="true" \/>/);
    const nginx = fs.readFileSync(path.join(out, 'nginx-kreft.conf'), 'utf8');
    assert.match(nginx, /try_files \$uri \$uri\/ \/index\.html;/);
    assert.ok(fs.existsSync(path.join(out, '404.html')), '404.html is written');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('build --base /app/: every rule follows the folder', () => {
  const { dir, out } = build('--base', '/app/');
  try {
    assert.match(fs.readFileSync(path.join(out, '_redirects'), 'utf8'), /^\/app\/\*  \/app\/index\.html  200$/m);
    assert.match(fs.readFileSync(path.join(out, 'web.config'), 'utf8'), /url="\/app\/index\.html"/);
    assert.match(fs.readFileSync(path.join(out, 'nginx-kreft.conf'), 'utf8'), /location \/app\/ \{[\s\S]*\/app\/index\.html;/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('build --no-htaccess writes none of the host rules', () => {
  const { dir, out } = build('--no-htaccess');
  try {
    for (const name of ['_redirects', 'web.config', 'nginx-kreft.conf', '404.html', '.htaccess']) {
      assert.ok(!fs.existsSync(path.join(out, name)), name + ' should not exist');
    }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('build: web.config is well-formed XML', () => {
  const { dir, out } = build();
  try {
    const config = fs.readFileSync(path.join(out, 'web.config'), 'utf8');
    // a parser-free check: every tag opened is closed in order
    const stack = [];
    for (const m of config.matchAll(/<(\/?)([A-Za-z][\w.]*)[^>]*?(\/?)>/g)) {
      if (m[3] === '/' || m[0].startsWith('<?')) continue;
      if (m[1]) assert.strictEqual(stack.pop(), m[2], 'closing tag ' + m[2]);
      else stack.push(m[2]);
    }
    assert.deepStrictEqual(stack, []);
    // XML forbids "--" inside a comment
    for (const c of config.matchAll(/<!--([\s\S]*?)-->/g)) assert.doesNotMatch(c[1], /--/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
