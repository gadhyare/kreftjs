// The minified copies of the two files `kreft init laravel` puts in an app's public/: kreftjs.js (416 KB, 178 KB
// minified) and kreft-bridge.js. Laravel for Rust and Laravel for Go serve public/ without compression, so the
// readable files made every first visit download about 480 KB.
//
// scripts/minify-runtime.js writes the copies when the npm package is packed (`prepack`); they are not in git. A copy
// starts with the hash of the file it was made from, so a copy left over after the file changed (in a git checkout)
// is never used: the readable file is copied instead.
'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const LARAVEL_JS = 'templates/integrations/laravel/public/js';

// The files an app gets, by name: where each is in the package (from its root) and where its minified copy goes.
const FILES = {
  'kreftjs.js': { source: 'kreftjs.js', minified: `${LARAVEL_JS}/kreftjs.min.js` },
  'kreft-bridge.js': { source: `${LARAVEL_JS}/kreft-bridge.js`, minified: `${LARAVEL_JS}/kreft-bridge.min.js` },
};

// FILES with absolute paths under `root`: Kreft itself, or a test's folder.
function filesIn(root = ROOT) {
  const result = {};
  for (const [name, file] of Object.entries(FILES)) {
    result[name] = { source: path.join(root, file.source), minified: path.join(root, file.minified) };
  }
  return result;
}

function sourceHash(text) {
  return crypto.createHash('sha256').update(text).digest('hex');
}

// The first line of a copy: the file it was made from and that file's hash.
function header(name, sourceText) {
  return `/* ${name}, minified. sha256 of the source: ${sourceHash(sourceText)} */\n`;
}

// True when the minified copy exists and was made from the source file as it is now.
function isFresh({ source, minified }) {
  if (!fs.existsSync(minified) || !fs.existsSync(source)) return false;
  const firstLine = fs.readFileSync(minified, 'utf8').split('\n', 1)[0] + '\n';
  return firstLine === header(path.basename(source), fs.readFileSync(source, 'utf8'));
}

// The file to copy: the minified copy when it is up to date, otherwise the readable source.
function fileToCopy(file) {
  return isFresh(file) ? file.minified : file.source;
}

module.exports = { ROOT, FILES, filesIn, header, isFresh, fileToCopy };
