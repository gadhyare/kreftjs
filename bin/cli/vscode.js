// VS Code / Cursor / Windsurf / Antigravity extension installer (`kreft vscode`).
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

function copyFolder(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const src = path.join(from, entry.name);
    const dest = path.join(to, entry.name === '_vscode' ? '.vscode' : entry.name === '_gitignore' ? '.gitignore' : entry.name === '_env.example' ? '.env.example' : entry.name);
    if (entry.isDirectory()) copyFolder(src, dest);
    else fs.copyFileSync(src, dest);
  }
}

/* VS Code only loads extensions listed in extensions.json, and after "Uninstall" it keeps the folder in .obsolete and
   deletes it on the next start. Copying the folder is not enough after an uninstall: list it again and clear .obsolete. */
function registerExtension(dir, folder, version) {
  const id = 'kreft.kreftjs';
  const location = path.join(dir, folder);
  try {
    const file = path.join(dir, 'extensions.json');
    let list = [];
    if (fs.existsSync(file)) { try { list = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { list = []; } }
    if (!Array.isArray(list)) list = [];
    list = list.filter((e) => !(e && e.identifier && /^kreft\.kreft(js)?$/.test(e.identifier.id)));
    list.push({ identifier: { id }, version, location: { $mid: 1, fsPath: location, external: 'file://' + location, path: location, scheme: 'file' }, relativeLocation: folder, metadata: { installedTimestamp: Date.now(), pinned: false, source: 'resource', isApplicationScoped: false, isMachineScoped: false, isBuiltin: false, targetPlatform: 'undefined' } });
    fs.writeFileSync(file, JSON.stringify(list));
  } catch {}
  try {
    const file = path.join(dir, '.obsolete');
    if (fs.existsSync(file)) {
      const o = JSON.parse(fs.readFileSync(file, 'utf8'));
      for (const k of Object.keys(o)) if (k.startsWith('kreft.kreftjs-') || k.startsWith('kreft.kreft-')) delete o[k];
      fs.writeFileSync(file, JSON.stringify(o));
    }
  } catch {}
}

function installVscode() {
  const from = path.join(__dirname, '..', '..', 'editors', 'vscode');
  const ext = require(path.join(from, 'package.json'));
  const homes = ['.vscode', '.vscode-insiders', '.cursor', '.vscode-oss', '.windsurf', '.antigravity-ide', '.antigravity', '.kiro', '.trae']
    .map((d) => path.join(os.homedir(), d))
    .filter((d, i) => i === 0 || fs.existsSync(d));
  for (const home of homes) {
    const dir = path.join(home, 'extensions');
    fs.mkdirSync(dir, { recursive: true });
    fs.readdirSync(dir).filter((n) => n.startsWith('kreft.kreftjs-') || n.startsWith('kreft.kreft-')).forEach((n) => fs.rmSync(path.join(dir, n), { recursive: true, force: true }));
    copyFolder(from, path.join(dir, `kreft.kreftjs-${ext.version}`));
    registerExtension(dir, `kreft.kreftjs-${ext.version}`, ext.version);
    console.log(`  Installed in ${path.join(dir, `kreft.kreftjs-${ext.version}`)}`);
  }
  const settingsDir = path.join(process.cwd(), '.vscode');
  const settings = path.join(settingsDir, 'settings.json');
  fs.mkdirSync(settingsDir, { recursive: true });
  let cfg = {};
  if (fs.existsSync(settings)) {
    try { cfg = JSON.parse(fs.readFileSync(settings, 'utf8')); } catch {}
  }
  cfg['files.associations'] = { ...(cfg['files.associations'] || {}), '*.kreft': 'kreftjs', '*.kreftjs': 'kreftjs' };
  cfg['[kreftjs]'] = { ...(cfg['[kreftjs]'] || {}), 'editor.defaultFormatter': 'kreft.kreftjs' };
  cfg['emmet.includeLanguages'] = { ...(cfg['emmet.includeLanguages'] || {}), kreftjs: 'html' };
  fs.writeFileSync(settings, JSON.stringify(cfg, null, 2) + '\n');
  console.log('  Updated .vscode/settings.json: .kreft files use Kreft language, the kreft.kreftjs formatter and Emmet');
  console.log('\n  Restart VS Code (or run "Reload Window") to see updated colors and formatting in .kreft files.\n');
}

module.exports = { copyFolder, registerExtension, installVscode };
