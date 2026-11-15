/*
 * The real-time transports for broadcast.js, with no dependency: a WebSocket server (RFC 6455) on the HTTP server's
 * 'upgrade' event, and Server-Sent Events for browsers or networks where WebSocket does not get through.
 *
 *   <path>/ws                 WebSocket
 *   <path>/sse                GET: an event stream (the first event carries the socket id)
 *   <path>/sse/<socket id>    POST (application/json): what the browser sends (subscribe, whisper…)
 *
 * <path> is BROADCAST_PATH (default /broadcasting). kreft dev and kreft serve attach it by themselves;
 * your own Node server: require('kreftjs/server').Realtime.attach(server).
 *
 * Limits (see broadcast.js limits()): message size, connections per address and in total, messages and frames per window,
 * fragments per message, channels
 * per socket, unsent bytes per socket; frames must be masked, text must be UTF-8, no extensions (no compression bombs),
 * the Origin of a browser must be this site (or APP_URL, KREFT_ALLOWED_ORIGINS, BROADCAST_ALLOWED_ORIGINS).
 */
const crypto = require('crypto');
const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const STATUS = { 400: 'Bad Request', 403: 'Forbidden', 404: 'Not Found', 426: 'Upgrade Required', 429: 'Too Many Requests', 503: 'Service Unavailable' };

const basePath = () => '/' + String(process.env.BROADCAST_PATH || '/broadcasting').replace(/^\/+|\/+$/g, '');
const hub = () => require('./broadcast.js').Broadcast._hub;

function clientIp(req) {
  try { return require('./http.js').Request.prototype.ip.call({ raw: req }); } catch (_) { return req.socket && req.socket.remoteAddress; }
}

// a browser always sends Origin on a WebSocket; it must be this site. No Origin = not a browser (an app with a token).
function originAllowed(req, extraCheck) {
  const origin = req.headers.origin;
  if (!origin) return true;
  let o;
  try { o = new URL(origin); } catch (_) { return false; }
  if (o.protocol !== 'http:' && o.protocol !== 'https:') return false;
  const host = String(req.headers.host || '').toLowerCase();
  if (o.host.toLowerCase() === host) return true;
  try { if (process.env.APP_URL && new URL(process.env.APP_URL).host.toLowerCase() === o.host.toLowerCase()) return true; } catch (_) {}
  const list = `${process.env.KREFT_ALLOWED_ORIGINS || ''},${process.env.BROADCAST_ALLOWED_ORIGINS || ''}`.split(',').map((x) => x.trim().replace(/\/+$/, '').toLowerCase()).filter(Boolean);
  if (list.includes(o.origin.toLowerCase())) return true;
  return typeof extraCheck === 'function' ? Boolean(extraCheck(req, o)) : false;
}

function refuseUpgrade(socket, status, text, extra = '') {
  const body = String(text || STATUS[status] || '');
  try { socket.end(`HTTP/1.1 ${status} ${STATUS[status] || 'Error'}\r\nConnection: close\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: ${Buffer.byteLength(body)}\r\n${extra}\r\n${body}`); } catch (_) {}
}

/* ------------------------------------------------------------------ one WebSocket connection */
const decoder = () => new TextDecoder('utf-8', { fatal: true });
function frame(opcode, payload) {
  const len = payload.length;
  let head;
  if (len < 126) { head = Buffer.alloc(2); head[1] = len; }
  else if (len < 65536) { head = Buffer.alloc(4); head[1] = 126; head.writeUInt16BE(len, 2); }
  else { head = Buffer.alloc(10); head[1] = 127; head.writeUInt32BE(Math.floor(len / 2 ** 32), 2); head.writeUInt32BE(len >>> 0, 6); }
  head[0] = 0x80 | opcode;
  return Buffer.concat([head, payload]);
}

function wsConnection(socket, head, ip) {
  const l = hub().limits();
  let buf = head && head.length ? Buffer.from(head) : Buffer.alloc(0);
  let frag = null; // { opcode, parts, size }
  let closing = false;
  // every frame counts (pings and fragments too): the message limit alone can be sidestepped with frames that never
  // make a message, and each one costs memory
  const frames = { start: Date.now(), count: 0 };
  const writable = () => { if (socket.writableLength > l.maxBuffer) { conn.terminate(); return false; } return true; };
  const conn = {
    transport: 'websocket', ip,
    sendRaw(text) {
      if (closing || socket.destroyed) return;
      if (!writable()) return; // a reader too slow to keep up
      socket.write(frame(0x1, Buffer.from(text, 'utf8')));
    },
    ping() { if (!closing && !socket.destroyed && writable()) socket.write(frame(0x9, Buffer.alloc(0))); },
    close(code = 1000, why = '') {
      if (closing) return;
      closing = true;
      const r = Buffer.from(String(why).slice(0, 120), 'utf8');
      const p = Buffer.alloc(2 + r.length); p.writeUInt16BE(code, 0); r.copy(p, 2);
      try { socket.write(frame(0x8, p)); socket.end(); } catch (_) {}
      setTimeout(() => socket.destroy(), 2000).unref();
    },
    terminate() { closing = true; socket.destroy(); },
  };
  const failWith = (code, why) => { conn.close(code, why); };
  const deliver = (opcode, data) => {
    if (opcode === 0x2) return failWith(1003, 'Binary messages are not accepted');
    let text;
    try { text = decoder().decode(data); } catch (_) { return failWith(1007, 'Text must be UTF-8'); }
    Promise.resolve(hub().message(conn, text)).catch(() => {});
  };
  function parse() {
    while (!closing) {
      if (buf.length < 2) return;
      const b0 = buf[0], b1 = buf[1];
      const fin = (b0 & 0x80) !== 0, opcode = b0 & 0x0f, masked = (b1 & 0x80) !== 0;
      let len = b1 & 0x7f, off = 2;
      if (b0 & 0x70) return failWith(1002, 'Reserved bits are set');
      if (!masked) return failWith(1002, 'Frames from a client must be masked');
      if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (buf.length < 10) return; if (buf.readUInt32BE(2) !== 0) return failWith(1009, 'Message too large'); len = buf.readUInt32BE(6); off = 10; }
      if (opcode >= 0x8) { if (!fin || len > 125) return failWith(1002, 'Invalid control frame'); }
      else if ((frag ? frag.size : 0) + len > l.maxMessage) return failWith(1009, 'Message too large');
      if (buf.length < off + 4 + len) return; // wait for the rest (at most maxMessage bytes)
      const mask = buf.subarray(off, off + 4);
      const data = Buffer.from(buf.subarray(off + 4, off + 4 + len));
      for (let i = 0; i < data.length; i++) data[i] ^= mask[i & 3];
      buf = buf.subarray(off + 4 + len);
      const t = Date.now();
      if (t - frames.start > l.rateWindowMs) { frames.start = t; frames.count = 0; }
      if (++frames.count > l.maxFrames) return failWith(1008, 'Too many frames');
      conn.alive = true;
      switch (opcode) {
        case 0x0:
          if (!frag) return failWith(1002, 'Unexpected continuation frame');
          if (frag.parts.length >= l.maxFragments) return failWith(1009, 'Too many fragments');
          frag.parts.push(data); frag.size += data.length;
          if (fin) { const f = frag; frag = null; deliver(f.opcode, Buffer.concat(f.parts)); }
          break;
        case 0x1: case 0x2:
          if (frag) return failWith(1002, 'Expected a continuation frame');
          if (fin) deliver(opcode, data); else frag = { opcode, parts: [data], size: data.length };
          break;
        case 0x8: {
          const code = data.length >= 2 ? data.readUInt16BE(0) : 1000;
          conn.close(code >= 1000 && code < 5000 && code !== 1005 && code !== 1006 ? code : 1000);
          return;
        }
        case 0x9: if (!socket.destroyed && writable()) socket.write(frame(0xA, data)); break; // a client that never reads its pongs is dropped
        case 0xA: break;
        default: return failWith(1002, 'Unknown opcode');
      }
    }
  }
  socket.on('data', (chunk) => { buf = buf.length ? Buffer.concat([buf, chunk]) : chunk; parse(); });
  socket.on('error', () => {});
  socket.on('close', () => { closing = true; hub().closed(conn); });
  hub().open(conn);
  if (buf.length) parse();
  return conn;
}

/* ------------------------------------------------------------------ attach to an http.Server */
function attach(server, { allowOrigin, allowHost } = {}) {
  hub().markAttached();
  server.on('upgrade', (req, socket, head) => {
    let pathname;
    try { pathname = new URL(req.url, 'http://x').pathname; } catch (_) { return refuseUpgrade(socket, 400); }
    if (pathname !== basePath() + '/ws') {
      if (server.listenerCount('upgrade') === 1) refuseUpgrade(socket, 404); // nobody else takes upgrades
      return;
    }
    socket.on('error', () => {});
    if (String(req.method).toUpperCase() !== 'GET' || String(req.headers.upgrade || '').toLowerCase() !== 'websocket') return refuseUpgrade(socket, 400, 'Expected a WebSocket upgrade.');
    if (req.headers['sec-websocket-version'] !== '13') return refuseUpgrade(socket, 426, 'WebSocket version 13 only.', 'Sec-WebSocket-Version: 13\r\n');
    const key = String(req.headers['sec-websocket-key'] || '');
    if (!/^[A-Za-z0-9+/]{22}==$/.test(key)) return refuseUpgrade(socket, 400, 'Invalid Sec-WebSocket-Key.');
    if (typeof allowHost === 'function' && !allowHost(req)) return refuseUpgrade(socket, 403, 'This server only answers its own host names.');
    if (!originAllowed(req, allowOrigin)) return refuseUpgrade(socket, 403, 'This origin may not connect.');
    const ip = clientIp(req);
    try { const { Shield } = require('./shield.js'); if (Shield.isBanned && Shield.isBanned(req)) return refuseUpgrade(socket, 429); } catch (_) {}
    const busy = hub().canAccept(ip);
    if (busy) return refuseUpgrade(socket, 503, busy);
    const accept = crypto.createHash('sha1').update(key + GUID).digest('base64');
    socket.setNoDelay(true);
    socket.setTimeout(0);
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
    wsConnection(socket, head, ip);
  });
  return server;
}

/* ------------------------------------------------------------------ Server-Sent Events: <path>/sse and <path>/sse/<id> */
// → true when it answered the request
function handleHttp(req, res, urlPath, { allowOrigin } = {}) {
  const base = basePath();
  if (urlPath !== base + '/sse' && !urlPath.startsWith(base + '/sse/')) return false;
  const answer = (status, body) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); res.end(body == null ? '' : JSON.stringify(body)); return true; };
  if (!originAllowed(req, allowOrigin)) return answer(403, { message: 'This origin may not connect.' });
  const method = String(req.method).toUpperCase();
  if (urlPath === base + '/sse') {
    if (method !== 'GET') return answer(405, { message: 'GET only.' });
    const ip = clientIp(req);
    const busy = hub().canAccept(ip);
    if (busy) return answer(503, { message: busy });
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no', 'X-Content-Type-Options': 'nosniff' });
    res.write('retry: 3000\n\n');
    if (req.socket) { req.socket.setTimeout(0); req.socket.setNoDelay(true); }
    const l = hub().limits();
    const conn = {
      transport: 'sse', ip,
      sendRaw(text) { if (res.writableEnded) return; if (res.writableLength > l.maxBuffer) return conn.terminate(); res.write('data: ' + text.replace(/\n/g, '\\n') + '\n\n'); },
      ping() { if (!res.writableEnded) res.write(': ping\n\n'); },
      close() { try { res.end(); } catch (_) {} },
      terminate() { try { res.destroy(); } catch (_) {} },
    };
    hub().open(conn);
    res.on('close', () => hub().closed(conn));
    return true;
  }
  // a message from an SSE browser: JSON only (so another site's form cannot send one), to its own secret socket id
  if (method !== 'POST') return answer(405, { message: 'POST only.' });
  if (!/^application\/json\b/i.test(String(req.headers['content-type'] || ''))) return answer(415, { message: 'Send application/json.' });
  const id = urlPath.slice((base + '/sse/').length);
  const conn = /^[a-f0-9]{32}$/.test(id) ? hub().sockets.get(id) : null;
  if (!conn || conn.transport !== 'sse') return answer(404, { message: 'Unknown socket.' });
  const max = hub().limits().maxMessage;
  const chunks = [];
  let size = 0, tooBig = false;
  req.on('data', (c) => { size += c.length; if (size > max) { tooBig = true; req.destroy(); } else chunks.push(c); });
  req.on('end', async () => {
    if (tooBig) return;
    let text;
    try { text = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)); } catch (_) { return answer(400, { message: 'Text must be UTF-8.' }); }
    await Promise.resolve(hub().message(conn, text)).catch(() => {});
    answer(204);
  });
  req.on('error', () => {});
  return true;
}

module.exports = { Realtime: { attach, handleHttp, basePath, originAllowed }, attach, handleHttp, originAllowed, _frame: frame, _wsConnection: wsConnection };
