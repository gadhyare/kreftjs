'use strict';
// kreft map: the whole project in one answer for AI agents (pages, components, API, actions, models, tables, settings),
// read as text: no code of the project runs, and .env values never show.   Run: npm test
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const KREFT = path.join(__dirname, '..', 'bin', 'kreftjs.js');
const run = (args, cwd) => spawnSync(process.execPath, [KREFT, ...args], { cwd, encoding: 'utf8', input: '' });
const w = (f, text) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };

function newApp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-map-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const r = run(['new', 'app', '--js', '--db', 'sqlite'], dir);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  return path.join(dir, 'app');
}
const mapOf = (app, ...args) => { const r = run(['map', ...(args.length ? args : ['--json=full'])], app); assert.equal(r.status, 0, r.stderr); return { raw: r.stdout, m: JSON.parse(r.stdout) }; };

test('a new app: its pages with middleware, components, layouts, API routes, models, tables and settings', (t) => {
  const app = newApp(t);
  const { raw, m } = mapOf(app);
  assert.equal(raw.trim().split('\n').length, 1, 'compact: one line of JSON');
  const page = (p) => m.pages.find((x) => x.path === p);
  assert.deepEqual(page('/dashboard'), { path: '/dashboard', file: 'frontend/pages/Dashboard.kreft', name: 'dashboard', title: 'Dashboard', middleware: ['auth'] });
  assert.deepEqual(page('/login').middleware, ['guest']);
  assert.ok(m.layouts.includes('frontend/layouts/app.kreft'));
  assert.ok(m.components.some((c) => c.file === 'frontend/components/Field.kreft' && c.props && c.props.length));
  const api = (method, p) => m.api.find((r) => r.method === method && r.path === p);
  assert.deepEqual(api('RESOURCE', '/api/todos').middleware, ['auth']);
  assert.equal(api('RESOURCE', '/api/todos').handler, 'TodoController');
  assert.equal(api('POST', '/api/login').handler, 'AuthenticatedSessionController@store', 'routes in files api.js loads (routes/auth.js)');
  assert.match(api('POST', '/api/login').at, /^backend\/routes\/auth\.js:\d+$/);
  assert.ok(m.models.some((x) => x.name === 'Todo' && x.table === 'todos' && x.fillable.includes('title')));
  assert.ok(m.tables.todos.includes('title:string') && m.tables.todos.includes('created_at'), JSON.stringify(m.tables.todos));
  assert.ok(m.tables.users.includes('email:string'));
  assert.ok(m.settings.includes('APP_KEY') && m.settings.includes('DATABASE_URL'));
  assert.equal(m.commands.dev, 'kreft dev --seed');
});

test('--json (for agents): one line of text per entry, API routes by file with their line; much smaller than --json=full', (t) => {
  const app = newApp(t);
  const { raw: full } = mapOf(app);
  const { raw, m } = mapOf(app, '--json');
  assert.equal(raw.trim().split('\n').length, 1);
  assert.ok(raw.length < full.length * 0.75, `compact ${raw.length} vs full ${full.length}`);
  assert.equal(m.frontend, 'frontend');
  assert.ok(m.pages.includes('/dashboard pages/Dashboard.kreft name=dashboard mw=auth'), JSON.stringify(m.pages));
  assert.ok(m.layouts.includes('layouts/app.kreft'));
  assert.ok(m.components.some((c) => /^components\/Field\.kreft props=\S+/.test(c)));
  assert.ok(m.api['routes/api.js'].some((r) => /^RESOURCE \/api\/todos TodoController .*mw=auth L\d+$/.test(r)), JSON.stringify(m.api['routes/api.js']));
  assert.ok(m.api['routes/auth.js'].some((r) => /^POST \/api\/login AuthenticatedSessionController@store .*L\d+$/.test(r)));
  assert.ok(m.models.some((x) => /^Todo todos fill=\S*title/.test(x)), JSON.stringify(m.models));
  assert.match(m.tables.todos, /(^|,)title:string(,|$)/);
  assert.match(m.settings, /(^|,)APP_KEY(,|$)/);
  assert.equal(m.commands.dev, 'kreft dev --seed');
});

test('kreft map <part>: only those parts, in --json, --json=full and the text map', (t) => {
  const app = newApp(t);
  const { m } = mapOf(app, '--json', 'api', 'tables');
  assert.deepEqual(Object.keys(m), ['kreft', 'frontend', 'backend', 'api', 'tables']);
  assert.deepEqual(Object.keys(mapOf(app, '--json=full', 'pages').m), ['kreft', 'frontend', 'backend', 'pages']);
  const text = run(['map', 'models'], app);
  assert.equal(text.status, 0, text.stderr);
  assert.match(text.stdout, /Models/);
  assert.doesNotMatch(text.stdout, /Pages|Tables/);
});

test('a new app has a .ignore that leaves Kreft\'s own files out of searches', (t) => {
  const app = newApp(t);
  const lines = fs.readFileSync(path.join(app, '.ignore'), 'utf8').split('\n');
  for (const f of ['/frontend/kreftjs.js', '/frontend/kreftjs.d.ts', '/backend/server.d.ts']) assert.ok(lines.includes(f), f);
});

test('kreft update: backups in .kreft/backup (an old .bak moved there), .ignore added and the person\'s lines kept', (t) => {
  const app = newApp(t);
  const front = path.join(app, 'frontend', 'kreftjs.js');
  fs.writeFileSync(path.join(app, '.ignore'), 'my-notes/\n'); // an older app: no Kreft lines yet, one of the person's
  fs.writeFileSync(front + '.bak', '// left by an older kreft update\n');
  fs.appendFileSync(front, '\n// changed by hand\n');
  const r = run(['update', '--core'], app);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.ok(!fs.existsSync(front + '.bak'), 'no .bak next to kreftjs.js');
  assert.match(fs.readFileSync(path.join(app, '.kreft/backup/frontend/kreftjs.js'), 'utf8'), /changed by hand/);
  assert.match(fs.readFileSync(path.join(app, '.kreft/backup/frontend/kreftjs.js.older'), 'utf8'), /older kreft update/);
  assert.doesNotMatch(fs.readFileSync(front, 'utf8'), /changed by hand/);
  const ignore = fs.readFileSync(path.join(app, '.ignore'), 'utf8').split('\n');
  assert.ok(ignore.includes('my-notes/') && ignore.includes('/frontend/kreftjs.js'), ignore.join('\n'));
  const again = run(['update', '--core'], app);
  assert.equal(again.status, 0);
  assert.equal(fs.readFileSync(path.join(app, '.ignore'), 'utf8').split('\n').filter((l) => l === '/frontend/kreftjs.js').length, 1, 'not added twice');
});

test('the map runs none of the project\'s code and shows no secret', (t) => {
  const app = newApp(t);
  const marker = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-map-pwn-')), 'ran.txt');
  t.after(() => fs.rmSync(path.dirname(marker), { recursive: true, force: true }));
  const payload = `require('fs').writeFileSync(${JSON.stringify(marker)}, '1')\n`;
  for (const f of ['backend/routes/api.js', 'backend/app/Models/Todo.js', 'frontend/routes/web.kreft']) fs.appendFileSync(path.join(app, f), '\n' + payload);
  w(path.join(app, 'backend/database/migrations/9999_evil.js'), payload + 'module.exports = { up() {} }\n');
  fs.appendFileSync(path.join(app, '.env'), '\nSECRET_SAUCE=do-not-show-me\n');
  for (const flag of ['--json', '--json=full']) {
    const { raw } = mapOf(app, flag);
    assert.ok(!fs.existsSync(marker), 'kreft map ran code of the project');
    assert.doesNotMatch(raw, /do-not-show-me/);
    assert.doesNotMatch(raw, /base64:[A-Za-z0-9+/=]{20,}/, 'not the APP_KEY of .env either');
  }
});

test('routes written as objects in index.html, with children and redirects; a route in a comment is not one', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-map-flat-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  w(path.join(dir, 'index.html'), `<!doctype html><html><body><div id="app"></div><script src="kreftjs.js"></script><script>
    // { path: '/hidden', component: 'pages/Hidden.kreft' },
    Kreftjs.router({ routes: [
      { path: '/', component: 'pages/Home.kreft', meta: { title: 'Home' } },
      { path: '/settings', component: 'pages/Settings.kreft', layout: 'plain', children: [
        { path: '', component: 'pages/settings/General.kreft' },
        { path: 'account', component: 'pages/settings/Account.kreft', meta: { title: 'Account' } },
      ] },
      { path: '/old', redirect: '/' },
    ] })
  </script></body></html>`);
  w(path.join(dir, 'pages/Home.kreft'), '<view><p>home</p></view>\n');
  w(path.join(dir, 'components/Card.kreft'), 'prop title = \'\'\nevent pick\n<view><b>{title}</b></view>\n');
  const { m } = mapOf(dir);
  assert.deepEqual(m.pages.map((p) => [p.path, p.file || '→ ' + p.redirect]), [
    ['/', 'pages/Home.kreft'], ['/settings', 'pages/Settings.kreft'], ['/settings', 'pages/settings/General.kreft'],
    ['/settings/account', 'pages/settings/Account.kreft'], ['/old', '→ /'],
  ]);
  assert.equal(m.pages[0].title, 'Home');
  assert.equal(m.pages[1].layout, 'plain');
  assert.deepEqual(m.components.find((c) => c.file === 'components/Card.kreft'), { file: 'components/Card.kreft', props: ['title'], events: ['pick'] });
  assert.equal(m.backend, null);
});

test('not a Kreft app: says so, exit code 1', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-map-empty-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const r = run(['map', '--json'], dir);
  assert.equal(r.status, 1);
  assert.match(JSON.parse(r.stdout).error, /No Kreft app/);
});
