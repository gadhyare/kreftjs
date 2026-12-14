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
const HELPER_CALL_RE = /\$h\.(state|derive|action|load|saved|session|secure|query|use|shared|receive)\(\s*(["'])([^"']+)\2/g;

// `$h.secure("token", () => (''), "auth.token")`, as the parser writes `secure token = '' as 'auth.token'`.
const SECURE_CALL_RE = /\$h\.secure\(\s*"([^"]+)",[\s\S]*?,\s*(null|"(?:[^"\\]|\\.)*")\);/g;
// The characters expo-secure-store accepts in a key.
const SECURE_KEY_RE = /^[A-Za-z0-9._-]+$/;
// `saved token = …` keeps a secret in AsyncStorage, which is not encrypted.
const SECRET_NAME_RE = /^(?:token|accessToken|access_token|refreshToken|refresh_token|authToken|apiKey|api_key|secret|clientSecret|password|passcode|pin|privateKey)$/i;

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

const IDENT_START = /[A-Za-z_$]/;
const IDENT_PART = /[\w$]/;
// After these words a `/` starts a regex literal, not a division.
const REGEX_AFTER_WORDS = new Set(['return', 'typeof', 'case', 'in', 'of', 'new', 'delete', 'void', 'throw', 'else', 'do', 'await', 'yield']);
// `word (…) {` with these words is a statement, not a method; `catch (e) {` is a binding like a parameter list.
const STATEMENT_WORDS = new Set(['if', 'for', 'while', 'switch', 'with', 'return', 'typeof', 'await', 'new', 'in', 'of', 'do', 'else']);

function readIdent(code, i) {
  let end = i + 1;
  while (end < code.length && IDENT_PART.test(code[end])) end++;
  return end;
}

function skipSpace(code, i) {
  while (i < code.length && /\s/.test(code[i])) i++;
  return i;
}

// Is a `/` at this point a regex literal? Decided from the code before it, as a tokenizer does.
function startsRegex(code, i) {
  if (code[i] !== '/' || code[i + 1] === '/' || code[i + 1] === '*') return false;
  let p = i - 1;
  while (p >= 0 && /\s/.test(code[p])) p--;
  if (p < 0) return true;
  if (IDENT_PART.test(code[p])) {
    let s = p;
    while (s > 0 && IDENT_PART.test(code[s - 1])) s--;
    return REGEX_AFTER_WORDS.has(code.slice(s, p + 1));
  }
  return '(,=:[!&|?{};+-*%<>~^'.includes(code[p]);
}

function skipRegex(code, i) {
  let cursor = i + 1;
  let inClass = false;
  while (cursor < code.length && code[cursor] !== '\n') {
    const ch = code[cursor];
    if (ch === '\\') { cursor += 2; continue; }
    if (ch === '[') inClass = true;
    else if (ch === ']') inClass = false;
    else if (ch === '/' && !inClass) { cursor++; break; }
    cursor++;
  }
  while (cursor < code.length && /[a-z]/i.test(code[cursor])) cursor++;
  return cursor;
}

function skipTemplate(code, i) {
  let cursor = i + 1;
  while (cursor < code.length) {
    if (code[cursor] === '\\') { cursor += 2; continue; }
    if (code[cursor] === '`') return cursor + 1;
    if (code[cursor] === '$' && code[cursor + 1] === '{') { cursor = matchClose(code, cursor + 1) + 1; continue; }
    cursor++;
  }
  return code.length;
}

// Index of the bracket that closes the one at `open`, skipping strings, comments, templates and regexes.
function matchClose(code, open) {
  const pairs = { '(': ')', '[': ']', '{': '}' };
  const stack = [pairs[code[open]]];
  let i = open + 1;
  while (i < code.length) {
    const ch = code[i];
    const lit = skipToken(code, i);
    if (lit >= 0) { i = lit; continue; }
    if (ch === '`') { i = skipTemplate(code, i); continue; }
    if (startsRegex(code, i)) { i = skipRegex(code, i); continue; }
    if (pairs[ch]) stack.push(pairs[ch]);
    else if (ch === ')' || ch === ']' || ch === '}') {
      stack.pop();
      if (stack.length === 0) return i;
    }
    i++;
  }
  return code.length - 1;
}

// The end of an arrow's expression body: the first `,` `;` or unmatched closing bracket at its own depth.
function expressionEnd(code, start) {
  let i = start;
  while (i < code.length) {
    const ch = code[i];
    const lit = skipToken(code, i);
    if (lit >= 0) { i = lit; continue; }
    if (ch === '`') { i = skipTemplate(code, i); continue; }
    if (startsRegex(code, i)) { i = skipRegex(code, i); continue; }
    if (ch === '(' || ch === '[' || ch === '{') { i = matchClose(code, i) + 1; continue; }
    if (ch === ',' || ch === ';' || ch === ')' || ch === ']' || ch === '}') return i;
    i++;
  }
  return code.length;
}

// Splits a parameter list (or a destructuring pattern) at its top-level commas.
function splitTopLevel(text) {
  const parts = [];
  let start = 0;
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    const lit = skipToken(text, i);
    if (lit >= 0) { i = lit; continue; }
    if (ch === '`') { i = skipTemplate(text, i); continue; }
    if (ch === '(' || ch === '[' || ch === '{') { i = matchClose(text, i) + 1; continue; }
    if (ch === ',') { parts.push(text.slice(start, i)); start = i + 1; }
    i++;
  }
  parts.push(text.slice(start));
  return parts;
}

// The top-level `=` of a parameter (`n = 1`), or -1.
function defaultIndex(param) {
  let i = 0;
  while (i < param.length) {
    const ch = param[i];
    const lit = skipToken(param, i);
    if (lit >= 0) { i = lit; continue; }
    if (ch === '(' || ch === '[' || ch === '{') { i = matchClose(param, i) + 1; continue; }
    if (ch === '=' && param[i + 1] !== '=' && param[i + 1] !== '>' && !'=!<>'.includes(param[i - 1])) return i;
    i++;
  }
  return -1;
}

// The names a binding pattern declares: `a`, `{ a, b: c }` (a and c), `[x, ...rest]`, defaults left out.
function bindingNames(pattern) {
  const names = [];
  const p = pattern.trim();
  if (!p) return names;
  if (p[0] === '{' || p[0] === '[') {
    const inner = p.slice(1, matchClose(p, 0));
    for (let part of splitTopLevel(inner)) {
      const eq = defaultIndex(part);
      if (eq >= 0) part = part.slice(0, eq);
      part = part.trim().replace(/^\.\.\./, '');
      if (p[0] === '{') {
        const colon = part.indexOf(':');
        names.push(...bindingNames(colon >= 0 ? part.slice(colon + 1) : part));
      } else {
        names.push(...bindingNames(part));
      }
    }
    return names;
  }
  const m = p.replace(/^\.\.\./, '').match(/^[A-Za-z_$][\w$]*/);
  if (m) names.push(m[0]);
  return names;
}

function paramNames(params) {
  const names = [];
  for (const param of splitTopLevel(params)) {
    const eq = defaultIndex(param);
    names.push(...bindingNames(eq >= 0 ? param.slice(0, eq) : param));
  }
  return names;
}

// Parameters stay as written; only their default values are rewritten (they read the outer scope).
function rewriteParams(params, scopeNames, localNames) {
  return splitTopLevel(params).map((param) => {
    const eq = defaultIndex(param);
    if (eq < 0) return param;
    return param.slice(0, eq + 1) + rewriteCode(param.slice(eq + 1), scopeNames, localNames);
  }).join(',');
}

// A function's body with its own names: parameters shadow state of the same name (`action rename(title)`).
function rewriteFunction(code, parenOpen, scopeNames, localNames) {
  const parenClose = matchClose(code, parenOpen);
  const params = code.slice(parenOpen + 1, parenClose);
  const inner = new Set(localNames);
  for (const n of paramNames(params)) inner.add(n);
  let cursor = skipSpace(code, parenClose + 1);
  let between = code.slice(parenClose + 1, cursor);
  if (code.startsWith('=>', cursor)) {
    const afterArrow = skipSpace(code, cursor + 2);
    between += code.slice(cursor, afterArrow);
    cursor = afterArrow;
  }
  const end = code[cursor] === '{' ? matchClose(code, cursor) + 1 : expressionEnd(code, cursor);
  const head = '(' + rewriteParams(params, scopeNames, localNames) + ')' + between;
  return { text: head + rewriteCode(code.slice(cursor, end), scopeNames, inner), end };
}

/**
 * Rewrites bare references to identifiers in `scopeNames` into `$.<name>`.
 * Leaves strings, comments, regexes, property accesses (`a.b`), object keys (`{ a: 1 }`), and names that are
 * local where they are used untouched: `localNames` (loop variables), function and arrow parameters, and
 * names declared with const / let / var / function inside a function body.
 */
function rewriteScopeIdentifiers(code, scopeNames, localNames = new Set()) {
  if (!code || scopeNames.size === 0) return code;
  return rewriteCode(code, scopeNames, new Set(localNames));
}

function rewriteCode(code, scopeNames, localNames) {
  let out = '';
  let i = 0;

  while (i < code.length) {
    const ch = code[i];
    // Handle template literals while still rewriting `${ ... }` interpolations inside them.
    if (ch === '`') {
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

    if (startsRegex(code, i)) {
      const end = skipRegex(code, i);
      out += code.slice(i, end);
      i = end;
      continue;
    }

    if (ch === '(') {
      const close = matchClose(code, i);
      const after = skipSpace(code, close + 1);
      const before = code.slice(Math.max(0, i - 80), i);
      const word = (before.match(/([A-Za-z_$][\w$]*)\s*$/) || [])[1];
      const isArrow = code.startsWith('=>', after);
      const isFunction = /\bfunction\s*\*?\s*(?:[A-Za-z_$][\w$]*)?\s*$/.test(before);
      // `name(…) {`: a method or `catch (e) {`, but not `if (…) {` or `for (…) {`.
      const isMethod = code[after] === '{' && word && !STATEMENT_WORDS.has(word) && !/\.\s*[A-Za-z_$][\w$]*\s*$/.test(before);
      if (isArrow || isFunction || isMethod) {
        const fn = rewriteFunction(code, i, scopeNames, localNames);
        out += fn.text;
        i = fn.end;
        continue;
      }
      out += ch;
      i++;
      continue;
    }

    if (IDENT_START.test(ch) && (i === 0 || !IDENT_PART.test(code[i - 1]))) {
      const end = readIdent(code, i);
      const ident = code.slice(i, end);
      const afterIdent = skipSpace(code, end);

      // `x => …`: a one-parameter arrow (not `obj.x`).
      if (code.startsWith('=>', afterIdent) && code[i - 1] !== '.') {
        const afterArrow = skipSpace(code, afterIdent + 2);
        const bodyEnd = code[afterArrow] === '{' ? matchClose(code, afterArrow) + 1 : expressionEnd(code, afterArrow);
        const inner = new Set(localNames);
        inner.add(ident);
        out += code.slice(i, afterArrow) + rewriteCode(code.slice(afterArrow, bodyEnd), scopeNames, inner);
        i = bodyEnd;
        continue;
      }

      // `const title = …` inside a function: from here on, `title` is that local, not the state.
      if ((ident === 'const' || ident === 'let' || ident === 'var') && afterIdent < code.length) {
        if (code[afterIdent] === '{' || code[afterIdent] === '[') {
          const close = matchClose(code, afterIdent);
          for (const n of bindingNames(code.slice(afterIdent, close + 1))) localNames.add(n);
          out += code.slice(i, close + 1);
          i = close + 1;
          continue;
        }
        if (IDENT_START.test(code[afterIdent])) {
          const nameEnd = readIdent(code, afterIdent);
          localNames.add(code.slice(afterIdent, nameEnd));
          out += code.slice(i, nameEnd);
          i = nameEnd;
          continue;
        }
      }
      if (ident === 'function' && IDENT_START.test(code[afterIdent] || '')) {
        const nameEnd = readIdent(code, afterIdent);
        localNames.add(code.slice(afterIdent, nameEnd));
      }

      if (scopeNames.has(ident) && !localNames.has(ident) && !isNonReferenceIdent(code, i, end)) {
        out += isObjectShorthand(code, i, end) ? `${ident}: $.${ident}` : `$.${ident}`;
      } else {
        out += ident;
      }
      i = end;
      continue;
    }

    out += ch;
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
      const close = matchClose(code, i + 1);
      out += '${' + rewriteCode(code.slice(i + 2, close), scopeNames, new Set(localNames)) + '}';
      i = close + 1;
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
 * The Keychain / Keystore keys of the `secure` values in a component: `<Component>.<name>`, or the key
 * after `as`. A key the Keychain would refuse stops the build here, with a fix (the caller adds the file).
 */
function collectSecureKeys(code, componentName) {
  const keys = [];
  SECURE_CALL_RE.lastIndex = 0;
  let match;
  while ((match = SECURE_CALL_RE.exec(code || '')) !== null) {
    const name = match[1];
    const key = match[2] === 'null' ? componentName + '.' + name : JSON.parse(match[2]);
    if (!SECURE_KEY_RE.test(key)) {
      const suggestion = key.replace(/[^A-Za-z0-9._-]+/g, '-');
      throw new Error(`secure ${name} is kept under the key "${key}", but the Keychain accepts only letters, `
        + `digits, ".", "-" and "_". Give it a key: secure ${name} = … as '${suggestion}'`);
    }
    keys.push(key);
  }
  return keys;
}

/**
 * Warns when a value that looks like a secret is kept with `saved`, which writes it unencrypted.
 */
function detectSavedSecrets(code, fileLabel) {
  const warnings = [];
  const savedRe = /\$h\.saved\(\s*"([^"]+)"/g;
  let match;
  while ((match = savedRe.exec(code || '')) !== null) {
    if (!SECRET_NAME_RE.test(match[1])) continue;
    warnings.push(`${fileLabel}: saved ${match[1]} is written to AsyncStorage, which is not encrypted. `
      + `Keep a secret in the Keychain / Keystore with: secure ${match[1]} = …`);
  }
  return warnings;
}

/**
 * Compiles a `.kreft` file's script block into Hermes-safe setup code and metadata.
 */
// Names a screen's script may use that belong to the screen: stopped or aborted when it goes away (ownedGlobals in
// bin/expo/runtime-template.js, as "ownership" in kreftjs.js for the browser).
const OWNED_NAMES = [
  'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'requestAnimationFrame', 'cancelAnimationFrame',
  'fetch', 'api', 'WebSocket',
];

/**
 * The line that puts the screen's own versions in place of the global names the script uses:
 *   const { setInterval, fetch } = $h.own;
 * A name the script declares itself (`const fetch = …`) or only reads as a property (`window.setTimeout`) is left out.
 * Returns '' when the script uses none.
 */
function ownedNamesLine(code) {
  // Quoted text and comments do not count: '/api/users' does not use api. (A `template` may hold code, so it stays.)
  code = String(code).replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\/|'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"/g, '""');
  const used = OWNED_NAMES.filter((name) => {
    const usedHere = new RegExp(`(^|[^\\w$.])${name}(?![\\w$])`).test(code);
    const declaredHere = new RegExp(`\\b(?:const|let|var|function|class)\\s+${name}(?![\\w$])`).test(code);
    return usedHere && !declaredHere;
  });
  return used.length ? `const { ${used.join(', ')} } = $h.own;` : '';
}

function compileScript(source, fileLabel = 'Component.kreft') {
  const parts = splitKreft(source, fileLabel);
  const scopeNames = collectScopeNames(parts);
  const warnings = [...detectWebOnlyApis(parts.code, fileLabel), ...detectSavedSecrets(parts.code, fileLabel)];
  const componentName = parts.name || 'app';
  const secureKeys = collectSecureKeys(parts.code, componentName);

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
    secureKeys,
    setupBody: rewrittenBody,
    rawCode: parts.code || '',
    warnings,
  };
}

module.exports = {
  compileScript,
  ownedNamesLine,
  rewriteScopeIdentifiers,
  detectWebOnlyApis,
  collectSecureKeys,
};
