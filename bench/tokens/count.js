#!/usr/bin/env node
'use strict';
/*
 * How much code the same small apps take in Kreft, React, Vue and Svelte: what an AI agent writes, and reads back.
 *
 *   node bench/tokens/count.js            a table per app and the totals
 *   node bench/tokens/count.js --json     the same as JSON
 *
 * Counted per app (all its files): code tokens (names, numbers, strings, operators and brackets, the way a parser splits
 * code; a close stand-in for what a model reads), characters without indentation, and lines with something on them.
 * An estimate of model tokens is characters / 4. No tokenizer of a model company is used: the counts can be checked by anyone.
 */
const fs = require('fs');
const path = require('path');

const APPS = path.join(__dirname, 'apps');
const FRAMEWORKS = ['kreft', 'react', 'vue', 'svelte'];
const TOKEN = /\/\/[^\n]*|<!--[\s\S]*?-->|[A-Za-z_$][\w$]*|\d+(?:\.\d+)?|'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`|=>|===|!==|==|!=|<=|>=|&&|\|\||\?\.|\.\.\.|\+\+|--|[^\s\w]/g;

function measure(dir) {
  let tokens = 0, chars = 0, lines = 0;
  for (const f of fs.readdirSync(dir).sort()) {
    const text = fs.readFileSync(path.join(dir, f), 'utf8');
    tokens += (text.match(TOKEN) || []).filter((t) => !t.startsWith('//') && !t.startsWith('<!--')).length;
    const code = text.split('\n').map((l) => l.trim()).filter(Boolean);
    lines += code.length;
    chars += code.join('\n').length;
  }
  return { tokens, chars, lines, estimate: Math.round(chars / 4) };
}

const apps = fs.readdirSync(APPS).filter((d) => fs.statSync(path.join(APPS, d)).isDirectory()).sort();
const rows = apps.map((app) => ({ app, ...Object.fromEntries(FRAMEWORKS.map((fw) => [fw, measure(path.join(APPS, app, fw))])) }));
const total = Object.fromEntries(FRAMEWORKS.map((fw) => [fw, ['tokens', 'chars', 'lines', 'estimate'].reduce((o, k) => ({ ...o, [k]: rows.reduce((s, r) => s + r[fw][k], 0) }), {})]));

if (process.argv.includes('--json')) { console.log(JSON.stringify({ rows, total }, null, 2)); process.exit(0); }

console.log('\nCode tokens per app (lower is less for an AI agent to write and read)\n');
console.log('| App | Kreft | React | Vue | Svelte |');
console.log('|---|---:|---:|---:|---:|');
for (const r of rows) console.log(`| ${r.app.replace(/^\d+-/, '')} | ${FRAMEWORKS.map((fw) => r[fw].tokens).join(' | ')} |`);
console.log(`| **Total** | **${FRAMEWORKS.map((fw) => total[fw].tokens).join('** | **')}** |`);
console.log(`| Lines | ${FRAMEWORKS.map((fw) => total[fw].lines).join(' | ')} |`);
console.log(`| Model tokens (estimate: characters / 4) | ${FRAMEWORKS.map((fw) => total[fw].estimate).join(' | ')} |`);
console.log('\n' + FRAMEWORKS.filter((fw) => fw !== 'kreft').map((fw) => `${fw}: ${(total[fw].tokens / total.kreft.tokens).toFixed(2)}× Kreft's code tokens`).join('  ·  ') + '\n');
