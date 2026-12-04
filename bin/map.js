'use strict';
/*
 * kreft map: the whole project in one answer, so an AI agent (or a person) knows where everything is without opening
 * dozens of files. Reading costs an agent more tokens than writing: this saves most of it.
 *
 *   kreft map              a short summary for people
 *   kreft map --json       compact JSON for agents: pages, components, layouts, API routes, server actions, models,
 *                          tables and their columns, settings (names only), commands. One line of text per entry
 *                          ("GET /api/posts PostController@index mw=auth at=routes/api.js:12"), file paths from the
 *                          frontend/ or backend/ folder: about half the tokens of the same map as objects
 *   kreft map --json=full  the same map with an object per entry and full paths (for scripts)
 *   kreft map api tables   only those parts (pages, components, layouts, errors, api, actions, models, tables,
 *                          settings, commands): an agent changing a page needs no table of the database
 *   kreft map [folder]     another project than the current one (./api for a folder named like a part)
 *
 * Nothing of the project is run: route files, models and migrations are read as text (a map of a repository someone else
 * wrote must not run their code), and .env is never read: only the names in .env.example.
 */
const fs = require('fs');
const path = require('path');

const rel = (base, f) => path.relative(base, f).split(path.sep).join('/');
const read = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch (_) { return ''; } };
const isDir = (d) => { try { return fs.statSync(d).isDirectory(); } catch (_) { return false; } };
function files(dir, test, out = []) {
  if (!isDir(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.') || e.isSymbolicLink() || e.name === 'node_modules') continue;
    const f = path.join(dir, e.name);
    if (e.isDirectory()) files(f, test, out); else if (test(e.name)) out.push(f);
  }
  return out.sort();
}

/* ---------------- a small reader for route files: Route.x(…).y(…).group(() => { … }) chains, as text ---------------- */

// JavaScript without its comments (strings kept), so `// Route.get(…)` in a comment is not a route
function stripComments(src) {
  let out = '', i = 0;
  while (i < src.length) {
    const c = src[i], n = src[i + 1];
    if (c === '"' || c === "'" || c === '`') {
      let j = i + 1;
      while (j < src.length && src[j] !== c) j += src[j] === '\\' ? 2 : 1;
      out += src.slice(i, j + 1); i = j + 1; continue;
    }
    if (c === '/' && n === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (c === '/' && n === '*') { const e = src.indexOf('*/', i + 2); out += src.slice(i, e < 0 ? src.length : e + 2).replace(/[^\n]/g, ' '); i = e < 0 ? src.length : e + 2; continue; }
    out += c; i++;
  }
  return out;
}
// the index after the bracket that closes the one at `open` (strings skipped), or -1
function closeAt(src, open) {
  const pairs = { '(': ')', '[': ']', '{': '}' };
  const stack = [];
  for (let i = open; i < src.length; i++) {
    const c = src[i];
    if (c === '"' || c === "'" || c === '`') { let j = i + 1; while (j < src.length && src[j] !== c) j += src[j] === '\\' ? 2 : 1; i = j; continue; }
    if (pairs[c]) stack.push(pairs[c]);
    else if (c === ')' || c === ']' || c === '}') { if (stack.pop() !== c) return -1; if (!stack.length) return i + 1; }
  }
  return -1;
}
// top-level arguments of a call, as text
function args(text) {
  const out = []; let depth = 0, cur = '';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"' || c === "'" || c === '`') { let j = i + 1; while (j < text.length && text[j] !== c) j += text[j] === '\\' ? 2 : 1; cur += text.slice(i, j + 1); i = j; continue; }
    if ('([{'.includes(c)) depth++;
    if (')]}'.includes(c)) depth--;
    if (c === ',' && !depth) { out.push(cur.trim()); cur = ''; continue; }
    cur += c;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
const str = (a) => { const m = /^(['"`])([\s\S]*)\1$/.exec((a || '').trim()); return m ? m[2] : null; };
const strs = (a) => { const s = str(a); if (s != null) return [s]; const m = /^\[([\s\S]*)\]$/.exec((a || '').trim()); return m ? args(m[1]).map(str).filter((x) => x != null) : []; };
function handler(a) {
  if (!a) return null;
  const s = str(a); if (s != null) return s;                                   // 'UserController@index' / 'pages/Home.kreft'
  const m = /^\[\s*([\w$.]+)\s*,\s*(['"])(\w+)\2\s*\]$/.exec(a.trim());        // [UserController, 'index']
  if (m) return `${m[1]}@${m[3]}`;
  if (/=>|function/.test(a)) return 'inline';
  return a.trim().slice(0, 40);
}
const joinPath = (a, b) => ('/' + [a, b].map((p) => String(p || '').replace(/^\/+|\/+$/g, '')).filter(Boolean).join('/')).replace(/\/+/g, '/');

const ROUTE_VERBS = new Set(['view', 'get', 'post', 'put', 'patch', 'delete', 'any', 'options', 'match', 'redirect', 'apiResource', 'resource']);
const GROUP_KEYS = new Set(['middleware', 'prefix', 'layout', 'name', 'as', 'title']);
// every route in a route file's text: { verb, path, target, name, title, middleware, layout, line }
function readRoutes(src, file) {
  const code = stripComments(src);
  const lineOf = (i) => code.slice(0, i).split('\n').length;
  const out = [];
  (function scan(from, to, ctx) {
    const re = /\bRoute\s*\./g;
    re.lastIndex = from;
    let m;
    while ((m = re.exec(code)) && m.index < to) {
      let i = m.index + m[0].length - 1; // at the "."
      const calls = [];
      while (code[i] === '.') {
        const nm = /^\.\s*([\w$]+)\s*\(/.exec(code.slice(i, i + 80));
        if (!nm) break;
        const open = i + nm[0].length - 1, close = closeAt(code, open);
        if (close < 0) break;
        calls.push({ name: nm[1], args: args(code.slice(open + 1, close - 1)), start: open + 1, end: close - 1 });
        i = close; while (/\s/.test(code[i] || '')) i++;
      }
      re.lastIndex = Math.max(i, m.index + 1);
      if (!calls.length) continue;
      const group = calls.find((c) => c.name === 'group');
      const verb = calls.find((c) => ROUTE_VERBS.has(c.name));
      const opts = { middleware: [...ctx.middleware], prefix: ctx.prefix, layout: ctx.layout };
      for (const c of calls) {
        if (c.name === 'middleware') opts.middleware.push(...c.args.flatMap(strs));
        if (c.name === 'prefix') opts.prefix = joinPath(opts.prefix, str(c.args[0]) || '');
        if (c.name === 'layout') opts.layout = str(c.args[0]);
      }
      if (group && !verb) { scan(group.start, group.end, opts); continue; }
      if (!verb) continue;
      const r = { verb: verb.name, path: joinPath(opts.prefix, str(verb.args[0]) || ''), line: lineOf(m.index), file };
      if (verb.name === 'view' || verb.name === 'redirect') r.target = str(verb.args[1]);
      else if (verb.name === 'apiResource' || verb.name === 'resource') {
        r.target = (verb.args[1] || '').trim();
        const only = /only\s*:\s*(\[[^\]]*\])/.exec(verb.args[2] || '');
        r.actions = only ? strs(only[1]) : ['index', 'store', 'show', 'update', 'destroy'];
      } else r.target = handler(verb.args[verb.name === 'match' ? 2 : 1]);
      for (const c of calls) {
        if (c.name === 'name') r.name = str(c.args[0]);
        if (c.name === 'title') r.title = str(c.args[0]);
      }
      if (opts.middleware.length) r.middleware = [...new Set(opts.middleware)];
      if (opts.layout != null) r.layout = opts.layout;
      out.push(r);
    }
  })(0, code.length, { middleware: [], prefix: '', layout: undefined });
  return out;
}

/* ---------------- the parts ---------------- */

function components(front, base, K) {
  const list = [];
  for (const f of files(front, (n) => n.endsWith('.kreft'))) {
    const r = rel(front, f);
    if (/^(routes|docs|tests)\//.test(r)) continue;
    let sp = null;
    try { sp = K.__internal.splitKreft(read(f), r); } catch (_) { /* kreft check reports it */ }
    const c = { file: rel(base, f) };
    if (sp) {
      const props = Object.keys(sp.props || {});
      if (props.length) c.props = props;
      if (sp.events && sp.events.length) c.events = sp.events;
    }
    list.push(c);
  }
  return list;
}

function tables(migrationsDir) {
  const t = {};
  const COLS = { id: ['id'], timestamps: ['created_at', 'updated_at'], softDeletes: ['deleted_at'], rememberToken: ['remember_token'], morphs: null };
  for (const f of files(migrationsDir, (n) => /\.(c|m)?[jt]s$/.test(n))) {
    const code = stripComments(read(f));
    const up = /\bup\s*(?:=\s*(?:async\s*)?\(|\()/.exec(code);
    const down = /\bdown\s*(?:=\s*(?:async\s*)?\(|\()/.exec(code);
    const body = up ? code.slice(up.index, (down && down.index > up.index ? down.index : code.length)) : code;
    for (const m of body.matchAll(/schema\.(create|table|dropIfExists|drop)\(\s*(['"])(\w+)\2/g)) {
      const name = m[3];
      if (m[1] === 'dropIfExists' || m[1] === 'drop') { delete t[name]; continue; }
      const open = body.indexOf('{', m.index), close = open < 0 ? -1 : closeAt(body, open);
      const cols = m[1] === 'create' ? [] : (t[name] || []);
      if (close > 0) {
        for (const c of body.slice(open, close).matchAll(/\b\w+\.(\w+)\(\s*(?:(['"])(\w+)\2)?/g)) {
          const [, type, , col] = c;
          if (['primary', 'index', 'unique', 'foreign', 'dropColumn', 'renameColumn'].includes(type)) continue;
          if (col) cols.push(`${col}:${type}`);
          else if (COLS[type]) cols.push(...COLS[type]);
        }
      }
      t[name] = [...new Set(cols)];
    }
  }
  return t;
}

function models(dir, base) {
  const plural = (w) => (/[^aeiou]y$/.test(w) ? w.slice(0, -1) + 'ies' : /(s|sh|ch|x|z)$/.test(w) ? w + 'es' : w + 's');
  const snake = (s) => s.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();
  return files(dir, (n) => /\.(c|m)?[jt]s$/.test(n)).map((f) => {
    const code = stripComments(read(f));
    const cls = /class\s+(\w+)\s+extends\s+Model\b/.exec(code);
    if (!cls) return null;
    const table = /static\s+(?:table\s*=\s*|get\s+table\s*\(\)\s*\{\s*return\s+)(['"])(\w+)\1/.exec(code);
    const m = { name: cls[1], file: rel(base, f), table: table ? table[2] : plural(snake(cls[1])) };
    const fill = /static\s+fillable\s*=\s*(\[[^\]]*\])/.exec(code);
    if (fill) m.fillable = strs(fill[1]);
    return m;
  }).filter(Boolean);
}

function actions(dir) {
  const out = [];
  for (const f of files(dir, (n) => /\.(c|m)?[jt]s$/.test(n))) {
    const group = path.basename(f).replace(/\.\w+$/, '').replace(/^./, (c) => c.toLowerCase());
    for (const m of stripComments(read(f)).matchAll(/(?:exports\.(\w+)|export\s+const\s+(\w+))\s*=\s*action\s*\(/g)) out.push(`${group}/${m[1] || m[2]}`);
  }
  return out;
}

/* ---------------- the map ---------------- */

function build(project) {
  const K = require('../kreftjs.js');
  const lay = require('./layout.js').layout(project);
  const front = lay.frontend;
  const base = lay.split ? lay.project : project;
  const back = lay.split ? (lay.backend !== lay.project && isDir(lay.backend) ? lay.backend : null) : null;
  const pkg = (() => { try { return JSON.parse(read(path.join(base, 'package.json'))); } catch (_) { return {}; } })();
  const index = read(path.join(front, 'index.html'));

  const map = { kreft: (pkg.dependencies && pkg.dependencies.kreftjs) || null, frontend: rel(base, front) || '.', backend: back ? rel(base, back) : null };
  // pages: the route files, and frontend/pages/ when the router uses file-based routing
  const pages = [];
  for (const f of files(path.join(front, 'routes'), (n) => n.endsWith('.kreft'))) {
    for (const r of readRoutes(read(f), rel(base, f))) {
      const p = { path: r.path, file: r.target ? rel(base, path.join(front, r.target)) : null };
      if (r.verb === 'redirect') { p.redirect = r.target; delete p.file; }
      for (const k of ['name', 'title', 'middleware', 'layout']) if (r[k] != null) p[k] = r[k];
      pages.push(p);
    }
  }
  // routes written as objects in index.html: { path: '/x', component: 'pages/X.kreft', layout, meta: { title }, children: […] }
  const html = stripComments(index);
  const objs = [];
  for (const m of html.matchAll(/\{\s*path\s*:\s*(['"])([^'"]*)\1/g)) {
    const close = closeAt(html, m.index);
    if (close < 0) continue;
    const text = html.slice(m.index, close);
    const own = text.replace(/children\s*:\s*\[[\s\S]*$/, ''); // its own fields, not its children's
    const field = (k) => { const f = new RegExp(`\\b${k}\\s*:\\s*(['"])([^'"]*)\\1`).exec(own); return f ? f[2] : null; };
    objs.push({ start: m.index, end: close, path: m[2], component: field('component'), redirect: field('redirect'), title: field('title'), layout: field('layout') });
  }
  for (const o of objs) {
    let full = o.path;
    for (let p = o; ;) { // a child's path is below its parent's
      const parent = objs.filter((x) => x.start < p.start && x.end >= p.end).sort((a, b) => b.start - a.start)[0];
      if (!parent || full.startsWith('/')) break;
      full = joinPath(parent.path, full); p = parent;
    }
    const e = { path: full || '/' };
    if (o.component) e.file = rel(base, path.join(front, o.component)); else if (o.redirect) e.redirect = o.redirect; else continue;
    if (o.title) e.title = o.title;
    if (o.layout) e.layout = o.layout;
    pages.push(e);
  }
  if (/routes\s*:\s*\[[^\]]*['"]pages\/?['"]/.test(index) && isDir(path.join(front, 'pages'))) {
    const known = new Set(pages.map((p) => p.file));
    for (const p of require('./pages.js').scan(front)) {
      const file = rel(base, path.join(front, p.file || p.component || ''));
      if (known.has(file)) continue;
      const e = { path: p.path || p.route, file };
      if (p.title) e.title = p.title;
      if (p.middleware && p.middleware.length) e.middleware = p.middleware;
      pages.push(e);
    }
  }
  map.pages = pages;
  const comps = components(front, base, K);
  const pageFiles = new Set(pages.map((p) => p.file));
  map.layouts = comps.filter((c) => /\/layouts\//.test('/' + c.file)).map((c) => c.file);
  map.components = comps.filter((c) => !pageFiles.has(c.file) && !/\/(layouts|errors|pages)\//.test('/' + c.file));
  map.errorPages = comps.filter((c) => /\/errors\//.test('/' + c.file)).map((c) => c.file);

  if (back) {
    const api = [];
    const seen = new Set();
    const routeFile = (f) => {
      if (seen.has(f) || !fs.existsSync(f)) return;
      seen.add(f);
      const src = read(f);
      for (const r of readRoutes(src, rel(base, f))) {
        const e = { method: r.verb === 'apiResource' || r.verb === 'resource' ? 'RESOURCE' : r.verb.toUpperCase(), path: joinPath('/api', r.path), handler: r.target };
        if (r.actions) e.actions = r.actions;
        if (r.name) e.name = r.name;
        if (r.middleware) e.middleware = r.middleware;
        e.at = `${r.file}:${r.line}`;
        api.push(e);
      }
      for (const m of stripComments(src).matchAll(/require\(\s*(['"])(\.\.?\/[^'"]+)\1\s*\)/g)) { // routes it loads: require('./auth')
        const target = path.resolve(path.dirname(f), m[2]);
        for (const c of [target, target + '.js', target + '.ts']) if (/[\\/]routes[\\/]/.test(c)) routeFile(c);
      }
    };
    routeFile(path.join(back, 'routes', 'api.js'));
    routeFile(path.join(back, 'routes', 'api.ts'));
    // added by Kreft itself, not by a route file: who may listen to a private channel (routes/channels.js)
    const channels = ['channels.js', 'channels.ts'].map((n) => path.join(back, 'routes', n)).find((f) => fs.existsSync(f));
    if (channels) api.push({ method: 'POST', path: '/api/broadcasting/auth', handler: 'kreft (channels)', at: rel(base, channels) });
    map.api = api;
    map.actions = actions(path.join(back, 'app', 'Actions'));
    map.models = models(path.join(back, 'app', 'Models'), base);
    map.tables = tables(path.join(back, 'database', 'migrations'));
  }
  // settings: the names only, from .env.example (never .env, which holds the secrets)
  map.settings = read(path.join(base, '.env.example')).split('\n').map((l) => (/^\s*([A-Z][A-Z0-9_]*)\s*=/.exec(l) || [])[1]).filter(Boolean);
  map.commands = pkg.scripts || {};
  // desktop: Tauri and Electron (read from the files Kreft wrote and the Rust code, nothing run)
  const desk = require('./desktop/inspect.js').desktopMap(base);
  if (desk) map.desktop = desk;
  return map;
}

/* ---------------- compact: one line of text per entry, for agents ---------------- */

// the parts of the map, as `kreft map <part>` names them
const PARTS = { pages: ['pages'], components: ['components'], layouts: ['layouts'], errors: ['errorPages'], api: ['api'], actions: ['actions'], models: ['models'], tables: ['tables'], settings: ['settings'], commands: ['commands'], desktop: ['desktop'] };

// "GET /api/posts PostController@index mw=auth L12": the words first, then key=value. Paths start from frontend/ or
// backend/ (named once at the top of the map); API routes are grouped by their route file, with the line (L12).
// Left out (they are in --json=full and in the files): page titles, API route names.
function compact(m) {
  const under = (dir) => (f) => (f && dir && dir !== '.' && f.startsWith(dir + '/') ? f.slice(dir.length + 1) : f);
  const front = under(m.frontend), back = under(m.backend);
  const kv = (k, v) => (v == null || v === '' || (Array.isArray(v) && !v.length) ? '' : `${k}=${[].concat(v).join(',')}`);
  const line = (...parts) => parts.filter(Boolean).join(' ');
  const out = { kreft: m.kreft, frontend: m.frontend, backend: m.backend };
  if (m.pages) out.pages = m.pages.map((p) => line(p.path, p.redirect ? '-> ' + p.redirect : front(p.file), kv('name', p.name), kv('layout', p.layout), kv('mw', p.middleware)));
  if (m.components) out.components = m.components.map((c) => line(front(c.file), kv('props', c.props), kv('events', c.events)));
  if (m.layouts) out.layouts = m.layouts.map(front);
  if (m.errorPages) out.errorPages = m.errorPages.map(front);
  if (m.api) {
    out.api = {};
    for (const r of m.api) {
      const [file, ln] = String(back(r.at) || '').split(':');
      (out.api[file] || (out.api[file] = [])).push(line(r.method, r.path, r.handler, kv('only', r.actions), kv('mw', r.middleware), ln ? 'L' + ln : ''));
    }
  }
  if (m.actions) out.actions = m.actions;
  if (m.models) out.models = m.models.map((x) => line(x.name, x.table, x.file === `${m.backend}/app/Models/${x.name}.js` ? '' : kv('file', back(x.file)), kv('fill', x.fillable)));
  if (m.tables) out.tables = Object.fromEntries(Object.entries(m.tables).map(([t, cols]) => [t, cols.join(',')]));
  if (m.settings) out.settings = m.settings.join(',');
  if (m.commands) out.commands = m.commands;
  if (m.desktop) {
    const d = m.desktop;
    out.desktop = { runtimes: d.runtimes.join(','), config: (d.config || []).join(',') || null };
    if (d.tauri) {
      const t = d.tauri;
      const ev = t.events;
      out.desktop.tauri = line(kv('window', t.window), kv('plugins', t.plugins), kv('csp', t.csp), kv('backend', t.backend), kv('optimize', t.optimize), kv('perms', t.permissions.length ? t.permissions.length : null));
      out.desktop.commands = t.commands.map((c) => `${c.name}(${c.args.join(', ')}) -> ${c.returns} ${c.at.replace(/^src-tauri\/src\//, '')}`);
      out.desktop.events = line(kv('menu', ev.menu), kv('tray', ev.tray), kv('shortcut', ev.shortcuts), kv('deeplink', ev.deepLinks)) || null;
      if (t.problems) out.desktop.problems = t.problems;
    }
  }
  return out;
}

// keep only the parts asked for (and where the project's folders are)
function only(m, parts) {
  if (!parts.length) return m;
  const keep = new Set(['kreft', 'frontend', 'backend', ...parts.flatMap((p) => PARTS[p])]);
  return Object.fromEntries(Object.entries(m).filter(([k]) => keep.has(k)));
}

function map(args = []) {
  const jsonArg = args.find((a) => a === '--json' || a.startsWith('--json='));
  const json = !!jsonArg;
  const full = jsonArg === '--json=full';
  const words = args.filter((a) => !a.startsWith('-'));
  const parts = words.filter((w) => PARTS[w]);
  const project = path.resolve(words.find((w) => !PARTS[w]) || '.');
  const lay = require('./layout.js').layout(project);
  if (!fs.existsSync(path.join(lay.frontend, 'index.html'))) {
    const msg = `No Kreft app in ${project}: kreft map needs a folder with index.html (or frontend/index.html).`;
    if (json) console.log(JSON.stringify({ error: msg })); else console.error('\n  ' + msg + '\n');
    process.exitCode = 1;
    return null;
  }
  const all = build(project);
  if (json) { const out = only(full ? all : compact(all), parts); console.log(JSON.stringify(out)); return out; }
  const m = only(all, parts);
  const { bold, dim } = require('./terminal.js');
  const line = (label, items) => console.log(`  ${bold(label.padEnd(12))}${items}`);
  console.log(`\n  ${bold('Kreft map')} ${dim('— ' + project)}\n`);
  if (m.pages) line('Pages', m.pages.length ? '\n' + m.pages.map((p) => `    ${p.path.padEnd(28)} ${p.redirect ? '→ ' + p.redirect : p.file}${p.middleware ? dim('  [' + p.middleware.join(', ') + ']') : ''}`).join('\n') : 'none');
  if (m.components) line('Components', m.components.length ? m.components.map((c) => path.basename(c.file, '.kreft')).join(', ') : 'none');
  if (m.layouts) line('Layouts', m.layouts.map((f) => path.basename(f, '.kreft')).join(', ') || 'none');
  if (m.errorPages && parts.length) line('Errors', m.errorPages.map((f) => path.basename(f, '.kreft')).join(', ') || 'none');
  if (m.api) line('API', m.api.length ? '\n' + m.api.map((r) => `    ${r.method.padEnd(9)}${r.path.padEnd(28)} ${r.handler || ''}${r.middleware ? dim('  [' + r.middleware.join(', ') + ']') : ''}`).join('\n') : 'none');
  if (m.actions && m.actions.length) line('Actions', m.actions.join(', '));
  if (m.models) line('Models', m.models.map((x) => `${x.name} (${x.table})`).join(', ') || 'none');
  if (m.tables) line('Tables', '\n' + Object.entries(m.tables).map(([t, cols]) => `    ${t}: ${cols.map((c) => c.split(':')[0]).join(', ')}`).join('\n'));
  if (m.settings && parts.length) line('Settings', m.settings.join(', ') || 'none');
  if (m.commands && parts.length) line('Commands', Object.keys(m.commands).join(', ') || 'none');
  if (m.desktop) {
    const t = m.desktop.tauri;
    line('Desktop', m.desktop.runtimes.join(', ') + (t ? dim(`  plugins: ${t.plugins.join(', ') || 'none'}`) : ''));
    if (t && t.commands.length) line('Rust', '\n' + t.commands.map((c) => `    ${c.name}(${c.args.join(', ')}) → ${c.returns}  ${dim(c.at)}`).join('\n'));
  }
  console.log(`\n  ${dim('AI agents: kreft map --json (compact), kreft map --json api (one part)')}\n`);
  return m;
}

module.exports = { map, build, readRoutes, tables, models, stripComments, closeAt };
