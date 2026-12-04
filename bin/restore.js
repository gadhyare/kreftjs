/*
 * kreft restore — automatic & manual restore points for Kreft projects.
 *
 *   kreft restore                 Restore the latest restore point
 *   kreft restore <id>            Restore a specific restore point by ID
 *   kreft restore list [--json]   List available restore points
 *   kreft restore save [label]    Create a manual restore point now
 *   kreft restore prune [keep]    Remove old restore points (default: keep 10)
 *
 * Restore points live in `<project>/.kreft/restore/<id>/` and are taken automatically
 * before risky operations (`kreft update`, `kreft migrate`, and replacing a previous `dist/`
 * build in `kreft build`). Every restore takes a `pre-restore` snapshot first so it can be undone.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { layout } = require('./layout.js');
const { bold, cyan, green, dim, yellow, red } = require('./terminal.js');

const MAX_POINTS = 10;
const RESTORE_DIR_REL = path.join('.kreft', 'restore');
const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB cap per source file so binaries never bloat snapshots

const SKIP_DIRS = new Set([
  'node_modules', '.git', '.kreft', 'dist', 'dist-electron', 'deploy',
  'release', 'android', 'ios', 'harmony', 'src-tauri', 'electron',
  '.vscode', '.idea', 'vendor', 'storage',
]);

const SKIP_FILE_RE = /^(?:\.env(?:\..+)?|\.DS_Store|Thumbs\.db|package-lock\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?)$|\.(?:zip|tar|gz|dmg|exe|AppImage|apk|aab|ipa|hap|log|pem|key|crt|db|sqlite3?)(-wal|-shm)?$/i;
const SQLITE_RE = /\.(?:db|sqlite3?)$/i;

function resolveInside(root, rel) {
  const full = path.resolve(root, rel);
  if (full !== root && !full.startsWith(root + path.sep)) {
    throw new Error(`Refusing to access path outside project: ${rel}`);
  }
  return full;
}

function restoreRootOf(project) {
  return path.join(path.resolve(project), RESTORE_DIR_REL);
}

function makeId(kind) {
  const now = new Date();
  const pad = (n, w = 2) => String(n).padStart(w, '0');
  const stamp = [
    now.getUTCFullYear(),
    pad(now.getUTCMonth() + 1),
    pad(now.getUTCDate()),
    '-',
    pad(now.getUTCHours()),
    pad(now.getUTCMinutes()),
    pad(now.getUTCSeconds()),
  ].join('');
  const rand = crypto.randomBytes(2).toString('hex');
  const safeKind = String(kind || 'manual').replace(/[^a-z0-9-]+/gi, '-').toLowerCase();
  return `${stamp}-${safeKind}-${rand}`;
}

function collectProjectFiles(project) {
  const results = [];
  const walk = (dir) => {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (_) { return; }
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) {
        if (SKIP_DIRS.has(entry.name) || entry.name.startsWith('.')) continue;
        walk(path.join(dir, entry.name));
        continue;
      }
      if (!entry.isFile()) continue;
      if (SKIP_FILE_RE.test(entry.name)) continue;
      const full = path.join(dir, entry.name);
      try {
        if (fs.statSync(full).size > MAX_FILE_BYTES) continue;
      } catch (_) { continue; }
      results.push(path.relative(project, full).split(path.sep).join('/'));
    }
  };
  walk(project);
  return results.sort();
}

function collectSqliteFiles(project) {
  const results = [];
  const candidates = [
    path.join(project, 'database'),
    path.join(project, 'backend', 'database'),
  ];
  for (const dir of candidates) {
    if (!fs.existsSync(dir)) continue;
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (_) { continue; }
    for (const entry of entries) {
      if (!entry.isFile() || entry.isSymbolicLink()) continue;
      if (!SQLITE_RE.test(entry.name)) continue;
      const full = path.join(dir, entry.name);
      results.push(path.relative(project, full).split(path.sep).join('/'));
    }
  }
  return results.sort();
}

function copyDirContents(srcDir, destDir) {
  let count = 0;
  const walk = (from, to) => {
    fs.mkdirSync(to, { recursive: true });
    for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
      if (entry.isSymbolicLink()) continue;
      const srcPath = path.join(from, entry.name);
      const destPath = path.join(to, entry.name);
      if (entry.isDirectory()) {
        walk(srcPath, destPath);
      } else if (entry.isFile()) {
        fs.copyFileSync(srcPath, destPath);
        count++;
      }
    }
  };
  walk(srcDir, destDir);
  return count;
}

function readManifest(pointDir) {
  try {
    return JSON.parse(fs.readFileSync(path.join(pointDir, 'manifest.json'), 'utf8'));
  } catch (_) {
    return null;
  }
}

function listRestorePoints(project) {
  const root = restoreRootOf(project);
  if (!fs.existsSync(root)) return [];
  const points = [];
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const manifest = readManifest(path.join(root, entry.name));
    if (manifest && manifest.id) points.push(manifest);
  }
  return points.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

function pruneRestorePoints(project, keep = MAX_POINTS) {
  const points = listRestorePoints(project);
  const limit = Math.max(1, Number(keep) || MAX_POINTS);
  const removed = [];
  for (const point of points.slice(limit)) {
    const dir = resolveInside(restoreRootOf(project), point.id);
    fs.rmSync(dir, { recursive: true, force: true });
    removed.push(point.id);
  }
  return removed;
}

function createRestorePoint(project, options = {}) {
  const root = path.resolve(project);
  const kind = options.kind || 'manual';
  const reason = options.reason || (kind === 'manual' ? 'manual save' : `before kreft ${kind}`);
  const includeFiles = options.includeFiles !== false;
  const includeDb = Boolean(options.includeDb);
  const distDir = options.distDir ? path.resolve(options.distDir) : null;

  const id = makeId(kind);
  const pointDir = path.join(restoreRootOf(root), id);
  fs.mkdirSync(pointDir, { recursive: true });

  const files = [];
  if (includeFiles) {
    const filesDir = path.join(pointDir, 'files');
    for (const rel of collectProjectFiles(root)) {
      const src = resolveInside(root, rel);
      const dest = resolveInside(filesDir, rel);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.copyFileSync(src, dest);
      files.push(rel);
    }
  }

  const dbFiles = [];
  if (includeDb) {
    const dbDir = path.join(pointDir, 'db');
    for (const rel of collectSqliteFiles(root)) {
      const src = resolveInside(root, rel);
      const dest = resolveInside(dbDir, rel);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.copyFileSync(src, dest);
      dbFiles.push(rel);
    }
  }

  let distFilesCount = 0;
  let distRel = null;
  if (distDir && fs.existsSync(path.join(distDir, 'index.html'))) {
    distFilesCount = copyDirContents(distDir, path.join(pointDir, 'dist'));
    distRel = path.relative(root, distDir).split(path.sep).join('/') || 'dist';
  }

  if (!files.length && !dbFiles.length && !distFilesCount) {
    fs.rmSync(pointDir, { recursive: true, force: true });
    return null;
  }

  let kreftVersion = null;
  try { kreftVersion = require('../package.json').version; } catch (_) { /* optional */ }

  const manifest = {
    id,
    kind,
    reason,
    createdAt: new Date().toISOString(),
    kreftVersion,
    files,
    dbFiles,
    distRel,
    distFilesCount,
  };
  fs.writeFileSync(path.join(pointDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  pruneRestorePoints(root, options.keep || MAX_POINTS);
  return manifest;
}

function saveBuildSnapshot(project, distDir, options = {}) {
  if (!distDir || !fs.existsSync(path.join(distDir, 'index.html'))) return null;
  return createRestorePoint(project, {
    kind: 'build',
    reason: options.reason || 'last good build',
    includeFiles: false,
    includeDb: false,
    distDir,
  });
}

function findPoint(project, idOrKind) {
  const points = listRestorePoints(project);
  if (!points.length) return null;
  if (!idOrKind || idOrKind === 'latest') return points[0];
  const exact = points.find((p) => p.id === idOrKind);
  if (exact) return exact;
  const byPrefix = points.find((p) => p.id.startsWith(idOrKind));
  if (byPrefix) return byPrefix;
  return points.find((p) => p.kind === idOrKind) || null;
}

function applyRestorePoint(project, idOrTarget, options = {}) {
  const root = path.resolve(project);
  const points = listRestorePoints(root);
  if (!points.length) {
    throw new Error('No restore points found in .kreft/restore/. Create one with `kreft restore save` first.');
  }

  let target = idOrTarget;
  if (!target && options.onlyDist) {
    const buildPoint = points.find((p) => p.distFilesCount > 0);
    if (!buildPoint) throw new Error('No build restore point found. Run `kreft build` first to capture a previous dist/.');
    target = buildPoint.id;
  } else if (!target && options.onlyDb) {
    const dbPoint = points.find((p) => p.dbFiles && p.dbFiles.length > 0);
    if (!dbPoint) throw new Error('No database restore point found.');
    target = dbPoint.id;
  }

  const manifest = findPoint(root, target);
  if (!manifest) {
    throw new Error(`Restore point "${target}" was not found. Run \`kreft restore list\` to see available points.`);
  }

  const pointDir = resolveInside(restoreRootOf(root), manifest.id);

  // Save a safety snapshot before overwriting so even a restore can be undone.
  let safetyPoint = null;
  if (!options.noBackup) {
    safetyPoint = createRestorePoint(root, {
      kind: 'pre-restore',
      reason: `before restoring ${manifest.id}`,
      includeFiles: !options.onlyDist && !options.onlyDb && manifest.files.length > 0,
      includeDb: !options.onlyDist && manifest.dbFiles && manifest.dbFiles.length > 0,
      distDir: manifest.distRel ? resolveInside(root, manifest.distRel) : null,
    });
  }

  let restoredFiles = 0;
  let restoredDb = 0;
  let restoredDist = 0;

  if (!options.onlyDist && !options.onlyDb && manifest.files.length) {
    const filesDir = path.join(pointDir, 'files');
    for (const rel of manifest.files) {
      const src = resolveInside(filesDir, rel);
      const dest = resolveInside(root, rel);
      if (!fs.existsSync(src)) continue;
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.copyFileSync(src, dest);
      restoredFiles++;
    }
  }

  if (!options.onlyDist && manifest.dbFiles && manifest.dbFiles.length) {
    const dbDir = path.join(pointDir, 'db');
    for (const rel of manifest.dbFiles) {
      const src = resolveInside(dbDir, rel);
      const dest = resolveInside(root, rel);
      if (!fs.existsSync(src)) continue;
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.copyFileSync(src, dest);
      restoredDb++;
    }
  }

  if (!options.onlyDb && manifest.distFilesCount > 0 && manifest.distRel) {
    const srcDist = path.join(pointDir, 'dist');
    const destDist = resolveInside(root, manifest.distRel);
    if (fs.existsSync(srcDist)) {
      fs.rmSync(destDist, { recursive: true, force: true });
      restoredDist = copyDirContents(srcDist, destDist);
    }
  }

  return { manifest, safetyPoint, restoredFiles, restoredDb, restoredDist };
}

function printHelp() {
  console.log(`
  ${bold('kreft restore')} — automatic and manual restore points

  Usage:
    kreft restore                 Restore the latest restore point
    kreft restore <id>            Restore a specific restore point (full ID, prefix, or kind)
    kreft restore list            List available restore points (--json for scripts)
    kreft restore save [label]    Save a manual restore point (--with-dist, --with-db)
    kreft restore prune [keep]    Remove old restore points (default: keep ${MAX_POINTS})

  Options:
    --dist                        Restore only the last good dist/ build
    --db                          Restore only the saved SQLite database
    --no-backup                   Skip the automatic pre-restore safety snapshot
    --dir <folder>                Project folder (default: current directory)
`);
}

function restoreCommand(args = []) {
  const flags = new Set();
  const positional = [];
  let targetDir = '.';

  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--help' || a === '-h') return printHelp();
    if (a === '--list' || a === '-l') flags.add('list');
    else if (a === '--json') flags.add('json');
    else if (a === '--dist') flags.add('dist');
    else if (a === '--db') flags.add('db');
    else if (a === '--with-dist') flags.add('with-dist');
    else if (a === '--with-db') flags.add('with-db');
    else if (a === '--no-backup') flags.add('no-backup');
    else if (a.startsWith('--dir=')) targetDir = a.slice(6);
    else if (a === '--dir') targetDir = args[++i] || '.';
    else positional.push(a);
  }

  const lay = layout(targetDir);
  const project = lay.project || path.resolve(targetDir);
  const sub = flags.has('list') ? 'list' : (positional[0] || '');

  if (sub === 'list' || sub === 'ls') {
    const points = listRestorePoints(project);
    if (flags.has('json')) {
      console.log(JSON.stringify(points, null, 2));
      return;
    }
    if (!points.length) {
      console.log(`\n  ${dim('No restore points yet. Run `kreft restore save` to create one.')}\n`);
      return;
    }
    console.log(`\n  ${bold('Restore Points')} ${dim(`(${points.length})`)}\n`);
    for (const p of points) {
      const parts = [];
      if (p.files.length) parts.push(`${p.files.length} files`);
      if (p.dbFiles && p.dbFiles.length) parts.push(`${p.dbFiles.length} db`);
      if (p.distFilesCount) parts.push(`${p.distFilesCount} dist`);
      console.log(`  ${cyan(p.id)}  ${dim(p.createdAt.slice(0, 19).replace('T', ' '))}  ${p.reason} ${dim(`(${parts.join(', ')})`)}`);
    }
    console.log('');
    return;
  }

  if (sub === 'save' || sub === 'create') {
    const label = positional.slice(1).join(' ').trim() || 'manual save';
    const distDir = flags.has('with-dist') ? path.join(project, 'dist') : null;
    const point = createRestorePoint(project, {
      kind: 'manual',
      reason: label,
      includeFiles: true,
      includeDb: flags.has('with-db'),
      distDir,
    });
    if (!point) {
      console.error(`  ${red('✗')} Nothing to snapshot in ${project}.`);
      process.exit(1);
    }
    if (flags.has('json')) {
      console.log(JSON.stringify(point, null, 2));
      return;
    }
    console.log(`\n  ${green('✓')} Saved restore point ${cyan(point.id)} ${dim(`(${point.files.length} files${point.dbFiles.length ? `, ${point.dbFiles.length} db` : ''}${point.distFilesCount ? `, ${point.distFilesCount} dist` : ''})`)}\n`);
    return;
  }

  if (sub === 'prune') {
    const keep = positional[1] ? Number(positional[1]) : MAX_POINTS;
    const removed = pruneRestorePoints(project, keep);
    console.log(`\n  ${green('✓')} Pruned ${removed.length} old restore point${removed.length === 1 ? '' : 's'} (kept latest ${Math.max(1, keep)}).\n`);
    return;
  }

  try {
    const result = applyRestorePoint(project, sub || null, {
      onlyDist: flags.has('dist'),
      onlyDb: flags.has('db'),
      noBackup: flags.has('no-backup'),
    });
    if (flags.has('json')) {
      console.log(JSON.stringify(result, null, 2));
      return;
    }
    const summary = [];
    if (result.restoredFiles) summary.push(`${result.restoredFiles} files`);
    if (result.restoredDb) summary.push(`${result.restoredDb} db`);
    if (result.restoredDist) summary.push(`${result.restoredDist} dist`);
    console.log(`\n  ${green('✓')} Restored ${cyan(result.manifest.id)} ${dim(`(${result.manifest.reason}: ${summary.join(', ')})`)}`);
    if (result.safetyPoint) {
      console.log(`  ${dim(`Safety backup saved as ${result.safetyPoint.id} — run \`kreft restore ${result.safetyPoint.id}\` to undo.`)}\n`);
    } else {
      console.log('');
    }
  } catch (err) {
    console.error(`\n  ${yellow('!')} ${err.message}\n`);
    process.exit(1);
  }
}

module.exports = {
  restoreCommand,
  createRestorePoint,
  saveBuildSnapshot,
  listRestorePoints,
  applyRestorePoint,
  pruneRestorePoints,
};
