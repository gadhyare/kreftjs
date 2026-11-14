// Security audit fixes: remote .kreft loading by <kreft-component :is>, the cleanHtml entity and raw-text gaps,
// secret files copied into dist by kreft build, and private folders reached with another letter case.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const net = require('node:net');
const http = require('node:http');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const CLI = path.join(ROOT, 'bin', 'kreftjs.js');

test('cleanHtml: uppercase hex entities cannot hide a javascript: address (no DOM)', () => {
  const { cleanHtml } = require(path.join(ROOT, 'kreftjs.js'));
  for (const html of ['<a href="&#X6A;avascript:alert(1)">c</a>', '<a href="&#X0006A;avascript:alert(1)">d</a>', '<a href=&#X6A;avascript:alert(1)>e</a>']) {
    assert.match(cleanHtml(html), /href="#"/, html);
  }
});

test('backend cleanHtml/unescapeHtml decode uppercase hex entities', () => {
  const html = require(path.join(ROOT, 'bin', 'backend', 'html.js'));
  const unescape = html.unescapeHtml || (html.Html && html.Html.unescape);
  if (unescape) assert.strictEqual(unescape('&#X6A;'), 'j');
  const clean = html.cleanHtml || (html.Html && html.Html.clean);
  if (clean) assert.doesNotMatch(clean('<a href="&#X6A;avascript:alert(1)">c</a>'), /href="&#X6A;avascript/i);
});

test('cleanHtml: raw-text elements (noembed, xmp, noframes, plaintext) are dropped with their content', () => {
  const { cleanHtml } = require(path.join(ROOT, 'kreftjs.js'));
  for (const tag of ['noembed', 'xmp', 'noframes']) {
    const out = cleanHtml(`<p>ok</p><${tag}><img src=x onerror=alert(1)></${tag}>`);
    assert.doesNotMatch(out, new RegExp(tag, 'i'), out);
    assert.doesNotMatch(out, /onerror/i, out);
  }
  assert.doesNotMatch(cleanHtml('<plaintext><img src=x onerror=alert(1)>'), /plaintext/i);
});

test('runtime: a .kreft file is only loaded from this site, never from data: or another origin', () => {
  const src = fs.readFileSync(path.join(ROOT, 'kreftjs.js'), 'utf8');
  const start = src.indexOf('function ownComponentUrl(url)');
  assert.ok(start > 0, 'ownComponentUrl exists');
  const body = src.slice(start, src.indexOf('\n  }\n', start) + 4);
  const check = (url, loc, base) => new Function('document', 'location', `${body}; return ownComponentUrl(${JSON.stringify(url)});`)({ baseURI: base || loc.href }, loc);
  const site = { href: 'https://app.example/page', protocol: 'https:', origin: 'https://app.example', host: 'app.example' };
  assert.strictEqual(check('components/Tab.kreft', site), true);
  assert.strictEqual(check('/components/Tab.kreft', site), true);
  assert.strictEqual(check('https://evil.example/x.kreft', site), false);
  assert.strictEqual(check('//evil.example/x.kreft', site), false);
  assert.strictEqual(check('data:text/plain,<script>x</script>#.kreft', site), false);
  assert.strictEqual(check('blob:https://app.example/1#.kreft', site), false);
  const file = { href: 'file:///app/index.html', protocol: 'file:', origin: 'null', host: '' };
  assert.strictEqual(check('pages/Home.kreft', file), true, 'file:// apps still load their own files');
  assert.strictEqual(check('https://evil.example/x.kreft', file), false);
  // compileDynamic goes through the same check before it loads anything
  assert.match(src, /else if \(ownComponentUrl\(is\)\) def = kreftComponent\(is\);/);
  assert.match(src, /function kreftComponent\(url\) \{\n\s+if \(!ownComponentUrl\(url\)\) throw/);
});

function flatProject() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-audit-'));
  fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html><html><head><base href="/"></head><body><div id="app"></div><script src="kreftjs.js"></script><script>Kreftjs.app("App.kreft").mount("#app")</script></body></html>');
  fs.writeFileSync(path.join(dir, 'App.kreft'), '<view><p>hi</p></view>\n');
  fs.writeFileSync(path.join(dir, '.npmrc'), '//registry.npmjs.org/:_authToken=DUMMY_NPM_TOKEN\n');
  fs.writeFileSync(path.join(dir, 'localhost-key.pem'), '-----BEGIN PRIVATE KEY-----\nDUMMY\n');
  fs.writeFileSync(path.join(dir, 'backup.sql'), 'INSERT INTO users VALUES (1);\n');
  fs.writeFileSync(path.join(dir, 'Dockerfile'), 'FROM node\n');
  fs.mkdirSync(path.join(dir, 'config'));
  fs.writeFileSync(path.join(dir, 'config', 'mail.js'), 'module.exports = { password: "DUMMY_CONFIG_SECRET" }\n');
  fs.mkdirSync(path.join(dir, 'server'));
  fs.writeFileSync(path.join(dir, 'server', 'hello.js'), 'const KEY = "DUMMY_SERVER_SECRET"; module.exports = () => KEY;\n');
  fs.writeFileSync(path.join(dir, 'server', 'typed.ts'), 'const KEY: string = "DUMMY_TS_SECRET"; export default KEY;\n');
  fs.mkdirSync(path.join(dir, '.well-known'));
  fs.writeFileSync(path.join(dir, '.well-known', 'security.txt'), 'Contact: mailto:security@example.com\n');
  fs.writeFileSync(path.join(dir, 'logo.png'), 'PNG');
  return dir;
}

test('build never copies dotfiles, keys, dumps, Docker files or flat config/ into dist', () => {
  const dir = flatProject();
  try {
    const out = path.join(dir, 'dist');
    const r = spawnSync(process.execPath, [CLI, 'build', dir, '--out', out], { encoding: 'utf8' });
    assert.strictEqual(r.status, 0, r.stdout + r.stderr);
    for (const f of ['.npmrc', 'localhost-key.pem', 'backup.sql', 'Dockerfile', path.join('config', 'mail.js')]) {
      assert.ok(!fs.existsSync(path.join(out, f)), `${f} must not be in dist`);
    }
    assert.ok(fs.existsSync(path.join(out, 'logo.png')), 'ordinary assets are copied');
    assert.ok(fs.existsSync(path.join(out, '.well-known', 'security.txt')), '.well-known stays a website folder');
    const ht = fs.readFileSync(path.join(out, '.htaccess'), 'utf8');
    assert.match(ht, /<FilesMatch[^>]*pem[^>]*>/, '.htaccess denies key files');
    assert.match(ht, /Require all denied/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

let canLoopback = false;
try {
  canLoopback = spawnSync(process.execPath, ['-e', `
    const net = require('node:net');
    const s = net.createServer().listen(0, '127.0.0.1', () => {
      const c = net.connect({ host: '127.0.0.1', port: s.address().port }, () => { c.end(); s.close(); process.exit(0); });
      c.on('error', () => { s.close(); process.exit(1); });
    });
    s.on('error', () => process.exit(1));
  `]).status === 0;
} catch (_) {}
const freePort = () => new Promise((ok) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });
const get = (port, url) => new Promise((ok, fail) => http.get({ port, host: '127.0.0.1', path: url }, (res) => {
  let body = ''; res.on('data', (d) => (body += d)); res.on('end', () => ok({ status: res.statusCode, body }));
}).on('error', fail));

for (const command of ['dev', 'serve']) test(`server (kreft ${command}): server/ and config/ stay private in any letter case`, { skip: !canLoopback && 'loopback network connection is restricted' }, async () => {
  const dir = flatProject();
  const port = await freePort();
  const child = spawn(process.execPath, [CLI, command, dir, '--port', String(port), ...(command === 'dev' ? ['--no-hot'] : [])], {
    cwd: dir, stdio: 'ignore',
    env: { ...process.env, KREFT_SSR: 'off', ...(command === 'serve' ? { APP_ENV: 'production', APP_KEY: 'base64:' + Buffer.alloc(32, 7).toString('base64') } : {}) },
  });
  try {
    let up = false;
    for (let i = 0; i < 60 && !up; i++) { try { await get(port, '/logo.png'); up = true; } catch (_) { await new Promise((ok) => setTimeout(ok, 100)); } }
    assert.ok(up, 'the server did not start');
    for (const url of ['/server/hello.js', '/SERVER/hello.js', '/Server/hello.js', '/config/mail.js', '/CONFIG/mail.js', '/server/typed.js', '/SERVER/typed.ts']) {
      const r = await get(port, url);
      assert.notStrictEqual(r.status, 200, `${url} must not be served`);
      assert.doesNotMatch(r.body, /DUMMY_(SERVER|CONFIG|TS)_SECRET/, url);
    }
    assert.strictEqual((await get(port, '/logo.png')).status, 200);
  } finally {
    child.kill();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
