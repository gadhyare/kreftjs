'use strict';
// kreft restore: automatic and manual restore points for source files, dist/ builds, and SQLite DBs.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const CLI = path.join(ROOT, 'bin', 'kreftjs.js');

const writeFile = (file, content) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
};

const runCli = (args, cwd) => spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8' });

function createMiniApp() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-restore-'));
  fs.copyFileSync(path.join(ROOT, 'kreftjs.js'), path.join(dir, 'kreftjs.js'));
  writeFile(path.join(dir, 'package.json'), JSON.stringify({ name: 'mini-app', version: '1.0.0' }, null, 2));
  writeFile(path.join(dir, '.env'), 'APP_KEY=super-secret-do-not-copy\n');
  writeFile(path.join(dir, 'index.html'), '<!doctype html><html><head><title>Mini</title></head><body><div id="app"></div><script src="kreftjs.js"></script><script>Kreftjs.app("App.kreft").mount("#app")</script></body></html>');
  writeFile(path.join(dir, 'App.kreft'), '<view><h1>Version 1</h1></view>\n');
  writeFile(path.join(dir, 'database', 'app.db'), 'sqlite-v1-bytes');
  return dir;
}

test('kreft restore save and restore recover modified files, skip .env secrets, and create an undo safety backup', () => {
  const dir = createMiniApp();
  try {
    const save = runCli(['restore', 'save', 'before experiment', '--json'], dir);
    assert.equal(save.status, 0, save.stdout + save.stderr);
    const point = JSON.parse(save.stdout);
    assert.equal(point.reason, 'before experiment');
    assert.ok(point.files.includes('App.kreft'));
    assert.ok(!point.files.includes('.env'), '.env secrets are never snapshotted');

    // Break App.kreft
    writeFile(path.join(dir, 'App.kreft'), '<view><h1>Broken!</h1></view>\n');

    const restored = runCli(['restore', point.id, '--json'], dir);
    assert.equal(restored.status, 0, restored.stdout + restored.stderr);
    const info = JSON.parse(restored.stdout);
    assert.equal(fs.readFileSync(path.join(dir, 'App.kreft'), 'utf8'), '<view><h1>Version 1</h1></view>\n');
    assert.ok(info.safetyPoint && info.safetyPoint.kind === 'pre-restore', 'a pre-restore safety snapshot is saved');

    // Undo the restore using the safety snapshot
    const undo = runCli(['restore', info.safetyPoint.id, '--no-backup'], dir);
    assert.equal(undo.status, 0, undo.stdout + undo.stderr);
    assert.equal(fs.readFileSync(path.join(dir, 'App.kreft'), 'utf8'), '<view><h1>Broken!</h1></view>\n');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('kreft build automatically snapshots the previous dist/ so kreft restore --dist rolls back instantly', () => {
  const dir = createMiniApp();
  try {
    const build1 = runCli(['build', '.', '--no-minify', '--no-deploy'], dir);
    assert.equal(build1.status, 0, build1.stdout + build1.stderr);
    assert.match(fs.readFileSync(path.join(dir, 'dist', 'app.js'), 'utf8'), /Version 1/);

    // Change app and rebuild
    writeFile(path.join(dir, 'App.kreft'), '<view><h1>Version 2</h1></view>\n');
    const build2 = runCli(['build', '.', '--no-minify', '--no-deploy'], dir);
    assert.equal(build2.status, 0, build2.stdout + build2.stderr);
    assert.match(fs.readFileSync(path.join(dir, 'dist', 'app.js'), 'utf8'), /Version 2/);

    // Roll back dist/ only (keeping App.kreft at Version 2)
    const rollback = runCli(['restore', '--dist'], dir);
    assert.equal(rollback.status, 0, rollback.stdout + rollback.stderr);
    assert.match(fs.readFileSync(path.join(dir, 'dist', 'app.js'), 'utf8'), /Version 1/);
    assert.match(fs.readFileSync(path.join(dir, 'App.kreft'), 'utf8'), /Version 2/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('kreft restore saves and restores SQLite databases with --with-db / --db and prunes old points', () => {
  const dir = createMiniApp();
  try {
    const save = runCli(['restore', 'save', 'db-snap', '--with-db', '--json'], dir);
    assert.equal(save.status, 0, save.stdout + save.stderr);
    const point = JSON.parse(save.stdout);
    assert.deepEqual(point.dbFiles, ['database/app.db']);

    writeFile(path.join(dir, 'database', 'app.db'), 'corrupted-db');
    const restoreDb = runCli(['restore', '--db', '--no-backup'], dir);
    assert.equal(restoreDb.status, 0, restoreDb.stdout + restoreDb.stderr);
    assert.equal(fs.readFileSync(path.join(dir, 'database', 'app.db'), 'utf8'), 'sqlite-v1-bytes');

    // Create two more points and prune to keep 1
    runCli(['restore', 'save', 'p2'], dir);
    runCli(['restore', 'save', 'p3'], dir);
    const pruned = runCli(['restore', 'prune', '1'], dir);
    assert.equal(pruned.status, 0, pruned.stdout + pruned.stderr);
    const list = JSON.parse(runCli(['restore', 'list', '--json'], dir).stdout);
    assert.equal(list.length, 1);

    // Unknown restore point fails with a helpful message
    const bad = runCli(['restore', 'does-not-exist'], dir);
    assert.equal(bad.status, 1);
    assert.match(bad.stderr, /was not found/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
