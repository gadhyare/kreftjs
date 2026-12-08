'use strict';
/*
 * May `kreft dev` or `kreft serve` serve this folder?
 *
 * A web server started in the wrong place shares whatever is there: your home folder, a folder of photos, a system
 * folder, or the inside of a project (its backend/ code). So the server starts only on something made to be a site:
 *
 *   - a project made by `kreft new` (it serves the project's frontend/, from any folder inside the project)
 *   - a folder with its own index.html (a built site like dist/, or a plain static site)
 *   - a folder with its own .kreft pages, or its own kreftjs.config.json
 *   - an older Kreft project with routes/api.js in this very folder
 *   - or the developer said what to serve: --db, --api, --server or --backend (and --force serves any folder)
 *
 * Only what is in the folder itself counts. A file in a folder above it (a kreftjs.config.json, a .env with a
 * DATABASE_URL) does not make every folder below it a site.
 */
const fs = require('fs');
const path = require('path');
const { shellPath } = require('./shell-path.js');

const isFile = (f) => { try { return fs.statSync(f).isFile(); } catch (_) { return false; } };

function namesIn(folder) {
  try { return fs.readdirSync(folder); } catch (_) { return []; }
}

// a page file like Home.kreft. Not the hidden .kreft folder that Kreft keeps its own settings in.
function isKreftPage(folder, name) {
  return name.endsWith('.kreft') && !name.startsWith('.') && isFile(path.join(folder, name));
}

// Does this folder itself hold a site? (index.html, .kreft pages, or the Kreft repository's demo/)
function hasOwnSite(folder) {
  if (isFile(path.join(folder, 'index.html'))) return true;
  if (isFile(path.join(folder, 'demo', 'index.html'))) return true;
  return namesIn(folder).some((name) => isKreftPage(folder, name));
}

/*
 * {
 *   root          the folder the server would serve
 *   isProject     a project made by `kreft new` was found (layout().split)
 *   configDir     the folder of the kreftjs.config.json that was found, or null
 *   backendDir    where routes/api.js was looked for; hasBackend: it was found there
 *   explicit      --db, --api, --server or --backend was given
 * }
 */
function canServe({ root, isProject = false, configDir = null, backendDir = null, hasBackend = false, explicit = false }) {
  const here = path.resolve(root);
  if (explicit) return true;
  if (isProject) return true;
  if (hasBackend && backendDir && path.resolve(backendDir) === here) return true;
  if (configDir && path.resolve(configDir) === here) return true;
  return hasOwnSite(here);
}

// The nearest folder above `root` that is a site or a Kreft project, to tell the developer where to go, or null
function enclosingProject(root) {
  let dir = path.dirname(path.resolve(root));
  while (dir !== path.dirname(dir)) {
    if (hasOwnSite(dir) || isFile(path.join(dir, 'frontend', 'index.html'))) return dir;
    dir = path.dirname(dir);
  }
  return null;
}

// The message for a folder that cannot be served
function notAProjectMessage({ root, command, folderArg = '' }) {
  const here = path.resolve(root);
  const project = enclosingProject(here);
  const lines = [`  ${here} is not a Kreft project: there is no index.html, no frontend/ folder and no .kreft pages here.`, ''];
  if (project) {
    lines.push(`  It is inside the project ${project}. Start the server there:`, `    cd ${shellPath(project)}`, `    kreft ${command}`);
  } else {
    lines.push('  Make one:                  kreft new my-app   (then: cd my-app, kreft dev)', '  Or go into your project:   cd path/to/your-app');
  }
  lines.push('', `  To serve this folder anyway: kreft ${command} ${folderArg ? folderArg + ' ' : ''}--force`);
  return lines.join('\n');
}

module.exports = { canServe, hasOwnSite, isKreftPage, enclosingProject, notAProjectMessage };
