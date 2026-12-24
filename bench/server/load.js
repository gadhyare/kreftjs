// The load generator of the server benchmark. It runs in its own process, so it does not slow the server it measures.
// Usage:  node load.js <port> <path> <seconds> <connections>     prints JSON: { requests, failed, latencies: { p50, p99 } }
'use strict';
const net = require('net');

const [port, path, seconds, connections] = process.argv.slice(2).map((v, i) => (i === 1 ? v : Number(v)));
const REQUEST = `GET ${path} HTTP/1.1\r\nHost: localhost:${port}\r\nAccept: application/json\r\n\r\n`;
const latencies = [];
let failed = 0;
let stopping = false;

// Has the whole answer arrived? Answers have a Content-Length, or are chunked and end with an empty chunk.
function isComplete(answer) {
  const headEnd = answer.indexOf('\r\n\r\n');
  if (headEnd < 0) return false;
  const length = /\r\ncontent-length: (\d+)/i.exec(answer.slice(0, headEnd));
  if (length) return answer.length >= headEnd + 4 + Number(length[1]);
  return answer.endsWith('0\r\n\r\n');
}

function openConnection() {
  const socket = net.connect(port, '127.0.0.1');
  let answer = '';
  let sentAt = 0;
  const ask = () => { answer = ''; sentAt = performance.now(); socket.write(REQUEST); };
  socket.setNoDelay(true);
  socket.setEncoding('latin1'); // one character per byte, so lengths match Content-Length
  socket.on('connect', ask);
  socket.on('data', (part) => {
    answer += part;
    if (!isComplete(answer)) return;
    latencies.push(performance.now() - sentAt);
    if (!answer.startsWith('HTTP/1.1 200')) failed++;
    if (stopping) socket.destroy(); else ask();
  });
  socket.on('error', () => { failed++; });
}

for (let i = 0; i < connections; i++) openConnection();
setTimeout(() => {
  stopping = true;
  latencies.sort((a, b) => a - b);
  const at = (share) => Number((latencies[Math.floor(latencies.length * share)] || 0).toFixed(2));
  console.log(JSON.stringify({ requests: latencies.length, failed, latencies: { p50: at(0.5), p99: at(0.99) } }));
  process.exit(0);
}, seconds * 1000);
