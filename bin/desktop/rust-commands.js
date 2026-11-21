/*
 * The Rust commands of a Tauri app, read from src-tauri/src/ as text (nothing is compiled or run).
 *
 * Tauri makes you register every #[tauri::command] by hand in .invoke_handler(tauri::generate_handler![…]), and gives the
 * page no types for them: a forgotten name or a snake_case argument (Tauri wants camelCase from JavaScript) fails only
 * when the button is clicked. Kreft reads the commands instead, so that:
 *   - kreft_generated.rs registers all of them (nothing to wire),
 *   - the page calls them as kreftDesktop.commands.greet('Ada') with the arguments in order,
 *   - src-tauri/kreft-desktop.d.ts types them, `kreft map desktop` lists them and `kreft check` checks the calls.
 *
 *   scan(root) → { commands: [{ name, path, file, line, async, args: [{ name, js, rust, ts }], returns, ts }], problems: [...] }
 */
const fs = require('fs');
const path = require('path');

const RESERVED = new Set(['kreft_devtools', 'kreft_menu']); // the commands kreft_generated.rs has itself
// arguments Tauri fills in by itself: the page never passes them
const INJECTED = new Set(['AppHandle', 'App', 'Window', 'WebviewWindow', 'Webview', 'State', 'Request', 'CommandScope', 'GlobalScope']);

// Rust without its comments (strings kept, every line kept, so line numbers stay right)
function stripRust(src) {
  let out = '', i = 0;
  while (i < src.length) {
    const c = src[i], n = src[i + 1];
    if (c === 'r' && (n === '#' || n === '"') && !/[A-Za-z0-9_]/.test(src[i - 1] || '')) { // a raw string r"…" or r#"…"#
      const m = /^r(#*)"/.exec(src.slice(i, i + 20));
      if (m) {
        const end = src.indexOf('"' + m[1], i + m[0].length);
        const stop = end < 0 ? src.length : end + 1 + m[1].length;
        out += src.slice(i, stop); i = stop; continue;
      }
    }
    if (c === '"') {
      let j = i + 1;
      while (j < src.length && src[j] !== '"') j += src[j] === '\\' ? 2 : 1;
      out += src.slice(i, j + 1); i = j + 1; continue;
    }
    if (c === '/' && n === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (c === '/' && n === '*') {
      let depth = 1, j = i + 2; // Rust block comments nest
      while (j < src.length && depth) { if (src[j] === '/' && src[j + 1] === '*') { depth++; j += 2; } else if (src[j] === '*' && src[j + 1] === '/') { depth--; j += 2; } else j++; }
      out += src.slice(i, j).replace(/[^\n]/g, ' '); i = j; continue;
    }
    out += c; i++;
  }
  return out;
}

// the index just after the bracket that closes the one at `open`; '->' is not a closing '>'
function closing(src, open) {
  const pairs = { '(': ')', '[': ']', '{': '}', '<': '>' };
  const stack = [];
  for (let i = open; i < src.length; i++) {
    const c = src[i];
    if (c === '"') { let j = i + 1; while (j < src.length && src[j] !== '"') j += src[j] === '\\' ? 2 : 1; i = j; continue; }
    if (c === '>' && src[i - 1] === '-') continue;
    if (pairs[c]) stack.push(pairs[c]);
    else if (c === stack[stack.length - 1]) { stack.pop(); if (!stack.length) return i + 1; }
  }
  return -1;
}

// split at the commas that are not inside brackets
function splitTop(text) {
  const out = [];
  let depth = 0, start = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if ('(<[{'.includes(c)) depth++;
    else if (c === '>' && text[i - 1] === '-') continue;
    else if (')>]}'.includes(c)) depth--;
    else if (c === ',' && depth === 0) { out.push(text.slice(start, i)); start = i + 1; }
  }
  out.push(text.slice(start));
  return out.map((s) => s.trim()).filter(Boolean);
}

const camel = (s) => s.replace(/^_+/, '').replace(/_+([a-zA-Z0-9])/g, (_, ch) => ch.toUpperCase());
const lineAt = (src, index) => src.slice(0, index).split('\n').length;

// "tauri::State<'_, Db>" → "State"; "&str" → "str"
function baseName(type) {
  const t = type.replace(/^&\s*('\w+\s+)?(mut\s+)?/, '').trim();
  const m = /^(?:[A-Za-z_]\w*::)*([A-Za-z_]\w*)/.exec(t);
  return m ? m[1] : '';
}

// a Rust type → the TypeScript type the page sees (serde's JSON)
function rustToTs(type) {
  let t = String(type || '').replace(/\s+/g, ' ').trim().replace(/^&\s*('\w+\s+)?(mut\s+)?/, '').replace(/^dyn /, '');
  if (!t || /^\(\s*\)$/.test(t)) return 'void';
  let m;
  if ((m = /^\[(.+?)(?:;\s*\d+)?\]$/.exec(t))) return arr(rustToTs(m[1]));
  if ((m = /^\((.*)\)$/.exec(t))) return `[${splitTop(m[1]).map(rustToTs).join(', ')}]`;
  m = /^((?:[A-Za-z_]\w*::)*)([A-Za-z_]\w*)\s*(?:<(.*)>)?$/.exec(t);
  if (!m) return 'unknown';
  const name = m[2];
  const args = m[3] ? splitTop(m[3]).filter((a) => !/^'\w+$/.test(a)) : [];
  const inner = (i = 0) => (args[i] ? rustToTs(args[i]) : 'unknown');
  switch (name) {
    case 'String': case 'str': case 'char': case 'PathBuf': case 'Path': case 'OsString': case 'Url': return 'string';
    case 'bool': return 'boolean';
    case 'i8': case 'i16': case 'i32': case 'i64': case 'i128': case 'isize':
    case 'u8': case 'u16': case 'u32': case 'u64': case 'u128': case 'usize': case 'f32': case 'f64': return 'number';
    case 'Vec': case 'VecDeque': case 'HashSet': case 'BTreeSet': case 'IndexSet': return arr(inner());
    case 'Option': return `${inner()} | null`;
    case 'HashMap': case 'BTreeMap': case 'IndexMap': return `Record<string, ${inner(1)}>`;
    case 'Result': return inner();
    case 'Box': case 'Arc': case 'Rc': case 'Cow': case 'Mutex': case 'RwLock': return inner();
    case 'Value': return 'unknown';
    case 'Response': return 'ArrayBuffer'; // tauri::ipc::Response: raw bytes
    default: return 'unknown';
  }
}
const arr = (ts) => (/[ |]/.test(ts) ? `Array<${ts}>` : `${ts}[]`);

// the inline `mod name { … }` blocks of a file, so a command inside one gets the right path
function inlineModules(src) {
  const out = [];
  for (const m of src.matchAll(/\bmod\s+([A-Za-z_]\w*)\s*\{/g)) {
    const open = m.index + m[0].length - 1;
    const end = closing(src, open);
    out.push({ name: m[1], start: open, end: end < 0 ? src.length : end });
  }
  return out;
}

function commandsIn(src, rel, modulePath) {
  const found = [];
  const problems = [];
  const mods = inlineModules(src);
  for (const m of src.matchAll(/#\[\s*tauri\s*::\s*command\b/g)) {
    const attrEnd = closing(src, src.indexOf('[', m.index));
    if (attrEnd < 0) continue;
    const attr = src.slice(m.index, attrEnd);
    const snake = /rename_all\s*=\s*"snake_case"/.test(attr);
    let i = attrEnd;
    for (;;) { // other attributes between #[tauri::command] and the fn
      while (/\s/.test(src[i] || '')) i++;
      if (src[i] === '#' && src[i + 1] === '[') { const e = closing(src, i + 1); if (e < 0) break; i = e; continue; }
      break;
    }
    const head = /^(pub(?:\s*\([^)]*\))?\s+)?(?:const\s+)?(async\s+)?(?:unsafe\s+)?(?:extern\s+"[^"]*"\s+)?fn\s+([A-Za-z_]\w*)\s*/.exec(src.slice(i));
    const line = lineAt(src, m.index);
    if (!head) { problems.push({ file: rel, line, message: '#[tauri::command] is not followed by a function.' }); continue; }
    const name = head[3];
    let j = i + head[0].length;
    if (src[j] === '<') { const e = closing(src, j); if (e < 0) continue; j = e; while (/\s/.test(src[j] || '')) j++; }
    if (src[j] !== '(') continue;
    const close = closing(src, j);
    if (close < 0) continue;
    const params = splitTop(src.slice(j + 1, close - 1));
    let k = close;
    while (/\s/.test(src[k] || '')) k++;
    let returns = '()';
    if (src.slice(k, k + 2) === '->') {
      let e = k + 2, depth = 0;
      for (; e < src.length; e++) {
        const c = src[e];
        if ('(<['.includes(c)) depth++;
        else if (c === '>' && src[e - 1] === '-') continue;
        else if (')>]'.includes(c)) depth--;
        else if (depth === 0 && (c === '{' || c === ';' || /\bwhere\b/.test(src.slice(e, e + 6)) && /\s/.test(src[e - 1]))) break;
      }
      returns = src.slice(k + 2, e).trim();
    }
    const args = [];
    for (const p of params) {
      const colon = p.indexOf(':');
      if (colon < 0) continue; // self, or something Kreft does not read
      const raw = p.slice(0, colon).replace(/^mut\s+/, '').trim();
      const rust = p.slice(colon + 1).trim();
      if (INJECTED.has(baseName(rust))) continue;
      args.push({ name: raw, js: snake ? raw : camel(raw), rust, ts: rustToTs(rust) });
    }
    const inner = mods.filter((x) => x.start < m.index && m.index < x.end).sort((a, b) => a.start - b.start).map((x) => x.name);
    found.push({
      name, file: rel, line, async: Boolean(head[2]), pub: Boolean(head[1]),
      path: [modulePath, ...inner, name].join('::'), args, returns, ts: rustToTs(returns),
      nested: modulePath !== 'crate' || inner.length > 0,
    });
  }
  return { found, problems };
}

function rsFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.') || e.isSymbolicLink()) continue;
    const f = path.join(dir, e.name);
    if (e.isDirectory()) rsFiles(f, out); else if (e.name.endsWith('.rs')) out.push(f);
  }
  return out.sort();
}

// "commands.rs" → ['commands'], "a/mod.rs" → ['a'], "a/b.rs" → ['a', 'b'], "main.rs" → []
const segments = (rel) => rel.replace(/\.rs$/, '').split('/').filter((s, i, all) => !(s === 'mod' && i === all.length - 1));

function scan(root) {
  const src = path.join(root, 'src-tauri', 'src');
  const problems = [];
  const commands = [];
  if (!fs.existsSync(path.join(src, 'main.rs'))) return { commands, problems };
  const texts = new Map();
  const text = (rel) => {
    if (!texts.has(rel)) { try { texts.set(rel, stripRust(fs.readFileSync(path.join(src, rel), 'utf8'))); } catch (_) { texts.set(rel, null); } }
    return texts.get(rel);
  };
  // is the module of this file part of the program that starts in main.rs? (each level declared with `mod name;`)
  const declared = (segs) => {
    for (let d = 0; d < segs.length; d++) {
      const parents = d === 0 ? ['main.rs'] : [segs.slice(0, d).join('/') + '/mod.rs', segs.slice(0, d).join('/') + '.rs'];
      const parent = parents.map(text).find((t) => t !== null && t !== undefined);
      if (!parent || !new RegExp(`\\bmod\\s+${segs[d]}\\s*;`).test(parent)) return false;
    }
    return true;
  };
  const shown = (rel) => 'src-tauri/src/' + rel;
  for (const file of rsFiles(src)) {
    const rel = path.relative(src, file).split(path.sep).join('/');
    if (rel === 'kreft_generated.rs' || rel === 'lib.rs') continue;
    const code = text(rel);
    if (!code || !/#\[\s*tauri\s*::\s*command/.test(code)) continue;
    const segs = rel === 'main.rs' ? [] : segments(rel);
    const r = commandsIn(code, shown(rel), ['crate', ...segs].join('::'));
    problems.push(...r.problems.map((p) => ({ ...p, fix: null })));
    if (segs.length && !declared(segs)) {
      for (const c of r.found) problems.push({ file: c.file, line: c.line, message: `the command "${c.name}" is in a file the app does not include, so it cannot be called.`, fix: `Add \`mod ${segs[segs.length - 1]};\` to ${segs.length === 1 ? 'src-tauri/src/main.rs' : `src-tauri/src/${segs.slice(0, -1).join('/')}/mod.rs`}.` });
      continue;
    }
    for (const c of r.found) {
      if (RESERVED.has(c.name)) { problems.push({ file: c.file, line: c.line, message: `"${c.name}" is the name of a command Kreft adds itself.`, fix: 'Give your command another name.' }); continue; }
      if (c.nested && !c.pub) { problems.push({ file: c.file, line: c.line, message: `the command "${c.name}" is not \`pub\`, so the app cannot register it from another file.`, fix: `Write \`pub fn ${c.name}\` (or \`pub async fn\`).` }); continue; }
      const twin = commands.find((x) => x.name === c.name);
      if (twin) { problems.push({ file: c.file, line: c.line, message: `two commands are called "${c.name}" (the other is at ${twin.file}:${twin.line}). The page calls a command by its name, so names must be unique.`, fix: 'Rename one of them.' }); continue; }
      commands.push(c);
    }
  }
  return { commands, problems };
}

// src-tauri/kreft-desktop.d.ts: window.kreftDesktop with this app's commands typed
function dts(commands) {
  const sig = (c) => `  /** ${c.file}:${c.line} — Rust: ${c.name}(${c.args.map((a) => `${a.name}: ${a.rust}`).join(', ')})${c.returns !== '()' ? ' -> ' + c.returns : ''} */\n  ${c.name}(${c.args.map((a) => `${a.js}: ${a.ts}`).join(', ')}): Promise<${c.ts}>;`;
  return `// Generated by Kreft from the #[tauri::command] functions in src-tauri/src/ (kreft tauri:sync). DO NOT EDIT.
// The page calls them as  await kreftDesktop.commands.greet('Ada')  (arguments in order), or
//                          await kreftDesktop.invoke('greet', { name: 'Ada' })
import type { KreftDesktopBridge } from 'kreftjs/desktop';

export interface KreftRustCommands {
${commands.map(sig).join('\n')}
}

declare global {
  interface Window { kreftDesktop: KreftDesktopBridge<KreftRustCommands> }
  const kreftDesktop: KreftDesktopBridge<KreftRustCommands>;
}
`;
}

module.exports = { scan, stripRust, rustToTs, commandsIn, dts, camel, RESERVED };
