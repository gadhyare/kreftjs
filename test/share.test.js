// kreft dev --share / kreft serve --share: phones and computers on the same network open the app.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const net = require('node:net');
const { spawn, spawnSync } = require('node:child_process');
const share = require(path.join(__dirname, '..', 'bin/share.js'));

const fakeInterfaces = {
  lo0: [{ address: '127.0.0.1', family: 'IPv4', internal: true }],
  en0: [
    { address: 'fe80::1', family: 'IPv6', internal: false },
    { address: '192.168.1.20', family: 'IPv4', internal: false },
  ],
  utun3: [{ address: '100.64.0.7', family: 'IPv4', internal: false }], // a VPN: not the local network
  bridge0: [{ address: '10.0.0.4', family: 4, internal: false }],      // older Node.js gives family as a number
};

test('only private network addresses count as this network', () => {
  assert.ok(share.isPrivateIPv4('10.1.2.3'));
  assert.ok(share.isPrivateIPv4('172.16.0.1'));
  assert.ok(share.isPrivateIPv4('172.31.255.1'));
  assert.ok(share.isPrivateIPv4('192.168.0.9'));
  assert.ok(!share.isPrivateIPv4('172.32.0.1'));
  assert.ok(!share.isPrivateIPv4('8.8.8.8'));
  assert.ok(!share.isPrivateIPv4('127.0.0.1'));
});

test('lanAddresses lists the Wi-Fi and cable addresses, not loopback, IPv6 or a VPN', () => {
  assert.deepStrictEqual(share.lanAddresses(fakeInterfaces), ['192.168.1.20', '10.0.0.4']);
  assert.deepStrictEqual(share.lanAddresses({}), []);
});

test('a request counts as shared on the network only when it names one of these addresses', () => {
  const req = (host) => ({ headers: { host } });
  assert.ok(share.isLanRequest(req('192.168.1.20:8000'), ['192.168.1.20']));
  assert.ok(!share.isLanRequest(req('example.com'), ['192.168.1.20']));
  assert.ok(!share.isLanRequest(req('192.168.1.21:8000'), ['192.168.1.20']));
  assert.ok(!share.isLanRequest(req(undefined), ['192.168.1.20']));
});

test('the share message lists every address and draws a square QR code of the first', () => {
  const text = share.shareMessage({ port: 8000, addresses: ['192.168.1.20', '10.0.0.4'], production: true });
  assert.match(text, /http:\/\/192\.168\.1\.20:8000\//);
  assert.match(text, /http:\/\/10\.0\.0\.4:8000\//);
  assert.match(text, /cannot log in/, 'production: says that signing in needs https');
  const qr = share.terminalQr('http://192.168.1.20:8000/').split('\n');
  const widths = new Set(qr.map((line) => line.length));
  assert.strictEqual(widths.size, 1, 'every line of the code is as wide as the others');
  assert.ok(qr.length * 2 >= qr[0].length - 2 - 1, 'two rows of the code per line: about as tall as it is wide');
});

test('with no network, the share message says what to do', () => {
  assert.match(share.shareMessage({ port: 8000, addresses: [] }), /same Wi-Fi/);
});

const canLoopback = (() => {
  try {
    return spawnSync(process.execPath, ['-e', `
      const s = require('node:net').createServer().listen(0, '127.0.0.1', () => {
        const c = require('node:net').connect({ host: '127.0.0.1', port: s.address().port }, () => { c.end(); s.close(); process.exit(0); });
        c.on('error', () => process.exit(1));
      });
      s.on('error', () => process.exit(1));
    `]).status === 0;
  } catch (_) {
    return false;
  }
})();
const freePort = () => new Promise((ok) => {
  const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); });
});
const lanAddress = share.lanAddresses()[0];

test('kreft serve --share: this network gets the site over http, a domain name is still sent to https', {
  skip: (!canLoopback && 'loopback network connection is restricted') || (!lanAddress && 'this computer is not on a local network'),
}, async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-share-'));
  fs.mkdirSync(path.join(tmp, 'frontend'));
  fs.writeFileSync(path.join(tmp, 'frontend', 'index.html'), '<!doctype html><html><head><title>Shop</title></head><body></body></html>');
  const port = await freePort();
  const child = spawn(process.execPath, [path.join(__dirname, '..', 'bin/kreftjs.js'), 'serve', path.join(tmp, 'frontend'), '--port', String(port), '--share'], {
    cwd: tmp,
    stdio: 'ignore',
    env: { ...process.env, APP_ENV: 'production', FORCE_HTTPS: 'true', APP_URL: 'https://example.com', APP_KEY: 'base64:' + Buffer.alloc(32, 7).toString('base64') },
  });
  // asks this computer, naming it as a visitor would (the Host header)
  const ask = (hostName) => new Promise((ok, fail) => {
    http.get({ port, host: '127.0.0.1', path: '/', headers: { Accept: 'text/html', Host: `${hostName}:${port}` } }, (res) => {
      res.resume();
      res.on('end', () => ok(res.statusCode));
    }).on('error', fail);
  });
  try {
    let up = false;
    for (let i = 0; i < 60 && !up; i++) {
      try { await ask(lanAddress); up = true; } catch (_) { await new Promise((ok) => setTimeout(ok, 100)); }
    }
    assert.ok(up, 'the server did not start');
    assert.strictEqual(await ask(lanAddress), 200, 'a phone on this Wi-Fi gets the page');
    assert.strictEqual(await ask('example.com'), 301, 'the real domain is still sent to https');
  } finally {
    child.kill();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('an option kreft serve does not know is named as such, not taken for the folder to serve', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-option-'));
  try {
    const run = spawnSync(process.execPath, [path.join(__dirname, '..', 'bin/kreftjs.js'), 'serve', '--not-an-option'], { cwd: tmp, encoding: 'utf8' });
    const out = run.stdout + run.stderr;
    assert.match(out, /--not-an-option is not an option of kreft serve/);
    assert.doesNotMatch(out, /Nothing to serve in \S*--not-an-option/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
