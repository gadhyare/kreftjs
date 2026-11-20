#!/usr/bin/env node
'use strict';
/*
 * How much code the same apps take in Kreft and in other frameworks: what an AI agent writes, and reads back.
 *
 *   node bench/tokens/count.js            the tables
 *   node bench/tokens/count.js --json     the same as JSON
 *
 * apps/       small components in Kreft, React, Vue and Svelte: one folder per framework, its files counted together.
 * fullstack/  whole features (database, API, pages, auth) in Kreft, Next.js and Nuxt: every file under each framework's
 *             folder, split into parts (auth, migration, model, API, pages, filters…) by the app's parts.json.
 *
 * Counted: code tokens (names, numbers, strings, operators and brackets, the way a parser splits code, comments left out;
 * a close stand-in for what a model reads), characters without indentation, and lines with something on them.
 * An estimate of model tokens is characters / 4. No tokenizer of a model company is used: the counts can be checked by anyone.
 */
const fs = require('fs');
const path = require('path');

const APPS = path.join(__dirname, 'apps');
const FULLSTACK = path.join(__dirname, 'fullstack');
const FRAMEWORKS = ['kreft', 'react', 'vue', 'svelte'];
const LABEL = { kreft: 'Kreft', react: 'React', vue: 'Vue', svelte: 'Svelte', next: 'Next.js', nuxt: 'Nuxt' };
const TOKEN = /\{\/\*[\s\S]*?\*\/\}|\/\*[\s\S]*?\*\/|\/\/[^\n]*|<!--[\s\S]*?-->|[A-Za-z_$][\w$]*|\d+(?:\.\d+)?|'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`|=>|===|!==|==|!=|<=|>=|&&|\|\||\?\.|\.\.\.|\+\+|--|[^\s\w]/g;
const COMMENT = /^(?:\/\/|<!--|\{?\/\*)/;
// a comment that starts a piece of another part (`part: filters`) or ends it (`/part`)
const MARK = /^(?:\/\/|<!--|\{?\/\*)\s*(?:(\/part)\b|part:\s*([\w-]+))/;

function measureText(text) {
  const code = text.split('\n').map((l) => l.trim()).filter(Boolean);
  return { tokens: (text.match(TOKEN) || []).filter((t) => !COMMENT.test(t)).length, chars: code.join('\n').length, lines: code.length };
}

function measure(dir) {
  let tokens = 0, chars = 0, lines = 0;
  for (const f of fs.readdirSync(dir).sort()) {
    const m = measureText(fs.readFileSync(path.join(dir, f), 'utf8'));
    tokens += m.tokens; chars += m.chars; lines += m.lines;
  }
  return { tokens, chars, lines, estimate: Math.round(chars / 4) };
}

function filesIn(dir, base = dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    return e.isDirectory() ? filesIn(full, base) : [path.relative(base, full).split(path.sep).join('/')];
  }).sort();
}

// the part of a file: the longest path in the map that is the file or a folder holding it
function partOf(map, rel) {
  const keys = Object.keys(map).filter((k) => rel === k || (k.endsWith('/') && rel.startsWith(k)));
  return keys.length ? map[keys.sort((a, b) => b.length - a.length)[0]] : null;
}

function measureParts(dir, map, parts, where) {
  const byPart = Object.fromEntries(parts.map((p) => [p, 0]));
  const files = filesIn(dir);
  let chars = 0, lines = 0;
  for (const rel of files) {
    const own = partOf(map, rel);
    if (!own) throw new Error(`${where}/${rel}: no part in parts.json`);
    const text = fs.readFileSync(path.join(dir, rel), 'utf8');
    let part = own;
    for (const [t] of text.matchAll(TOKEN)) {
      const mark = COMMENT.test(t) && t.match(MARK);
      if (mark) part = mark[1] ? own : mark[2];
      if (COMMENT.test(t)) continue;
      if (!(part in byPart)) throw new Error(`${where}/${rel}: unknown part "${part}"`);
      byPart[part]++;
    }
    const m = measureText(text);
    chars += m.chars; lines += m.lines;
  }
  const tokens = Object.values(byPart).reduce((a, b) => a + b, 0);
  return { parts: byPart, tokens, chars, lines, estimate: Math.round(chars / 4), files: files.length };
}

const apps = fs.readdirSync(APPS).filter((d) => fs.statSync(path.join(APPS, d)).isDirectory()).sort();
const rows = apps.map((app) => ({ app, ...Object.fromEntries(FRAMEWORKS.map((fw) => [fw, measure(path.join(APPS, app, fw))])) }));
const total = Object.fromEntries(FRAMEWORKS.map((fw) => [fw, ['tokens', 'chars', 'lines', 'estimate'].reduce((o, k) => ({ ...o, [k]: rows.reduce((s, r) => s + r[fw][k], 0) }), {})]));

const fullstack = (fs.existsSync(FULLSTACK) ? fs.readdirSync(FULLSTACK) : []).filter((d) => fs.existsSync(path.join(FULLSTACK, d, 'parts.json'))).sort().map((app) => {
  const spec = JSON.parse(fs.readFileSync(path.join(FULLSTACK, app, 'parts.json'), 'utf8'));
  const frameworks = Object.keys(spec).filter((k) => k !== 'parts' && k !== 'note');
  return { app, frameworks, parts: spec.parts, ...Object.fromEntries(frameworks.map((fw) => [fw, measureParts(path.join(FULLSTACK, app, fw), spec[fw], spec.parts, `${app}/${fw}`)])) };
});

if (process.argv.includes('--json')) { console.log(JSON.stringify({ rows, total, fullstack }, null, 2)); process.exit(0); }

const times = (fws, t, base) => fws.filter((fw) => fw !== 'kreft').map((fw) => `${LABEL[fw]}: ${(t(fw) / t('kreft')).toFixed(2)}× Kreft's code tokens`).join('  ·  ');

console.log('\nCode tokens per app (lower is less for an AI agent to write and read)\n');
console.log('| App | Kreft | React | Vue | Svelte |');
console.log('|---|---:|---:|---:|---:|');
for (const r of rows) console.log(`| ${r.app.replace(/^\d+-/, '')} | ${FRAMEWORKS.map((fw) => r[fw].tokens).join(' | ')} |`);
console.log(`| **Total** | **${FRAMEWORKS.map((fw) => total[fw].tokens).join('** | **')}** |`);
console.log(`| Lines | ${FRAMEWORKS.map((fw) => total[fw].lines).join(' | ')} |`);
console.log(`| Model tokens (estimate: characters / 4) | ${FRAMEWORKS.map((fw) => total[fw].estimate).join(' | ')} |`);
console.log('\n' + times(FRAMEWORKS, (fw) => total[fw].tokens) + '\n');

for (const f of fullstack) {
  const fws = f.frameworks;
  console.log(`\nFull app: ${f.app} (fullstack/${f.app}), code tokens per part\n`);
  console.log(`| Part | ${fws.map((fw) => LABEL[fw] || fw).join(' | ')} |`);
  console.log(`|---|${fws.map(() => '---:').join('|')}|`);
  for (const p of f.parts) console.log(`| ${p} | ${fws.map((fw) => f[fw].parts[p]).join(' | ')} |`);
  console.log(`| **Total** | **${fws.map((fw) => f[fw].tokens).join('** | **')}** |`);
  console.log(`| Files | ${fws.map((fw) => f[fw].files).join(' | ')} |`);
  console.log(`| Lines | ${fws.map((fw) => f[fw].lines).join(' | ')} |`);
  console.log(`| Model tokens (estimate: characters / 4) | ${fws.map((fw) => f[fw].estimate).join(' | ')} |`);
  console.log('\n' + times(fws, (fw) => f[fw].tokens) + '\n');
}
