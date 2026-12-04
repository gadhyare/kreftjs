/*
 * kreft mobile:components [word] [--json]
 *
 * Every edge component this project has, in plain English: what it is for, the props it takes (with their defaults),
 * the events it sends and the slots it fills — plus the everyday words it answers to (value, open, look, mixed).
 * A person reads it to decide what to write; an AI agent reads --json to know the kit without guessing.
 *
 * The kit is read from frontend/components/edge of the current app. Run inside the Kreft framework itself, or before
 * `kreft mobile:ui`, it reads the templates instead, so the command never answers with nothing.
 */
const fs = require('fs');
const path = require('path');

// keep in step with PLAIN_PROP_ALIASES in kreftjs.js (test/mobile-ui.test.js checks that it is)
const ALIASES = { value: 'modelValue', open: 'modelValue', look: 'variant', mixed: 'indeterminate' };

const kebab = (name) => name.replace(/\.kreft$/, '').replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();

function cleanComment(text) {
  return String(text || '')
    .split('\n')
    .map((line) => line.replace(/\s+$/, '').trim())
    .filter(Boolean);
}

// the first sentence of the header comment: what the element is for, without the example that follows it
function firstSentence(text) {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  const clean = t.split(/<| e\.g\./i)[0].trim(); // drop the example that often follows
  const sentences = clean.match(/[^.!?]+[.!?]+/g) || [clean];
  let out = (sentences[0] || '').trim();
  // "Space." alone says too little: take the next sentence too
  if (out.length < 20 && sentences[1]) out = (out + ' ' + sentences[1].trim()).replace(/\s+/g, ' ');
  return out.replace(/[:,-]\s*$/, '').trim();
}

function parseComponent(file) {
  const src = fs.readFileSync(file, 'utf8');
  const comment = cleanComment((/<!--([\s\S]*?)-->/.exec(src) || [])[1]);
  const prose = comment.filter((line) => line[0] !== '<' && !/^(prop|event)\b/.test(line));
  const props = [];
  const reProp = /^prop\s+([A-Za-z_$][\w$]*)\s*(?::([^=]*))?(?:=\s*(.*))?$/gm;
  let m;
  while ((m = reProp.exec(src))) props.push({ name: m[1], type: (m[2] || '').trim() || null, default: m[3] === undefined ? null : m[3].trim() });
  const events = [];
  for (const e of src.matchAll(/^event\s+([\w:]+)/gm)) events.push(e[1]);
  const slots = [];
  for (const s of src.matchAll(/<slot(?:\s+name="([^"]+)")?/g)) slots.push(s[1] || 'default');
  const names = props.map((p) => p.name);
  const plain = Object.keys(ALIASES).filter((alias) => names.includes(ALIASES[alias]));
  return {
    tag: kebab(path.basename(file)),
    summary: firstSentence(prose[0]),
    doc: prose.join(' '),
    props,
    events: [...new Set(events)],
    slots: [...new Set(slots)],
    glass: names.includes('glass') || src.includes('edge-glass'),
    plain,
  };
}

function edgeDirFor(appDir) {
  const lay = require('./layout.js').layout(appDir);
  const inApp = path.join(lay.frontend, 'components', 'edge');
  if (fs.existsSync(inApp)) return { dir: inApp, where: 'frontend/components/edge' };
  const inKit = path.join(__dirname, '..', 'templates', 'mobile', 'edge');
  if (fs.existsSync(inKit)) return { dir: inKit, where: 'the Kreft mobile kit (templates/mobile/edge)' };
  return null;
}

function run(args = []) {
  const appFlag = args.indexOf('--app');
  const appDir = appFlag >= 0 && args[appFlag + 1] ? path.resolve(args[appFlag + 1]) : process.cwd();
  const json = args.includes('--json');
  const word = args.find((a, i) => !a.startsWith('-') && args[i - 1] !== '--app');

  const found = edgeDirFor(appDir);
  if (!found) {
    console.error(`\n  No edge components here. Run this inside an app with a phone kit, or add one:\n      kreft mobile:ui\n`);
    process.exit(1);
  }

  let components = fs.readdirSync(found.dir)
    .filter((f) => /^Edge\w+\.kreft$/.test(f))
    .sort()
    .map((f) => parseComponent(path.join(found.dir, f)));

  if (word) {
    const w = word.toLowerCase();
    components = components.filter((c) => (c.tag + ' ' + c.doc).toLowerCase().includes(w));
  }

  if (json) {
    console.log(JSON.stringify({ where: found.where, count: components.length, aliases: ALIASES, components }, null, 2));
    return;
  }

  const short = (text, n) => (text.length > n ? text.slice(0, n - 1).trimEnd() + '…' : text);
  console.log(`\n  ${components.length} edge component${components.length === 1 ? '' : 's'} · ${found.where}\n`);
  for (const c of components) {
    console.log(`  ${c.tag.padEnd(22)} ${short(c.summary, 66).padEnd(68)}${c.glass ? 'glass' : ''}`);
  }
  console.log(`
  Everyday words: ${Object.entries(ALIASES).map(([a, t]) => `${a} → ${t}`).join(', ')}
  "kreft mobile:components --json" prints every prop, default, event and slot. "kreft mobile:components card" finds one.`);
}

module.exports = { run, parseComponent, edgeDirFor, ALIASES };
