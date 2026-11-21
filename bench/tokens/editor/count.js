#!/usr/bin/env node
'use strict';
/*
 * The same small code editor in Kreft, Next.js and Nuxt.
 * Counts code tokens (comments left out), characters without indentation, and an estimate of model tokens.
 *
 *   node bench/tokens/editor/count.js
 *   node bench/tokens/editor/count.js --json
 */
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const SPEC = JSON.parse(fs.readFileSync(path.join(ROOT, 'parts.json'), 'utf8'));
const TOKEN = /\{\/\*[\s\S]*?\*\/\}|\/\*[\s\S]*?\*\/|\/\/[^\n]*|<!--[\s\S]*?-->|[A-Za-z_$][\w$]*|\d+(?:\.\d+)?|'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`|=>|===|!==|==|!=|<=|>=|&&|\|\||\?\.|\.\.\.|\+\+|--|[^\s\w]/g;
const COMMENT = /^(?:\/\/|<!--|\{?\/\*)/;

function filesIn(dir, base = dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    return e.isDirectory() ? filesIn(full, base) : [path.relative(base, full).split(path.sep).join('/')];
  }).sort();
}
function partOf(rel) {
  const keys = Object.keys(SPEC.kreft).filter((k) => rel === k || (k.endsWith('/') && rel.startsWith(k)));
  return keys.length ? SPEC.kreft[keys.sort((a, b) => b.length - a.length)[0]] : null;
}
function measure(framework, map) {
  const dir = path.join(ROOT, framework);
  const parts = Object.fromEntries(SPEC.parts.map((p) => [p, 0]));
  let chars = 0, lines = 0;
  const files = filesIn(dir);
  for (const rel of files) {
    const part = map(rel);
    if (!part || !(part in parts)) throw new Error(`${framework}/${rel}: no part in parts.json`);
    const text = fs.readFileSync(path.join(dir, rel), 'utf8');
    for (const [t] of text.matchAll(TOKEN)) {
      if (COMMENT.test(t)) continue;
      parts[part]++;
    }
    const code = text.split('\n').map((l) => l.trim()).filter(Boolean);
    chars += code.join('\n').length;
    lines += code.length;
  }
  return { parts, tokens: Object.values(parts).reduce((a, b) => a + b, 0), chars, lines, estimate: Math.round(chars / 4), files: files.length };
}

const results = {
  kreft: measure('kreft', partOf),
  next: measure('next', (rel) => SPEC.next[rel] || (rel.startsWith('app/') ? 'page' : null)),
  nuxt: measure('nuxt', (rel) => SPEC.nuxt[rel] || (rel.startsWith('app/assets/css/') ? 'styles' : rel === 'nuxt.config.js' ? 'config' : null)),
};
const LABEL = { kreft: 'Kreft', next: 'Next.js', nuxt: 'Nuxt' };
if (process.argv.includes('--json')) { console.log(JSON.stringify(results, null, 2)); process.exit(0); }
console.log('\nA small code editor: code tokens per part (lower is less for an AI agent to write and read)\n');
console.log('| Part | Kreft | Next.js | Nuxt |');
console.log('|---|---:|---:|---:|');
for (const p of SPEC.parts) console.log(`| ${p} | ${results.kreft.parts[p]} | ${results.next.parts[p]} | ${results.nuxt.parts[p]} |`);
console.log(`| **Total** | **${results.kreft.tokens}** | **${results.next.tokens}** | **${results.nuxt.tokens}** |`);
console.log(`| Files | ${results.kreft.files} | ${results.next.files} | ${results.nuxt.files} |`);
console.log(`| Lines | ${results.kreft.lines} | ${results.next.lines} | ${results.nuxt.lines} |`);
console.log(`| Model tokens (estimate: characters / 4) | ${results.kreft.estimate} | ${results.next.estimate} | ${results.nuxt.estimate} |`);
console.log('\nKreft ' + (results.kreft.tokens / results.next.tokens).toFixed(2) + '× Next.js code tokens; Nuxt ' + (results.nuxt.tokens / results.kreft.tokens).toFixed(2) + '× Kreft\'s.\n');
