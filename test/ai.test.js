'use strict';
// KreftJS AI-Native Toolkit (`kreft ai context | setup | doctor | mcp`) tests.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const CLI = path.join(ROOT, 'bin', 'kreftjs.js');
const AI = require('../bin/ai.js');

function makeApp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-ai-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const r = spawnSync(process.execPath, [CLI, 'new', 'demo', '--js', '--no-auth'], { cwd: dir, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  return path.join(dir, 'demo');
}

test('kreft ai context --json returns compact project snapshot with platforms, health, and cheatsheet', (t) => {
  const app = makeApp(t);
  const r = spawnSync(process.execPath, [CLI, 'ai', 'context', '--json'], { cwd: app, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const data = JSON.parse(r.stdout);
  assert.equal(data.framework, 'kreftjs');
  assert.equal(data.platforms.web, true);
  assert.equal(data.health.ok, true);
  assert.ok(Array.isArray(data.cheatsheet) && data.cheatsheet.length >= 4);
  assert.ok(data.commands && data.commands.verify.includes('kreft ai doctor'));
});

test('kreft ai setup creates rules & MCP config for Cursor, Copilot, Windsurf, Claude Code, and keeps edits', (t) => {
  const app = makeApp(t);
  const r = spawnSync(process.execPath, [CLI, 'ai', 'setup', '--json'], { cwd: app, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const out = JSON.parse(r.stdout);
  assert.equal(out.ok, true);
  for (const rel of ['.cursor/rules/kreft.mdc', '.github/copilot-instructions.md', '.windsurfrules', '.mcp.json', 'AGENTS.md', 'CLAUDE.md']) {
    assert.ok(fs.existsSync(path.join(app, rel)), rel + ' exists');
  }
  const mcp = JSON.parse(fs.readFileSync(path.join(app, '.mcp.json'), 'utf8'));
  assert.deepEqual(mcp.mcpServers.kreftjs.args, ['kreft', 'ai', 'mcp']);

  // Second run without --force preserves custom rules
  fs.appendFileSync(path.join(app, '.windsurfrules'), '\n# custom rule\n');
  const r2 = spawnSync(process.execPath, [CLI, 'ai', 'setup', '--json'], { cwd: app, encoding: 'utf8' });
  assert.equal(r2.status, 0);
  assert.ok(fs.readFileSync(path.join(app, '.windsurfrules'), 'utf8').includes('# custom rule'));
});

test('kreft ai doctor detects missing route pages and --fix auto-fixes Vue/React typos', (t) => {
  const app = makeApp(t);
  const badPage = path.join(app, 'frontend', 'pages', 'Bad.kreft');
  fs.writeFileSync(badPage, 'state name = ""\n<view><input v-model="name"><button onClick={save}>Go</button></view>\n');
  fs.appendFileSync(path.join(app, 'frontend', 'routes', 'web.kreft'), "\nRoute.view('/ghost', 'pages/Ghost.kreft')\n");

  const r1 = spawnSync(process.execPath, [CLI, 'ai', 'doctor', '--json'], { cwd: app, encoding: 'utf8' });
  assert.notEqual(r1.status, 0);
  const report1 = JSON.parse(r1.stdout);
  assert.equal(report1.ok, false);
  assert.ok(report1.problems.some((p) => p.kind === 'missing-route-page' && p.message.includes('Ghost.kreft')));

  const r2 = spawnSync(process.execPath, [CLI, 'ai', 'doctor', '--fix', '--json'], { cwd: app, encoding: 'utf8' });
  const fixedSrc = fs.readFileSync(badPage, 'utf8');
  assert.match(fixedSrc, /k-model="name"/);
  assert.match(fixedSrc, /@click=\{save\}/);
  assert.ok(r2.stdout.includes('Ghost.kreft'));
});

test('kreft ai mcp handles initialize, tools/list, and tools/call (context, doctor, docs)', (t) => {
  const app = makeApp(t);
  const init = AI.handleMcpRequest({ jsonrpc: '2.0', id: 1, method: 'initialize' }, app);
  assert.equal(init.result.serverInfo.name, 'kreftjs-ai');

  const list = AI.handleMcpRequest({ jsonrpc: '2.0', id: 2, method: 'tools/list' }, app);
  const names = list.result.tools.map((x) => x.name);
  assert.deepEqual(names, ['kreft_context', 'kreft_doctor', 'kreft_docs']);

  const ctx = AI.handleMcpRequest({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'kreft_context', arguments: {} } }, app);
  const parsedCtx = JSON.parse(ctx.result.content[0].text);
  assert.equal(parsedCtx.framework, 'kreftjs');

  const docs = AI.handleMcpRequest({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'kreft_docs', arguments: { query: 'supabase' } } }, app);
  const parsedDocs = JSON.parse(docs.result.content[0].text);
  assert.ok(parsedDocs.matches.length >= 1, 'finds local KreftJS docs for supabase');
});
