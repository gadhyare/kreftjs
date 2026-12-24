// The ceiling: Node's own HTTP server with no framework. Kreft runs on it, so Kreft cannot be faster than this.
'use strict';
const http = require('http');

const body = JSON.stringify({ hello: 'world' });
http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body) });
  res.end(body);
}).listen(Number(process.argv[2]), '127.0.0.1');
