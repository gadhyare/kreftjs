#!/usr/bin/env node
'use strict';
/*
 * The real cost of building with each framework: an AI agent (Claude Code, run without a window) gets the same task in a
 * fresh Kreft, React and Vue project, and the tokens it uses are recorded from Claude Code's own report.
 *
 *   node bench/agent/run.js --dry-run              set up the projects, build the untouched starters, show the command:
 *                                                  no agent is called and nothing is spent
 *   node bench/agent/run.js --runs 3               3 runs per framework (spends tokens; each run stops at --max-budget-usd)
 *
 * Options: --frameworks kreft,react,vue,svelte   --model claude-opus-5-5   --effort high   --max-budget-usd 3
 *          --timeout-min 20   --claude /path/to/claude   --keep (keep the projects)   --task bench/agent/TASK.md
 *          --trace (save every step the agent took: results/<time>/<framework>-<run>.jsonl, with a list per run)
 *
 * Fair by design: every run starts from that framework's official starter (made before the run, not counted), gets the same
 * task text, the same model, effort and budget, and the same allowed tools (edit files, run the build, Kreft's own
 * check/map commands; no package installs). Claude Code runs in --safe-mode, so none of the person's own CLAUDE.md, skills,
 * plugins, hooks or MCP servers add to any run. Afterwards the harness itself runs the build and looks for the test ids
 * the task asks for.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const REPO = path.join(__dirname, '..', '..');
const arg = (name, def) => { const i = process.argv.indexOf('--' + name); return i < 0 ? def : process.argv[i + 1]; };
const flag = (name) => process.argv.includes('--' + name);
const opts = {
  frameworks: arg('frameworks', 'kreft,react,vue').split(',').map((s) => s.trim()).filter(Boolean),
  runs: Number(arg('runs', '1')),
  model: arg('model', 'claude-opus-5-5'),
  effort: arg('effort', null),
  budget: arg('max-budget-usd', '3'),
  timeoutMin: Number(arg('timeout-min', '20')),
  task: fs.readFileSync(path.resolve(arg('task', path.join(__dirname, 'TASK.md'))), 'utf8').trim(),
  dry: flag('dry-run'),
  keep: flag('keep'),
  trace: flag('trace'),
};
const TEST_IDS = ['new-todo', 'add', 'todo', 'toggle', 'delete', 'filter-all', 'filter-active', 'filter-done', 'left'];
const ALLOWED = ['Read', 'Write', 'Edit', 'Glob', 'Grep', 'Bash(npm run build)', 'Bash(npx kreft check:*)', 'Bash(npx kreft map:*)', 'Bash(ls:*)', 'Bash(cat:*)'];

const sh = (cmd, args, cwd, timeoutMs = 300000) => spawnSync(cmd, args, { cwd, encoding: 'utf8', timeout: timeoutMs, maxBuffer: 64 * 1024 * 1024, env: { ...process.env, CI: '1' } });
const log = (...a) => console.log(...a);

// Claude Code: --claude, CLAUDE_BIN, `claude` on the PATH, or the newest copy inside the Claude desktop app
function findClaude() {
  const given = arg('claude', process.env.CLAUDE_BIN);
  if (given) return given;
  const which = sh('sh', ['-c', 'command -v claude']);
  if (which.status === 0 && which.stdout.trim()) return which.stdout.trim();
  const base = path.join(os.homedir(), 'Library', 'Application Support', 'Claude', 'claude-code');
  const found = [];
  if (fs.existsSync(base)) for (const v of fs.readdirSync(base)) for (const h of fs.readdirSync(path.join(base, v))) {
    const bin = path.join(base, v, h, 'claude.app', 'Contents', 'MacOS', 'claude');
    if (fs.existsSync(bin)) found.push({ v, bin, t: fs.statSync(bin).mtimeMs });
  }
  const cmp = (a, b) => { const pa = a.v.split('.').map(Number), pb = b.v.split('.').map(Number); for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pb[i] - pa[i]; return b.t - a.t; };
  return found.sort(cmp)[0] ? found.sort(cmp)[0].bin : null;
}

// ---- the starters: made once, copied for every run
function makeStarter(fw, dir) {
  fs.mkdirSync(dir, { recursive: true });
  if (fw === 'kreft') {
    const r = sh(process.execPath, [path.join(REPO, 'bin', 'kreftjs.js'), 'new', 'app', '--js', '--no-auth'], dir);
    if (r.status !== 0) throw new Error('kreft new failed: ' + r.stderr);
    const app = path.join(dir, 'app');
    fs.mkdirSync(path.join(app, 'node_modules', '.bin'), { recursive: true });
    fs.symlinkSync(REPO, path.join(app, 'node_modules', 'kreftjs'), 'junction'); // this repository's Kreft, as `npm install` would give
    for (const b of ['kreft', 'kreftjs']) fs.symlinkSync(path.join(REPO, 'bin', 'kreftjs.js'), path.join(app, 'node_modules', '.bin', b));
    return { app, version: require(path.join(REPO, 'package.json')).version };
  }
  const template = { react: 'react', vue: 'vue', svelte: 'svelte' }[fw];
  if (!template) throw new Error('Unknown framework: ' + fw);
  const r = sh('npx', ['--yes', 'create-vite@latest', 'app', '--template', template, '--no-interactive'], dir, 600000);
  if (r.status !== 0 && !fs.existsSync(path.join(dir, 'app', 'package.json'))) throw new Error(`create-vite (${template}) failed: ${r.stderr || r.stdout}`);
  const app = path.join(dir, 'app');
  const i = sh('npm', ['install', '--no-audit', '--no-fund'], app, 600000);
  if (i.status !== 0) throw new Error(`npm install (${fw}) failed: ${i.stderr}`);
  const pkg = JSON.parse(fs.readFileSync(path.join(app, 'package.json'), 'utf8'));
  return { app, version: (pkg.dependencies || {})[fw] || (pkg.devDependencies || {})[fw] || null };
}

// ---- what the agent changed, and how much code that is
const SKIP = new Set(['node_modules', 'dist', 'deploy', '.git', 'docs']);
function snapshot(dir, base = dir, out = new Map()) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(e.name)) continue;
    const f = path.join(dir, e.name);
    if (e.isDirectory()) snapshot(f, base, out);
    else if (e.isFile()) out.set(path.relative(base, f), fs.readFileSync(f, 'utf8'));
  }
  return out;
}
// a test id written as text (data-testid="add"), or built from a prefix (data-testid={`filter-${name}`}, :data-testid="'filter-' + f")
// with the rest of the name as a word in the source ('active')
function hasTestId(source, id) {
  if (new RegExp(`data-testid=["'{]?\\s*["'\`]?${id}["'\`}]?`).test(source)) return true;
  const m = /^(.+-)(\w+)$/.exec(id);
  if (!m) return false;
  const prefix = m[1].replace(/[-]/g, '\\-');
  const built = new RegExp(`data-testid=[^>]*?${prefix}(\\$\\{|["'\`]\\s*\\+)`).test(source);
  return built && new RegExp(`["'\`]${m[2]}["'\`]|\\b${m[2]}\\s*:`).test(source); // 'active', or a key: { active: … }
}
const TOKEN = /\/\/[^\n]*|<!--[\s\S]*?-->|[A-Za-z_$][\w$]*|\d+(?:\.\d+)?|'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`|=>|===|!==|==|!=|<=|>=|&&|\|\||\?\.|\.\.\.|\+\+|--|[^\s\w]/g;
const codeTokens = (text) => (text.match(TOKEN) || []).filter((t) => !t.startsWith('//') && !t.startsWith('<!--')).length;

function claudeArgs() {
  const a = ['-p', opts.task, '--output-format', opts.trace ? 'stream-json' : 'json', ...(opts.trace ? ['--verbose'] : []), '--model', opts.model, '--max-budget-usd', String(opts.budget),
    '--safe-mode', '--strict-mcp-config', '--no-session-persistence', '--permission-mode', 'dontAsk', '--allowedTools', ...ALLOWED];
  if (opts.effort) a.push('--effort', opts.effort);
  return a;
}

function runOne(claude, fw, starter, dir, n) {
  fs.cpSync(starter.app, dir, { recursive: true, verbatimSymlinks: true });
  const before = snapshot(dir);
  const t0 = Date.now();
  const r = sh(claude, claudeArgs(), dir, opts.timeoutMin * 60000);
  let report = null;
  const lines = (r.stdout || '').trim().split('\n').filter(Boolean);
  const events = lines.map((l) => { try { return JSON.parse(l); } catch (_) { return null; } }).filter(Boolean);
  report = opts.trace ? events.filter((e) => e.type === 'result').pop() || null : events.pop() || null;
  // --trace: every tool the agent called, in order, with what it was for (a file, a command, a search)
  const steps = [];
  if (opts.trace) for (const e of events) {
    if (e.type !== 'assistant' || !e.message || !Array.isArray(e.message.content)) continue;
    for (const b of e.message.content) if (b.type === 'tool_use') {
      const i = b.input || {};
      // the agent names files by their real path (/private/var/… on macOS)
      const file = i.file_path ? path.relative(fs.realpathSync(dir), i.file_path) : null;
      steps.push(`${b.name} ${file ? file.replace(/^(\.\.\/)+.*?\/runs\/[a-z]+-\d+\//, '') : i.command || i.pattern || ''}`.trim().slice(0, 140));
    }
  }
  const after = snapshot(dir);
  const changed = [...after.keys()].filter((f) => before.get(f) !== after.get(f) && !/package-lock\.json$/.test(f));
  const build = sh('npm', ['run', 'build'], dir, 300000);
  const source = changed.map((f) => after.get(f)).join('\n');
  const u = (report && report.usage) || {};
  const total = (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.output_tokens || 0);
  return {
    framework: fw, run: n, ok: !!report && !report.is_error,
    error: report ? (report.is_error ? report.subtype || report.result : null) : `no report (exit ${r.status}${r.signal ? ', ' + r.signal : ''}): ${(r.stderr || '').slice(0, 300)}`,
    tokens: { total, input: u.input_tokens || 0, cacheWrite: u.cache_creation_input_tokens || 0, cacheRead: u.cache_read_input_tokens || 0, output: u.output_tokens || 0 },
    costUsd: report ? report.total_cost_usd : null, turns: report ? report.num_turns : null,
    seconds: Math.round((report && report.duration_ms ? report.duration_ms : Date.now() - t0) / 1000),
    buildPassed: build.status === 0,
    testIds: TEST_IDS.filter((id) => hasTestId(source, id)),
    steps: opts.trace ? steps : undefined, traceLines: opts.trace ? lines : undefined,
    filesChanged: changed, codeTokensWritten: codeTokens(source),
    reply: report && typeof report.result === 'string' ? report.result.slice(0, 200) : null,
  };
}

function summary(results) {
  const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
  const rows = opts.frameworks.map((fw) => {
    const rs = results.filter((r) => r.framework === fw);
    return { fw, n: rs.length, total: mean(rs.map((r) => r.tokens.total)), output: mean(rs.map((r) => r.tokens.output)),
      cost: mean(rs.map((r) => r.costUsd || 0)), turns: mean(rs.map((r) => r.turns || 0)), secs: mean(rs.map((r) => r.seconds)),
      written: mean(rs.map((r) => r.codeTokensWritten)), built: rs.filter((r) => r.buildPassed).length,
      complete: rs.filter((r) => r.testIds.length === TEST_IDS.length).length };
  });
  const f = (x) => Math.round(x).toLocaleString('en-US');
  const lines = ['| Framework | Runs | Tokens (all) | Output tokens | Cost (USD) | Turns | Seconds | Code written | Build passed | All test ids |', '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|'];
  for (const r of rows) lines.push(`| ${r.fw} | ${r.n} | ${f(r.total)} | ${f(r.output)} | ${r.cost.toFixed(2)} | ${r.turns.toFixed(1)} | ${f(r.secs)} | ${f(r.written)} | ${r.built}/${r.n} | ${r.complete}/${r.n} |`);
  const k = rows.find((r) => r.fw === 'kreft');
  if (k && k.total) lines.push('', rows.filter((r) => r.fw !== 'kreft' && r.total).map((r) => `${r.fw}: ${(r.total / k.total).toFixed(2)}× Kreft's tokens, ${(r.cost / (k.cost || 1)).toFixed(2)}× its cost`).join('  ·  '));
  return lines.join('\n');
}

(function main() {
  const claude = findClaude();
  if (!claude && !opts.dry) { console.error('Claude Code was not found: pass --claude /path/to/claude or set CLAUDE_BIN.'); process.exit(1); }
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const work = path.join(os.tmpdir(), 'kreft-agent-bench', stamp);
  log(`\nAgent benchmark: ${opts.frameworks.join(', ')} · ${opts.runs} run(s) each · ${opts.model}${opts.effort ? ' · effort ' + opts.effort : ''} · at most $${opts.budget} a run`);
  log(`Claude Code: ${claude || 'not found'}\nProjects: ${work}\n`);
  const starters = {};
  for (const fw of opts.frameworks) {
    process.stdout.write(`Starter ${fw} … `);
    starters[fw] = makeStarter(fw, path.join(work, 'starters', fw));
    const b = sh('npm', ['run', 'build'], starters[fw].app);
    log(`${starters[fw].version || ''} · untouched starter builds: ${b.status === 0 ? 'yes' : 'NO\n' + (b.stderr || b.stdout).slice(-500)}`);
  }
  if (opts.dry) {
    log('\nDry run: no agent was called. Each run would be, in a fresh copy of the starter:\n');
    log(`  ${JSON.stringify(claude || 'claude')} ${claudeArgs().map((a) => (/[\s()*]/.test(a) ? JSON.stringify(a) : a)).join(' ')}\n`);
    if (!opts.keep) fs.rmSync(work, { recursive: true, force: true });
    return;
  }
  const results = [];
  for (let n = 1; n <= opts.runs; n++) {
    for (const fw of opts.frameworks) { // frameworks take turns, so a slow hour does not favour one of them
      process.stdout.write(`Run ${n} · ${fw} … `);
      const r = runOne(claude, fw, starters[fw], path.join(work, 'runs', `${fw}-${n}`), n);
      results.push(r);
      log(`${r.ok ? 'done' : 'ERROR ' + r.error} · ${r.tokens.total.toLocaleString('en-US')} tokens · $${(r.costUsd || 0).toFixed(2)} · ${r.turns || 0} turns · build ${r.buildPassed ? 'passed' : 'FAILED'} · test ids ${r.testIds.length}/${TEST_IDS.length}`);
    }
  }
  const out = path.join(__dirname, 'results', `${stamp}.json`);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  if (opts.trace) { // the raw step-by-step events beside the results, and only the step lists inside them
    const dirT = path.join(__dirname, 'results', stamp);
    fs.mkdirSync(dirT, { recursive: true });
    for (const r of results) { fs.writeFileSync(path.join(dirT, `${r.framework}-${r.run}.jsonl`), (r.traceLines || []).join('\n') + '\n'); delete r.traceLines; }
  }
  fs.writeFileSync(out, JSON.stringify({ when: new Date().toISOString(), options: { ...opts, task: undefined }, claude: claude && claude.replace(os.homedir(), '~'), task: opts.task,
    versions: Object.fromEntries(Object.entries(starters).map(([k, v]) => [k, v.version])), results }, null, 2));
  log('\n' + summary(results) + `\n\nAll numbers: ${path.relative(process.cwd(), out)}${opts.keep ? `\nProjects kept in ${work}` : ''}\n`);
  if (!opts.keep) fs.rmSync(work, { recursive: true, force: true });
})();
