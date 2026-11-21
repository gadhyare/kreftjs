'use strict';
/*
 * kreft check: finds the mistakes a build or the browser would hit, without building or starting anything.
 *
 *   kreft check            every problem with its file, line and a fix, for people
 *   kreft check --json     the same as JSON, for AI agents and editors: { ok, checked, problems: [{ file, line,
 *                          kind, message, code, fix }] }; exit code 1 when there is a problem
 *   kreft check [folder]   another project (or app folder) than the current one
 *
 * Checked: every .kreft file the way kreft build compiles it (script, template blocks), every expression in the templates
 * (the build leaves a broken one to fail in the browser), route files (routes/*.kreft), the backend's JavaScript, and in a
 * Tauri app the #[tauri::command] functions and the pages' calls to kreftDesktop (unknown command, wrong arguments, a
 * function whose plugin the app does not have).
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { spawnSync } = require('child_process');

const SKIP_DIRS = new Set(['node_modules', 'dist', 'deploy', '.git', 'docs', 'storage', 'android', 'ios', 'electron', 'src-tauri', 'harmony', 'release']);

function walk(dir, keep, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.') || e.isSymbolicLink()) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) walk(full, keep, out); }
    else if (keep(e.name)) out.push(full);
  }
  return out;
}

// the 1-based line of the first place `needle` appears in `src` (ignoring spaces), or null
function lineOf(src, needle) {
  if (!needle) return null;
  const squash = (s) => s.replace(/\s+/g, '');
  const want = squash(needle);
  if (!want) return null;
  const lines = src.split('\n');
  for (let i = 0; i < lines.length; i++) if (squash(lines[i]).includes(want)) return i + 1;
  // an expression over several lines: find where its first piece is
  const first = needle.trim().split(/\s+/)[0];
  for (let i = 0; i < lines.length; i++) if (first && lines[i].includes(first)) return i + 1;
  return null;
}

// the line of an opened block ({for}, {if}, {await}) that is never closed: the last one without its end
function unclosedBlockLine(src, block) {
  const lines = src.split('\n');
  const stack = [];
  const open = new RegExp(`\\{\\s*${block}\\b`), close = new RegExp(`\\{\\s*\\/${block}\\s*\\}`);
  lines.forEach((l, i) => {
    const opens = (l.match(new RegExp(open.source, 'g')) || []).length;
    const closes = (l.match(new RegExp(close.source, 'g')) || []).length;
    for (let k = 0; k < opens; k++) stack.push(i + 1);
    for (let k = 0; k < closes; k++) stack.pop();
  });
  return stack.length ? stack[stack.length - 1] : null;
}

// the line a V8 SyntaxError points at in `filename`
function v8Line(err, filename) {
  const m = String(err && err.stack || '').match(new RegExp(filename.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ':(\\d+)'));
  return m ? Number(m[1]) : null;
}

// a fix for the messages people (and agents) meet most; null when the message already says it
function fixFor(message, kind, code) {
  const m = String(message);
  if (/needs a (name|value), like:/.test(m) || /like:/.test(m)) return null; // the compiler's message already shows the fix
  let b = m.match(/A \{(\w+)\} block is missing its \{\/\1\}/);
  if (b) return `Close the block: add {/${b[1]}} after its content.`;
  if (/Missing closing bracket for "(.)"/.test(m)) return `Close every bracket you open: a "${m.match(/for "(.)"/)[1]}" is not closed. Look at this line and the ones after it.`;
  if (kind === 'template-expression') {
    return `Write a complete JavaScript expression inside { } or the attribute${code ? `: \`${code.trim()}\` is not one` : ''}. In { } use a value (count, user.name, items.length > 0); in @click a statement (count++, save()).`;
  }
  if (/Unexpected end of input/.test(m)) return 'Something is not closed: a bracket, a quote or a block. Look at the end of the file.';
  if (/missing \) after argument list/.test(m)) return 'A call is not closed: add the missing ")".';
  if (/Unexpected token/.test(m)) return 'Look at the token named in the message on this line: a missing comma, bracket or quote just before it is the usual cause.';
  if (/Invalid or unexpected token/.test(m)) return 'A quote is not closed, or there is a character JavaScript does not accept on this line.';
  return null;
}

function checkKreftFile(file, rel, base, rootRel) {
  const { inspectKreft } = require('./build.js');
  const src = fs.readFileSync(file, 'utf8');
  const shown = path.join(rootRel, rel).split(path.sep).join('/');
  const problems = [];
  if (/^routes\//.test(rel)) { // a route file is plain JavaScript with Route in scope
    const { stripTypeScript } = require('../kreftjs.js').__internal;
    try { new vm.Script(`(function (Route) {\n${stripTypeScript(src)}\n})`, { filename: shown, lineOffset: -1 }); }
    catch (e) { problems.push({ file: shown, line: v8Line(e, shown), kind: 'route-file', message: e.message, fix: fixFor(e.message, 'route-file') }); }
    return problems;
  }
  let invalid = [];
  try { invalid = inspectKreft(file, rel, base); }
  catch (e) {
    const message = String(e.message).replace(/^script error: /, '');
    const at = message.match(/\(([^()]+\.kreft), line (\d+)\)\s*$/);
    let line = at ? Number(at[2]) : null;
    // a template mistake counts its line from <view>: turn it into the file's line
    const inTpl = !at && message.match(/\(line (\d+)\)\s*$/);
    if (inTpl) { const view = src.split('\n').findIndex((l) => /<view\b/.test(l)); if (view >= 0) line = view + Number(inTpl[1]); }
    const block = message.match(/A \{(\w+)\} block is missing/);
    if (!line && block) line = unclosedBlockLine(src, block[1]);
    problems.push({ file: shown, line, kind: /^script error/.test(e.message) ? 'script' : 'kreft', message: message.replace(/\s*\((?:[^()]+\.kreft, )?line \d+\)\s*$/, ''), fix: fixFor(message, 'kreft') });
    return problems;
  }
  for (const { expr, message } of invalid) {
    const code = String(expr).replace(/^\{\s*|\s*\}$/g, '');
    // the parser's own words name the wrapper the build puts around the expression (a ")" nobody wrote): keep them aside
    problems.push({ file: shown, line: lineOf(src, code), kind: 'template-expression', code, message: `\`${code.trim()}\` is not a complete JavaScript expression`, detail: message, fix: fixFor(message, 'template-expression', code) });
  }
  return problems;
}

function checkBackendFile(file, shown) {
  const src = fs.readFileSync(file, 'utf8');
  const esm = /\.mjs$/.test(file) || /^\s*(import\s[\s\S]*?from\s|import\s*['"]|export\s)/m.test(src);
  if (!esm) {
    try { new vm.Script(`(function (exports, require, module, __filename, __dirname) {\n${src.replace(/^#!.*/, '')}\n})`, { filename: shown, lineOffset: -1 }); return []; }
    catch (e) { return [{ file: shown, line: v8Line(e, shown), kind: 'backend', message: e.message, fix: fixFor(e.message, 'backend') }]; }
  }
  const r = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (r.status === 0) return [];
  const err = (r.stderr || '').split('\n');
  const lineM = (err[0] || '').match(/:(\d+)\s*$/);
  const message = (err.find((l) => /Error:/.test(l)) || err[0] || 'does not parse').trim();
  return [{ file: shown, line: lineM ? Number(lineM[1]) : null, kind: 'backend', message, fix: fixFor(message, 'backend') }];
}

function check(args = []) {
  const json = args.includes('--json');
  const folder = args.find((a) => !a.startsWith('-'));
  const project = path.resolve(folder || '.');
  const lay = require('./layout.js').layout(project);
  const front = lay.frontend;
  if (!front || !fs.existsSync(path.join(front, 'index.html'))) {
    const msg = `No Kreft app in ${project}: kreft check needs a folder with index.html (or frontend/index.html).`;
    if (json) { console.log(JSON.stringify({ ok: false, checked: { kreft: 0, backend: 0 }, problems: [{ file: null, line: null, kind: 'project', message: msg, fix: 'Run it in the project folder, or pass the folder: kreft check my-app' }] }, null, 2)); process.exitCode = 1; return; }
    console.error('\n  ' + msg + '\n'); process.exitCode = 1; return;
  }
  const base = lay.split ? lay.project : project;
  const rootRel = path.relative(base, front);
  const problems = [];

  const kreftFiles = walk(front, (n) => n.endsWith('.kreft'));
  for (const f of kreftFiles) problems.push(...checkKreftFile(f, path.relative(front, f).split(path.sep).join('/'), front, rootRel));

  // the backend: backend/ next to frontend/, or the server folders of a flat app (server/, app/, routes/, config/)
  const backDirs = lay.split
    ? (lay.backend && lay.backend !== lay.project && fs.existsSync(lay.backend) ? [lay.backend] : [])
    : ['server', 'app', 'routes', 'config'].map((d) => path.join(project, d)).filter((d) => fs.existsSync(d) && fs.statSync(d).isDirectory());
  const backendFiles = backDirs.flatMap((d) => walk(d, (n) => /\.(c|m)?js$/.test(n)));
  for (const f of backendFiles) problems.push(...checkBackendFile(f, path.relative(base, f).split(path.sep).join('/')));

  // the desktop side: the Rust commands and the pages' calls to kreftDesktop (only when the app has src-tauri/)
  problems.push(...require('./desktop/inspect.js').desktopProblems(base, front));

  const result = { ok: problems.length === 0, checked: { kreft: kreftFiles.length, backend: backendFiles.length }, problems };
  if (json) console.log(JSON.stringify(result, null, 2));
  else print(result);
  if (problems.length) process.exitCode = 1;
  return result;
}

function print({ checked, problems }) {
  const { bold, green, red, dim } = require('./terminal.js');
  console.log(`\n  ${bold('Kreft check')} ${dim(`— ${checked.kreft} .kreft file${checked.kreft === 1 ? '' : 's'}, ${checked.backend} backend file${checked.backend === 1 ? '' : 's'}`)}\n`);
  if (!problems.length) { console.log(`  ${green('✔')} No problems found.\n`); return; }
  for (const p of problems) {
    console.log(`  ${red('✖')} ${bold(p.file + (p.line ? ':' + p.line : ''))}  ${p.message}`);
    if (p.fix) console.log(`      ${dim('Fix:')} ${p.fix}`);
  }
  console.log(`\n  ${problems.length} problem${problems.length === 1 ? '' : 's'}. ${dim('AI agents: kreft check --json')}\n`);
}

module.exports = { check, fixFor, lineOf, unclosedBlockLine };
