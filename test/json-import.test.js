'use strict';
// .kreft files can import .json data directly (default, named, namespace, and `with { type: 'json' }`).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { spawnSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const CLI = path.join(ROOT, 'bin', 'kreftjs.js');
const Kreftjs = require(path.join(ROOT, 'kreftjs.js'));
const { createLightRenderer } = require(path.join(ROOT, 'bin', 'ssr', 'light.js'));

const writeFile = (file, content) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
};

function startStaticServer(dir) {
  const types = {
    '.js': 'text/javascript',
    '.html': 'text/html',
    '.css': 'text/css',
    '.json': 'application/json',
    '.kreft': 'text/plain',
  };
  const server = http.createServer((req, res) => {
    const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
    let file = path.join(dir, pathname);
    if (!file.startsWith(dir) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      if (path.extname(pathname)) {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        return res.end('Not found');
      }
      file = path.join(dir, 'index.html');
    }
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'text/plain' });
    res.end(fs.readFileSync(file));
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, origin: `http://127.0.0.1:${server.address().port}` });
    });
  });
}

test('Kreftjs.__import loads a JSON array and object as ES-module-shaped values', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-json-rt-'));
  writeFile(path.join(dir, 'vegetables.json'), JSON.stringify([
    { id: 1, name: 'Carrot', icon: '🥕', price: 1.5, available: 45 },
  ]));
  writeFile(path.join(dir, 'store.json'), JSON.stringify({
    title: 'Fresh Market',
    currency: 'USD',
    default: 'fallback',
  }));
  writeFile(path.join(dir, 'broken.json'), '{ not valid json');

  const { server, origin } = await startStaticServer(dir);
  try {
    const listMod = await Kreftjs.__import(`${origin}/vegetables.json?v=12345678`);
    assert.equal(Array.isArray(listMod.default), true);
    assert.equal(listMod.default[0].name, 'Carrot');

    const objMod = await Kreftjs.__import(`${origin}/store.json`);
    assert.equal(objMod.title, 'Fresh Market');
    assert.equal(objMod.currency, 'USD');
    assert.equal(objMod.default.title, 'Fresh Market', 'default export is always the whole JSON object');

    await assert.rejects(
      () => Kreftjs.__import(`${origin}/missing.json`),
      /Could not load JSON.*HTTP 404/
    );
    await assert.rejects(
      () => Kreftjs.__import(`${origin}/broken.json`),
      /Invalid JSON/
    );
  } finally {
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a .kreft page importing JSON data renders in dev and after kreft build', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-json-app-'));
  fs.copyFileSync(path.join(ROOT, 'kreftjs.js'), path.join(dir, 'kreftjs.js'));
  writeFile(path.join(dir, 'data', 'vegetables.json'), JSON.stringify([
    { id: 1, name: 'Carrot', icon: '🥕', price: 1.5, available: 45 },
    { id: 2, name: 'Broccoli', icon: '🥦', price: 2.2, available: 30 },
  ]));
  writeFile(path.join(dir, 'data', 'store.json'), JSON.stringify({
    shopName: 'Green Grocer',
  }));
  writeFile(path.join(dir, 'index.html'), `<!doctype html><html><head><meta charset="utf-8"><base href="/"><title>Shop</title></head><body><div id="app"></div>
<script src="kreftjs.js"></script>
<script>Kreftjs.app('App.kreft').use(Kreftjs.router({ routes: [{ path: '/', component: 'pages/index.kreft' }] })).mount('#app')</script></body></html>`);
  writeFile(path.join(dir, 'App.kreft'), '<view><kreft-view></kreft-view></view>\n');
  writeFile(path.join(dir, 'pages', 'index.kreft'), `import vegetables from '../data/vegetables.json'
import { shopName } from '../data/store.json' with { type: 'json' }

<view>
  <h1>{ shopName }</h1>
  <ul>
    <li k-each="v in vegetables">{ v.icon } { v.name } - { v.price } ({ v.available })</li>
  </ul>
</view>
`);

  // 1. Unbuilt (.kreft loaded directly by runtime)
  const devSrv = await startStaticServer(dir);
  try {
    const renderDev = createLightRenderer({ origin: devSrv.origin, userAgent: 'kreft-test' });
    const page = await renderDev('/');
    assert.deepEqual(page.problems, []);
    assert.match(page.html, /<h1>Green Grocer<\/h1>/);
    assert.match(page.html, /Carrot - 1\.5 \(45\)/);
    assert.match(page.html, /Broccoli - 2\.2 \(30\)/);
  } finally {
    devSrv.server.close();
  }

  // 2. Built (`kreft build`)
  const dist = path.join(dir, 'dist');
  const build = spawnSync(process.execPath, [CLI, 'build', dir, '--out', dist, '--no-minify'], { encoding: 'utf8' });
  assert.equal(build.status, 0, build.stdout + build.stderr);
  assert.ok(fs.existsSync(path.join(dist, 'data', 'vegetables.json')));
  assert.ok(fs.existsSync(path.join(dist, 'data', 'store.json')));

  const distSrv = await startStaticServer(dist);
  try {
    const renderDist = createLightRenderer({ origin: distSrv.origin, userAgent: 'kreft-test' });
    const page = await renderDist('/');
    assert.deepEqual(page.problems, []);
    assert.match(page.html, /<h1>Green Grocer<\/h1>/);
    assert.match(page.html, /Carrot - 1\.5 \(45\)/);
    assert.match(page.html, /Broccoli - 2\.2 \(30\)/);
  } finally {
    distSrv.server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
