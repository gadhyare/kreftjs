'use strict';
// Broadcasting: WebSocket + SSE transports (websocket.js), channels and presence (broadcast.js), the auth route,
// the redis driver, and the browser client in kreftjs.js (Kreftjs.channel / private / join).
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const net = require('node:net');
const crypto = require('node:crypto');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

process.env.APP_KEY = 'base64:' + crypto.randomBytes(32).toString('base64');
process.env.BROADCAST_CONNECTION = 'memory';
process.env.QUEUE_CONNECTION = 'sync';
const server = require('../server.js');
const { Broadcast, Realtime, broadcast, PrivateChannel, PresenceChannel, Channel, Event } = server;

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let srv, port;
test.before(async () => {
  srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x').pathname;
    if (Realtime.handleHttp(req, res, u)) return;
    res.writeHead(404); res.end();
  });
  Realtime.attach(srv);
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  port = srv.address().port;
  Broadcast.resetChannels();
  Broadcast.channel('orders.{id}', (user, id) => user.id === 1 && id === '1');
  Broadcast.channel('chat.{room}', (user) => ({ id: user.id, name: user.name }));
});
test.after(async () => {
  for (const c of Broadcast._hub.sockets.values()) c.terminate();
  await new Promise((r) => srv.close(r));
});

// a WebSocket client that keeps every message and can wait for one
function client() {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/broadcasting/ws`);
    const messages = [], waiters = [];
    const c = {
      ws, messages, id: null, closed: null,
      send: (m) => ws.send(JSON.stringify(m)),
      next(event, channel, ms = 2000) {
        const found = messages.find((m) => m.event === event && (!channel || m.channel === channel) && !m.taken);
        if (found) { found.taken = true; return Promise.resolve(found); }
        return new Promise((res, rej) => {
          const t = setTimeout(() => rej(new Error(`no ${event} on ${channel || 'any channel'}; got ${JSON.stringify(messages.map((m) => m.event))}`)), ms);
          waiters.push({ event, channel, res: (m) => { clearTimeout(t); m.taken = true; res(m); } });
        });
      },
      none: async (event, ms = 150) => { await wait(ms); return !messages.some((m) => m.event === event && !m.taken); },
      subscribe: (channel, extra = {}) => c.send({ event: 'kreft:subscribe', data: { channel, ...extra } }),
      close: () => ws.close(),
    };
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      messages.push(m);
      const i = waiters.findIndex((w) => w.event === m.event && (!w.channel || w.channel === m.channel));
      if (i >= 0) waiters.splice(i, 1)[0].res(m);
    };
    ws.onclose = (e) => { c.closed = e.code; };
    ws.onerror = () => {};
    c.next('kreft:connected').then((m) => { c.id = m.data.socket_id; resolve(c); }, reject);
  });
}
// a raw upgrade, to send what a browser never would
function rawUpgrade(headers = {}) {
  return new Promise((resolve) => {
    const s = net.connect(port, '127.0.0.1', () => {
      const h = { Host: `127.0.0.1:${port}`, Upgrade: 'websocket', Connection: 'Upgrade', 'Sec-WebSocket-Key': crypto.randomBytes(16).toString('base64'), 'Sec-WebSocket-Version': '13', ...headers };
      s.write(`GET /broadcasting/ws HTTP/1.1\r\n${Object.entries(h).filter(([, v]) => v != null).map(([k, v]) => `${k}: ${v}`).join('\r\n')}\r\n\r\n`);
    });
    let data = Buffer.alloc(0);
    s.on('data', (d) => { data = Buffer.concat([data, d]); if (data.includes('\r\n\r\n')) resolve({ s, status: Number(String(data).split(' ')[1]), data: () => data }); });
    s.on('error', () => resolve({ s, status: 0, data: () => data }));
  });
}
const frame = (opcode, payload, { mask = true, fin = true } = {}) => {
  const len = payload.length;
  const head = len < 126 ? Buffer.from([(fin ? 0x80 : 0) | opcode, (mask ? 0x80 : 0) | len]) : Buffer.concat([Buffer.from([(fin ? 0x80 : 0) | opcode, (mask ? 0x80 : 0) | 126]), Buffer.from([len >> 8, len & 255])]);
  if (!mask) return Buffer.concat([head, payload]);
  const key = crypto.randomBytes(4);
  const body = Buffer.from(payload);
  for (let i = 0; i < body.length; i++) body[i] ^= key[i & 3];
  return Buffer.concat([head, key, body]);
};
const closeCodeOf = (buf) => { const i = buf.indexOf(Buffer.from([0x88])); return i >= 0 ? buf.readUInt16BE(i + 2) : null; };

test('public channels: subscribe, receive, and toOthers skips the sender', async () => {
  const a = await client(), b = await client();
  assert.match(a.id, /^[a-f0-9]{32}$/);
  a.subscribe('news'); b.subscribe('news');
  await a.next('kreft:subscription_succeeded', 'news'); await b.next('kreft:subscription_succeeded', 'news');
  assert.equal(await Broadcast.to('news').emit('headline', { title: 'Hi' }), 2);
  assert.deepEqual((await a.next('headline', 'news')).data, { title: 'Hi' });
  await b.next('headline', 'news');
  await Broadcast.to(new Channel('news')).toOthers(a.id).emit('headline', { title: 'only b' });
  assert.equal((await b.next('headline')).data.title, 'only b');
  assert.ok(await a.none('headline'));
  a.close(); b.close();
});

test('private channels need a token made for this socket and this channel', async () => {
  const a = await client(), b = await client();
  a.subscribe('private-orders.1');
  assert.equal((await a.next('kreft:error', 'private-orders.1')).data.code, 4003, 'no token');
  const tok = await Broadcast.authorize({ id: 1 }, a.id, 'private-orders.1');
  b.subscribe('private-orders.1', { auth: tok.auth });
  assert.equal((await b.next('kreft:error', 'private-orders.1')).data.code, 4003, "a's token does not work for b");
  a.subscribe('private-orders.2', { auth: tok.auth });
  await a.next('kreft:error', 'private-orders.2');
  a.subscribe('private-orders.1', { auth: tok.auth });
  await a.next('kreft:subscription_succeeded', 'private-orders.1');
  await assert.rejects(Broadcast.authorize({ id: 2 }, a.id, 'private-orders.1'), (e) => e.status === 403);
  await assert.rejects(Broadcast.authorize(null, a.id, 'private-orders.1'), (e) => e.status === 403);
  await assert.rejects(Broadcast.authorize({ id: 1 }, a.id, 'private-unknown.1'), /No such channel/);
  await assert.rejects(Broadcast.authorize({ id: 1 }, 'not-a-socket', 'private-orders.1'), /Unknown socket/);
  await Broadcast.to(new PrivateChannel('orders.1')).emit('order.shipped', { id: 1 });
  assert.equal((await a.next('order.shipped', 'private-orders.1')).data.id, 1);
  assert.ok(await b.none('order.shipped'));
  a.close(); b.close();
});

test('presence channels: members, joining, leaving, whispers to the others only', async () => {
  const a = await client(), b = await client();
  const join = async (c, user) => {
    const t = await Broadcast.authorize(user, c.id, 'presence-chat.lobby');
    c.subscribe('presence-chat.lobby', { auth: t.auth, channel_data: t.channel_data });
    return c.next('kreft:subscription_succeeded', 'presence-chat.lobby');
  };
  const ja = await join(a, { id: 1, name: 'Ayaan' });
  assert.deepEqual(ja.data.members.map((m) => m.user_info.name), ['Ayaan']);
  // channel data that was changed after signing is refused
  const t = await Broadcast.authorize({ id: 2, name: 'Bilan' }, b.id, 'presence-chat.lobby');
  b.subscribe('presence-chat.lobby', { auth: t.auth, channel_data: t.channel_data.replace('Bilan', 'Admin') });
  await b.next('kreft:error', 'presence-chat.lobby');
  const jb = await join(b, { id: 2, name: 'Bilan' });
  assert.equal(jb.data.count, 2);
  assert.equal((await a.next('kreft:member_added', 'presence-chat.lobby')).data.user_info.name, 'Bilan');
  assert.deepEqual((await Broadcast.members(new PresenceChannel('chat.lobby'))).map((m) => m.user_id).sort(), ['1', '2']);
  b.send({ event: 'client-typing', channel: 'presence-chat.lobby', data: { typing: true } });
  const w = await a.next('client-typing', 'presence-chat.lobby');
  assert.deepEqual([w.data, w.user_id], [{ typing: true }, '2']);
  assert.ok(await b.none('client-typing'), 'the sender does not get its own whisper');
  // whispers on public channels or channels not joined are refused
  b.send({ event: 'client-x', channel: 'news', data: 1 });
  await b.next('kreft:error');
  b.close();
  assert.equal((await a.next('kreft:member_removed', 'presence-chat.lobby')).data.user_id, '2');
  a.close();
});

test('security: Origin, handshake, masking, size, binary, rate and connection limits', async () => {
  let r = await rawUpgrade({ Origin: 'https://evil.example' });
  assert.equal(r.status, 403); r.s.destroy();
  r = await rawUpgrade({ Origin: `http://127.0.0.1:${port}` });
  assert.equal(r.status, 101, 'its own origin may connect'); r.s.destroy();
  r = await rawUpgrade({ 'Sec-WebSocket-Version': '8' });
  assert.equal(r.status, 426); r.s.destroy();
  r = await rawUpgrade({ 'Sec-WebSocket-Key': 'short' });
  assert.equal(r.status, 400); r.s.destroy();

  const expectClose = async (bytes, code) => {
    const u = await rawUpgrade();
    assert.equal(u.status, 101);
    u.s.write(bytes);
    await wait(100);
    assert.equal(closeCodeOf(u.data().subarray(u.data().indexOf('\r\n\r\n') + 4)), code);
    u.s.destroy();
  };
  await expectClose(frame(1, Buffer.from('{"event":"kreft:ping"}'), { mask: false }), 1002);
  await expectClose(frame(2, Buffer.from([1, 2, 3])), 1003);
  await expectClose(frame(1, Buffer.from([0xff, 0xfe])), 1007);
  await expectClose(frame(1, Buffer.alloc(17 * 1024, 32)), 1009);

  process.env.BROADCAST_MAX_MESSAGES = '5';
  try {
    const c = await client();
    for (let i = 0; i < 8; i++) c.send({ event: 'kreft:ping' });
    await wait(150);
    assert.equal(c.closed, 1008);
  } finally { delete process.env.BROADCAST_MAX_MESSAGES; }

  process.env.BROADCAST_MAX_CHANNELS = '2';
  try {
    const c = await client();
    c.subscribe('a'); c.subscribe('b'); c.subscribe('c');
    assert.equal((await c.next('kreft:error', 'c')).data.code, 4004);
    c.close();
  } finally { delete process.env.BROADCAST_MAX_CHANNELS; }

  await wait(150); // the sockets closed above are gone
  process.env.BROADCAST_MAX_CONNECTIONS_PER_IP = String(Broadcast._hub.sockets.size + 1);
  try {
    const c = await client();
    const u = await rawUpgrade();
    assert.equal(u.status, 503);
    u.s.destroy(); c.close();
  } finally { delete process.env.BROADCAST_MAX_CONNECTIONS_PER_IP; }
});

test('frames that never make a message are limited too: fragments, floods of pings, and pongs nobody reads', async () => {
  // a message split into more fragments than allowed (empty ones cost memory but no bytes) is refused
  let u = await rawUpgrade();
  u.s.write(Buffer.concat([frame(1, Buffer.from('{'), { fin: false }), ...Array.from({ length: 200 }, () => frame(0, Buffer.alloc(0), { fin: false }))]));
  await wait(150);
  assert.equal(closeCodeOf(u.data().subarray(u.data().indexOf('\r\n\r\n') + 4)), 1009);
  u.s.destroy();

  // every frame counts, pings included, so the per-socket limit can't be sidestepped with frames that are not messages
  process.env.BROADCAST_MAX_FRAMES = '50';
  try {
    u = await rawUpgrade();
    u.s.write(Buffer.concat(Array.from({ length: 80 }, () => frame(9, Buffer.alloc(0)))));
    await wait(150);
    assert.equal(closeCodeOf(u.data().subarray(u.data().indexOf('\r\n\r\n') + 4)), 1008);
    u.s.destroy();
  } finally { delete process.env.BROADCAST_MAX_FRAMES; }

  // a client that sends pings and never reads the pongs is dropped once the unsent data passes the limit
  const EventEmitter = require('node:events');
  const fake = Object.assign(new EventEmitter(), { destroyed: false, writableLength: 0, written: 0,
    write(b) { this.written += b.length; this.writableLength += b.length; return false; },
    end() {}, destroy() { if (!this.destroyed) { this.destroyed = true; this.emit('close'); } } });
  process.env.BROADCAST_MAX_BUFFER_KB = '1';
  try {
    require('../bin/backend/websocket.js')._wsConnection(fake, Buffer.alloc(0), '192.0.2.7');
    for (let i = 0; i < 40 && !fake.destroyed; i++) fake.emit('data', frame(9, Buffer.alloc(100, 1)));
    assert.ok(fake.destroyed, 'the connection is dropped');
    assert.ok(fake.written < 4096, `it stopped writing near the 1 KB limit (wrote ${fake.written} bytes)`);
  } finally { delete process.env.BROADCAST_MAX_BUFFER_KB; }
});

test('Server-Sent Events: a stream, messages over POST, and a broadcast', async () => {
  const events = [];
  const req = http.get({ host: '127.0.0.1', port, path: '/broadcasting/sse' });
  const res = await new Promise((r) => req.on('response', r));
  assert.equal(res.headers['content-type'], 'text/event-stream; charset=utf-8');
  let buf = '';
  res.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n\n')) >= 0) { const block = buf.slice(0, i); buf = buf.slice(i + 2); const line = block.split('\n').find((l) => l.startsWith('data: ')); if (line) events.push(JSON.parse(line.slice(6))); } });
  while (!events.length) await wait(10);
  const id = events[0].data.socket_id;
  const post = (body, type = 'application/json', sid = id) => fetch(`http://127.0.0.1:${port}/broadcasting/sse/${sid}`, { method: 'POST', headers: { 'Content-Type': type }, body: JSON.stringify(body) });
  assert.equal((await post({ event: 'kreft:subscribe', data: { channel: 'news' } })).status, 204);
  assert.equal((await post({ event: 'x' }, 'text/plain')).status, 415, 'a plain form cannot send');
  assert.equal((await post({ event: 'x' }, 'application/json', 'f'.repeat(32))).status, 404);
  const evil = await fetch(`http://127.0.0.1:${port}/broadcasting/sse`, { headers: { Origin: 'https://evil.example' } });
  assert.equal(evil.status, 403);
  await wait(50);
  await Broadcast.to('news').emit('headline', { via: 'sse' });
  await wait(50);
  assert.ok(events.some((e) => e.event === 'headline' && e.data.via === 'sse'));
  req.destroy();
});

test('redis driver: what an event-stream browser says is passed on to the process that holds its stream', async () => {
  const EventEmitter = require('node:events');
  const keys = new Set(), published = [];
  const sub = Object.assign(new EventEmitter(), { subscribe: async () => {} });
  const pub = {
    set: async (key) => { keys.add(key); }, del: async (key) => { keys.delete(key); }, exists: async (key) => (keys.has(key) ? 1 : 0),
    publish: async (_, text) => { published.push(JSON.parse(text)); },
  };
  const post = (id, body) => fetch(`http://127.0.0.1:${port}/broadcasting/sse/${id}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const subscribe = { event: 'kreft:subscribe', data: { channel: 'news' } };
  process.env.BROADCAST_CONNECTION = 'redis';
  Broadcast.useRedis({ pub, sub });
  try {
    // a stream held by another process: passed on through Redis; an id nobody holds: 404
    const elsewhere = 'e'.repeat(32);
    keys.add('kreft:event-stream:' + elsewhere);
    assert.equal((await post(elsewhere, subscribe)).status, 204);
    assert.equal(published[0].eventStream, elsewhere);
    assert.deepEqual(JSON.parse(published[0].text), subscribe);
    assert.equal((await post('f'.repeat(32), subscribe)).status, 404);

    // a stream held here: its id is known to all before the browser gets it, and a message from another process reaches it
    const request = http.get({ host: '127.0.0.1', port, path: '/broadcasting/sse' });
    const stream = await new Promise((resolve) => request.on('response', resolve));
    let text = '';
    stream.on('data', (part) => { text += part; });
    stream.on('error', () => {}); // the test closes it
    while (!/"socket_id"/.test(text)) await wait(10);
    const id = text.match(/"socket_id":"(\w+)"/)[1];
    assert.ok(keys.has('kreft:event-stream:' + id));
    sub.emit('message', 'kreft:broadcast', JSON.stringify({ eventStream: id, text: JSON.stringify(subscribe) }));
    await wait(50);
    assert.match(text, /kreft:subscription_succeeded/);
    request.destroy();
    await wait(50);
    assert.ok(!keys.has('kreft:event-stream:' + id), 'a closed stream is forgotten');
  } finally {
    process.env.BROADCAST_CONNECTION = 'memory';
    Broadcast.useRedis(null);
  }
});

test('events with broadcastOn() reach browsers; Broadcast.fake records them; notifications go to the user channel', async () => {
  const a = await client();
  a.subscribe('news');
  await a.next('kreft:subscription_succeeded');
  class Headline { constructor(t) { this.title = t; this._secret = 'x'; } broadcastOn() { return ['news']; } }
  await Event.dispatch(new Headline('Big'));
  const m = await a.next('Headline', 'news');
  assert.deepEqual(m.data, { title: 'Big' }, 'fields starting with _ stay on the server');
  class Named { broadcastOn() { return [new Channel('news')]; } broadcastAs() { return 'named'; } broadcastWith() { return { n: 1 }; } broadcastWhen() { return true; } }
  await broadcast(new Named()).toOthers({ headers: { 'x-socket-id': a.id } });
  assert.ok(await a.none('named'), 'toOthers(req) uses X-Socket-ID');
  a.close();

  Broadcast.fake();
  try {
    await Event.dispatch(new Headline('Faked'));
    Broadcast.assertBroadcast(Headline, (d) => d.title === 'Faked');
    Broadcast.assertBroadcastOn('news', Headline);
    const { Notification } = server;
    class Paid extends Notification { via() { return ['broadcast']; } toBroadcast() { return { amount: 5 }; } }
    class User { constructor() { this.id = 9; } }
    User.primaryKey = 'id';
    await Notification.sendNow(new User(), new Paid());
    Broadcast.assertBroadcastOn('private-App.Models.User.9', 'kreft:notification');
    assert.equal(Broadcast.sent('kreft:notification')[0].data.amount, 5);
  } finally { Broadcast.restore(); }
});

test('POST /api/broadcasting/auth runs the auth middleware and routes/channels.js', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-channels-'));
  try {
    fs.mkdirSync(path.join(dir, 'routes'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'app', 'Http', 'Middleware'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'routes', 'api.js'), "const { Route } = require('kreftjs/server')\nRoute.get('/ok', () => ({ ok: true }))\n");
    fs.writeFileSync(path.join(dir, 'routes', 'channels.js'), "const { Broadcast } = require('kreftjs/server')\nBroadcast.channel('App.Models.User.{id}', (user, id) => String(user.id) === id)\n");
    fs.writeFileSync(path.join(dir, 'app', 'Http', 'Middleware', 'Authenticate.js'), "const { abort } = require('kreftjs/server')\nmodule.exports = class { async handle(req, next) { const id = req.header('x-test-user'); if (!id) abort(401, 'Unauthenticated.'); req.user = { id: Number(id) }; return next(req) } }\n");
    const backend = server.createBackend(dir, { db: 'sqlite::memory:', log: { error: (e) => console.error(e), warn() {}, info() {}, log() {} } });
    await backend.ready();
    assert.ok(backend.routes().some((r) => r.uri.endsWith('broadcasting/auth')));
    const call = async (headers, body) => {
      const { Readable } = require('node:stream');
      const req = Readable.from([Buffer.from(JSON.stringify(body))]);
      Object.assign(req, { method: 'POST', url: '/api/broadcasting/auth', headers: { host: 'localhost', 'content-type': 'application/json', ...headers }, socket: { remoteAddress: '127.0.0.1' } });
      let status = 0, out = '';
      await backend(req, { writeHead(s) { status = s; }, setHeader() {}, end(b) { out = String(b || ''); }, headersSent: false }, '/api/broadcasting/auth');
      return { status, body: out ? JSON.parse(out) : null };
    };
    const sid = 'a'.repeat(32);
    let r = await call({}, { socket_id: sid, channel_name: 'private-App.Models.User.4' });
    assert.equal(r.status, 401);
    r = await call({ 'x-test-user': '5' }, { socket_id: sid, channel_name: 'private-App.Models.User.4' });
    assert.equal(r.status, 403);
    r = await call({ 'x-test-user': '4' }, { socket_id: sid, channel_name: 'private-App.Models.User.4' });
    assert.equal(r.status, 200);
    assert.ok(Broadcast._verify(sid, 'private-App.Models.User.4', undefined, r.body.auth));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
    Broadcast.resetChannels();
    Broadcast.channel('orders.{id}', (user, id) => user.id === 1 && id === '1');
    Broadcast.channel('chat.{room}', (user) => ({ id: user.id, name: user.name }));
  }
});

test('redis driver: broadcasts go through Redis pub/sub, and presence lives in Redis hashes', async () => {
  const EventEmitter = require('node:events');
  const hashes = new Map(), keys = new Map();
  const bus = new EventEmitter();
  const sub = Object.assign(new EventEmitter(), { subscribe: async (ch) => { bus.on('pub', (c, m) => { if (c === ch) sub.emit('message', c, m); }); } });
  const published = [];
  const pub = {
    publish: async (ch, m) => { published.push(JSON.parse(m)); setImmediate(() => bus.emit('pub', ch, m)); return 1; },
    hset: async (k, f, v) => { if (!hashes.has(k)) hashes.set(k, {}); hashes.get(k)[f] = v; },
    hgetall: async (k) => ({ ...(hashes.get(k) || {}) }),
    hdel: async (k, ...f) => { for (const x of f) delete (hashes.get(k) || {})[x]; },
    expire: async () => 1, set: async (k, v) => { keys.set(k, v); return 'OK'; }, exists: async (k) => (keys.has(k) ? 1 : 0),
  };
  // a member written by another server process that stopped: dropped from the list
  hashes.set('kreft:presence:presence-chat.redis', { ['deadbeefdeadbeef:' + 'c'.repeat(32)]: JSON.stringify({ user_id: '77', user_info: { name: 'Ghost' } }) });
  process.env.BROADCAST_CONNECTION = 'redis';
  Broadcast.useRedis({ pub, sub });
  try {
    const a = await client();
    a.subscribe('news');
    await a.next('kreft:subscription_succeeded');
    await Broadcast.to('news').emit('via-redis', { ok: true });
    assert.equal((await a.next('via-redis', 'news')).data.ok, true);
    assert.equal(published[0].channels[0], 'news');
    const t = await Broadcast.authorize({ id: 3, name: 'Cali' }, a.id, 'presence-chat.redis');
    a.subscribe('presence-chat.redis', t);
    const ok = await a.next('kreft:subscription_succeeded', 'presence-chat.redis');
    assert.deepEqual(ok.data.members.map((m) => m.user_id), ['3']);
    assert.equal(Object.keys(hashes.get('kreft:presence:presence-chat.redis')).length, 1, 'the dead server\'s member was removed');
    a.close();
    await wait(50);
    assert.equal(Object.keys(hashes.get('kreft:presence:presence-chat.redis')).length, 0, 'leaving removes the member');
  } finally {
    process.env.BROADCAST_CONNECTION = 'memory';
    Broadcast.useRedis(null);
  }
});

test('redis driver: a browser gets the events of other processes, though this process never sent one', async () => {
  const EventEmitter = require('node:events');
  let tries = 0;
  const sub = Object.assign(new EventEmitter(), {
    subscribe: async () => { if (++tries === 1) throw new Error('Redis is starting'); },
  });
  const printed = [];
  const printError = console.error;
  console.error = (line) => printed.push(line);
  process.env.BROADCAST_CONNECTION = 'redis';
  Broadcast.useRedis({ pub: {}, sub });
  try {
    const a = await client();
    for (const channel of ['news', 'sport']) { // Redis fails at the first one, and is tried again at the second
      a.subscribe(channel);
      await a.next('kreft:subscription_succeeded', channel);
    }
    assert.equal(tries, 2);
    assert.match(printed.join('\n'), /Redis is starting.*REDIS_URL/);
    sub.emit('message', 'kreft:broadcast', JSON.stringify({ channels: ['news'], message: { event: 'from-elsewhere', data: 1 } }));
    await a.next('from-elsewhere', 'news');
    assert.ok(await a.none('from-elsewhere'), 'the event comes once, not once per try');
    a.close();
  } finally {
    console.error = printError;
    process.env.BROADCAST_CONNECTION = 'memory';
    Broadcast.useRedis(null);
  }
});

test('the browser client: channels, presence, whispers, X-Socket-ID, and reconnecting by itself', async () => {
  const Kreftjs = require('../kreftjs.js');
  const authApi = (user) => ({ post: async (url, body) => Broadcast.authorize(user, body.socket_id, body.channel_name) });
  const one = Kreftjs.realtime({ host: `127.0.0.1:${port}`, api: authApi({ id: 1, name: 'Ayaan' }), maxDelay: 200 });
  const two = Kreftjs.realtime({ host: `127.0.0.1:${port}`, api: authApi({ id: 2, name: 'Bilan' }), maxDelay: 200 });
  const got = [];
  one.channel('news').listen('headline', (d) => got.push('news:' + d.n));
  one.private('orders.1').listen('order.shipped', (d) => got.push('order:' + d.id));
  const lobby = one.join('chat.lobby');
  lobby.here((m) => got.push('here:' + m.map((x) => x.name).join(','))).joining((m) => got.push('joining:' + m.name)).leaving((m) => got.push('leaving:' + m.name));
  lobby.listenForWhisper('typing', (d) => got.push('typing:' + d.name));
  const until = async (fn, ms = 3000) => { const end = Date.now() + ms; while (!fn()) { if (Date.now() > end) throw new Error('timed out; got ' + JSON.stringify(got)); await wait(20); } };
  await until(() => one.state.value === 'connected' && lobby.subscribed && one.private('orders.1').subscribed && one.channel('news').subscribed);
  assert.match(one.socketId(), /^[a-f0-9]{32}$/);
  assert.ok(got.includes('here:Ayaan'));

  const other = two.join('chat.lobby');
  await until(() => got.includes('joining:Bilan'));
  assert.deepEqual(lobby.members.value.map((m) => m.name).sort(), ['Ayaan', 'Bilan']);
  other.whisper('typing', { name: 'Bilan' });
  await until(() => got.includes('typing:Bilan'));

  await Broadcast.to('news').emit('headline', { n: 1 });
  await Broadcast.to(new PrivateChannel('orders.1')).emit('order.shipped', { id: 1 });
  await until(() => got.includes('news:1') && got.includes('order:1'));

  // Kreftjs.api sends this browser's socket id, so toOthers(req) can skip it
  const realFetch = global.fetch;
  let sent = null;
  global.fetch = async (url, init) => { sent = init.headers; return new Response('{}', { headers: { 'content-type': 'application/json' } }); };
  try { await Kreftjs.api.get('/api/x'); } finally { global.fetch = realFetch; }
  assert.match(sent['X-Socket-ID'], /^[a-f0-9]{32}$/);

  // the server drops every connection: the client comes back, joins its channels again, and gets new events
  const before = one.socketId();
  for (const c of [...Broadcast._hub.sockets.values()]) c.terminate();
  await until(() => one.state.value === 'connected' && one.socketId() !== before && lobby.subscribed && one.private('orders.1').subscribed);
  await Broadcast.to('news').emit('headline', { n: 2 });
  await until(() => got.includes('news:2'));

  // after the reconnect Bilan is back, either in Ayaan's here() list or as joining (whoever rejoined first)
  await until(() => two.state.value === 'connected' && other.subscribed && lobby.members.value.some((m) => m.name === 'Bilan'));
  two.leave('chat.lobby');
  await until(() => got.includes('leaving:Bilan'));
  one.disconnect(); two.disconnect();
  assert.equal(one.state.value, 'offline');
});
