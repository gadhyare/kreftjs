#!/usr/bin/env node
'use strict';
/*
 * The same small mobile app in Kreft (kreft build --target expo) and in React Native with Expo Router.
 * Counts code tokens (comments left out), characters without indentation, lines, and an estimate of model tokens,
 * the same way as bench/tokens/count.js.
 *
 *   node bench/tokens/expo/count.js
 *   node bench/tokens/expo/count.js --json
 */
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const SPEC = JSON.parse(fs.readFileSync(path.join(ROOT, 'parts.json'), 'utf8'));
const FRAMEWORKS = ['kreft', 'react-native'];
const LABEL = { kreft: 'Kreft', 'react-native': 'React Native' };
const TOKEN = /\{\/\*[\s\S]*?\*\/\}|\/\*[\s\S]*?\*\/|\/\/[^\n]*|<!--[\s\S]*?-->|[A-Za-z_$][\w$]*|\d+(?:\.\d+)?|'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`|=>|===|!==|==|!=|<=|>=|&&|\|\||\?\.|\.\.\.|\+\+|--|[^\s\w]/g;
const COMMENT = /^(?:\/\/|<!--|\{?\/\*)/;

function filesIn(dir, base = dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    return e.isDirectory() ? filesIn(full, base) : [path.relative(base, full).split(path.sep).join('/')];
  }).sort();
}

function measure(framework) {
  const dir = path.join(ROOT, framework);
  const parts = Object.fromEntries(SPEC.parts.map((p) => [p, 0]));
  let chars = 0, lines = 0;
  const files = filesIn(dir);
  for (const rel of files) {
    const part = SPEC[framework][rel];
    if (!part || !(part in parts)) throw new Error(`${framework}/${rel}: no part in parts.json`);
    const text = fs.readFileSync(path.join(dir, rel), 'utf8');
    for (const [t] of text.matchAll(TOKEN)) if (!COMMENT.test(t)) parts[part]++;
    const code = text.split('\n').map((l) => l.trim()).filter(Boolean);
    chars += code.join('\n').length;
    lines += code.length;
  }
  return { parts, tokens: Object.values(parts).reduce((a, b) => a + b, 0), chars, lines, estimate: Math.round(chars / 4), files: files.length };
}

const results = Object.fromEntries(FRAMEWORKS.map((fw) => [fw, measure(fw)]));
if (process.argv.includes('--json')) {
  console.log(JSON.stringify(results, null, 2));
  process.exit(0);
}

const k = results.kreft, rn = results['react-native'];
console.log('\nA small mobile app: code tokens per part (lower is less for an AI agent to write and read)\n');
console.log(`| Part | ${LABEL.kreft} | ${LABEL['react-native']} |`);
console.log('|---|---:|---:|');
for (const p of SPEC.parts) console.log(`| ${p} | ${k.parts[p]} | ${rn.parts[p]} |`);
console.log(`| **Total** | **${k.tokens}** | **${rn.tokens}** |`);
console.log(`| Files | ${k.files} | ${rn.files} |`);
console.log(`| Lines | ${k.lines} | ${rn.lines} |`);
console.log(`| Characters | ${k.chars} | ${rn.chars} |`);
console.log(`| Model tokens (chars / 4) | ${k.estimate} | ${rn.estimate} |`);
console.log(`\nReact Native takes ${(rn.tokens / k.tokens).toFixed(2)} times Kreft's code tokens.\n`);
