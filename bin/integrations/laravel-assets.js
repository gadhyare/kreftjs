// Where `kreft init laravel` puts the two runtime files, kreftjs.js and kreft-bridge.js, inside public/: in js/ (the
// default), or in vendor/kreft/ with --vendor, the folder Laravel uses for files that packages publish, so they sit apart
// from the app's own JavaScript. The same for every Laravel (PHP, Rust, Go).
//
// The app's pages load the files and its helper versions them, so those files name the folder. useFolder() puts the
// runtime in the chosen folder and rewrites the folder in them; run again, `kreft init laravel` keeps the folder in use.
'use strict';

const fs = require('fs');
const path = require('path');
const { copyRuntime, copyTemplate } = require('./shared.js');

const FOLDERS = { js: 'js', vendor: 'vendor/kreft' };
const RUNTIME_NAMES = ['kreftjs.js', 'kreft-bridge.js'];

// The files `kreft init laravel` writes that name the folder; whichever of them the app has are kept in step.
const FILES_THAT_NAME_THE_FOLDER = [
  'resources/views/kreft.blade.php', // PHP: the page
  'resources/views/components/kreft.blade.php', // PHP: <x-kreft> islands
  'resources/views/kreft.html', // Rust and Go: the page
  'src/kreft.rs', // Rust: asset_version()
  'kreft/kreft.go', // Go: assetVersion()
  'public/kreft/AGENTS.md',
  '.prettierignore',
];

// `'js/kreftjs.js'`, `"/js/kreft-bridge.js?v=`, `public/vendor/kreft/kreftjs.js` …: the folder, after a quote or a slash,
// before one of the two names and nothing that would make it another file (kreftjs.json, kreftjs.js.map).
const FOLDER_IN_PATH = /(['"/])(?:js|vendor\/kreft)\/(kreftjs\.js|kreft-bridge\.js)(?![\w-]|\.\w)/g;

const runtimePath = (root, folder, name) => path.join(root, 'public', ...folder.split('/'), name);

// The folder the runtime is in now: vendor/kreft/ once it has been put there, js/ otherwise.
function folderInUse(root) {
  return fs.existsSync(runtimePath(root, FOLDERS.vendor, 'kreftjs.js')) ? FOLDERS.vendor : FOLDERS.js;
}

// --vendor or --js choose; without either, the folder in use is kept.
function chosenFolder(root, args) {
  if (args.includes('--vendor')) return FOLDERS.vendor;
  if (args.includes('--js')) return FOLDERS.js;
  return folderInUse(root);
}

// `public/js/kreftjs.js` and `public/js/kreft-bridge.js`, or the same in vendor/kreft/: as .prettierignore lists them.
function runtimeFiles(folder) {
  return RUNTIME_NAMES.map((name) => `public/${folder}/${name}`);
}

function withFolder(text, folder) {
  return text.replace(FOLDER_IN_PATH, (_, before, name) => `${before}${folder}/${name}`);
}

// Copies the runtime and the bridge (the same file for every Laravel) into public/<folder>/.
function installRuntime(root, folder, ctx) {
  copyRuntime(runtimePath(root, folder, 'kreftjs.js'), ctx, root);
  copyTemplate(['laravel', 'public', 'js', 'kreft-bridge.js'], runtimePath(root, folder, 'kreft-bridge.js'), ctx, root);
}

// Makes the app's pages and helper load the runtime from `folder`, and removes Kreft's copies from the other folder: a page
// left naming them would load an old runtime. ctx gets the files it changed (updated) and removed (removed).
function useFolder(root, folder, ctx) {
  for (const rel of FILES_THAT_NAME_THE_FOLDER) {
    const file = path.join(root, rel);
    if (!fs.existsSync(file)) continue;
    const text = fs.readFileSync(file, 'utf8');
    const changed = withFolder(text, folder);
    if (changed === text) continue;
    fs.writeFileSync(file, changed, 'utf8');
    if (!ctx.created.includes(rel)) ctx.updated.push(rel);
  }
  const other = folder === FOLDERS.vendor ? FOLDERS.js : FOLDERS.vendor;
  for (const name of RUNTIME_NAMES) {
    const old = runtimePath(root, other, name);
    if (!fs.existsSync(old) || !fs.existsSync(runtimePath(root, folder, name))) continue;
    fs.rmSync(old);
    ctx.removed.push(`public/${other}/${name}`);
  }
  removeEmptyFolders(root, other);
}

// public/vendor/kreft, then public/vendor, when nothing is left in them (a folder that has other files stays)
function removeEmptyFolders(root, folder) {
  const parts = folder.split('/');
  for (let depth = parts.length; depth > 0; depth--) {
    const dir = path.join(root, 'public', ...parts.slice(0, depth));
    if (!fs.existsSync(dir) || fs.readdirSync(dir).length > 0) return;
    fs.rmdirSync(dir);
  }
}

module.exports = { FOLDERS, folderInUse, chosenFolder, runtimeFiles, withFolder, installRuntime, useFolder };
