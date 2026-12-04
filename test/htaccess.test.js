// kreft build writes dist/.htaccess: page addresses open index.html, but /api/ and missing files stay real 404s
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const CLI = path.join(__dirname, '..', 'bin', 'kreftjs.js');

function site(...flags) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-htaccess-'));
  fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html><html><head><base href="/"></head><body><div id="app"></div><script src="kreftjs.js"></script><script>Kreftjs.app("App.kreft").mount("#app")</script></body></html>');
  fs.writeFileSync(path.join(dir, 'App.kreft'), '<view><p>hi</p></view>\n');
  const out = path.join(dir, 'out');
  const r = spawnSync(process.execPath, [CLI, 'build', dir, '--out', out, ...flags], { encoding: 'utf8' });
  assert.strictEqual(r.status, 0, r.stdout + r.stderr);
  return { dir, out };
}

test('build: .htaccess sends page addresses to index.html, not /api/ or files', () => {
  const { dir, out } = site();
  try {
    const rules = fs.readFileSync(path.join(out, '.htaccess'), 'utf8');
    assert.match(rules, /RewriteBase \/\n/);
    assert.match(rules, /RewriteCond %\{REQUEST_FILENAME\} !-f/);
    // a folder without an index.html (the docs/ folder next to the /docs page) must not end in a 403
    assert.match(rules, /RewriteCond %\{REQUEST_FILENAME\}\/index\.html !-f/);
    assert.doesNotMatch(rules, /!-d/);
    assert.match(rules, /RewriteCond %\{REQUEST_URI\} !\^\/api\//);
    assert.match(rules, /RewriteCond %\{REQUEST_URI\} !\\\.\[A-Za-z0-9\]\+\$/);
    assert.match(rules, /RewriteRule \. \/index\.html \[L\]/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('build --base /app/: the rules follow the folder; --no-htaccess writes nothing', () => {
  const a = site('--base', '/app/');
  try {
    const rules = fs.readFileSync(path.join(a.out, '.htaccess'), 'utf8');
    assert.match(rules, /RewriteBase \/app\//);
    assert.match(rules, /!\^\/app\/api\//);
    assert.match(rules, /RewriteRule \. \/app\/index\.html \[L\]/);
  } finally { fs.rmSync(a.dir, { recursive: true, force: true }); }
  const b = site('--no-htaccess');
  try { assert.ok(!fs.existsSync(path.join(b.out, '.htaccess'))); }
  finally { fs.rmSync(b.dir, { recursive: true, force: true }); }
});

test('build: scripts and style sheets get a hash in their address, so a host cache cannot keep an old runtime', () => {
  const a = site();
  try {
    const html = fs.readFileSync(path.join(a.out, 'index.html'), 'utf8');
    const hashes = Object.fromEntries([...html.matchAll(/(?:src|href)="([^"?]+\.(?:js|css))\?v=([0-9a-f]{8})"/g)].map((m) => [m[1], m[2]]));
    assert.ok(hashes['kreftjs.js'] && hashes['app.js'], 'kreftjs.js and app.js carry ?v=hash: ' + html);
    const rules = fs.readFileSync(path.join(a.out, '.htaccess'), 'utf8');
    assert.match(rules, /FilesMatch "\^index\\\.html\$"[\s\S]*Cache-Control "no-cache"/);
    // the same site again: the same hashes; a changed page: only app.js moves
    fs.writeFileSync(path.join(a.dir, 'App.kreft'), '<view><p>changed</p></view>\n');
    const r = spawnSync(process.execPath, [CLI, 'build', a.dir, '--out', path.join(a.dir, 'out2')], { encoding: 'utf8' });
    assert.strictEqual(r.status, 0, r.stdout + r.stderr);
    const html2 = fs.readFileSync(path.join(a.dir, 'out2', 'index.html'), 'utf8');
    const hashes2 = Object.fromEntries([...html2.matchAll(/(?:src|href)="([^"?]+\.(?:js|css))\?v=([0-9a-f]{8})"/g)].map((m) => [m[1], m[2]]));
    assert.strictEqual(hashes2['kreftjs.js'], hashes['kreftjs.js'], 'an unchanged file keeps its hash');
    assert.notStrictEqual(hashes2['app.js'], hashes['app.js'], 'a changed page gets a new app.js address');
  } finally { fs.rmSync(a.dir, { recursive: true, force: true }); }
});

test('build: .htaccess keeps hashed files for a year, never index.html, and asks for https next time', () => {
  const { dir, out } = site();
  try {
    const rules = fs.readFileSync(path.join(out, '.htaccess'), 'utf8');
    assert.match(rules, /RewriteCond %\{QUERY_STRING\} \(\^\|&\)v=\[0-9a-f\]\{6,\}\n  RewriteRule \.\* - \[E=KREFT_HASHED:1\]/);
    assert.match(rules, /Header set Cache-Control "public, max-age=31536000, immutable" env=KREFT_HASHED/);
    assert.match(rules, /Header always set Strict-Transport-Security "max-age=31536000" env=HTTPS/);
    assert.match(rules, /Header always set X-Content-Type-Options "nosniff"/);
    assert.match(rules, /Header always set X-Frame-Options "SAMEORIGIN"/);
    assert.match(rules, /Header always set Referrer-Policy "strict-origin-when-cross-origin"/);
    assert.match(rules, /Header always set Content-Security-Policy "frame-ancestors 'self'; base-uri 'self'; object-src 'none'"/);
    assert.match(rules, /<FilesMatch "\^index\\\.html\$">\n    Header set Cache-Control "no-cache"/, 'index.html still always revalidates');
    assert.doesNotMatch(rules, /<If /, '<If> would be an error on Apache 2.2');
    assert.doesNotMatch(rules, /includeSubDomains|preload/, 'HSTS is for this host only');
    // the marker rule comes before the rule that stops on index.html, so every file is marked
    assert.ok(rules.indexOf('KREFT_HASHED:1') < rules.indexOf('RewriteRule ^index'));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
