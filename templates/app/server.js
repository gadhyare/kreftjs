// The production start file (npm start): runs the server that `npm run build` writes to deploy/.
// A Node.js host that builds the project itself (Hostinger "Node.js app": build command `npm run build`, entry file
// server.js or npm start) finds it here. While developing, use npm run dev instead.
'use strict';
const fs = require('fs');
const path = require('path');

const entry = path.join(__dirname, 'deploy', 'server.js');
if (!fs.existsSync(entry)) {
  console.error('\n  deploy/server.js is missing: run `npm run build` first (on a host: set the build command to npm run build).\n' +
    '  While developing, use npm run dev.\n');
  process.exit(1);
}
require(entry);
