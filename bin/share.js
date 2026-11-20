'use strict';
/*
 * Sharing the app with phones and other computers on the same network (Wi-Fi or cable):
 *
 *   kreft serve --share      the built app, for every device on this network
 *   kreft dev --share        the same while developing (hot reload works on the phone too)
 *
 * The server listens on every network card, prints this computer's network addresses, and draws a QR code of the
 * first one in the terminal, so a phone opens the app by pointing its camera at it.
 *
 * A production server sends plain-http visitors to https. A phone on the same Wi-Fi has no certificate to use for
 * this computer's address, so `--share` lets requests to those addresses through over plain http. Only those: a
 * request to a real domain name is still sent to https.
 */
const os = require('os');

// 10.x.x.x, 172.16–31.x.x and 192.168.x.x: addresses that only exist inside a home or office network
function isPrivateIPv4(address) {
  const [a, b] = String(address).split('.').map(Number);
  if (a === 10) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  return false;
}

// This computer's addresses on the local network, like ['192.168.1.20']. Never the loopback address (127.0.0.1).
function lanAddresses(interfaces = os.networkInterfaces()) {
  const found = [];
  for (const cards of Object.values(interfaces)) {
    for (const card of cards || []) {
      const isIPv4 = card.family === 'IPv4' || card.family === 4;
      if (isIPv4 && !card.internal && isPrivateIPv4(card.address)) found.push(card.address);
    }
  }
  return [...new Set(found)];
}

// The address part of a Host header: '192.168.1.20:8000' → '192.168.1.20'
function hostWithoutPort(hostHeader) {
  return String(hostHeader || '').toLowerCase().replace(/:\d+$/, '');
}

// Did this request come in through one of this computer's network addresses (not a domain name)?
function isLanRequest(req, addresses) {
  return addresses.includes(hostWithoutPort(req.headers.host));
}

// The addresses to open the app at: http://192.168.1.20:8000/
function shareUrls(port, start = '', addresses = lanAddresses()) {
  return addresses.map((address) => `http://${address}:${port}/${start}`);
}

// A QR code drawn with text, two rows of the code per line of text (▀ ▄ █), dark on a light frame.
// Terminals are usually dark, so the light parts are drawn and the dark parts are left as spaces.
function terminalQr(text) {
  const { QR } = require('./backend/qr.js');
  const matrix = QR.matrix(text);
  const margin = 2;
  const size = matrix.length + margin * 2;
  const isLight = (row, col) => {
    const r = row - margin;
    const c = col - margin;
    const insideCode = r >= 0 && c >= 0 && r < matrix.length && c < matrix.length;
    return !insideCode || !matrix[r][c];
  };
  const lines = [];
  for (let row = 0; row < size; row += 2) {
    let line = '  ';
    for (let col = 0; col < size; col++) {
      const top = isLight(row, col);
      const bottom = row + 1 < size ? isLight(row + 1, col) : false;
      if (top && bottom) line += '█';
      else if (top) line += '▀';
      else if (bottom) line += '▄';
      else line += ' ';
    }
    lines.push(line);
  }
  return lines.join('\n');
}

// What `--share` prints under the server banner
function shareMessage({ port, start = '', production = false, addresses = lanAddresses() }) {
  if (!addresses.length) {
    return '\n  --share: this computer is not on a local network right now (no Wi-Fi or cable address was found).\n' +
      '  Connect to the same Wi-Fi as the phone, then start the server again.\n';
  }
  const urls = shareUrls(port, start, addresses);
  const lines = [
    '',
    '  Open on a phone or another computer on this network:',
    ...urls.map((url) => '    ' + url),
    '',
    terminalQr(urls[0]),
    '',
    '  If the page does not open, allow Node.js through this computer\'s firewall.',
  ];
  if (production) {
    lines.push('  Signing in needs https, so on these addresses visitors can see the pages but cannot log in.');
  }
  lines.push('  Anyone on this network can open it: stop the server (Ctrl+C) when you are done.', '');
  return lines.join('\n');
}

module.exports = { isPrivateIPv4, lanAddresses, hostWithoutPort, isLanRequest, shareUrls, terminalQr, shareMessage };
