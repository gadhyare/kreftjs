/*
 * Compiles CSS blocks from `<style>` in a .kreft file into React Native `StyleSheet.create(...)`.
 *
 * React Native supports Flexbox and a well-defined subset of CSS properties.
 * Unsupported web-only features (CSS Grid, `position: fixed`, `:hover`, `calc()`) are skipped
 * with clear warnings so developers and AI agents know what to adjust.
 */
'use strict';

const UNIT_PX_RE = /^(-?(?:\d+(?:\.\d+)?|\.\d+))px$/i;
const UNIT_REM_RE = /^(-?(?:\d+(?:\.\d+)?|\.\d+))rem$/i;
const UNIT_EM_RE = /^(-?(?:\d+(?:\.\d+)?|\.\d+))em$/i;
const NUMBER_RE = /^-?(?:\d+(?:\.\d+)?|\.\d+)$/;

// Properties that strictly require a numeric Double in React Native Android/iOS.
const NUMERIC_ONLY_PROPS = new Set([
  'letterSpacing', 'fontSize', 'lineHeight', 'opacity', 'zIndex', 'elevation',
  'borderWidth', 'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth',
  'borderRadius', 'borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomLeftRadius', 'borderBottomRightRadius',
  'gap', 'rowGap', 'columnGap', 'flex', 'flexGrow', 'flexShrink', 'aspectRatio', 'shadowOpacity', 'shadowRadius',
]);

// CSS properties that map cleanly to React Native numeric or string values.
const DIRECT_PROPS = new Set([
  'flex', 'flexDirection', 'flexWrap', 'flexGrow', 'flexShrink', 'flexBasis',
  'justifyContent', 'alignItems', 'alignSelf', 'alignContent',
  'width', 'height', 'minWidth', 'minHeight', 'maxWidth', 'maxHeight',
  'margin', 'marginTop', 'marginRight', 'marginBottom', 'marginLeft', 'marginHorizontal', 'marginVertical',
  'padding', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'paddingHorizontal', 'paddingVertical',
  'gap', 'rowGap', 'columnGap',
  'position', 'top', 'right', 'bottom', 'left', 'zIndex', 'overflow', 'display', 'opacity',
  'backgroundColor', 'color', 'fontSize', 'fontWeight', 'fontStyle', 'fontFamily',
  'lineHeight', 'letterSpacing', 'textAlign', 'textTransform', 'textDecorationLine',
  'borderWidth', 'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth',
  'borderColor', 'borderTopColor', 'borderRightColor', 'borderBottomColor', 'borderLeftColor',
  'borderRadius', 'borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomLeftRadius', 'borderBottomRightRadius',
  'borderStyle', 'aspectRatio', 'elevation',
  'shadowColor', 'shadowOpacity', 'shadowRadius',
]);

const UNSUPPORTED_VALUES = [
  { prop: 'display', value: 'grid', message: 'display: grid is not supported in React Native (use flexbox)' },
  { prop: 'display', value: 'inline-block', message: 'display: inline-block is not supported in React Native (use flexDirection: "row")' },
  { prop: 'position', value: 'fixed', message: 'position: fixed is not supported in React Native (use absolute or EdgeTabBar)' },
  { prop: 'position', value: 'sticky', message: 'position: sticky is not supported in React Native' },
];

const IGNORED_WEB_PROPS = new Set([
  'cursor', 'userSelect', 'boxSizing', 'transition', 'animation', 'outline', 'listStyle', 'appearance',
]);

function toCamelCase(cssProp) {
  return cssProp.trim().toLowerCase().replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
}

function parseValue(rawValue, camelProp) {
  const val = rawValue.trim().replace(/\s*!important$/i, '');

  // fontWeight must be a string in React Native ('700', 'bold', etc.).
  if (camelProp === 'fontWeight') return val;

  const px = val.match(UNIT_PX_RE);
  if (px) return Number(px[1]);

  const rem = val.match(UNIT_REM_RE);
  if (rem) return Math.round(Number(rem[1]) * 16);

  const em = val.match(UNIT_EM_RE);
  if (em) return Math.round(Number(em[1]) * 16);

  if (NUMBER_RE.test(val)) return Number(val);
  return val;
}

/**
 * Expands 2-, 3-, or 4-value shorthand `margin` / `padding` into RN properties.
 */
function expandBoxShorthand(prefix, rawValue) {
  const parts = rawValue.trim().split(/\s+/);
  if (parts.length === 1) return { [prefix]: parseValue(parts[0], prefix) };
  if (parts.length === 2) {
    return {
      [`${prefix}Vertical`]: parseValue(parts[0], prefix),
      [`${prefix}Horizontal`]: parseValue(parts[1], prefix),
    };
  }
  if (parts.length === 3) {
    return {
      [`${prefix}Top`]: parseValue(parts[0], prefix),
      [`${prefix}Horizontal`]: parseValue(parts[1], prefix),
      [`${prefix}Bottom`]: parseValue(parts[2], prefix),
    };
  }
  if (parts.length === 4) {
    return {
      [`${prefix}Top`]: parseValue(parts[0], prefix),
      [`${prefix}Right`]: parseValue(parts[1], prefix),
      [`${prefix}Bottom`]: parseValue(parts[2], prefix),
      [`${prefix}Left`]: parseValue(parts[3], prefix),
    };
  }
  return {};
}

/**
 * Expands `border: 1px solid #ccc` into `{ borderWidth, borderStyle, borderColor }`.
 */
function expandBorderShorthand(rawValue) {
  const trimmed = rawValue.trim();
  if (trimmed === 'none') return { borderWidth: 0 };
  const result = {};
  // Keep `rgba(r, g, b, a)` / `rgb(...)` together instead of splitting on internal spaces.
  const parts = trimmed.match(/rgba?\([^)]+\)|[^\s]+/g) || [];
  for (const part of parts) {
    if (UNIT_PX_RE.test(part) || NUMBER_RE.test(part)) {
      result.borderWidth = parseValue(part, 'borderWidth');
    } else if (/^(solid|dotted|dashed)$/i.test(part)) {
      result.borderStyle = part.toLowerCase();
    } else if (part !== 'none') {
      result.borderColor = part;
    }
  }
  return result;
}

/**
 * Extracts `:root` CSS custom properties (`--foo: #fff`) and resolves nested `var(--bar)`.
 */
function extractCssVars(cssText) {
  const vars = {};
  const cleaned = (cssText || '').replace(/\/\*[\s\S]*?\*\//g, '');
  // Only read top-level `:root` / light theme blocks (skip `@media (prefers-color-scheme: dark)` and `[data-theme="dark"]`).
  const withoutMedia = cleaned.replace(/@media[^{]*\{[\s\S]*?\}\s*\}/g, '');
  let pos = 0;

  while (pos < withoutMedia.length) {
    const open = withoutMedia.indexOf('{', pos);
    if (open < 0) break;
    let depth = 1;
    let cursor = open + 1;
    while (cursor < withoutMedia.length && depth > 0) {
      if (withoutMedia[cursor] === '{') depth++;
      else if (withoutMedia[cursor] === '}') depth--;
      cursor++;
    }
    const sel = withoutMedia.slice(pos, open).trim();
    const body = withoutMedia.slice(open + 1, cursor - 1);
    pos = cursor;

    if (!sel.includes(':root') || sel.includes('dark')) continue;
    // A line without its ";" is read as if it had one (themeWarnings reports it), so the next token is not lost.
    for (const decl of body.split(';').flatMap((d) => d.split(/\n(?=\s*--[\w-]+\s*:)/))) {
      const colon = decl.indexOf(':');
      if (colon < 0) continue;
      const name = decl.slice(0, colon).trim();
      const value = decl.slice(colon + 1).trim();
      if (name.startsWith('--') && value) vars[name] = value;
    }
  }

  // Resolve chained `var(--a)` inside `--b`.
  for (let pass = 0; pass < 4; pass++) {
    for (const [k, v] of Object.entries(vars)) {
      vars[k] = resolveVarsInValue(v, vars);
    }
  }
  return vars;
}

function resolveVarsInValue(rawVal, vars) {
  if (!rawVal || !rawVal.includes('var(')) return rawVal;
  return rawVal.replace(/var\(\s*(--[\w-]+)\s*(?:,\s*([^)]+))?\)/g, (full, name, fallback) => {
    if (vars && Object.prototype.hasOwnProperty.call(vars, name)) return vars[name];
    if (fallback !== undefined) return fallback.trim();
    return full;
  });
}

/**
 * Parses a CSS declaration block (`color: red; padding: 8px 16px;`) into a React Native style object.
 */
function parseDeclarations(body, fileLabel, selector, warnings, cssVars = {}) {
  const style = {};
  const declarations = body.split(';');
  let hasAnimation = false;
  let hasFlex = false;
  let hasFlexDir = false;

  for (const rawDecl of declarations) {
    const colon = rawDecl.indexOf(':');
    if (colon < 0) continue;

    const rawProp = rawDecl.slice(0, colon).trim();
    const rawVal = resolveVarsInValue(rawDecl.slice(colon + 1).trim(), cssVars);
    if (!rawProp || !rawVal || rawProp.startsWith('--')) continue;

    if (/\bcalc\s*\(/i.test(rawVal) || /\bvar\s*\(/i.test(rawVal)) {
      warnings.push(`${fileLabel}: "${selector}" uses CSS function "${rawVal}" which is not supported in React Native`);
      continue;
    }

    const camel = toCamelCase(rawProp);
    if (camel === 'animation') { hasAnimation = true; continue; }
    if (IGNORED_WEB_PROPS.has(camel)) continue;

    const bad = UNSUPPORTED_VALUES.find((u) => u.prop === camel && u.value === rawVal.toLowerCase());
    if (bad) {
      warnings.push(`${fileLabel}: "${selector}" — ${bad.message}`);
      continue;
    }

    if (camel === 'display' && rawVal.toLowerCase() === 'flex') {
      hasFlex = true;
      continue;
    }
    if (camel === 'flexDirection') hasFlexDir = true;

    if (camel === 'inset') {
      const v = parseValue(rawVal, 'top');
      style.top = v; style.right = v; style.bottom = v; style.left = v;
      continue;
    }
    if (camel === 'background') {
      if (!/gradient|url\(/i.test(rawVal)) {
        style.backgroundColor = rawVal;
      } else {
        const rgbaMatch = rawVal.match(/rgba?\([^)]+\)|#[0-9a-fA-F]{3,8}/);
        if (rgbaMatch) style.backgroundColor = rgbaMatch[0];
      }
      continue;
    }
    if (camel === 'padding' || camel === 'margin') {
      Object.assign(style, expandBoxShorthand(camel, rawVal));
      continue;
    }
    if (camel === 'border') {
      Object.assign(style, expandBorderShorthand(rawVal));
      continue;
    }
    if (camel === 'textDecoration') {
      style.textDecorationLine = rawVal;
      continue;
    }

    if (DIRECT_PROPS.has(camel)) {
      const parsed = parseValue(rawVal, camel);
      if (NUMERIC_ONLY_PROPS.has(camel) && typeof parsed !== 'number') continue;
      style[camel] = parsed;
    }
  }

  // CSS `display: flex` defaults to `row`, whereas React Native `View` defaults to `column`.
  if (hasFlex && !hasFlexDir) style.flexDirection = 'row';
  // CSS unitless `line-height: 1.5` is a multiplier, whereas React Native expects pixels.
  if (typeof style.lineHeight === 'number' && style.lineHeight > 0 && style.lineHeight < 4) {
    style.lineHeight = Math.round(style.lineHeight * (style.fontSize || 15));
  }
  // Drop `opacity: 0` from CSS keyframe-animated rules so elements stay visible without CSS animations.
  if (hasAnimation && style.opacity === 0) delete style.opacity;

  return style;
}

/**
 * Converts a CSS selector like `.card-title`, `.cat-pill.active`, or `button` into a safe StyleSheet key.
 */
function selectorToStyleKey(selector) {
  const clean = selector.trim();
  if (/^\.[A-Za-z_][\w-]*$/.test(clean)) return clean.slice(1);
  if (/^\.[A-Za-z_][\w-]*\.[A-Za-z_][\w-]*$/.test(clean)) return clean.slice(1);
  if (/^[A-Za-z][A-Za-z0-9]*$/.test(clean)) return `__tag_${clean.toLowerCase()}`;
  return null;
}

/**
 * Compiles an array of `{ css, scoped }` style blocks from a `.kreft` file into a StyleSheet map.
 */
function compileStyles(styleBlocks, fileLabel = 'Component.kreft', cssVars = {}) {
  const styles = {};
  const warnings = [];

  for (const block of styleBlocks || []) {
    const cleaned = (block.css || '').replace(/\/\*[\s\S]*?\*\//g, '');
    const mergedVars = Object.assign({}, cssVars, extractCssVars(cleaned));
    let pos = 0;

    while (pos < cleaned.length) {
      const open = cleaned.indexOf('{', pos);
      if (open < 0) break;

      let depth = 1;
      let cursor = open + 1;
      while (cursor < cleaned.length && depth > 0) {
        if (cleaned[cursor] === '{') depth++;
        else if (cleaned[cursor] === '}') depth--;
        cursor++;
      }

      const selectorGroup = cleaned.slice(pos, open).trim();
      const body = cleaned.slice(open + 1, cursor - 1);
      pos = cursor;

      if (!selectorGroup || selectorGroup.startsWith('@')) continue;

      for (const rawSelector of selectorGroup.split(',')) {
        const selector = rawSelector.trim();
        if (/:(?:hover|focus|active|before|after)\b/.test(selector)) {
          warnings.push(`${fileLabel}: pseudo-selector "${selector}" is ignored in React Native`);
          continue;
        }
        const key = selectorToStyleKey(selector);
        if (!key) continue;

        const decls = parseDeclarations(body, fileLabel, selector, warnings, mergedVars);
        if (Object.keys(decls).length > 0) {
          styles[key] = Object.assign(styles[key] || {}, decls);
        }
      }
    }
  }

  return { styles, warnings };
}

const COLOR_FUNCTION = /^(?:rgba?|hsla?)\(/i;
const HEX_COLOR = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

/**
 * The mistakes in a stylesheet's `--name: value` lines that would give the app a wrong colour without a word:
 * a line without its ";" (the next line becomes part of its value) and a colour that is not one.
 * Returns ['theme.css line 7: …'] with the line to fix.
 */
function themeWarnings(cssText, fileLabel = 'theme.css') {
  // comments become spaces, so the line numbers stay those of the file
  const lines = String(cssText || '').replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' ')).split('\n');
  const warnings = [];
  lines.forEach((line, i) => {
    const m = line.match(/^\s*(--[\w-]+)\s*:\s*(.*?)\s*$/);
    if (!m) return;
    const [, name, raw] = m;
    const value = raw.replace(/;$/, '').trim();
    const nextIndex = lines.findIndex((l, j) => j > i && l.trim());
    const next = nextIndex > 0 ? lines[nextIndex].trim() : '';
    if (!raw.endsWith(';') && /^[\w-]+\s*:/.test(next)) {
      warnings.push(`${fileLabel} line ${i + 1}: "${name}: ${value}" has no ";" at its end, so line ${nextIndex + 1} (${next.split(':')[0]}) became part of its value. Add the ";". Kreft reads the two lines apart until then.`);
    }
    if (value.startsWith('#') && !HEX_COLOR.test(value)) {
      warnings.push(`${fileLabel} line ${i + 1}: ${name} is "${value}", which is not a colour. Write #RGB, #RRGGBB or #RRGGBBAA, for example #F5F3EC.`);
    } else if (COLOR_FUNCTION.test(value) && !/\)$/.test(value)) {
      warnings.push(`${fileLabel} line ${i + 1}: ${name} is "${value}", which is not a colour: the ")" at its end is missing.`);
    }
  });
  return warnings;
}

/**
 * Compiles an external stylesheet (like `theme.css`) into a React Native StyleSheet object + extracted theme tokens.
 * themeWarnings are the colour mistakes to show the developer (the build and `kreft expo:check` print them).
 */
function compileExternalCss(cssText, fileLabel = 'theme.css') {
  const vars = extractCssVars(cssText);
  const { styles, warnings } = compileStyles([{ css: cssText, scoped: false }], fileLabel, vars);
  return { styles, vars, warnings, themeWarnings: themeWarnings(cssText, fileLabel) };
}

module.exports = {
  compileStyles,
  compileExternalCss,
  themeWarnings,
  extractCssVars,
  parseDeclarations,
};
