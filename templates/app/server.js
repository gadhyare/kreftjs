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
process.chdir(dir); // .env, dist/ and backend/ are found from here, whatever folder the host started in

if (!fs.existsSync(path.join(dir, 'dist', 'index.html'))) {
  console.error('\n  dist/ is missing: run `npm run build` first (on a host: set the build command to npm run build).\n' +
    '  While developing, use npm run dev.\n');
  process.exit(1);
}

let cli;
try {
  cli = path.join(path.dirname(require.resolve('kreftjs/package.json', { paths: [dir] })), 'bin', 'kreftjs.js');
} catch (_) {
  console.error('\n  The kreftjs package is not installed in ' + dir + '.\n  Run: npm install   (on a host: its install step, or the "Run NPM Install" button)\n');
  process.exit(1);
}
process.argv = [process.argv[0], cli, 'serve', 'dist', ...process.argv.slice(2)];
require(cli);
