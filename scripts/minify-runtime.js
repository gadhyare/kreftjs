'use strict';
/*
 * Writes the minified copies that `kreft init laravel` puts in a Laravel app (bin/integrations/minified.js says why):
 *   kreftjs.js                                               -> templates/integrations/laravel/public/js/kreftjs.min.js
 *   templates/integrations/laravel/public/js/kreft-bridge.js -> kreft-bridge.min.js, next to it
 * npm runs it before packing (`prepack` in package.json). Run it by hand to try the copies in a git checkout:
 *   node scripts/minify-runtime.js
 * The copies are not in git (.gitignore). The same esbuild settings as `kreft build` (bin/build.js).
 */
const fs = require('fs');
const path = require('path');
const { ROOT, filesIn, header } = require('../bin/integrations/minified.js');

function loadEsbuild() {
  try {
    return require('esbuild');
  } catch (_) {
    console.error('scripts/minify-runtime.js needs esbuild, a dev dependency of Kreft. Run: npm install');
    process.exit(1);
  }
}

// Minifies the files found under `root` (Kreft itself, or a test's folder that holds copies of them).
// Returns filesIn(root): each file's source and minified paths.
function minifyAll(root = ROOT, { quiet = false } = {}) {
  const esbuild = loadEsbuild();
  const files = filesIn(root);
  for (const [name, { source, minified }] of Object.entries(files)) {
    const text = fs.readFileSync(source, 'utf8');
    const { code } = esbuild.transformSync(text, { minify: true, target: 'es2018', legalComments: 'none' });
    fs.writeFileSync(minified, header(name, text) + code);
    if (!quiet) console.log(`  ${path.relative(root, minified)}: ${kb(text.length)} -> ${kb(code.length)}`);
  }
  return files;
}

const kb = (bytes) => `${Math.round(bytes / 1024)} KB`;

if (require.main === module) minifyAll();

module.exports = { minifyAll };
