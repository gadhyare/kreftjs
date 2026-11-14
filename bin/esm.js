'use strict';
/*
 * kreftjs.mjs: the same runtime as kreftjs.js, as an ES module, so bundlers and browsers can
 *   import Kreftjs, { state, app, router } from 'kreftjs'
 * It is generated from kreftjs.js (one source of truth) and checked by test/esm.test.js:
 *   node bin/esm.js          write kreftjs.mjs and the named exports in kreftjs.d.ts (and its template copy)
 *   node bin/esm.js --check  fail when either is out of date
 *
 * The module still sets window.Kreftjs (built .kreft files and Vite apps use it), and when kreftjs.js was already loaded
 * with a <script> tag it reuses that copy instead of starting a second one: two copies would not share their state.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'kreftjs.js');
const MJS = path.join(ROOT, 'kreftjs.mjs');
const DTS = path.join(ROOT, 'kreftjs.d.ts');
const DTS_COPY = path.join(ROOT, 'templates', 'app', 'frontend', 'kreftjs.d.ts'); // new apps get the same file
const BEGIN = '// ---- named exports (written by bin/esm.js) ----';
const END = '// ---- end of named exports ----';
const RESERVED = new Set('break case catch class const continue debugger default delete do else enum export extends false finally for function if import in instanceof new null return super switch this throw true try typeof var void while with yield let static implements interface package private protected public await'.split(' '));

// the public names: own data properties of the runtime object, valid identifiers, not the internal __ ones
function names() {
  delete require.cache[require.resolve(SRC)];
  const K = require(SRC);
  return Object.getOwnPropertyNames(K).filter((k) => {
    const d = Object.getOwnPropertyDescriptor(K, k);
    return d.enumerable && 'value' in d && /^[A-Za-z_$][\w$]*$/.test(k) && !k.startsWith('__') && !RESERVED.has(k);
  }).sort();
}

function moduleText() {
  const CJS = "  if (typeof module !== 'undefined' && module.exports) module.exports = Kreftjs;\n";
  const src = fs.readFileSync(SRC, 'utf8');
  if (!src.includes(CJS)) throw Error('kreftjs.js: the module.exports line was not found');
  const list = names();
  return `// kreftjs.mjs: generated from kreftjs.js by bin/esm.js. Do not edit; edit kreftjs.js and run: node bin/esm.js
if (!(globalThis.Kreftjs && globalThis.Kreftjs.__internal)) {
${src.replace(CJS, '').trimEnd()}
}
const Kreftjs = globalThis.Kreftjs;
export default Kreftjs;
export const {
${list.map((k) => `  ${k},`).join('\n')}
} = Kreftjs;
`;
}

function typesText(current) {
  const list = names();
  const block = `${BEGIN}
// import { state, app } from 'kreftjs' (each one is the same as Kreftjs.<name>)
type KreftExport<N extends string> = N extends keyof KreftStatic ? KreftStatic[N] : unknown
${list.map((k) => `export declare const ${k}: KreftExport<'${k}'>`).join('\n')}
${END}`;
  const i = current.indexOf(BEGIN), j = current.indexOf(END);
  if (i !== -1 && j !== -1) return current.slice(0, i) + block + current.slice(j + END.length);
  const anchor = 'export default Kreftjs\n';
  if (!current.includes(anchor)) throw Error('kreftjs.d.ts: "export default Kreftjs" not found');
  return current.replace(anchor, `${anchor}\n${block}\n`);
}

function run(check) {
  const wantMjs = moduleText();
  const dts = fs.readFileSync(DTS, 'utf8');
  const wantDts = typesText(dts);
  const stale = [];
  if (!fs.existsSync(MJS) || fs.readFileSync(MJS, 'utf8') !== wantMjs) stale.push('kreftjs.mjs');
  if (dts !== wantDts) stale.push('kreftjs.d.ts');
  if (!fs.existsSync(DTS_COPY) || fs.readFileSync(DTS_COPY, 'utf8') !== wantDts) stale.push('templates/app/frontend/kreftjs.d.ts');
  if (check) return stale;
  if (stale.includes('kreftjs.mjs')) fs.writeFileSync(MJS, wantMjs);
  if (stale.includes('kreftjs.d.ts')) fs.writeFileSync(DTS, wantDts);
  if (stale.includes('templates/app/frontend/kreftjs.d.ts')) fs.writeFileSync(DTS_COPY, wantDts);
  return stale;
}

if (require.main === module) {
  const check = process.argv.includes('--check');
  const stale = run(check);
  if (check && stale.length) { console.error(`Out of date: ${stale.join(', ')}. Run: node bin/esm.js`); process.exit(1); }
  console.log(stale.length ? `${check ? 'Out of date' : 'Wrote'}: ${stale.join(', ')}` : 'kreftjs.mjs and kreftjs.d.ts are up to date');
}

module.exports = { run, names, moduleText };
