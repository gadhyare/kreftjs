'use strict';
/*
 * End-to-end full-stack type safety & contract checking for Kreft (Frontend ↔ Backend).
 *
 *   kreft types [folder]           Write <frontend>/kreft-api.d.ts from backend actions, routes, models & migrations
 *   kreft types --check            Exit 1 if kreft-api.d.ts is missing or out of date (for CI)
 *   kreft types --json             Print the full-stack contract as JSON (for AI agents and tools)
 *   kreft check                    Automatically validates frontend calls to Kreftjs.actions / Kreftjs.api
 *                                  against the backend's actions, validation rules, and routes
 *
 * Zero dependencies, runs NO project code, and reads NO secrets (.env is never touched).
 */
const fs = require('fs');
const path = require('path');
const { readRoutes, tables, models, stripComments, closeAt } = require('./map.js');

const rel = (base, f) => path.relative(base, f).split(path.sep).join('/');
const read = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch (_) { return ''; } };
const isDir = (d) => { try { return fs.statSync(d).isDirectory(); } catch (_) { return false; } };
const kebab = (s) => s.replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/([A-Z])([A-Z][a-z])/g, '$1-$2').toLowerCase();

function walkFiles(dir, keep, out = []) {
  if (!isDir(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (e.name.startsWith('.') || e.name.startsWith('_') || e.isSymbolicLink() || e.name === 'node_modules') continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walkFiles(full, keep, out);
    else if (keep(e.name)) out.push(full);
  }
  return out;
}

/* ---------------- validation rule → TypeScript type ---------------- */

function ruleToTs(ruleStr) {
  const parts = String(ruleStr || '').split('|').map((s) => s.trim()).filter(Boolean);
  const required = parts.some((p) => p === 'required');
  const nullable = parts.some((p) => p === 'nullable');
  let ts = 'string';

  const inRule = parts.find((p) => p.startsWith('in:'));
  if (inRule) {
    const vals = inRule.slice(3).split(',').map((v) => v.trim()).filter(Boolean);
    if (vals.length) ts = vals.map((v) => JSON.stringify(v)).join(' | ');
  } else if (parts.some((p) => p === 'boolean' || p === 'bool' || p === 'accepted')) {
    ts = 'boolean';
  } else if (parts.some((p) => p === 'integer' || p === 'int' || p === 'numeric' || p === 'number' || p === 'digits' || p.startsWith('digits:'))) {
    ts = 'number';
  } else if (parts.some((p) => p === 'array')) {
    ts = 'unknown[]';
  } else if (parts.some((p) => p === 'object' || p === 'json')) {
    ts = 'Record<string, unknown>';
  }
  if (nullable && !ts.includes('null')) ts = `${ts} | null`;
  return { rule: String(ruleStr || ''), required, nullable, ts };
}

function columnToTs(colSpec) {
  const [name, rawType = 'string'] = String(colSpec).split(':');
  const t = rawType.toLowerCase();
  if (name === 'id' || /^(id|increments|bigincrements|integer|int|tinyinteger|smallinteger|mediuminteger|biginteger|unsignedinteger|unsignedbiginteger|float|double|decimal|foreignid)$/.test(t)) {
    return { name, ts: 'number' };
  }
  if (t === 'boolean' || t === 'bool') return { name, ts: 'boolean' };
  if (t === 'json' || t === 'jsonb') return { name, ts: 'unknown' };
  return { name, ts: 'string' };
}

// Parse `{ title: 'required|max:120', count: ['required', 'integer'] }` from source text
function parseRulesObject(body) {
  const fields = [];
  const inner = String(body || '').trim().replace(/^\{|\}$/g, '');
  let i = 0;
  while (i < inner.length) {
    while (i < inner.length && /[\s,]/.test(inner[i])) i++;
    if (i >= inner.length) break;
    const keyM = /^(?:(['"])([^'"]+)\1|([A-Za-z_$][\w$]*))\s*:\s*/.exec(inner.slice(i));
    if (!keyM) break;
    const fieldName = keyM[2] || keyM[3];
    i += keyM[0].length;
    const ch = inner[i];
    if (ch === "'" || ch === '"' || ch === '`') {
      let j = i + 1;
      while (j < inner.length && inner[j] !== ch) j += inner[j] === '\\' ? 2 : 1;
      const val = inner.slice(i + 1, j);
      fields.push({ name: fieldName, ...ruleToTs(val) });
      i = j + 1;
    } else if (ch === '[') {
      const end = closeAt(inner, i);
      if (end < 0) break;
      const items = [...inner.slice(i + 1, end - 1).matchAll(/(['"`])([^'"`]*)\1/g)].map((m) => m[2]);
      fields.push({ name: fieldName, ...ruleToTs(items.join('|')) });
      i = end;
    } else {
      // Non-literal rule value: skip to next top-level comma
      let depth = 0;
      while (i < inner.length) {
        if ('([{'.includes(inner[i])) depth++;
        else if (')]}'.includes(inner[i])) depth--;
        else if (inner[i] === ',' && depth === 0) break;
        i++;
      }
      fields.push({ name: fieldName, rule: '', required: false, nullable: false, ts: 'unknown' });
    }
  }
  return fields;
}

/* ---------------- static backend scanner ---------------- */

function scanActions(backendDir, base) {
  const actionsDir = path.join(backendDir, 'app', 'Actions');
  if (!isDir(actionsDir)) return [];
  const out = [];
  const files = walkFiles(actionsDir, (n) => /\.(c|m)?[jt]s$/.test(n) && !n.endsWith('.d.ts'));
  for (const file of files) {
    const raw = read(file);
    const code = stripComments(raw);
    const relFromActions = path.relative(actionsDir, file).split(path.sep);
    const groupParts = relFromActions.map((seg, idx) => kebab(idx === relFromActions.length - 1 ? seg.replace(/\.[^.]+$/, '') : seg));
    const group = groupParts.join('/');
    const re = /(?:exports\.([A-Za-z_$][\w$]*)|export\s+const\s+([A-Za-z_$][\w$]*))\s*=\s*action\s*\(/g;
    let m;
    while ((m = re.exec(code))) {
      const name = m[1] || m[2];
      const open = m.index + m[0].length - 1;
      const close = closeAt(code, open);
      if (close < 0) continue;
      const callBody = code.slice(open + 1, close - 1);
      const line = code.slice(0, m.index).split('\n').length;
      let isPublic = false;
      let rules = null;
      const trimmed = callBody.trimStart();
      if (trimmed.startsWith('{')) {
        const optEnd = closeAt(trimmed, 0);
        if (optEnd > 0) {
          const optText = trimmed.slice(0, optEnd);
          isPublic = /\bpublic\s*:\s*true\b/.test(optText);
          const rulesM = /\brules\s*:\s*\{/.exec(optText);
          if (rulesM) {
            const rOpen = rulesM.index + rulesM[0].length - 1;
            const rClose = closeAt(optText, rOpen);
            if (rClose > 0) rules = parseRulesObject(optText.slice(rOpen, rClose));
          }
        }
      }
      // Optional TS return annotation on the handler: async (...): Promise<Post> =>
      let returns = 'unknown';
      const retM = /\)\s*:\s*Promise\s*<([^>]+)>/.exec(callBody);
      if (retM) returns = retM[1].trim();
      out.push({
        key: `${group}/${name}`,
        group,
        groupParts,
        name,
        file: rel(base, file),
        line,
        public: isPublic,
        rules,
        returns,
      });
    }
  }
  return out;
}

function expandApiRoutes(backendDir, base) {
  const routesDir = path.join(backendDir, 'routes');
  if (!isDir(routesDir)) return [];
  const skip = new Set(['channels.js', 'channels.ts', 'console.js', 'console.ts', 'seo.js', 'seo.ts']);
  const files = walkFiles(routesDir, (n) => /\.(c|m)?[jt]s$/.test(n) && !n.endsWith('.d.ts') && !skip.has(n));
  const out = [];
  const seen = new Set();
  const push = (method, uri, file, line, middleware) => {
    const clean = ('/api/' + String(uri || '').replace(/^\/+/, '').replace(/^api\/?/i, '')).replace(/\/+/g, '/');
    const norm = clean.length > 1 ? clean.replace(/\/+$/, '') : clean;
    const key = `${method} ${norm}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ method, path: norm, file, line, middleware: middleware || [] });
  };
  for (const file of files) {
    const entries = readRoutes(read(file), rel(base, file));
    for (const r of entries) {
      const v = r.verb.toLowerCase();
      if (v === 'apiresource' || v === 'resource') {
        const baseUri = r.path.replace(/\/+$/, '');
        const acts = r.actions || ['index', 'store', 'show', 'update', 'destroy'];
        if (acts.includes('index')) push('GET', baseUri, r.file, r.line, r.middleware);
        if (acts.includes('store')) push('POST', baseUri, r.file, r.line, r.middleware);
        if (acts.includes('show')) push('GET', `${baseUri}/:id`, r.file, r.line, r.middleware);
        if (acts.includes('update')) {
          push('PUT', `${baseUri}/:id`, r.file, r.line, r.middleware);
          push('PATCH', `${baseUri}/:id`, r.file, r.line, r.middleware);
        }
        if (acts.includes('destroy')) push('DELETE', `${baseUri}/:id`, r.file, r.line, r.middleware);
      } else if (v === 'any') {
        for (const m of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']) push(m, r.path, r.file, r.line, r.middleware);
      } else if (['get', 'post', 'put', 'patch', 'delete', 'options'].includes(v)) {
        push(v.toUpperCase(), r.path, r.file, r.line, r.middleware);
      }
    }
  }

  // Scripts in server/ answer /api/<their path>: server/time.js → GET /api/time,
  // server/notes/[id].js → /api/notes/:id. They export get/post/put/patch/del, or `handle` for every method.
  const serverDir = path.join(backendDir, 'server');
  if (isDir(serverDir)) {
    const methods = [['get', 'GET'], ['post', 'POST'], ['put', 'PUT'], ['patch', 'PATCH'], ['del', 'DELETE'], ['delete', 'DELETE'], ['options', 'OPTIONS']];
    for (const file of walkFiles(serverDir, (n) => /\.(c|m)?[jt]s$/.test(n) && !n.endsWith('.d.ts'))) {
      const shown = rel(base, file);
      const relPath = path.relative(serverDir, file).split(path.sep).join('/').replace(/\.(c|m)?[jt]s$/, '').replace(/(^|\/)index$/, '');
      const uri = '/' + relPath.replace(/\[\.\.\.(\w+)\]/g, ':$1').replace(/\[(\w+)\]/g, ':$1');
      const code = stripComments(read(file));
      const found = new Set();
      if (/(?:exports|module\.exports)\.handle\b|export\s+(?:const|let|var|function|async\s+function)\s+handle\b|export\s*\{[^}]*\bhandle\b/.test(code)) {
        for (const m of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']) found.add(m);
      }
      for (const [fn, verb] of methods) {
        const re = new RegExp(`(?:exports\\.${fn}\\b|module\\.exports\\s*\\.\\s*${fn}\\b|export\\s+(?:const|let|var|function|async\\s+function)\\s+${fn}\\b|export\\s*\\{[^}]*\\b${fn}\\b)`);
        if (re.test(code)) found.add(verb);
      }
      for (const m of found) push(m, uri, shown, 1, []);
    }
  }

  // A JSON data API (`kreft dev --api db.json`): every array is a collection with REST routes.
  // The file is db.json in the app, or the one named after --api in package.json.
  const dataFiles = new Set();
  const roots = [...new Set([backendDir, base])];
  for (const root of roots) {
    const localData = path.join(root, 'db.json');
    if (fs.existsSync(localData)) dataFiles.add(localData);
    const pkgFile = path.join(root, 'package.json');
    if (!fs.existsSync(pkgFile)) continue;
    try {
      const scripts = Object.values(JSON.parse(read(pkgFile)).scripts || {});
      for (const script of scripts) {
        const m = /--api\s+(\S+)/.exec(String(script));
        if (m && !m[1].startsWith('-')) {
          const file = path.resolve(root, m[1].replace(/^['"]|['"]$/g, ''));
          if (fs.existsSync(file)) dataFiles.add(file);
        }
      }
    } catch (_) { /* an unreadable package.json is checkBackendFile's problem, not the contract's */ }
  }
  for (const file of dataFiles) {
    let data;
    try { data = JSON.parse(read(file)); } catch (_) { continue; }
    for (const key of Object.keys(data)) {
      if (key.startsWith('$') || !Array.isArray(data[key])) continue;
      const collection = key.replace(/^\/+/, '');
      push('GET', collection, rel(base, file), 1, []);
      push('POST', collection, rel(base, file), 1, []);
      push('GET', `${collection}/:id`, rel(base, file), 1, []);
      push('PUT', `${collection}/:id`, rel(base, file), 1, []);
      push('PATCH', `${collection}/:id`, rel(base, file), 1, []);
      push('DELETE', `${collection}/:id`, rel(base, file), 1, []);
    }
  }
  return out;
}

function scanBackend(project = '.') {
  const root = path.resolve(project);
  const lay = require('./layout.js').layout(root);
  const base = lay.split ? lay.project : root;
  const front = lay.frontend;
  const back = lay.split
    ? (lay.backend && lay.backend !== lay.project && isDir(lay.backend) ? lay.backend : null)
    : (isDir(path.join(root, 'app')) || isDir(path.join(root, 'routes')) ? root : null);
  if (!back) {
    return { hasBackend: false, base, frontendDir: front, backendDir: null, actions: [], routes: [], models: [], tables: {} };
  }
  const actions = scanActions(back, base);
  const routes = expandApiRoutes(back, base);
  const tbls = tables(path.join(back, 'database', 'migrations'));
  const mdls = models(path.join(back, 'app', 'Models'), base).map((m) => {
    const cols = tbls[m.table] || [];
    const fields = cols.length
      ? cols.map(columnToTs)
      : [{ name: 'id', ts: 'number' }, ...(m.fillable || []).map((f) => ({ name: f, ts: 'unknown' }))];
    return { ...m, fields };
  });
  return {
    hasBackend: true,
    base,
    frontendDir: front,
    backendDir: back,
    actions,
    routes,
    models: mdls,
    tables: tbls,
  };
}

/* ---------------- .d.ts generator ---------------- */

const safeProp = (k) => (/^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k));

function actionInputType(action) {
  if (!action.rules) return 'Record<string, unknown>';
  if (!action.rules.length) return 'Record<string, never>';
  const props = action.rules.map((f) => `${safeProp(f.name)}${f.required ? '' : '?'}: ${f.ts}`);
  return `{ ${props.join('; ')} }`;
}

function renderActionTree(actions) {
  const root = {};
  for (const a of actions) {
    let cur = root;
    for (const part of a.groupParts) {
      cur[part] = cur[part] || {};
      cur = cur[part];
    }
    cur[a.name] = a;
  }
  const render = (node, indent) => {
    const pad = ' '.repeat(indent);
    const lines = [];
    for (const [k, v] of Object.entries(node)) {
      if (v && v.key && v.file) {
        const input = actionInputType(v);
        const opt = v.rules && v.rules.some((f) => f.required) ? '' : '?';
        lines.push(`${pad}/** ${v.file}:${v.line}${v.public ? ' (public)' : ' (auth)'} */`);
        lines.push(`${pad}${safeProp(k)}(input${opt}: ${input}, options?: Record<string, any>): Promise<${v.returns}>;`);
      } else {
        lines.push(`${pad}${safeProp(k)}: {`);
        lines.push(...render(v, indent + 2));
        lines.push(`${pad}};`);
      }
    }
    return lines;
  };
  return render(root, 2);
}

function generateDts(scan) {
  const lines = [
    '// Generated by `kreft types` from your backend (actions, routes, models, migrations). DO NOT EDIT.',
    '// Re-run `kreft types` after changing backend/app/Actions/, backend/routes/api.js, or migrations.',
    "import type { KreftStatic } from 'kreftjs';",
    '',
  ];

  // Models
  if (scan.models.length) {
    lines.push('export interface KreftModels {');
    for (const m of scan.models) {
      lines.push(`  /** ${m.file} (table: ${m.table}) */`);
      const fields = m.fields.map((f) => `${safeProp(f.name)}: ${f.ts}`).join('; ');
      lines.push(`  ${safeProp(m.name)}: { ${fields} };`);
    }
    lines.push('}', '');
    for (const m of scan.models) {
      lines.push(`export type ${m.name}Model = KreftModels[${JSON.stringify(m.name)}];`);
    }
    lines.push('');
  } else {
    lines.push('export interface KreftModels {}', '');
  }

  // Server Actions
  lines.push('export interface KreftActions {');
  if (scan.actions.length) lines.push(...renderActionTree(scan.actions));
  lines.push('}', '');

  if (scan.actions.length) {
    lines.push('export interface KreftActionMap {');
    for (const a of scan.actions) {
      lines.push(`  ${JSON.stringify(a.key)}: { input: ${actionInputType(a)}; output: ${a.returns} };`);
    }
    lines.push('}');
    lines.push('export type KreftActionName = keyof KreftActionMap;', '');
  } else {
    lines.push('export interface KreftActionMap {}');
    lines.push('export type KreftActionName = string;', '');
  }

  // API Routes
  const byMethod = { GET: [], POST: [], PUT: [], PATCH: [], DELETE: [] };
  for (const r of scan.routes) if (byMethod[r.method]) byMethod[r.method].push(r.path);
  lines.push('export interface KreftApiRoutes {');
  for (const [m, list] of Object.entries(byMethod)) {
    lines.push(`  ${m}: ${list.length ? list.map((p) => JSON.stringify(p)).join(' | ') : 'never'};`);
  }
  lines.push('}');
  lines.push('export type KreftApiPath = KreftApiRoutes[keyof KreftApiRoutes];', '');

  // Augment global Kreftjs & module 'kreftjs'
  lines.push('export type TypedKreftStatic = Omit<KreftStatic, "actions"> & {');
  lines.push('  readonly actions: KreftActions;');
  lines.push('};', '');
  lines.push('declare global {');
  lines.push('  interface Window {');
  lines.push('    Kreftjs: TypedKreftStatic;');
  lines.push('  }');
  lines.push('}', '');
  return lines.join('\n');
}

function syncTypes(project = '.', { out = null, check = false } = {}) {
  const scan = scanBackend(project);
  if (!scan.hasBackend) return { hasBackend: false, file: null, changed: false, scan };
  const target = out ? path.resolve(out) : path.join(scan.frontendDir, 'kreft-api.d.ts');
  const next = generateDts(scan);
  const prev = fs.existsSync(target) ? read(target) : null;
  const changed = prev !== next;
  if (!check && changed) {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, next);
  }
  return { hasBackend: true, file: target, changed, scan };
}

/* ---------------- full-stack static checker (for `kreft check`) ---------------- */

function frontendFiles(front) {
  const out = [];
  const skip = new Set(['node_modules', 'dist', 'deploy', 'src-tauri', 'electron', 'android', 'ios', 'harmony', 'release', 'docs', 'tests']);
  const walk = (d) => {
    let list = [];
    try { list = fs.readdirSync(d, { withFileTypes: true }); } catch (_) { return; }
    for (const e of list) {
      if (e.name.startsWith('.') || e.isSymbolicLink() || skip.has(e.name)) continue;
      const f = path.join(d, e.name);
      if (e.isDirectory()) walk(f);
      else if (/\.(kreft|js|ts|mjs)$/.test(e.name) && !/^(kreftjs(-native)?|playground-runtime)\.(js|mjs)$|\.min\.js$|\.d\.ts$/.test(e.name)) out.push(f);
    }
  };
  walk(front);
  return out;
}

function routeMatches(pattern, actual) {
  const cleanActual = String(actual || '').split(/[?#]/)[0].replace(/\/+$/, '') || '/';
  const patSegs = pattern.split('/').filter(Boolean);
  const actSegs = cleanActual.split('/').filter(Boolean);
  if (patSegs.length !== actSegs.length) return false;
  for (let i = 0; i < patSegs.length; i++) {
    const p = patSegs[i];
    if (p.startsWith(':') || (p.startsWith('{') && p.endsWith('}'))) continue;
    if (p !== actSegs[i]) return false;
  }
  return true;
}

function parseObjectKeys(objLiteral) {
  const inner = objLiteral.slice(1, -1).trim();
  if (!inner) return { keys: [], hasSpread: false };
  const keys = [];
  let hasSpread = false;
  let depth = 0, start = 0;
  const parts = [];
  for (let i = 0; i < inner.length; i++) {
    const c = inner[i];
    if (c === '"' || c === "'" || c === '`') { let j = i + 1; while (j < inner.length && inner[j] !== c) j += inner[j] === '\\' ? 2 : 1; i = j; continue; }
    if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c)) depth--;
    else if (c === ',' && depth === 0) { parts.push(inner.slice(start, i)); start = i + 1; }
  }
  parts.push(inner.slice(start));
  for (const raw of parts) {
    const p = raw.trim();
    if (!p) continue;
    if (p.startsWith('...')) { hasSpread = true; continue; }
    const m = /^(?:(['"])([^'"]+)\1|([A-Za-z_$][\w$]*))\s*(?::|$)/.exec(p);
    if (m) keys.push(m[2] || m[3]);
  }
  return { keys, hasSpread };
}

function fullstackProblems(root, front) {
  const scan = scanBackend(root);
  if (!scan.hasBackend) return [];
  const problems = [];
  const actionMap = new Map(scan.actions.map((a) => [a.key, a]));
  const hasActionsDir = isDir(path.join(scan.backendDir, 'app', 'Actions'));
  const checkActions = scan.actions.length > 0 || hasActionsDir;
  const checkRoutes = scan.routes.length > 0;

  // Security check: flag controllers passing raw req.all() or req.body directly to Model write methods without validation
  const controllersDir = path.join(scan.backendDir, 'app', 'Http', 'Controllers');
  if (isDir(controllersDir)) {
    const rawWriteRe = /\.\s*(?:create|forceCreate|update|fill|forceFill)\s*\(\s*req\s*\.\s*(?:all\s*\(\s*\)|body)\s*\)/g;
    for (const file of walkFiles(controllersDir, (n) => /\.(c|m)?[jt]s$/.test(n) && !n.endsWith('.d.ts'))) {
      const code = stripComments(read(file));
      const shown = rel(root, file);
      let m;
      while ((m = rawWriteRe.exec(code))) {
        problems.push({
          file: shown,
          line: code.slice(0, m.index).split('\n').length,
          kind: 'security',
          message: `Unvalidated input passed directly to ${m[0].trim()} — mass-assignment risk.`,
          fix: 'Validate first with `const data = await req.validate({ ... })` or a FormRequest (`StoreXRequest.validate(req)`), then pass `data`.',
        });
      }
    }
  }

  if (!checkActions && !checkRoutes) return problems;

  for (const file of frontendFiles(front)) {
    const raw = read(file);
    if (!raw || (!/actions\b|action\s*\(|api\s*\.\s*(get|post|put|patch|delete)\s*\(/.test(raw))) continue;
    const code = stripComments(raw);
    const shown = rel(root, file);
    const lineOf = (idx) => code.slice(0, idx).split('\n').length;

    if (checkActions) {
      // 1. Kreftjs.actions.posts.create({ ... }) or Kreftjs.actions.admin['user-roles'].list()
      const chainRe = /\bKreftjs\s*\.\s*actions((?:\s*\.\s*[A-Za-z_$][\w$]*|\s*\[\s*['"][^'"]+['"]\s*\])+)\s*\(/g;
      let m;
      while ((m = chainRe.exec(code))) {
        const segs = [...m[1].matchAll(/\.\s*([A-Za-z_$][\w$]*)|\[\s*['"]([^'"]+)['"]\s*\]/g)].map((x) => x[1] || x[2]);
        if (segs.length < 2) continue;
        const key = [...segs.slice(0, -1).map(kebab), segs[segs.length - 1]].join('/');
        const act = actionMap.get(key);
        const line = lineOf(m.index);
        if (!act) {
          problems.push({
            file: shown, line, kind: 'fullstack',
            message: `Kreftjs.actions.${segs.join('.')} does not match any server action in backend/app/Actions/.`,
            fix: scan.actions.length
              ? `Available actions: ${scan.actions.map((a) => a.key).join(', ')}.`
              : `Create it with: kreft make:action ${segs[0]}`,
          });
          continue;
        }
        // Validate object-literal input against the action's rules
        if (act.rules && act.rules.length) {
          const open = m.index + m[0].length - 1;
          const close = closeAt(code, open);
          if (close > 0) {
            const inner = code.slice(open + 1, close - 1).trim();
            if (!inner) {
              const reqs = act.rules.filter((f) => f.required).map((f) => f.name);
              if (reqs.length) {
                problems.push({
                  file: shown, line, kind: 'fullstack',
                  message: `Server action "${act.key}" requires ${reqs.map((r) => `"${r}"`).join(', ')}, but was called with no arguments.`,
                  fix: `Pass { ${reqs.join(', ')} }. Action defined at ${act.file}:${act.line}.`,
                });
              }
            } else if (inner.startsWith('{')) {
              const objEnd = closeAt(inner, 0);
              if (objEnd > 0) {
                const { keys, hasSpread } = parseObjectKeys(inner.slice(0, objEnd));
                if (!hasSpread) {
                  const ruleNames = new Set(act.rules.map((f) => f.name));
                  const missing = act.rules.filter((f) => f.required && !keys.includes(f.name)).map((f) => f.name);
                  if (missing.length) {
                    problems.push({
                      file: shown, line, kind: 'fullstack',
                      message: `Server action "${act.key}" is missing required field${missing.length === 1 ? '' : 's'}: ${missing.join(', ')}.`,
                      fix: `Include ${missing.join(', ')} in the input object. Action defined at ${act.file}:${act.line}.`,
                    });
                  }
                  const extra = keys.filter((k) => !ruleNames.has(k));
                  if (extra.length) {
                    problems.push({
                      file: shown, line, kind: 'fullstack',
                      message: `Server action "${act.key}" does not accept field${extra.length === 1 ? '' : 's'} ${extra.map((e) => `"${e}"`).join(', ')} (the backend rules will strip ${extra.length === 1 ? 'it' : 'them'}).`,
                      fix: `Allowed fields: ${[...ruleNames].join(', ')}. Action defined at ${act.file}:${act.line}.`,
                    });
                  }
                }
              }
            }
          }
        }
      }

      // 2. Kreftjs.action('posts/create')
      const fnRe = /\bKreftjs\s*\.\s*action\s*\(\s*(['"])([^'"]+)\1\s*\)/g;
      while ((m = fnRe.exec(code))) {
        const key = m[2].replace(/^\/+|\/+$/g, '');
        if (!actionMap.has(key)) {
          problems.push({
            file: shown, line: lineOf(m.index), kind: 'fullstack',
            message: `Kreftjs.action('${m[2]}') does not match any server action in backend/app/Actions/.`,
            fix: scan.actions.length
              ? `Available actions: ${scan.actions.map((a) => a.key).join(', ')}.`
              : 'Create a server action with: kreft make:action <Name>',
          });
        }
      }
    }

    if (checkRoutes) {
      // 3. Static Kreftjs.api.get('/api/...') / post / put / patch / delete
      const apiRe = /\b(?:Kreftjs\s*\.\s*)?api\s*\.\s*(get|post|put|patch|delete)\s*\(\s*(['"])(\/api\/[^'"]+)\2\s*(?:,|\))/g;
      let m;
      while ((m = apiRe.exec(code))) {
        const method = m[1].toUpperCase();
        const url = m[3];
        if (/^\/api\/(?:_actions\/|(?:up|health|login|register|logout|user|csrf-cookie|forgot-password|reset-password)(?:$|[/?#]))/i.test(url)) continue;
        const matchingPath = scan.routes.filter((r) => routeMatches(r.path, url));
        if (!matchingPath.length) {
          problems.push({
            file: shown, line: lineOf(m.index), kind: 'fullstack',
            message: `No backend route matches ${method} ${url}.`,
            fix: `Add Route.${m[1]}('${url.replace(/^\/api/, '')}', …) in backend/routes/api.js, or fix the URL.`,
          });
        } else if (!matchingPath.some((r) => r.method === method)) {
          const methods = [...new Set(matchingPath.map((r) => r.method))].join(', ');
          problems.push({
            file: shown, line: lineOf(m.index), kind: 'fullstack',
            message: `${method} ${url} is not defined on the backend (available: ${methods}).`,
            fix: `Use one of ${methods}, or add Route.${m[1]}('${url.replace(/^\/api/, '')}', …) in backend/routes/api.js.`,
          });
        }
      }
    }
  }
  return problems;
}

/* ---------------- CLI: `kreft types` ---------------- */

function typesCommand(args = []) {
  const json = args.includes('--json');
  const check = args.includes('--check');
  let out = null;
  let folder = '.';
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--out' || args[i] === '-o') out = args[++i];
    else if (!args[i].startsWith('-')) folder = args[i];
  }
  const res = syncTypes(folder, { out, check });
  if (!res.hasBackend) {
    if (json) console.log(JSON.stringify({ ok: true, hasBackend: false, actions: [], routes: [], models: [] }, null, 2));
    else console.log('\n  No backend found in this project — nothing to generate.\n');
    return res;
  }
  const relFile = rel(res.scan.base, res.file);
  if (json) {
    console.log(JSON.stringify({
      ok: !check || !res.changed,
      file: relFile,
      changed: res.changed,
      actions: res.scan.actions.map((a) => ({ key: a.key, public: a.public, rules: a.rules, returns: a.returns, at: `${a.file}:${a.line}` })),
      routes: res.scan.routes.map((r) => `${r.method} ${r.path}`),
      models: res.scan.models.map((m) => ({ name: m.name, table: m.table, fields: m.fields })),
    }, null, 2));
  } else if (check) {
    if (res.changed) {
      console.error(`\n  ${relFile} is out of date. Run: kreft types\n`);
      process.exitCode = 1;
    } else {
      console.log(`\n  ${relFile} is up to date (${res.scan.actions.length} actions, ${res.scan.routes.length} routes, ${res.scan.models.length} models).\n`);
    }
    return res;
  } else {
    console.log(`\n  ${res.changed ? 'Wrote' : 'Up to date'}: ${relFile} (${res.scan.actions.length} actions, ${res.scan.routes.length} routes, ${res.scan.models.length} models).\n`);
  }
  if (check && res.changed) process.exitCode = 1;
  return res;
}

module.exports = {
  scanBackend,
  parseRulesObject,
  ruleToTs,
  generateDts,
  syncTypes,
  fullstackProblems,
  typesCommand,
};
