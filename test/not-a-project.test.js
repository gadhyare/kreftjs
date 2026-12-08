// kreft dev / kreft serve in a folder that is not a Kreft project say so instead of serving an empty folder
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const CLI = path.join(__dirname, '..', 'bin', 'kreftjs.js');

test('kreft dev in an empty folder refuses; --force or an index.html lets it start', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-empty-'));
  try {
    const run = (...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: dir, encoding: 'utf8', timeout: 2500, killSignal: 'SIGKILL' });
    const refused = run('dev', '--port', '0');
    assert.strictEqual(refused.status, 1);
    assert.match(refused.stderr, /is not a Kreft project/);
    assert.match(refused.stderr, /kreft new my-app/);
    // with --force, or a page to show, the server starts (and is killed by the timeout: no "not a Kreft project")
    assert.doesNotMatch(run('dev', '--port', '0', '--force').stderr, /is not a Kreft project/);
    fs.writeFileSync(path.join(dir, 'index.html'), '<h1>hi</h1>');
    assert.doesNotMatch(run('dev', '--port', '0').stderr, /is not a Kreft project/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

// runs `kreft <args>` in a folder and gives back what it printed (a server that does start is stopped by the timeout)
function kreftIn(dir, args, env = {}) {
  const run = spawnSync(process.execPath, [CLI, ...args], { cwd: dir, encoding: 'utf8', timeout: 2500, killSignal: 'SIGKILL', env: { ...process.env, ...env } });
  return run.stdout + run.stderr;
}

test('the hidden .kreft settings folder is not a .kreft page: the home folder is not served', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-home-'));
  try {
    fs.mkdirSync(path.join(home, '.kreft'));
    fs.writeFileSync(path.join(home, 'photo.png'), '');
    assert.match(kreftIn(home, ['dev', '--port', '0']), /is not a Kreft project/);
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});

test('a folder inside a site is refused, and the message points to the site above it', () => {
  const site = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-site-'))); // /var is /private/var on macOS
  try {
    fs.writeFileSync(path.join(site, 'kreftjs.config.json'), '{}');
    fs.writeFileSync(path.join(site, 'index.html'), '<h1>hi</h1>');
    fs.mkdirSync(path.join(site, 'scripts'));
    const out = kreftIn(path.join(site, 'scripts'), ['dev', '--port', '0']);
    assert.match(out, /is not a Kreft project/, 'a kreftjs.config.json in the folder above does not make every folder below it a site');
    assert.match(out, new RegExp('It is inside the project ' + site.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  } finally { fs.rmSync(site, { recursive: true, force: true }); }
});

test("kreft dev backend: a project's backend folder is never served", () => {
  const app = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-app-'));
  try {
    fs.mkdirSync(path.join(app, 'frontend'));
    fs.writeFileSync(path.join(app, 'frontend', 'index.html'), '<div id="app"></div>');
    fs.mkdirSync(path.join(app, 'backend', 'routes'), { recursive: true });
    fs.writeFileSync(path.join(app, 'backend', 'routes', 'api.js'), 'module.exports = () => {}\n');
    fs.writeFileSync(path.join(app, 'package.json'), '{"name":"app"}');
    assert.match(kreftIn(app, ['dev', 'backend', '--port', '0']), /backend is not a Kreft project/);
    assert.doesNotMatch(kreftIn(path.join(app, 'backend'), ['dev', '--port', '0']), /is not a Kreft project/, 'from inside the project, kreft dev serves its frontend/');
  } finally { fs.rmSync(app, { recursive: true, force: true }); }
});

test('a DATABASE_URL in the environment does not make any folder a site; --db does', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-dburl-'));
  try {
    assert.match(kreftIn(dir, ['dev', '--port', '0'], { DATABASE_URL: 'sqlite:' + path.join(dir, 'x.db') }), /is not a Kreft project/);
    assert.doesNotMatch(kreftIn(dir, ['dev', '--port', '0', '--db', 'sqlite:' + path.join(dir, 'x.db')]), /is not a Kreft project/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('a printed `cd` step quotes a folder name with a space, so it can be copied as it is', () => {
  const { shellPath } = require('../bin/shell-path.js');
  assert.strictEqual(shellPath('my-app'), 'my-app');
  assert.strictEqual(shellPath('../apps/my_app/dist-expo'), '../apps/my_app/dist-expo');
  assert.strictEqual(shellPath('My Apps/shop', 'darwin'), '"My Apps/shop"');
  assert.strictEqual(shellPath('C:\\My Apps\\shop', 'win32'), '"C:\\My Apps\\shop"');
  // bash and zsh read $ and ` inside double quotes, so such a name gets single quotes
  assert.strictEqual(shellPath('$HOME stuff', 'linux'), "'$HOME stuff'");
  assert.strictEqual(shellPath("Jane's app", 'linux'), `"Jane's app"`);
  assert.strictEqual(shellPath("Jane's $ app", 'linux'), `'Jane'\\''s $ app'`);

  const site = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kreft site '))); // a space in the folder name
  try {
    fs.writeFileSync(path.join(site, 'kreftjs.config.json'), '{}');
    fs.writeFileSync(path.join(site, 'index.html'), '<h1>hi</h1>');
    fs.mkdirSync(path.join(site, 'scripts'));
    assert.ok(kreftIn(path.join(site, 'scripts'), ['dev', '--port', '0']).includes(`cd "${site}"`));
  } finally { fs.rmSync(site, { recursive: true, force: true }); }
});
