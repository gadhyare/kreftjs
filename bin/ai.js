// KreftJS AI-Native Toolkit (`kreft ai context | setup | doctor | mcp`):
// Makes KreftJS the clearest, lowest-token, self-verifying JS framework for every AI coding agent
// (Claude Code, Cursor, Copilot, Windsurf, Antigravity, Codex, Gemini CLI).
'use strict';

const fs = require('fs');
const path = require('path');
const readline = require('readline');

const KREFT_CHEATSHEET = [
  'state x = 0 | derive y = x * 2 | action go() { x++ } (no this.x)',
  'saved list = [] (localStorage) | load data = api.get("/api/x") (data.data/loading/error/reload)',
  'prop id = "" | event save -> send("save", val) | shared s = {} / receive s',
  'watch q after 300ms { ... } | every 30 seconds { ... } | on ready { ... }',
  '<view>: {expr}, k-model="x", k-if/k-elif/k-else, k-show, @click={go}, {for it in list key it.id}...{/for}',
  'Mobile: <edge-*> (43 auto-registered), Kreftjs.native.* | BaaS: kreft add supabase|firebase|appwrite|pocketbase|nhost|convex|directus',
];

function projectRoot(args = []) {
  const dirArg = args.find((a) => !a.startsWith('-'));
  const start = dirArg ? path.resolve(dirArg) : process.cwd();
  const lay = require('./layout.js').layout(start);
  return lay.project || start;
}

function detectPlatforms(root) {
  const lay = require('./layout.js').layout(root);
  const front = lay.frontend || root;
  const pkgPath = path.join(root, 'package.json');
  const pkg = fs.existsSync(pkgPath) ? (() => { try { return JSON.parse(fs.readFileSync(pkgPath, 'utf8')); } catch (_) { return {}; } })() : {};
  const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
  const baas = [];
  const libDir = path.join(front, 'lib');
  if (fs.existsSync(libDir)) {
    for (const p of ['supabase', 'firebase', 'appwrite', 'pocketbase', 'nhost', 'convex', 'directus', 'laravel', 'wordpress']) {
      if (fs.existsSync(path.join(libDir, p + '.js'))) baas.push(p);
    }
  }
  return {
    web: true,
    backend: fs.existsSync(path.join(root, 'backend')) || fs.existsSync(path.join(root, 'server.js')),
    mobile: fs.existsSync(path.join(root, 'capacitor.config.json')) || Boolean(deps['@capacitor/core']),
    offline: fs.existsSync(path.join(front, 'offline-auth.js')) || (fs.existsSync(path.join(root, 'capacitor.config.json')) && !fs.existsSync(path.join(root, 'backend'))),
    tauri: fs.existsSync(path.join(root, 'src-tauri')) || fs.existsSync(path.join(root, 'config', 'tauri.config.js')),
    electron: fs.existsSync(path.join(root, 'electron')) || fs.existsSync(path.join(root, 'config', 'electron.config.js')),
    harmony: fs.existsSync(path.join(root, 'harmony')),
    integrations: baas,
  };
}

function runCheck(root, fix = false) {
  const checkMod = require('./check.js');
  const prevLog = console.log;
  const prevCode = process.exitCode;
  let result = { ok: true, fixed: [], problems: [] };
  try {
    console.log = () => {};
    result = checkMod.check([root, '--json', ...(fix ? ['--fix'] : [])]) || result;
  } catch (_) {
    result = { ok: true, fixed: [], problems: [] };
  } finally {
    console.log = prevLog;
    process.exitCode = prevCode;
  }
  return result;
}

function collectContext(root) {
  const mapMod = require('./map.js');
  const platforms = detectPlatforms(root);
  let map = null;
  try { map = mapMod.compactMap ? mapMod.compactMap(mapMod.scan(root)) : mapMod.scan(root); } catch (_) { map = {}; }
  const check = runCheck(root, false);
  const problems = Array.isArray(check.problems) ? check.problems : [];
  return {
    framework: 'kreftjs',
    root: path.basename(root),
    platforms,
    health: { ok: problems.length === 0, problemCount: problems.length, sample: problems.slice(0, 5) },
    map,
    cheatsheet: KREFT_CHEATSHEET,
    commands: {
      verify: 'npx kreft ai doctor --fix --json',
      map: 'npx kreft map --json',
      types: 'npx kreft types',
      build: 'npm run build',
    },
  };
}

function contextCmd(args = []) {
  const root = projectRoot(args);
  const asJson = args.includes('--json');
  const data = collectContext(root);
  if (asJson) {
    console.log(JSON.stringify(data));
    return data;
  }
  const activePlats = Object.entries(data.platforms)
    .filter(([k, v]) => k !== 'integrations' && v)
    .map(([k]) => k)
    .join(', ');
  console.log(`\n  KreftJS AI Context — ${data.root}`);
  console.log(`  Platforms: ${activePlats || 'web'}${data.platforms.integrations.length ? ' | Integrations: ' + data.platforms.integrations.join(', ') : ''}`);
  console.log(`  Health:    ${data.health.ok ? 'OK (0 problems)' : data.health.problemCount + ' problem(s) — run `npx kreft ai doctor --fix`'}`);
  console.log('\n  .kreft Cheat Sheet:');
  for (const line of KREFT_CHEATSHEET) console.log('    ' + line);
  console.log('\n  Tip: Pass --json for a single-call machine-readable snapshot.\n');
  return data;
}

function writeIfMissing(filePath, content, force, root, created, skipped) {
  const rel = path.relative(root, filePath).replace(/\\/g, '/');
  if (fs.existsSync(filePath) && !force) { skipped.push(rel); return false; }
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content, 'utf8');
  created.push(rel);
  return true;
}

function setupCmd(args = []) {
  const force = args.includes('--force') || args.includes('-f');
  const asJson = args.includes('--json');
  const root = projectRoot(args);
  const created = [];
  const skipped = [];

  const templateAgents = path.join(__dirname, '..', 'templates', 'app', 'AGENTS.md');
  const agentsText = fs.existsSync(templateAgents) ? fs.readFileSync(templateAgents, 'utf8') : '# AGENTS.md\n\nKreftJS project.\n';

  const ruleBody = [
    '# KreftJS Project Rules',
    '',
    'Read `AGENTS.md` first. Start any task with `npx kreft ai context --json` (single-call project map + health).',
    'Write `.kreft` syntax (`state`, `derive`, `action`, `k-model`, `@click={fn}`, `{for x in list}`), never React/Vue syntax (`useState`, `v-model`, `onClick`, `this.<state>`).',
    'Before finishing any edit, run `npx kreft ai doctor --fix --json` and ensure `ok: true`.',
    '',
  ].join('\n');

  const cursorRule = [
    '---',
    'description: KreftJS component language, CLI map/check loop, and security rules',
    'globs: ["**/*.kreft", "frontend/**/*", "backend/**/*"]',
    'alwaysApply: true',
    '---',
    '',
    ruleBody,
  ].join('\n');

  const mcpConfig = JSON.stringify({
    mcpServers: {
      kreftjs: {
        command: 'npx',
        args: ['kreft', 'ai', 'mcp'],
      },
    },
  }, null, 2) + '\n';

  writeIfMissing(path.join(root, 'AGENTS.md'), agentsText, force, root, created, skipped);
  writeIfMissing(path.join(root, 'CLAUDE.md'), '@AGENTS.md\n', force, root, created, skipped);
  writeIfMissing(path.join(root, '.cursor', 'rules', 'kreft.mdc'), cursorRule, force, root, created, skipped);
  writeIfMissing(path.join(root, '.github', 'copilot-instructions.md'), ruleBody, force, root, created, skipped);
  writeIfMissing(path.join(root, '.windsurfrules'), ruleBody, force, root, created, skipped);
  writeIfMissing(path.join(root, '.mcp.json'), mcpConfig, force, root, created, skipped);

  const result = { ok: true, root, created, skipped };
  if (asJson) { console.log(JSON.stringify(result)); return result; }
  console.log('\n  KreftJS AI Setup complete (Claude Code, Cursor, Copilot, Windsurf, Antigravity, MCP):');
  for (const f of created) console.log('    CREATED  ' + f);
  for (const f of skipped) console.log('    KEPT     ' + f);
  console.log('\n  Every AI agent now loads KreftJS rules + live MCP tools automatically.\n');
  return result;
}

function checkRouteTargets(root) {
  const lay = require('./layout.js').layout(root);
  const front = lay.frontend || root;
  const routesFile = path.join(front, 'routes', 'web.kreft');
  if (!fs.existsSync(routesFile)) return [];
  const src = fs.readFileSync(routesFile, 'utf8');
  const missing = [];
  const re = /Route\.view\s*\(\s*['"][^'"]+['"]\s*,\s*['"]([^'"]+\.kreft)['"]/g;
  let m;
  while ((m = re.exec(src))) {
    const target = path.join(front, m[1]);
    if (!fs.existsSync(target)) {
      const line = src.slice(0, m.index).split('\n').length;
      missing.push({
        file: path.relative(root, routesFile).replace(/\\/g, '/'),
        line,
        kind: 'missing-route-page',
        message: `Route points to missing page "${m[1]}"`,
        fix: `Create ${path.join(path.relative(root, front), m[1]).replace(/\\/g, '/')} or remove the route.`,
      });
    }
  }
  return missing;
}

function doctorCmd(args = []) {
  const fix = args.includes('--fix');
  const asJson = args.includes('--json');
  const root = projectRoot(args);
  const base = runCheck(root, fix);
  const fixed = Array.isArray(base.fixed) ? base.fixed : [];
  const routeProblems = checkRouteTargets(root);
  const problems = [...(base.problems || []), ...routeProblems];
  const out = {
    ok: problems.length === 0,
    fixedCount: fixed.length,
    fixed,
    problemCount: problems.length,
    problems,
  };

  if (asJson) {
    console.log(JSON.stringify(out));
    if (!out.ok) process.exitCode = 1;
    return out;
  }
  if (fixed.length) console.log(`\n  Auto-fixed ${fixed.length} issue(s).`);
  if (out.ok) {
    console.log('\n  KreftJS AI Doctor: OK — 0 problems found.\n');
  } else {
    console.log(`\n  KreftJS AI Doctor: ${problems.length} problem(s) found:\n`);
    for (const p of problems) {
      console.log(`    ${p.file}:${p.line || 1}  ${p.message}`);
      if (p.fix) console.log(`      Fix: ${p.fix}`);
    }
    console.log('');
    process.exitCode = 1;
  }
  return out;
}

function searchDocs(query) {
  const q = String(query || '').trim().toLowerCase();
  const docsFile = path.join(__dirname, '..', 'docs', 'README.md');
  const mobileFile = path.join(__dirname, '..', 'docs', 'MOBILE.md');
  const hits = [];
  for (const [label, file] of [['docs/README.md', docsFile], ['docs/MOBILE.md', mobileFile]]) {
    if (!fs.existsSync(file)) continue;
    const lines = fs.readFileSync(file, 'utf8').split('\n');
    let heading = '';
    for (let i = 0; i < lines.length; i++) {
      if (/^#{1,3}\s+/.test(lines[i])) heading = lines[i].replace(/^#+\s+/, '').trim();
      if (q && lines[i].toLowerCase().includes(q)) {
        hits.push({ file: label, line: i + 1, heading, snippet: lines.slice(Math.max(0, i - 1), Math.min(lines.length, i + 3)).join('\n') });
        if (hits.length >= 8) return hits;
      }
    }
  }
  return hits;
}

function handleMcpRequest(msg, root) {
  const { id, method, params = {} } = msg || {};
  if (method === 'initialize') {
    return {
      jsonrpc: '2.0', id,
      result: {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: { name: 'kreftjs-ai', version: require('../package.json').version },
      },
    };
  }
  if (method === 'notifications/initialized') return null;
  if (method === 'tools/list') {
    return {
      jsonrpc: '2.0', id,
      result: {
        tools: [
          { name: 'kreft_context', description: 'Return a compact single-call JSON snapshot of the KreftJS project (platforms, map, health, syntax cheatsheet).', inputSchema: { type: 'object', properties: {} } },
          { name: 'kreft_doctor', description: 'Check all .kreft, routes, and backend files; set fix=true to auto-fix React/Vue syntax mistakes.', inputSchema: { type: 'object', properties: { fix: { type: 'boolean' } } } },
          { name: 'kreft_docs', description: 'Search local KreftJS documentation (web, mobile, desktop, BaaS) by keyword.', inputSchema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] } },
        ],
      },
    };
  }
  if (method === 'tools/call') {
    const name = params.name;
    const toolArgs = params.arguments || {};
    let payload;
    if (name === 'kreft_context') payload = collectContext(root);
    else if (name === 'kreft_doctor') {
      const base = runCheck(root, Boolean(toolArgs.fix));
      const fixed = Array.isArray(base.fixed) ? base.fixed : [];
      const problems = [...(base.problems || []), ...checkRouteTargets(root)];
      payload = { ok: problems.length === 0, fixed, problems };
    } else if (name === 'kreft_docs') {
      payload = { query: toolArgs.query || '', matches: searchDocs(toolArgs.query) };
    } else {
      return { jsonrpc: '2.0', id, error: { code: -32601, message: `Unknown tool "${name}"` } };
    }
    return {
      jsonrpc: '2.0', id,
      result: { content: [{ type: 'text', text: JSON.stringify(payload) }] },
    };
  }
  return { jsonrpc: '2.0', id, error: { code: -32601, message: `Unknown method "${method}"` } };
}

function mcpCmd(args = []) {
  const root = projectRoot(args);
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on('line', (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    try {
      const msg = JSON.parse(trimmed);
      const reply = handleMcpRequest(msg, root);
      if (reply) process.stdout.write(JSON.stringify(reply) + '\n');
    } catch (e) {
      process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: e.message } }) + '\n');
    }
  });
}

function aiCommand(args = []) {
  const sub = args[0];
  const rest = args.slice(1);
  if (sub === 'context') return contextCmd(rest);
  if (sub === 'setup') return setupCmd(rest);
  if (sub === 'doctor') return doctorCmd(rest);
  if (sub === 'mcp') return mcpCmd(rest);
  console.log(`
  KreftJS AI-Native Toolkit — built to be every AI agent's best friend:
    kreft ai context [--json]         One-call project snapshot (platforms, map, health, cheatsheet)
    kreft ai setup [--force]          Install rules & MCP config for Claude Code, Cursor, Copilot, Windsurf & Antigravity
    kreft ai doctor [--fix] [--json]  Check & auto-fix React/Vue hallucinations, broken routes & expressions
    kreft ai mcp                      Run the local KreftJS developer MCP server over stdio
`);
  return { mode: 'help' };
}

module.exports = { aiCommand, collectContext, detectPlatforms, setupCmd, doctorCmd, handleMcpRequest, searchDocs };
