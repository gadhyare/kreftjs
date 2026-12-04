/*
 * Compiles the script section of a .kreft file into Hermes-safe JavaScript for React Native / Expo.
 *
 * Unlike the browser runtime, React Native runs in strict mode where `with ($scope)` is a syntax error.
 * Instead, this compiler collects every declared state, derive, action, prop, load, and saved name,
 * then rewrites bare references to them into `$.name` using a scanner that skips strings, comments,
 * property accesses (`obj.count`), and object keys (`{ count: 1 }`).
 */
'use strict';

const Kreftjs = require('../../kreftjs.js');

const { splitKreft, stripTypeScript } = Kreftjs.__internal;

const IDENT_RE = /^[A-Za-z_$][\w$]*$/;

// Keywords that declare reactive bindings on `$` inside a `.kreft` component script.
const HELPER_CALL_RE = /\$h\.(state|derive|action|load|saved|session|query|use|shared|receive)\(\s*(["'])([^"']+)\2/g;

// Browser-only APIs that do not exist in React Native and should be flagged during Expo builds.
const WEB_ONLY_PATTERNS = [
  { pattern: /\bdocument\s*\./, label: 'document.* (no DOM in React Native)' },
  { pattern: /\bwindow\.localStorage\b/, label: 'window.localStorage (use `saved` state instead)' },
  { pattern: /\bwindow\.sessionStorage\b/, label: 'window.sessionStorage (use `saved` or `state` instead)' },
  { pattern: /\bwindow\.addEventListener\b/, label: 'window.addEventListener (use React Native / Expo APIs)' },
  { pattern: /\binnerHTML\b/, label: 'innerHTML (no HTML DOM in React Native)' },
];

/**
 * Skips a JS string literal, template literal, or comment starting at `index`.
 * Returns the index immediately after the literal, or -1 if `index` is not a literal start.
 */
function skipToken(source, index) {
  const ch = source[index];
  const next = source[index + 1];

  if (ch === '/' && next === '/') {
    const end = source.indexOf('\n', index + 2);
    return end < 0 ? source.length : end + 1;
  }
  if (ch === '/' && next === '*') {
    const end = source.indexOf('*/', index + 2);
    return end < 0 ? source.length : end + 2;
  }
  if (ch === "'" || ch === '"') {
    let cursor = index + 1;
    while (cursor < source.length) {
      if (source[cursor] === '\\') { cursor += 2; continue; }
      if (source[cursor] === ch) return cursor + 1;
      cursor++;
    }
    return source.length;
  }
  return -1;
}

/**
 * Checks whether an identifier at `[start, end)` is a declaration name (`function add`, `const x`),
 * a property access (`obj.count`), or an object literal key (`{ count: 1 }`).
 */
function isNonReferenceIdent(source, start, end) {
  let prev = start - 1;
  while (prev >= 0 && /\s/.test(source[prev])) prev--;
  // Single dot (`obj.count`) is a property access; spread (`...items`) is a scope reference.
  if (prev >= 0 && source[prev] === '.' && source[prev - 1] !== '.') return true;

  // Skip declaration keywords immediately preceding the identifier: `function add()`, `const x = 1`.
  const before = source.slice(Math.max(0, prev - 12), prev + 1);
  if (/\b(?:function|const|let|var|class)$/.test(before)) return true;

  let next = end;
  while (next < source.length && /\s/.test(source[next])) next++;
  if (source[next] !== ':' || source[next + 1] === ':') return false;

  // Distinguish `{ key: value }` from `cond ? a : b` by checking the preceding punctuation.
  if (prev < 0) return false;
  return source[prev] === '{' || source[prev] === ',';
}

/**
 * Checks whether an identifier at `[start, end)` is an ES6 object literal shorthand property
 * like `{ id: 1, size, qty }` so it can be expanded to `size: $.size` instead of invalid `{ $.size }`.
 */
function isObjectShorthand(source, start, end) {
  let prev = start - 1;
  while (prev >= 0 && /\s/.test(source[prev])) prev--;
  if (prev < 0 || (source[prev] !== '{' && source[prev] !== ',')) return false;

  let next = end;
  while (next < source.length && /\s/.test(source[next])) next++;
  if (source[next] !== ',' && source[next] !== '}') return false;

  // Walk backwards to find the nearest enclosing unclosed `{`, `[`, or `(`.
  let depth = 0;
  for (let k = prev; k >= 0; k--) {
    const ch = source[k];
    if (ch === '}' || ch === ']' || ch === ')') depth++;
    else if (ch === '{' || ch === '[' || ch === '(') {
      if (depth === 0) return ch === '{';
      depth--;
    }
  }
  return false;
}

/**
 * Rewrites bare references to identifiers in `scopeNames` into `$.<name>`.
 * Leaves strings, comments, property accesses (`a.b`), object keys (`{ a: 1 }`),
 * and `localNames` (e.g., loop variables or function parameters) untouched.
 */
function rewriteScopeIdentifiers(code, scopeNames, localNames = new Set()) {
  if (!code || scopeNames.size === 0) return code;

  let out = '';
  let i = 0;

  while (i < code.length) {
    // Handle template literals while still rewriting `${ ... }` interpolations inside them.
    if (code[i] === '`') {
      const tpl = rewriteTemplateLiteral(code, i, scopeNames, localNames);
      out += tpl.text;
      i = tpl.end;
      continue;
    }

    const afterLit = skipToken(code, i);
    if (afterLit >= 0) {
      out += code.slice(i, afterLit);
      i = afterLit;
      continue;
    }

    if (/[A-Za-z_$]/.test(code[i])) {
      let end = i + 1;
      while (end < code.length && /[\w$]/.test(code[end])) end++;
      const ident = code.slice(i, end);

      if (scopeNames.has(ident) && !localNames.has(ident) && !isNonReferenceIdent(code, i, end)) {
        out += isObjectShorthand(code, i, end) ? `${ident}: $.${ident}` : `$.${ident}`;
      } else {
        out += ident;
      }
      i = end;
      continue;
    }

    out += code[i];
    i++;
  }

  return out;
}

/**
 * Rewrites identifiers inside `${...}` expressions within a JS template literal.
 */
function rewriteTemplateLiteral(code, start, scopeNames, localNames) {
  let out = '`';
  let i = start + 1;

  while (i < code.length) {
    if (code[i] === '\\') {
      out += code.slice(i, i + 2);
      i += 2;
      continue;
    }
    if (code[i] === '`') {
      out += '`';
      return { text: out, end: i + 1 };
    }
    if (code[i] === '$' && code[i + 1] === '{') {
      const exprStart = i + 2;
      let depth = 1;
      let cursor = exprStart;
      while (cursor < code.length && depth > 0) {
        const afterLit = skipToken(code, cursor);
        if (afterLit >= 0) { cursor = afterLit; continue; }
        if (code[cursor] === '{') depth++;
        else if (code[cursor] === '}') depth--;
        cursor++;
      }
      const exprBody = code.slice(exprStart, cursor - 1);
      out += '${' + rewriteScopeIdentifiers(exprBody, scopeNames, localNames) + '}';
      i = cursor;
      continue;
    }
    out += code[i];
    i++;
  }

  return { text: out, end: code.length };
}

/**
 * Collects all scope names declared in the parsed Kreft script (`state`, `derive`, `action`, `prop`, etc.).
 */
function collectScopeNames(parts) {
  const names = new Set();

  for (const propName of Object.keys(parts.props || {})) {
    if (IDENT_RE.test(propName)) names.add(propName);
  }

  HELPER_CALL_RE.lastIndex = 0;
  let match;
  while ((match = HELPER_CALL_RE.exec(parts.code || '')) !== null) {
    if (IDENT_RE.test(match[3])) names.add(match[3]);
  }

  return names;
}

/**
 * Scans raw script code for browser-only DOM APIs that will fail under React Native.
 */
function detectWebOnlyApis(code, fileLabel) {
  const warnings = [];
  if (!code) return warnings;

  for (const { pattern, label } of WEB_ONLY_PATTERNS) {
    if (pattern.test(code)) {
      warnings.push(`${fileLabel}: uses ${label}`);
    }
  }
  return warnings;
}

/**
 * Compiles a `.kreft` file's script block into Hermes-safe setup code and metadata.
 */
function compileScript(source, fileLabel = 'Component.kreft') {
  const parts = splitKreft(source, fileLabel);
  const scopeNames = collectScopeNames(parts);
  const warnings = detectWebOnlyApis(parts.code, fileLabel);

  // Rewrite references inside the generated `$h.*(...)` statements so they read/write `$`.
  // Local parameter names like `value`, `old` in watch callbacks are preserved.
  const rewrittenBody = rewriteScopeIdentifiers(parts.code || '', scopeNames);

  const propDefaults = {};
  for (const [propName, rawDefault] of Object.entries(parts.props || {})) {
    propDefaults[propName] = rawDefault == null ? 'undefined' : stripTypeScript(String(rawDefault));
  }

  return {
    name: parts.name,
    template: parts.template || '',
    styles: parts.styles || [],
    imports: parts.imports || [],
    props: propDefaults,
    events: parts.events || [],
    layout: parts.layout,
    title: parts.title,
    middleware: parts.middleware,
    scopeNames,
    setupBody: rewrittenBody,
    warnings,
  };
}

module.exports = {
  compileScript,
  rewriteScopeIdentifiers,
  detectWebOnlyApis,
};
