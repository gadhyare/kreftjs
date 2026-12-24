// The production start file (npm start): the built site (dist/) and the backend API, from this folder.
// A Node.js host that builds the project itself (Hostinger "Node.js app": build command `npm run build`, entry file
// server.js or npm start) finds it here. The database and uploads stay in backend/, which a build never touches
// (deploy/ is deleted and written again on every build: never run the app from there).
// Settings come from the host's environment or .env in this folder. While developing, use npm run dev instead.
'use strict';
const fs = require('fs');
const path = require('path');

const dir = __dirname;

const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 5)) {
  console.error('\n  This app needs Node.js 22.5 or newer, and the server runs ' + process.version + '.\n  Choose a newer Node.js version in the host\'s Node.js settings.\n');
  process.exit(1);
}
try { process.chdir(dir); } catch (_) {} // .env, dist/ and backend/ are found from here, whatever folder the host started in

const webDir = ['dist', 'public'].find((d) => fs.existsSync(path.join(dir, d, 'index.html')));
if (!webDir) {
  console.error('\n  dist/ is missing: run `npm run build` first (on a host: set the build command to npm run build).\n' +
    '  While developing, use npm run dev.\n');
  process.exit(1);
}

const searchPaths = [dir, ...String(process.env.NODE_PATH || '').split(path.delimiter).filter(Boolean)];
let cli;
try {
  cli = path.join(path.dirname(require.resolve('kreftjs/package.json', { paths: searchPaths })), 'bin', 'kreftjs.js');
} catch (_) {
  console.error('\n  The kreftjs package is not installed in ' + dir + '.\n  Run: npm install   (on a host: its install step, or the "Run NPM Install" button)\n');
  process.exit(1);
}

const samePath = (a, b) => {
  try { return fs.realpathSync(a) === fs.realpathSync(b); } catch (_) { return path.resolve(a) === path.resolve(b); }
};
const serveArgs = (raw) => {
  const withVal = new Set(['--port', '-p', '--db', '--migrations', '--server', '--backend', '--host', '--workers']);
  const flags = new Set(['--share', '--force', '--no-hot']);
  const out = [];
  for (let i = 0; i < raw.length; i++) {
    const a = raw[i];
    if (withVal.has(a) && raw[i + 1] != null) { out.push(a, raw[++i]); continue; }
    if (/^--(port|db|migrations|server|backend|host)=/i.test(a) || flags.has(a) || /^\d+$/.test(a)) out.push(a);
  }
  return out;
};
const extra = require.main === module ? serveArgs(process.argv.slice(2)) : [];
const serveDir = samePath(process.cwd(), dir) ? webDir : path.join(dir, webDir);
process.argv = [process.argv[0], cli, 'serve', serveDir, ...extra];
require(cli);
