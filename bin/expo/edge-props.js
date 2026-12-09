'use strict';
/**
 * The props each native Edge component takes, read from its function in edge-native-*.js
 * (`export function EdgeTextInput({ label = '', value = '', … })`), so the list cannot drift from the code.
 * compile-view.js uses it to report a prop the component does not have, such as `border` on a component
 * without one, instead of the app ignoring it without a word.
 */
const fs = require('fs');
const path = require('path');

const SOURCES = ['edge-native-template.js', 'edge-native-layout.js', 'edge-native-controls.js'];

// What every component accepts from React, or Kreft passes itself.
const ALWAYS = new Set(['key', 'style', 'className', 'children', 'testID', 'nativeID', 'accessibilityLabel', 'accessibilityHint', 'accessibilityRole']);

let cache = null;

// the names in `{ a = 1, b, c: alias = [] }`: a, b, c
function destructuredNames(params) {
  const names = [];
  let depth = 0;
  let quote = '';
  let part = '';
  const flush = () => {
    const m = part.trim().match(/^([A-Za-z_$][\w$]*)/);
    if (m) names.push(m[1]);
    part = '';
  };
  for (let i = 0; i < params.length; i++) {
    const c = params[i];
    if (quote) { part += c; if (c === '\\') part += params[++i] || ''; else if (c === quote) quote = ''; continue; }
    if (c === '"' || c === "'" || c === '`') { quote = c; part += c; continue; }
    if ('([{'.includes(c)) depth++;
    if (')]}'.includes(c)) depth--;
    if (c === ',' && depth === 0) { flush(); continue; }
    part += c;
  }
  flush();
  return names;
}

// Map of component name → Set of its props (and the aliases: EdgeInput is EdgeTextInput)
function edgeProps() {
  if (cache) return cache;
  cache = new Map();
  const aliases = [];
  for (const file of SOURCES) {
    const text = fs.readFileSync(path.join(__dirname, file), 'utf8');
    for (const m of text.matchAll(/export function (Edge\w+)\(\{/g)) {
      let depth = 1;
      let i = m.index + m[0].length;
      const start = i;
      for (; i < text.length && depth > 0; i++) {
        if (text[i] === '{') depth++;
        else if (text[i] === '}') depth--;
      }
      cache.set(m[1], new Set(destructuredNames(text.slice(start, i - 1))));
    }
    for (const m of text.matchAll(/export const (Edge\w+) = (Edge\w+);/g)) aliases.push([m[1], m[2]]);
  }
  for (const [alias, real] of aliases) if (cache.has(real)) cache.set(alias, cache.get(real));
  return cache;
}

// the closest prop name, for "did you mean …?" (iconsize → iconSize, borderColour → borderColor)
function closest(name, props) {
  const lower = name.toLowerCase().replace(/[-_]/g, '');
  let best = null;
  let bestScore = Infinity;
  for (const p of props) {
    const score = distance(lower, p.toLowerCase());
    if (score < bestScore) { best = p; bestScore = score; }
  }
  return bestScore <= Math.max(2, Math.floor(name.length / 4)) ? best : null;
}
function distance(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const keep = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = keep;
    }
  }
  return row[b.length];
}

/**
 * The message for a prop `component` does not take on Expo, or null when it takes it.
 * tag is the tag as written (<edge-text-input>), prop the name the attribute became (border, onSelect).
 */
function unknownPropMessage(component, tag, prop) {
  const props = edgeProps().get(component);
  if (!props || ALWAYS.has(prop) || props.has(prop)) return null;
  const guess = closest(prop, props);
  const list = [...props].sort();
  const hint = guess ? ` Did you mean ${guess}?` : (list.length <= 20 ? ` Its props: ${list.join(', ')}.` : '');
  return `<${tag}> has no "${prop}" on Expo, so it is ignored.${hint}`;
}

module.exports = { edgeProps, unknownPropMessage, destructuredNames };
