'use strict';
// kreft check: every mistake a build or the browser would hit, with file, line and a fix (--json for AI agents), and the
// AGENTS.md / CLAUDE.md that new apps get so an agent writes Kreft right from the start.   Run: npm test
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const KREFT = path.join(__dirname, '..', 'bin', 'kreftjs.js');
const run = (args, cwd) => spawnSync(process.execPath, [KREFT, ...args], { cwd, encoding: 'utf8', input: '' });
const w = (f, text) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };

function newApp(t, flags = ['--js', '--no-auth']) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-check-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const r = run(['new', 'app', ...flags], dir);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  return path.join(dir, 'app');
}
const checkJson = (app) => { const r = run(['check', '--json'], app); return { status: r.status, out: JSON.parse(r.stdout) }; };

test('a new app has no problems: ok, exit code 0, and what was checked', (t) => {
  const app = newApp(t);
  const { status, out } = checkJson(app);
  assert.equal(status, 0, JSON.stringify(out.problems, null, 2));
  assert.equal(out.ok, true);
  assert.ok(out.checked.kreft > 10 && out.checked.backend > 5, JSON.stringify(out.checked));
});

test('every kind of mistake has its file, line, message and fix; the exit code is 1', (t) => {
  const app = newApp(t);
  const f = (rel, text) => w(path.join(app, rel), text);
  f('frontend/pages/BadScript.kreft', 'state count = 0\naction add() { count++\n<view><p>{count}</p></view>\n');
  f('frontend/pages/BadExpr.kreft', 'state count = 0\n\n<view>\n  <p>{ count + }</p>\n</view>\n');
  f('frontend/pages/BadAttr.kreft', 'state x = 1\n<view><p k-if="x >">{x}</p></view>\n');
  f('frontend/pages/BadDecl.kreft', 'state\n<view></view>\n');
  f('frontend/pages/BadBlock.kreft', 'state items = []\n<view>\n{for i in items}<li>{i}</li>\n</view>\n');
  f('frontend/pages/Skipped.kreft', '<view><pre k-skip>{ not code } <pre>{ x + }</pre></pre><p>{ "{ shown as text }" }</p></view>\n');
  f('frontend/routes/broken.kreft', "Route.view('/a', 'pages/A.kreft'\n");
  f('backend/routes/extra.js', "const x = {\n  a: 1,\n  b: 2\n\nmodule.exports = x\n");
  const { status, out } = checkJson(app);
  assert.equal(status, 1);
  assert.equal(out.ok, false);
  const by = Object.fromEntries(out.problems.map((p) => [p.file.split('/').pop(), p]));
  assert.deepEqual(Object.keys(by).sort(), ['BadAttr.kreft', 'BadBlock.kreft', 'BadDecl.kreft', 'BadExpr.kreft', 'BadScript.kreft', 'broken.kreft', 'extra.js'],
    'one problem per broken file, none for k-skip or a string in braces: ' + JSON.stringify(out.problems, null, 2));

  assert.equal(by['BadExpr.kreft'].file, 'frontend/pages/BadExpr.kreft');
  assert.equal(by['BadExpr.kreft'].line, 4);
  assert.equal(by['BadExpr.kreft'].kind, 'template-expression');
  assert.equal(by['BadExpr.kreft'].code, 'count +');
  assert.match(by['BadExpr.kreft'].message, /`count \+` is not a complete JavaScript expression/);
  assert.match(by['BadExpr.kreft'].fix, /complete JavaScript expression/);
  assert.equal(by['BadAttr.kreft'].line, 2);
  assert.equal(by['BadAttr.kreft'].code, 'x >');
  assert.equal(by['BadScript.kreft'].line, 2);
  assert.match(by['BadScript.kreft'].fix, /a "\{" is not closed/);
  assert.equal(by['BadDecl.kreft'].line, 1);
  assert.match(by['BadDecl.kreft'].message, /"state" needs a name, like: state count = 0/);
  assert.equal(by['BadBlock.kreft'].line, 3);
  assert.match(by['BadBlock.kreft'].fix, /add \{\/for\}/);
  assert.equal(by['broken.kreft'].kind, 'route-file');
  assert.equal(by['broken.kreft'].line, 1);
  assert.equal(by['extra.js'].kind, 'backend');
  assert.equal(by['extra.js'].file, 'backend/routes/extra.js');
  assert.ok(by['extra.js'].line >= 5, 'the line where JavaScript sees the problem');
});

test('the text output names each problem with file:line and a fix, and points agents to --json', (t) => {
  const app = newApp(t);
  w(path.join(app, 'frontend/pages/Bad.kreft'), 'state count = 0\n<view><p>{ count + }</p></view>\n');
  const r = run(['check'], app);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /frontend\/pages\/Bad\.kreft:2 .*`count \+` is not a complete JavaScript expression/);
  assert.match(r.stdout, /Fix: /);
  assert.match(r.stdout, /1 problem\..*kreft check --json/);
});

test('a folder that is not a Kreft app says so, in text and in JSON', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-check-empty-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const r = run(['check', '--json'], dir);
  assert.equal(r.status, 1);
  assert.match(JSON.parse(r.stdout).problems[0].message, /No Kreft app/);
});

test('new apps get AGENTS.md (the language, the commands, kreft check) and a CLAUDE.md that loads it', (t) => {
  const app = newApp(t);
  const agents = fs.readFileSync(path.join(app, 'AGENTS.md'), 'utf8');
  for (const must of ['npx kreft check --json', 'state count = 0', 'shared settings', '{for item in list key item.id}', 'kreft-link',
    'routes/web.kreft', 'routes/api.js', "require('kreftjs/server')", 'never edit it', 'never print, commit or upload it']) {
    assert.ok(agents.includes(must), `AGENTS.md mentions ${must}`);
  }
  assert.equal(fs.readFileSync(path.join(app, 'CLAUDE.md'), 'utf8').trim(), '@AGENTS.md');
});

test('a TypeScript app gets AGENTS.md that says the backend is TypeScript and to run npm run typecheck', (t) => {
  const app = newApp(t, ['--ts', '--no-auth']);
  const agents = fs.readFileSync(path.join(app, 'AGENTS.md'), 'utf8');
  assert.match(agents, /import \{ Route, Model \} from 'kreftjs\/server'/);
  assert.match(agents, /npm run typecheck/);
  assert.doesNotMatch(agents, /Backend code is CommonJS/);
  assert.match(fs.readFileSync(path.join(app, 'package.json'), 'utf8'), /"typecheck"/);
});

test('{if} blocks, every / after and watch … after: mistakes point at the line in the file, correct use passes', (t) => {
  const app = newApp(t);
  const f = (rel, text) => w(path.join(app, 'frontend/pages', rel), text);
  f('Else.kreft', 'state a = 1\n\n<view>\n  <p>x</p>\n  {else}\n</view>\n');
  f('Open.kreft', 'state a = 1\n<view>\n  {if a}\n    <p>x</p>\n</view>\n');
  f('Order.kreft', 'state a = 1\nstate b = 2\n\n<view>\n  {if a}1{else}2{elif b}3{/if}\n</view>\n');
  f('Unit.kreft', 'state n = 0\nevery 5 parsecs { n++ }\n<view></view>\n');
  f('Debounce.kreft', 'state q = 1\nwatch q after soon { }\n<view></view>\n');
  f('Good.kreft', 'state a = 1\nstate n = 0\nevery 2 seconds { n++ }\nafter 500ms { n = 0 }\nwatch a after 300ms { n++ }\n<view>{if a > 0}<p>{n}</p>{elif a < 0}<p>-</p>{else}<p>none</p>{/if}</view>\n');
  const { out } = checkJson(app);
  const by = Object.fromEntries(out.problems.map((p) => [p.file.split('/').pop(), p]));
  assert.deepEqual(Object.keys(by).sort(), ['Debounce.kreft', 'Else.kreft', 'Open.kreft', 'Order.kreft', 'Unit.kreft'], JSON.stringify(out.problems, null, 2));
  assert.equal(by['Else.kreft'].line, 5);
  assert.match(by['Else.kreft'].message, /^\{else\} must be inside an \{if\}/);
  assert.equal(by['Open.kreft'].line, 3);
  assert.match(by['Open.kreft'].fix, /add \{\/if\}/);
  assert.equal(by['Order.kreft'].line, 5);
  assert.equal(by['Unit.kreft'].line, 2);
  assert.match(by['Unit.kreft'].message, /every 30 seconds/);
  assert.equal(by['Debounce.kreft'].line, 2);
});

test('security: kreft check and kreft build never run code from a .kreft file (a prop default is read, not run)', (t) => {
  const app = newApp(t);
  const marker = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-pwn-')), 'ran.txt');
  t.after(() => fs.rmSync(path.dirname(marker), { recursive: true, force: true }));
  const payloads = [
    `process.mainModule.require('fs').writeFileSync(${JSON.stringify(marker)}, '1')`,
    `(() => { process.getBuiltinModule('fs').writeFileSync(${JSON.stringify(marker)}, '2'); return 1 })()`,
  ];
  payloads.forEach((p, n) => w(path.join(app, `frontend/pages/Evil${n}.kreft`), `prop x = ${p}\nprop size = 'sm'\nprop count = 0\nprop on = () => 1\n<view><p>{x}{size}{count}</p></view>\n`));
  run(['check', '--json'], app);
  assert.ok(!fs.existsSync(marker), 'kreft check ran code from a prop default');
  const b = run(['build'], app);
  assert.equal(b.status, 0, b.stdout + b.stderr);
  assert.ok(!fs.existsSync(marker), 'kreft build ran code from a prop default');
  // the defaults it can read still give the props their types
  const appJs = fs.readFileSync(path.join(app, 'dist', 'app.js'), 'utf8') + fs.readdirSync(path.join(app, 'dist', 'pages')).map((f) => fs.readFileSync(path.join(app, 'dist', 'pages', f), 'utf8')).join('');
  assert.match(appJs, /"size": \{ type: String, default/);
  assert.match(appJs, /"count": \{ type: Number, default/);
  assert.match(appJs, /"on": \{ type: Function, default: \(\(\) => 1\)/);
});

test('kreft build without a terminal: one line, every broken expression with file:line; --verbose shows the table', (t) => {
  const app = newApp(t);
  w(path.join(app, 'frontend/pages/Broken.kreft'), 'state count = 0\n\n<view>\n  <p>{ count + }</p>\n  <p k-if="count >">x</p>\n</view>\n');
  const r = run(['build'], app); // spawnSync: no terminal, like an AI agent or CI
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /⚠ frontend\/pages\/Broken\.kreft:4 {2}`count \+` is not a complete JavaScript expression/);
  assert.match(r.stdout, /⚠ frontend\/pages\/Broken\.kreft:5 {2}`count >` is not a complete JavaScript expression/);
  assert.match(r.stdout, /✔ Built \d+ templates in \d+ms → dist\/ \(\d+ files, \d+ kB\)/);
  assert.doesNotMatch(r.stdout, /Build Complete|█|┌/, 'no progress bar and no table');
  assert.ok(r.stdout.length < 900, 'short: ' + r.stdout.length + ' characters');
  const v = run(['build', '--verbose'], app);
  assert.match(v.stdout, /Build Complete/);
});
