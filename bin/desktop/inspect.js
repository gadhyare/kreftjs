/*
 * What `kreft map` and `kreft check` know about the desktop side of an app, read as text from the files Kreft wrote
 * (src-tauri/, electron/) and from src-tauri/src/*.rs. Nothing is run: config/tauri.config.js is JavaScript, and a map
 * of a repository someone else wrote must not run their code. kreft_generated.rs carries a one-line summary of the
 * settings it was written from ("// kreft-summary: {…}").
 */
const fs = require('fs');
const path = require('path');
const rustCommands = require('./rust-commands.js');
const { NEEDS } = require('./tauri-bridge.js');

const read = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch (_) { return null; } };

function summary(root) {
  const rs = read(path.join(root, 'src-tauri', 'src', 'kreft_generated.rs'));
  const m = rs && /^\/\/ kreft-summary: (\{.*\})$/m.exec(rs);
  try { return m ? JSON.parse(m[1]) : null; } catch (_) { return null; }
}

// the desktop part of the map; null when the app has no desktop runtime
function desktopMap(root) {
  const tauri = fs.existsSync(path.join(root, 'src-tauri', 'tauri.conf.json'));
  const electron = fs.existsSync(path.join(root, 'electron', 'main.js'));
  if (!tauri && !electron) return null;
  const out = { runtimes: [...(tauri ? ['tauri'] : []), ...(electron ? ['electron'] : [])] };
  const configs = ['tauri', 'electron'].map((r) => ['js', 'cjs', 'mjs'].map((x) => `config/${r}.config.${x}`).find((f) => fs.existsSync(path.join(root, f)))).filter(Boolean);
  if (configs.length) out.config = configs;
  if (tauri) {
    const s = summary(root) || {};
    let caps = [];
    try { caps = JSON.parse(read(path.join(root, 'src-tauri', 'capabilities', 'default.json'))).permissions || []; } catch (_) { /* none */ }
    const { commands, problems } = rustCommands.scan(root);
    out.tauri = {
      window: s.window || null,
      plugins: s.plugins || [],
      permissions: caps.filter((p) => !/^core:/.test(p)),
      csp: s.csp || null,
      backend: s.backend || null,
      optimize: s.optimize || null,
      commands: commands.map((c) => ({ name: c.name, args: c.args.map((a) => `${a.js}: ${a.ts}`), returns: c.ts, at: `${c.file}:${c.line}` })),
      // what the page can hear: kreftDesktop.onMenu(id), onTray(id), onShortcut(id), onDeepLink(urls)
      events: { menu: s.menu || [], tray: s.tray || [], shortcuts: s.shortcuts || [], deepLinks: s.deepLinks || [] },
    };
    if (problems.length) out.tauri.problems = problems.map((p) => `${p.file}:${p.line} ${p.message}`);
  }
  return out;
}

// the frontend files that may call kreftDesktop
function pageFiles(front) {
  const out = [];
  const walk = (d) => {
    let list = [];
    try { list = fs.readdirSync(d, { withFileTypes: true }); } catch (_) { return; }
    for (const e of list) {
      if (e.name.startsWith('.') || e.isSymbolicLink() || ['node_modules', 'dist', 'src-tauri', 'electron', 'android', 'ios', 'harmony', 'release', 'deploy'].includes(e.name)) continue;
      const f = path.join(d, e.name);
      if (e.isDirectory()) walk(f);
      else if (/\.(kreft|js|ts|mjs)$/.test(e.name) && !/^kreftjs(-native)?\.(js|mjs)$|\.min\.js$/.test(e.name)) out.push(f);
    }
  };
  walk(front);
  return out;
}

const FIX = {
  notification: 'set notifications.enabled to true in config/tauri.config.js',
  updater: 'set updates.enabled (with updates.url) in config/tauri.config.js',
  'deep-link': 'list your link schemes in deepLinks.schemes in config/tauri.config.js',
  'global-shortcut': 'add shortcuts: [{ accelerator, id }] to config/tauri.config.js',
  'single-instance': 'set app.singleInstance to true in config/tauri.config.js',
  opener: 'keep webview.openExternalLinksInBrowser true, or add \'opener\' to plugins in config/tauri.config.js',
};

// A main.rs that calls .invoke_handler(…) replaces the handler kreft_generated.rs installs, so the app's own
// Rust commands and kreftDesktop's (DevTools, menu) stop working. Returns the problem, or null.
// kreft check reports it, and tauri:dev / tauri:build stop on it before compiling (bin/tauri.js).
function handlerProblem(root) {
  const main = read(path.join(root, 'src-tauri', 'src', 'main.rs'));
  if (main === null) return null;
  const mainCode = rustCommands.stripRust(main);
  const at = mainCode.search(/\.invoke_handler\s*\(/);
  if (at < 0 || !mainCode.includes('kreft_generated')) return null;
  return {
    file: 'src-tauri/src/main.rs',
    line: mainCode.slice(0, at).split('\n').length,
    kind: 'desktop',
    message: '.invoke_handler(…) replaces the commands Kreft registers, yours and kreftDesktop\'s own (DevTools, menu).',
    fix: 'Remove the .invoke_handler(…) call: every #[tauri::command] in src-tauri/src/ is registered by itself.',
  };
}

// kreft check: the Rust commands, and the pages' calls to kreftDesktop that would fail in the Tauri window
function desktopProblems(root, front) {
  if (!fs.existsSync(path.join(root, 'src-tauri', 'src', 'main.rs'))) return [];
  const problems = [];
  const { commands, problems: rust } = rustCommands.scan(root);
  for (const p of rust) problems.push({ file: p.file, line: p.line, kind: 'desktop', message: p.message, fix: p.fix });
  const handler = handlerProblem(root);
  if (handler) problems.push(handler);

  const s = summary(root);
  const plugins = new Set(s ? s.plugins : []);
  const known = new Map(commands.map((c) => [c.name, c]));
  const electron = fs.existsSync(path.join(root, 'electron', 'main.js'));
  const DESK = '(?:window\\s*\\.\\s*)?(?:kreftDesktop|Kreftjs\\s*\\.\\s*desktop)\\s*\\??\\.\\s*';
  for (const file of pageFiles(front)) {
    const src = read(file) || '';
    if (!/kreftDesktop|Kreftjs\s*\.\s*desktop/.test(src)) continue;
    const shown = path.relative(root, file).split(path.sep).join('/');
    const lineOf = (i) => src.slice(0, i).split('\n').length;
    for (const m of src.matchAll(new RegExp(DESK + 'commands\\s*\\??\\.\\s*([A-Za-z_]\\w*)\\s*\\(', 'g'))) {
      const name = m[1];
      const c = known.get(name);
      if (!c) {
        problems.push({ file: shown, line: lineOf(m.index), kind: 'desktop', message: `kreftDesktop.commands.${name} is not a Rust command of this app.`, fix: known.size ? `The commands are: ${[...known.keys()].join(', ')}. Or add #[tauri::command] fn ${name}(…) in src-tauri/src/.` : `Add #[tauri::command] fn ${name}(…) to src-tauri/src/main.rs.` });
        continue;
      }
      const open = m.index + m[0].length - 1;
      const close = closeParen(src, open);
      if (close < 0) continue;
      const inner = src.slice(open + 1, close).trim();
      const count = inner ? splitArgs(inner).length : 0;
      const oneObject = count === 1 && /^\{/.test(inner);
      if (!oneObject && count > c.args.length) problems.push({ file: shown, line: lineOf(m.index), kind: 'desktop', message: `${name} takes ${c.args.length} argument${c.args.length === 1 ? '' : 's'} (${c.args.map((a) => a.js).join(', ') || 'none'}), not ${count}.`, fix: `Call it as kreftDesktop.commands.${name}(${c.args.map((a) => a.js).join(', ')}). Rust: ${c.file}:${c.line}.` });
      if (oneObject && c.args.length) {
        for (const k of inner.slice(1, -1).split(',').map((p) => (/^\s*['"]?([A-Za-z_$][\w$]*)['"]?\s*(:|$)/.exec(p) || [])[1]).filter(Boolean)) {
          if (!c.args.some((a) => a.js === k)) {
            const snake = c.args.find((a) => a.name === k);
            problems.push({ file: shown, line: lineOf(m.index), kind: 'desktop', message: `${name} has no argument "${k}"${snake ? ` from the page: Tauri names it "${snake.js}"` : ''}.`, fix: snake ? `Write ${snake.js} (Tauri turns snake_case Rust names into camelCase), or pass the arguments in order.` : `Its arguments are: ${c.args.map((a) => a.js).join(', ')}.` });
          }
        }
      }
    }
    if (!electron) {
      for (const m of src.matchAll(new RegExp(DESK + 'invoke\\s*\\(\\s*([\'"])(?:app:)?([A-Za-z_]\\w*)\\1', 'g'))) {
        if (!known.has(m[2]) && !/^kreft_/.test(m[2])) problems.push({ file: shown, line: lineOf(m.index), kind: 'desktop', message: `kreftDesktop.invoke('${m[2]}') calls a Rust command this app does not have.`, fix: known.size ? `The commands are: ${[...known.keys()].join(', ')}.` : `Add #[tauri::command] fn ${m[2]}(…) to src-tauri/src/main.rs.` });
      }
    }
    if (s) {
      for (const m of src.matchAll(new RegExp(DESK + '(' + Object.keys(NEEDS).join('|') + ')\\s*\\(', 'g'))) {
        const need = NEEDS[m[1]];
        if (!plugins.has(need)) problems.push({ file: shown, line: lineOf(m.index), kind: 'desktop', message: `kreftDesktop.${m[1]} needs the Tauri "${need}" plugin, which this app does not have: in the Tauri window it fails.`, fix: (FIX[need] ? FIX[need][0].toUpperCase() + FIX[need].slice(1) : `Add '${need}' to plugins in config/tauri.config.js`) + ', then run kreft tauri:sync.' });
      }
    }
  }
  return problems;
}

function closeParen(src, open) {
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    const c = src[i];
    if (c === '"' || c === "'" || c === '`') { let j = i + 1; while (j < src.length && src[j] !== c) j += src[j] === '\\' ? 2 : 1; i = j; continue; }
    if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c) && --depth === 0) return i;
  }
  return -1;
}
function splitArgs(text) {
  const out = [];
  let depth = 0, start = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"' || c === "'" || c === '`') { let j = i + 1; while (j < text.length && text[j] !== c) j += text[j] === '\\' ? 2 : 1; i = j; continue; }
    if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c)) depth--;
    else if (c === ',' && depth === 0) { out.push(text.slice(start, i)); start = i + 1; }
  }
  out.push(text.slice(start));
  return out.map((x) => x.trim()).filter(Boolean);
}

module.exports = { desktopMap, desktopProblems, handlerProblem, summary };
