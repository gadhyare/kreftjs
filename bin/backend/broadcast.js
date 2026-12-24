/*
 * Broadcasting: send events from the server to browsers as they happen (WebSocket, with Server-Sent Events as fallback).
 *
 *   // routes/channels.js — who may listen to which private and presence channel
 *   const { Broadcast } = require('kreftjs/server')
 *   Broadcast.channel('App.Models.User.{id}', (user, id) => String(user.id) === id)
 *   Broadcast.channel('orders.{orderId}', async (user, orderId) => (await Order.find(orderId))?.user_id === user.id)
 *   Broadcast.channel('chat.{room}', (user, room) => ({ id: user.id, name: user.name }))   // presence: who is here
 *
 *   // an event that browsers receive (app/Events/OrderShipped.js)
 *   class OrderShipped {
 *     constructor(order) { this.order = order }
 *     broadcastOn() { return [new PrivateChannel(`orders.${this.order.id}`)] }
 *     broadcastAs() { return 'order.shipped' }            // optional (default: the class name)
 *     broadcastWith() { return { id: this.order.id } }    // optional (default: the event's public fields)
 *   }
 *   await event(new OrderShipped(order))                  // listeners run, and browsers get it
 *   await broadcast(new OrderShipped(order)).toOthers(req)    // everyone but the browser that made this request
 *   await Broadcast.to('news').emit('headline', { title })    // without an event class
 *
 *   // the browser
 *   Kreftjs.private(`orders.${id}`).listen('order.shipped', (e) => …)
 *
 * BROADCAST_CONNECTION in .env: memory (one server process, the default), redis (several processes or servers:
 * they share events and presence through Redis pub/sub), log, or null.
 *
 * Security: a private or presence channel needs a token from POST /api/broadcasting/auth, which runs your 'auth'
 * middleware (session cookie + XSRF header, or an API token) and the callback in routes/channels.js. The token is an
 * HMAC (APP_KEY) of the socket id + channel (+ the member data), so it only works for that one connection and channel.
 */
const crypto = require('crypto');
const { parseJson, isBadKey } = require('../safe-json.js');

/* ------------------------------------------------------------------ channels */
class Channel {
  constructor(name) { this.name = String(name); }
  toString() { return this.name; }
  toJSON() { return this.name; }
}
class PrivateChannel extends Channel { constructor(name) { super(String(name).startsWith('private-') ? name : 'private-' + name); } }
class PresenceChannel extends Channel { constructor(name) { super(String(name).startsWith('presence-') ? name : 'presence-' + name); } }

const NAME_RE = /^[A-Za-z0-9_\-=@,.;:]{1,200}$/;
const SOCKET_RE = /^[a-f0-9]{32}$/;
const CLIENT_EVENT_RE = /^client-[A-Za-z0-9_\-.:]{1,100}$/;
const kindOf = (name) => (name.startsWith('presence-') ? 'presence' : name.startsWith('private-') ? 'private' : 'public');
const bare = (name) => name.replace(/^(private-|presence-)/, '');
const nameOf = (c) => (c instanceof Channel ? c.name : String(c));

const num = (v, d) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : d; };
function limits() {
  const e = process.env;
  return {
    maxMessage: num(e.BROADCAST_MAX_MESSAGE_KB, 16) * 1024,          // one message from a browser
    maxPayload: num(e.BROADCAST_MAX_PAYLOAD_KB, 256) * 1024,         // one event the server sends
    maxConnections: num(e.BROADCAST_MAX_CONNECTIONS, 10000),         // open sockets in this process
    maxPerIp: num(e.BROADCAST_MAX_CONNECTIONS_PER_IP, 100),          // open sockets from one address
    maxChannels: num(e.BROADCAST_MAX_CHANNELS, 100),                 // channels one socket may join
    maxRate: num(e.BROADCAST_MAX_MESSAGES, 100),                     // messages a socket may send…
    maxFrames: num(e.BROADCAST_MAX_FRAMES, 1000),                    // …and frames of any kind (pings, fragments)…
    maxFragments: num(e.BROADCAST_MAX_FRAGMENTS, 128),               // frames one message may be split into
    rateWindowMs: num(e.BROADCAST_RATE_WINDOW_SEC, 10) * 1000,       // …in this many seconds
    maxBuffer: num(e.BROADCAST_MAX_BUFFER_KB, 1024) * 1024,          // unsent data before a slow socket is dropped
    heartbeatMs: num(e.BROADCAST_HEARTBEAT_SEC, 25) * 1000,
    maxMembers: num(e.BROADCAST_MAX_PRESENCE_MEMBERS, 1000),         // members listed when joining a presence channel
  };
}

/* ------------------------------------------------------------------ routes/channels.js: who may join */
const authorizers = []; // { pattern, re, keys, handler, options }
function compile(pattern) {
  const keys = [];
  const re = '^' + String(pattern).split(/(\{\w+\})/).map((part) => {
    const m = part.match(/^\{(\w+)\}$/);
    if (m) { keys.push(m[1]); return '([^.]+)'; }
    return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }).join('') + '$';
  return { re: new RegExp(re), keys };
}
const signingKey = () => crypto.createHmac('sha256', require('./support.js').appKey()).update('kreft-broadcasting').digest();
function sign(socketId, channel, channelData) {
  return crypto.createHmac('sha256', signingKey()).update(`${socketId}:${channel}${channelData != null ? ':' + channelData : ''}`).digest('hex');
}
function verify(socketId, channel, channelData, auth) {
  if (typeof auth !== 'string' || !/^[a-f0-9]{64}$/.test(auth)) return false;
  const want = Buffer.from(sign(socketId, channel, channelData), 'hex');
  return crypto.timingSafeEqual(want, Buffer.from(auth, 'hex'));
}
const forbidden = (msg = 'This channel is not yours.') => { const { HttpError } = require('./http.js'); return new HttpError(403, msg); };

// → { auth, channel_data? } for this user, socket and channel; throws a 403 when the callback says no
async function authorize(user, socketId, channelName) {
  if (typeof socketId !== 'string' || !SOCKET_RE.test(socketId)) throw forbidden('Unknown socket.');
  if (typeof channelName !== 'string' || !NAME_RE.test(channelName)) throw forbidden('Invalid channel name.');
  const kind = kindOf(channelName);
  if (kind === 'public') throw forbidden('Public channels need no authorization.');
  const name = bare(channelName);
  for (const a of authorizers) {
    const m = a.re.exec(name);
    if (!m) continue;
    if (!user && !a.options.guests) throw forbidden('Sign in to join this channel.');
    const params = m.slice(1).map(decodeURIComponent);
    const h = a.handler;
    let result;
    if (typeof h === 'function' && /^class\s/.test(Function.prototype.toString.call(h))) { const inst = new h(); result = await inst.join(user, ...params); }
    else if (h && typeof h.join === 'function') result = await h.join(user, ...params);
    else result = await h(user, ...params);
    if (!result) throw forbidden();
    if (kind === 'private') return { auth: sign(socketId, channelName) };
    // presence: who this is, for the others (the user's id + what the callback returned)
    const info = result === true ? { id: user && user.id, name: user && user.name } : result;
    const userId = user && user.id != null ? user.id : info && info.id;
    if (userId == null) throw forbidden('A presence channel needs a user id.');
    const channelData = JSON.stringify({ user_id: String(userId), user_info: JSON.parse(JSON.stringify(info)) });
    if (channelData.length > 8192) throw forbidden('The member data is too large (8 KB at most).');
    return { auth: sign(socketId, channelName, channelData), channel_data: channelData };
  }
  throw forbidden('No such channel in routes/channels.js.');
}

/* ------------------------------------------------------------------ the hub: sockets of this process and their channels */
const serverId = crypto.randomBytes(8).toString('hex');
const sockets = new Map();   // socket id → connection
const channels = new Map();  // channel → Set<connection>
const perIp = new Map();     // address → open sockets
let attached = false, warnedNoListeners = false, heartbeat = null;

function canAccept(ip) {
  const l = limits();
  if (sockets.size >= l.maxConnections) return 'This server has too many open connections.';
  if (ip && (perIp.get(ip) || 0) >= l.maxPerIp) return 'Too many connections from this address.';
  return null;
}
// a transport (WebSocket or SSE) calls open(conn) with { transport, ip, sendRaw(text), ping(), close(code, why), terminate() }
function open(conn) {
  conn.id = crypto.randomBytes(16).toString('hex');
  conn.channels = new Map(); // channel → presence member (or null)
  conn.alive = true;
  conn.rate = { start: Date.now(), count: 0 };
  sockets.set(conn.id, conn);
  if (conn.ip) perIp.set(conn.ip, (perIp.get(conn.ip) || 0) + 1);
  startHeartbeat();
  const greet = () => send(conn, { event: 'kreft:connected', data: { socket_id: conn.id, activity_timeout: Math.round(limits().heartbeatMs / 1000) } });
  // the browser sends its first message as soon as it knows its id, so the other processes must know the id before it
  if (conn.transport === 'sse' && driverName() === 'redis') announceEventStream(conn.id).then(greet);
  else greet();
  return conn;
}

/* An event stream only goes to the browser. What the browser says comes as separate requests, and with several copies of
 * the server each one can reach another copy than the one that holds the stream. With Redis such a request is passed on:
 * the key kreft:event-stream:<id> says that some process holds it, and that process gets the text through pub/sub. */
const eventStreamKey = (id) => `kreft:event-stream:${id}`;
const EVENT_STREAM_SECONDS = 86400; // the key of a process that crashed goes away by itself

async function announceEventStream(id) {
  try { await (await redis()).pub.set(eventStreamKey(id), serverId, 'EX', EVENT_STREAM_SECONDS); } catch (_) { /* no Redis: requests that reach this process still work, and hearOtherProcesses says what is wrong */ }
}
function forgetEventStream(id) {
  if (driverName() !== 'redis') return;
  redis().then(({ pub }) => pub.del(eventStreamKey(id))).catch(() => { /* the key ends by itself */ });
}
const heldEventStream = (id) => { const conn = sockets.get(id); return conn && conn.transport === 'sse' ? conn : null; };

// is there such an event stream, here or in another process?
async function hasEventStream(id) {
  if (!SOCKET_RE.test(id)) return false;
  if (heldEventStream(id)) return true;
  if (driverName() !== 'redis') return false;
  try { return Number(await (await redis()).pub.exists(eventStreamKey(id))) > 0; } catch (_) { return false; /* no Redis: only the streams held here are known */ }
}
// a message from the browser of an event stream, for the process that holds it
async function eventStreamMessage(id, text) {
  const conn = heldEventStream(id);
  if (conn) return message(conn, text);
  await (await redis()).pub.publish(REDIS_CHANNEL, JSON.stringify({ o: serverId, eventStream: id, text }));
}
function send(conn, msg) { try { conn.sendRaw(JSON.stringify(msg)); } catch (_) { /* gone */ } }
const fail = (conn, message, code = 4000, channel) => send(conn, { event: 'kreft:error', ...(channel ? { channel } : {}), data: { message, code } });

async function closed(conn) {
  if (!sockets.has(conn.id)) return;
  sockets.delete(conn.id);
  if (conn.transport === 'sse') forgetEventStream(conn.id);
  if (conn.ip) { const n = (perIp.get(conn.ip) || 1) - 1; if (n <= 0) perIp.delete(conn.ip); else perIp.set(conn.ip, n); }
  for (const name of [...conn.channels.keys()]) await leave(conn, name).catch(() => {});
}

// a message from a browser (JSON text)
async function message(conn, text) {
  conn.alive = true;
  const l = limits();
  const t = Date.now();
  if (t - conn.rate.start > l.rateWindowMs) { conn.rate.start = t; conn.rate.count = 0; }
  if (++conn.rate.count > l.maxRate) { fail(conn, 'Too many messages.', 4301); return conn.close(1008, 'Too many messages'); }
  if (typeof text !== 'string' || Buffer.byteLength(text) > l.maxMessage) { fail(conn, 'Message too large.', 4009); return conn.close(1009, 'Message too large'); }
  let msg;
  try { msg = parseJson(text); } catch (_) { return fail(conn, 'Send JSON.', 4001); }
  if (!msg || typeof msg !== 'object' || typeof msg.event !== 'string') return fail(conn, 'A message needs an event.', 4001);
  const data = msg.data && typeof msg.data === 'object' ? msg.data : {};
  if (msg.event === 'kreft:ping') return send(conn, { event: 'kreft:pong', data: {} });
  if (msg.event === 'kreft:subscribe') return subscribe(conn, data).catch((e) => fail(conn, e.message, 4009, data.channel));
  if (msg.event === 'kreft:unsubscribe') return typeof data.channel === 'string' ? leave(conn, data.channel) : undefined;
  if (CLIENT_EVENT_RE.test(msg.event)) return whisper(conn, msg);
  return fail(conn, `Unknown event ${String(msg.event).slice(0, 60)}.`, 4001);
}

async function subscribe(conn, { channel, auth, channel_data: channelData }) {
  if (typeof channel !== 'string' || !NAME_RE.test(channel)) return fail(conn, 'Invalid channel name.', 4009);
  if (conn.channels.has(channel)) return send(conn, { event: 'kreft:subscription_succeeded', channel, data: {} });
  if (conn.channels.size >= limits().maxChannels) return fail(conn, 'Too many channels on one connection.', 4004, channel);
  const kind = kindOf(channel);
  let member = null;
  if (kind !== 'public') {
    if (kind === 'presence' && (typeof channelData !== 'string' || channelData.length > 8192)) return fail(conn, 'Missing member data.', 4009, channel);
    if (!verify(conn.id, channel, kind === 'presence' ? channelData : undefined, auth)) return fail(conn, 'Not allowed on this channel.', 4003, channel);
    if (kind === 'presence') {
      let d; try { d = parseJson(channelData); } catch (_) { d = null; }
      if (!d || d.user_id == null) return fail(conn, 'Invalid member data.', 4009, channel);
      member = { user_id: String(d.user_id), user_info: d.user_info == null ? null : d.user_info };
    }
  }
  if (!sockets.has(conn.id)) return; // it closed while we checked
  hearOtherProcesses();
  conn.channels.set(channel, member);
  if (!channels.has(channel)) channels.set(channel, new Set());
  channels.get(channel).add(conn);
  if (kind === 'presence') {
    const { isNew, members } = await presence().join(channel, conn, member);
    send(conn, { event: 'kreft:subscription_succeeded', channel, data: { me: member, members: members.slice(0, limits().maxMembers), count: members.length } });
    if (isNew) await publish([channel], { event: 'kreft:member_added', data: member }, conn.id);
  } else send(conn, { event: 'kreft:subscription_succeeded', channel, data: {} });
}

async function leave(conn, channel) {
  const member = conn.channels.get(channel);
  if (!conn.channels.has(channel)) return;
  conn.channels.delete(channel);
  const set = channels.get(channel);
  if (set) { set.delete(conn); if (!set.size) channels.delete(channel); }
  if (member) {
    const { isGone } = await presence().leave(channel, conn, member);
    if (isGone) await publish([channel], { event: 'kreft:member_removed', data: member }, conn.id);
  }
}

// client-… events go to the others on a private or presence channel this socket joined
async function whisper(conn, msg) {
  const channel = msg.channel;
  if (typeof channel !== 'string' || !conn.channels.has(channel)) return fail(conn, 'Join the channel before whispering on it.', 4009);
  if (kindOf(channel) === 'public') return fail(conn, 'Whispers need a private or presence channel.', 4009, channel);
  const member = conn.channels.get(channel);
  await publish([channel], { event: msg.event, data: msg.data === undefined ? null : msg.data, ...(member ? { user_id: member.user_id } : {}) }, conn.id);
}

// to this process's sockets
function deliverLocal(list, message, except) {
  let n = 0;
  for (const channel of list) {
    const set = channels.get(channel);
    if (!set || !set.size) continue;
    const text = JSON.stringify({ ...message, channel });
    for (const conn of set) {
      if (conn.id === except) continue;
      try { conn.sendRaw(text); n++; } catch (_) { /* closed */ }
    }
  }
  return n;
}

function startHeartbeat() {
  if (heartbeat) return;
  heartbeat = setInterval(() => {
    for (const conn of sockets.values()) {
      if (!conn.alive) { try { conn.terminate(); } catch (_) {} closed(conn); continue; }
      conn.alive = conn.transport === 'sse'; // SSE has no pong: a closed stream is seen by the request instead
      try { conn.ping(); } catch (_) {}
    }
    if (!sockets.size) { clearInterval(heartbeat); heartbeat = null; }
  }, limits().heartbeatMs);
  if (heartbeat.unref) heartbeat.unref();
}

/* ------------------------------------------------------------------ drivers: memory, redis, log, null */
let redisClients = null; // { pub, sub }
const REDIS_CHANNEL = 'kreft:broadcast';
function driverName() { return (process.env.BROADCAST_CONNECTION || process.env.BROADCAST_DRIVER || 'memory').toLowerCase(); }
let subscribed = null;
let receivingFrom = null; // the client whose messages go to the browsers; changed only by receiveFrom

// Once per client: after a failed SUBSCRIBE it is tried again, and a second listener would send every event twice
function receiveFrom(sub) {
  if (receivingFrom === sub) return;
  receivingFrom = sub;
  sub.on('message', (chan, raw) => {
    if (chan !== REDIS_CHANNEL) return;
    let m; try { m = parseJson(raw); } catch (_) { return; }
    if (m && typeof m.eventStream === 'string') {
      const conn = heldEventStream(m.eventStream);
      if (conn) Promise.resolve(message(conn, m.text)).catch(() => { /* the browser already got the error */ });
      return;
    }
    if (m && Array.isArray(m.channels) && m.message && typeof m.message === 'object') deliverLocal(m.channels.filter((c) => typeof c === 'string'), m.message, typeof m.except === 'string' ? m.except : null);
  });
  // the built-in client does not subscribe again after reconnecting by itself
  if (typeof sub.call === 'function' && typeof sub.subscriptions === 'object') sub.on('ready', () => { sub.call('SUBSCRIBE', REDIS_CHANNEL).catch(() => {}); });
}

// A process with browsers must hear the other processes from the start, not only after it sent something itself.
// (Called when the server starts, and again for each subscription in case Redis did not answer then.)
let warnedNotListening = false;
function hearOtherProcesses() {
  if (driverName() !== 'redis' || subscribed) return;
  redis().then(() => { warnedNotListening = false; }, (e) => {
    if (warnedNotListening) return;
    warnedNotListening = true;
    console.error(`  broadcast (redis): ${e.message}. Events from other processes do not reach the browsers here until Redis answers. Check REDIS_URL (or REDIS_HOST) in .env.`);
  });
}

async function redis() {
  if (!redisClients) {
    const { Redis } = require('./redis.js');
    redisClients = { pub: Redis.connection('broadcast'), sub: Redis.connection('broadcast-subscriber') };
  }
  if (!subscribed) {
    const { sub } = redisClients;
    receiveFrom(sub);
    subscribed = Promise.resolve(sub.subscribe(REDIS_CHANNEL)).catch((e) => { subscribed = null; throw e; });
  }
  await subscribed;
  return redisClients;
}

async function publish(list, message, except = null) {
  const d = driverName();
  if (d === 'null' || d === 'none') return 0;
  if (d === 'log') { require('./support.js').Log.info('broadcast', { channels: list, event: message.event, data: message.data }); return 0; }
  if (d === 'redis') {
    try {
      const { pub } = await redis();
      await pub.publish(REDIS_CHANNEL, JSON.stringify({ o: serverId, channels: list, message, except }));
      return list.length;
    } catch (e) {
      console.error(`  broadcast (redis): ${e.message}. Sending to this process's sockets only.`);
    }
  }
  if (!attached && !warnedNoListeners && d === 'memory') {
    warnedNoListeners = true;
    console.warn('  Broadcasting from a process with no WebSocket server (a queue worker?): nobody here receives it. Set BROADCAST_CONNECTION=redis so every process shares events.');
  }
  return deliverLocal(list, message, except);
}

/* ------------------------------------------------------------------ presence: who is on a presence channel */
const memoryPresence = {
  rooms: new Map(), // channel → Map<user_id, { member, sockets: Set }>
  async join(channel, conn, member) {
    if (!this.rooms.has(channel)) this.rooms.set(channel, new Map());
    const room = this.rooms.get(channel);
    const isNew = !room.has(member.user_id);
    if (isNew) room.set(member.user_id, { member, sockets: new Set() });
    room.get(member.user_id).sockets.add(conn.id);
    return { isNew, members: [...room.values()].map((x) => x.member) };
  },
  async leave(channel, conn, member) {
    const room = this.rooms.get(channel);
    const entry = room && room.get(member.user_id);
    if (!entry) return { isGone: false };
    entry.sockets.delete(conn.id);
    if (entry.sockets.size) return { isGone: false };
    room.delete(member.user_id);
    if (!room.size) this.rooms.delete(channel);
    return { isGone: true };
  },
  async members(channel) { const room = this.rooms.get(channel); return room ? [...room.values()].map((x) => x.member) : []; },
};
// in Redis: one hash per channel, field "<server>:<socket>"; members of a server that stopped beating are dropped
const redisPresence = {
  alive: new Map(), // server id → { ok, at }
  beat: null,
  startBeat(pub) {
    if (this.beat) return;
    const tick = () => pub.set(`kreft:broadcast-server:${serverId}`, '1', 'EX', 30).catch(() => {});
    tick();
    this.beat = setInterval(tick, 10000);
    if (this.beat.unref) this.beat.unref();
  },
  async isAlive(pub, sid) {
    if (sid === serverId) return true;
    const c = this.alive.get(sid);
    if (c && Date.now() - c.at < 5000) return c.ok;
    const ok = Number(await pub.exists(`kreft:broadcast-server:${sid}`)) > 0;
    this.alive.set(sid, { ok, at: Date.now() });
    return ok;
  },
  async members(channel) {
    const { pub } = await redis();
    this.startBeat(pub);
    const all = await pub.hgetall(`kreft:presence:${channel}`) || {};
    const byUser = new Map(), dead = [];
    for (const [field, raw] of Object.entries(all)) {
      const sid = field.split(':')[0];
      if (!(await this.isAlive(pub, sid))) { dead.push(field); continue; }
      let m; try { m = parseJson(raw); } catch (_) { continue; }
      if (m && m.user_id != null && !byUser.has(String(m.user_id))) byUser.set(String(m.user_id), m);
    }
    if (dead.length) pub.hdel(`kreft:presence:${channel}`, ...dead).catch(() => {});
    return [...byUser.values()];
  },
  async join(channel, conn, member) {
    const before = await this.members(channel);
    const { pub } = await redis();
    await pub.hset(`kreft:presence:${channel}`, `${serverId}:${conn.id}`, JSON.stringify(member));
    await pub.expire(`kreft:presence:${channel}`, 86400).catch(() => {});
    const isNew = !before.some((m) => m.user_id === member.user_id);
    return { isNew, members: isNew ? [...before, member] : before };
  },
  async leave(channel, conn, member) {
    const { pub } = await redis();
    await pub.hdel(`kreft:presence:${channel}`, `${serverId}:${conn.id}`);
    const after = await this.members(channel);
    return { isGone: !after.some((m) => m.user_id === member.user_id) };
  },
};
const presence = () => (driverName() === 'redis' ? redisPresence : memoryPresence);

/* ------------------------------------------------------------------ the API */
let fake = null;
function eventPayload(evt) {
  const out = {};
  for (const [k, v] of Object.entries(evt)) if (!k.startsWith('_') && !isBadKey(k) && typeof v !== 'function') out[k] = v;
  return JSON.parse(JSON.stringify(out)); // models become their toJSON() (hidden fields stay hidden)
}
const socketOf = (x) => (x == null ? null : typeof x === 'string' ? x : typeof x.header === 'function' ? x.header('x-socket-id') : x.headers ? x.headers['x-socket-id'] : null);

async function deliver(list, event, data, { except, className } = {}) {
  const names = [...new Set([].concat(list).flat().filter((c) => c != null).map(nameOf))];
  for (const n of names) if (!NAME_RE.test(n)) throw new Error(`Invalid channel name "${n}".`);
  if (typeof event !== 'string' || !event || event.length > 200) throw new Error('A broadcast needs an event name (200 characters at most).');
  const ex = socketOf(except);
  const payload = data === undefined ? null : JSON.parse(JSON.stringify(data));
  if (fake) { fake.sent.push({ channels: names, event, class: className || null, data: payload, except: ex }); return names.length; }
  if (!names.length) return 0;
  if (Buffer.byteLength(JSON.stringify(payload)) > limits().maxPayload) throw new Error(`The broadcast ${event} is larger than BROADCAST_MAX_PAYLOAD_KB (${limits().maxPayload / 1024} KB).`);
  return publish(names, { event, data: payload }, ex && SOCKET_RE.test(ex) ? ex : null);
}

const Broadcast = {
  Channel, PrivateChannel, PresenceChannel,
  // routes/channels.js
  channel(pattern, handler, options = {}) {
    if (typeof pattern !== 'string' || !pattern) throw new TypeError('Broadcast.channel(pattern, callback): the pattern is a string like "orders.{id}".');
    const h = typeof handler === 'string' ? require('./app.js').find(handler, 'channel') : handler;
    if (!h) throw new TypeError(`Broadcast.channel('${pattern}'): give a callback (user, ...params) or a channel class with join().`);
    authorizers.push({ pattern: bare(pattern), ...compile(bare(pattern)), handler: h, options });
    return Broadcast;
  },
  channels: () => authorizers.map((a) => ({ pattern: a.pattern, handler: (a.handler && a.handler.name) || 'Closure' })),
  resetChannels() { authorizers.length = 0; },
  authorize,
  // POST /api/broadcasting/auth (added by itself when routes/channels.js exists; it runs the 'auth' middleware first)
  async authRequest(req) {
    const socketId = req.input('socket_id');
    const channelName = req.input('channel_name');
    return authorize(req.user || null, socketId, channelName);
  },
  // send
  deliver,
  to(...list) {
    let except = null;
    const target = {
      toOthers(req) { except = socketOf(req); return target; },
      except(socketId) { except = socketId; return target; },
      emit: (event, data) => deliver(list.flat(), event, data, { except }),
    };
    return target;
  },
  // an event with broadcastOn(): Event.dispatch calls this by itself
  async event(evt, payload = [], { except } = {}) {
    void payload;
    const list = [].concat((await evt.broadcastOn()) || []).flat();
    const name = typeof evt.broadcastAs === 'function' ? await evt.broadcastAs() : evt.constructor.name;
    const data = typeof evt.broadcastWith === 'function' ? await evt.broadcastWith() : eventPayload(evt);
    const ex = except || evt.socket || null;
    const C = evt.constructor;
    if (!fake && C.broadcastQueue && require('./app.js').find(C.name, 'event')) {
      return require('./queue.js').push('broadcast', C.name, { channels: list.map(nameOf), event: name, payload: data, except: socketOf(ex) }, { queue: typeof C.broadcastQueue === 'string' ? C.broadcastQueue : undefined });
    }
    return deliver(list, name, data, { except: ex, className: C.name });
  },
  // who is on a presence channel now (in every process, with redis)
  members: (channel) => presence().members(nameOf(channel)),
  connection: driverName,
  stats: () => ({ connections: sockets.size, channels: channels.size, server: serverId, driver: driverName(), attached }),
  // for the transports (websocket.js)
  _hub: { open, closed, message, hasEventStream, eventStreamMessage, canAccept, sockets, limits, markAttached: () => { attached = true; hearOtherProcesses(); } },
  _sign: sign, _verify: verify,
  useRedis(clients) { redisClients = clients; subscribed = null; return Broadcast; },
  // tests: Broadcast.fake() records broadcasts instead of sending them
  fake() { fake = { sent: [] }; return Broadcast; },
  restore() { fake = null; return Broadcast; },
  sent(event, fn) {
    if (!fake) throw new Error('Call Broadcast.fake() first.');
    const n = typeof event === 'function' ? event.name : event;
    return fake.sent.filter((s) => (s.event === n || s.class === n) && (!fn || fn(s.data, s)));
  },
  assertBroadcast(event, fnOrCount) {
    const list = Broadcast.sent(event, typeof fnOrCount === 'function' ? fnOrCount : null);
    if (typeof fnOrCount === 'number' ? list.length !== fnOrCount : !list.length) throw new Error(`Expected ${typeof event === 'function' ? event.name : event} to be broadcast${typeof fnOrCount === 'number' ? ` ${fnOrCount} time(s), it was ${list.length}` : ''}.`);
  },
  assertBroadcastOn(channel, event) {
    if (!fake) throw new Error('Call Broadcast.fake() first.');
    const c = nameOf(channel);
    const ok = fake.sent.some((s) => s.channels.includes(c) && (!event || Broadcast.sent(event).includes(s)));
    if (!ok) throw new Error(`Nothing was broadcast on ${c}${event ? ` as ${typeof event === 'function' ? event.name : event}` : ''}.`);
  },
  assertNotBroadcast(event) { if (Broadcast.sent(event).length) throw new Error(`${typeof event === 'function' ? event.name : event} was broadcast.`); },
  assertNothingBroadcast() { if (!fake) throw new Error('Call Broadcast.fake() first.'); if (fake.sent.length) throw new Error(`${fake.sent.length} broadcast(s) were sent.`); },
};

// broadcast(new OrderShipped(order)).toOthers(req): await it (toOthers is optional)
function broadcast(evt) {
  let except = null, promise = null;
  const run = () => promise || (promise = Broadcast.event(evt, [], { except }));
  return {
    toOthers(req) { except = socketOf(req); return this; },
    then(a, b) { return run().then(a, b); },
    catch(b) { return run().catch(b); },
    finally(f) { return run().finally(f); },
  };
}

module.exports = { Broadcast, broadcast, Channel, PrivateChannel, PresenceChannel };
