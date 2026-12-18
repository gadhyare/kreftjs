/*
 * Compiles a `.kreft` `<view>` template into React Native JSX.
 *
 * Key guarantees for React Native:
 *   - HTML layout tags map to <View> / <ScrollView>, text tags to <Text>, buttons to <Pressable>,
 *     inputs to <TextInput>, images to <Image>, and <edge-*> to native Edge UI components.
 *   - Bare text or `{expr}` inside non-Text containers is automatically wrapped in <Text>,
 *     preventing React Native's "Text strings must be rendered within a <Text> component" crash.
 *   - Directives (`k-if`, `k-elif`, `k-else`, `k-each`, `k-key`, `k-model`, `k-show`) and events
 *     (`@click`, `@tap`, `@longpress`) compile to clean, idiomatic JSX.
 */
'use strict';

const Kreftjs = require('../../kreftjs.js');
const { edgeProps, unknownPropMessage } = require('./edge-props.js');
const { rewriteScopeIdentifiers } = require('./compile-script.js');
const { parseDeclarations } = require('./compile-style.js');
const { resolveTailwindToken, tailwindOrder } = require('./tailwind-rn.js');
const { CLASS_NAME_TAGS, classProperties, classWordsInExpression } = require('./nativewind.js');
const { expandBlocks } = Kreftjs.__internal;

const VOID_TAGS = new Set(['img', 'input', 'br', 'hr', 'meta', 'link', 'area', 'base', 'col', 'embed', 'source', 'track', 'wbr']);

const VIEW_TAGS = new Set([
  'div', 'section', 'main', 'article', 'header', 'footer', 'nav', 'aside', 'ul', 'ol', 'li', 'form', 'figure',
]);

const TEXT_TAGS = new Set([
  'p', 'span', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'label', 'strong', 'b', 'em', 'i', 'small', 'code', 'a',
]);

// All 44 official Edge components (plus short aliases) shipped in `_kreft/edge.js`.
const EDGE_COMPONENT_MAP = {
  'edge-accordion': 'EdgeAccordion',
  'edge-action-sheet': 'EdgeActionSheet',
  'edge-activity-indicator': 'EdgeActivityIndicator',
  'edge-alert-dialog': 'EdgeAlertDialog',
  // Not one of the 44 template components: the native host for `k-animate` (also usable directly).
  'edge-animate': 'EdgeAnimate',
  'edge-avatar': 'EdgeAvatar',
  'edge-badge': 'EdgeBadge',
  'edge-bottom-bar': 'EdgeTabBar',
  'edge-bottom-nav': 'EdgeBottomNav',
  'edge-bottom-sheet': 'EdgeBottomSheet',
  'edge-button': 'EdgeButton',
  'edge-button-group': 'EdgeButtonGroup',
  'edge-canvas': 'EdgeCanvas',
  'edge-card': 'EdgeCard',
  'edge-carousel': 'EdgeCarousel',
  'edge-checkbox': 'EdgeCheckbox',
  'edge-chip': 'EdgeChip',
  'edge-column': 'EdgeColumn',
  'edge-divider': 'EdgeDivider',
  'edge-fab': 'EdgeFab',
  'edge-fullscreen-modal': 'EdgeFullscreenModal',
  'edge-gesture-area': 'EdgeGestureArea',
  'edge-header': 'EdgeHeader',
  'edge-icon': 'EdgeIcon',
  'edge-image': 'EdgeImage',
  'edge-input': 'EdgeInput',
  'edge-lazy-grid': 'EdgeLazyGrid',
  'edge-list': 'EdgeList',
  'edge-loading-modal': 'EdgeLoadingModal',
  'edge-map': 'EdgeMap',
  'edge-menu': 'EdgeMenu',
  'edge-modal': 'EdgeModal',
  'edge-pager': 'EdgePager',
  'edge-pressable': 'EdgePressable',
  'edge-progress-bar': 'EdgeProgressBar',
  'edge-radio-group': 'EdgeRadioGroup',
  'edge-refreshable': 'EdgeRefreshable',
  'edge-row': 'EdgeRow',
  'edge-scroll-view': 'EdgeScrollView',
  'edge-select': 'EdgeSelect',
  'edge-shape': 'EdgeShape',
  'edge-sheet': 'EdgeSheet',
  'edge-shell': 'EdgeShell',
  'edge-side-nav': 'EdgeSideNav',
  'edge-slider': 'EdgeSlider',
  'edge-spacer': 'EdgeSpacer',
  'edge-stack': 'EdgeStack',
  'edge-tab-bar': 'EdgeTabBar',
  'edge-tab-row': 'EdgeTabRow',
  'edge-tabs': 'EdgeTabs',
  'edge-text': 'EdgeText',
  'edge-text-input': 'EdgeTextInput',
  'edge-toast': 'EdgeToast',
  'edge-toggle': 'EdgeToggle',
  'edge-top-bar': 'EdgeTopBar',
  'edge-virtual-list': 'EdgeVirtualList',
  'edge-web-view': 'EdgeWebView',
  'kreft-link': 'KreftLink',
  'kreft-view': 'KreftView',
  'kreft-wait': 'KreftWait',
};

const EDGE_EXPORT_NAMES = new Set(Object.values(EDGE_COMPONENT_MAP));
const TEXT_CONTAINERS = new Set(['Text', 'EdgeBadge', 'EdgeButton', 'EdgeText', 'EdgeChip', 'EdgeFab', 'KreftLink']);

// Matches `item in items`, `item, idx in items`, or `(item, idx) in items`.
const EACH_RE = /^\s*\(?\s*([A-Za-z_$][\w$]*)\s*(?:,\s*([A-Za-z_$][\w$]*)\s*)?\)?\s+(?:in|of)\s+([\s\S]+)$/;

/**
 * Reads a balanced `{ ... }` expression starting at `start` (where `src[start] === '{'`).
 */
function readBraceExpr(src, start) {
  let depth = 0;
  let i = start;
  while (i < src.length) {
    const ch = src[i];
    if (ch === "'" || ch === '"' || ch === '`') {
      i++;
      while (i < src.length && src[i] !== ch) {
        if (src[i] === '\\') i++;
        i++;
      }
      i++;
      continue;
    }
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return { expr: src.slice(start + 1, i), end: i + 1 };
    }
    i++;
  }
  return { expr: src.slice(start + 1), end: src.length };
}

/**
 * Parses tag attributes from `src` starting right after the tag name until `>` or `/>`.
 */
function parseAttributes(src, start) {
  const attrs = [];
  let i = start;

  while (i < src.length) {
    while (i < src.length && /\s/.test(src[i])) i++;
    if (i >= src.length) break;
    if (src[i] === '>' || (src[i] === '/' && src[i + 1] === '>')) break;

    const nameStart = i;
    while (i < src.length && !/[\s=/>]/.test(src[i])) i++;
    const name = src.slice(nameStart, i);
    if (!name) { i++; continue; }

    while (i < src.length && /\s/.test(src[i])) i++;
    if (src[i] !== '=') {
      attrs.push({ name, value: true, dynamic: false });
      continue;
    }
    i++; // skip '='
    while (i < src.length && /\s/.test(src[i])) i++;

    if (src[i] === '"' || src[i] === "'") {
      const quote = src[i++];
      const valStart = i;
      while (i < src.length && src[i] !== quote) i++;
      attrs.push({ name, value: src.slice(valStart, i), dynamic: false, quoted: true });
      if (src[i] === quote) i++;
    } else if (src[i] === '{') {
      const brace = readBraceExpr(src, i);
      attrs.push({ name, value: brace.expr.trim(), dynamic: true });
      i = brace.end;
    } else {
      const valStart = i;
      while (i < src.length && !/[\s/>]/.test(src[i])) i++;
      attrs.push({ name, value: src.slice(valStart, i), dynamic: false });
    }
  }

  let selfClosing = false;
  if (src[i] === '/' && src[i + 1] === '>') {
    selfClosing = true;
    i += 2;
  } else if (src[i] === '>') {
    i += 1;
  }

  return { attrs, selfClosing, end: i };
}

/**
 * Parses a `<view>` template string into a lightweight AST of element and text nodes.
 */
function parseTemplate(source) {
  const root = { type: 'root', children: [] };
  const stack = [root];
  let i = 0;

  while (i < source.length) {
    const parent = stack[stack.length - 1];

    if (source.startsWith('<!--', i)) {
      const end = source.indexOf('-->', i + 4);
      i = end < 0 ? source.length : end + 3;
      continue;
    }

    if (source[i] === '<' && source[i + 1] === '/') {
      const closeEnd = source.indexOf('>', i + 2);
      const closeName = closeEnd < 0 ? '' : source.slice(i + 2, closeEnd).trim().toLowerCase();
      while (stack.length > 1 && stack[stack.length - 1].tag.toLowerCase() !== closeName) stack.pop();
      if (stack.length > 1) stack.pop();
      i = closeEnd < 0 ? source.length : closeEnd + 1;
      continue;
    }

    if (source[i] === '<' && /[A-Za-z]/.test(source[i + 1] || '')) {
      let tagEnd = i + 1;
      while (tagEnd < source.length && /[A-Za-z0-9_:-]/.test(source[tagEnd])) tagEnd++;
      const tag = source.slice(i + 1, tagEnd);
      const { attrs, selfClosing, end } = parseAttributes(source, tagEnd);
      const node = { type: 'element', tag, attrs, children: [] };
      parent.children.push(node);
      if (!selfClosing && !VOID_TAGS.has(tag.toLowerCase())) stack.push(node);
      i = end;
      continue;
    }

    // Plain text / `{expr}` until next `<`
    let nextTag = source.indexOf('<', i + 1);
    if (nextTag < 0) nextTag = source.length;
    const text = source.slice(i, nextTag);
    if (text) parent.children.push({ type: 'text', value: text });
    i = nextTag;
  }

  return root.children;
}

/**
 * Splits a Kreft pipe expression like `price | currency:'USD' | upper` into nested `__pipes.*` calls.
 */
function compilePipeExpr(rawExpr, scopeNames, localNames) {
  const parts = splitTopLevelPipes(rawExpr);
  let code = rewriteScopeIdentifiers(parts[0].trim(), scopeNames, localNames);

  for (let i = 1; i < parts.length; i++) {
    const seg = parts[i].trim();
    const colonIdx = seg.indexOf(':');
    const pipeName = (colonIdx < 0 ? seg : seg.slice(0, colonIdx)).trim();
    const pipeArg = colonIdx < 0 ? '' : ', ' + rewriteScopeIdentifiers(seg.slice(colonIdx + 1).trim(), scopeNames, localNames);
    code = `__pipes[${JSON.stringify(pipeName)}](${code}${pipeArg})`;
  }
  return code;
}

function splitTopLevelPipes(expr) {
  const parts = [];
  let depth = 0;
  let start = 0;

  for (let i = 0; i < expr.length; i++) {
    const ch = expr[i];
    if (ch === "'" || ch === '"' || ch === '`') {
      i++;
      while (i < expr.length && expr[i] !== ch) { if (expr[i] === '\\') i++; i++; }
      continue;
    }
    if (ch === '(' || ch === '[' || ch === '{') depth++;
    else if (ch === ')' || ch === ']' || ch === '}') depth--;
    else if (ch === '|' && depth === 0 && expr[i - 1] !== '|' && expr[i + 1] !== '|') {
      parts.push(expr.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(expr.slice(start));
  return parts;
}

/**
 * Splits a text node containing `{expr}` or `{{ expr }}` into text and expression segments.
 */
function splitTextInterpolation(text) {
  const segments = [];
  let i = 0;
  let buf = '';

  const flushBuf = () => {
    if (buf) { segments.push({ type: 'literal', value: buf }); buf = ''; }
  };

  while (i < text.length) {
    if (text[i] === '{' && text[i + 1] === '{') {
      const end = text.indexOf('}}', i + 2);
      if (end >= 0) {
        flushBuf();
        segments.push({ type: 'expr', value: text.slice(i + 2, end).trim() });
        i = end + 2;
        continue;
      }
    }
    if (text[i] === '{') {
      const brace = readBraceExpr(text, i);
      flushBuf();
      segments.push({ type: 'expr', value: brace.expr.trim() });
      i = brace.end;
      continue;
    }
    buf += text[i++];
  }
  flushBuf();
  return segments;
}

function getAttr(node, name) {
  return node.attrs.find((a) => a.name === name);
}

function staticAttr(node, name) {
  const attr = getAttr(node, name);
  return attr && !attr.dynamic && typeof attr.value === 'string' ? attr.value : '';
}

function inputType(node) {
  return staticAttr(node, 'type').trim().toLowerCase() || 'text';
}

// HTML tags with no native counterpart: they still render (as a View), but the build says so.
const NO_NATIVE_TAGS = new Set([
  'table', 'thead', 'tbody', 'tfoot', 'tr', 'td', 'th', 'caption', 'colgroup', 'video', 'audio', 'iframe', 'canvas',
  'svg', 'picture', 'dialog', 'details', 'summary', 'fieldset', 'legend', 'datalist', 'progress', 'meter', 'object',
  'embed', 'map', 'area', 'blockquote', 'pre', 'dl', 'dt', 'dd',
]);
const KNOWN_TAGS = new Set(['button', 'input', 'textarea', 'img', 'scroll-view', 'template', 'slot', 'select', 'option', 'br', 'hr', 'view']);
const INPUT_TYPE_PROPS = {
  email: ['keyboardType="email-address"', 'autoCapitalize="none"', 'autoComplete="email"'],
  tel: ['keyboardType="phone-pad"', 'autoComplete="tel"'],
  url: ['keyboardType="url"', 'autoCapitalize="none"'],
  number: ['keyboardType="numeric"'],
  search: ['returnKeyType="search"'],
  password: ['secureTextEntry', 'autoCapitalize="none"'],
};
const NO_PICKER_TYPES = new Set(['date', 'time', 'datetime-local', 'month', 'week', 'color', 'file']);

function warnOnce(ctx, message) {
  if (!ctx.warnings.includes(message)) ctx.warnings.push(message);
}

/**
 * Resolves an HTML / Kreft tag name to its React Native component name and tracks needed imports.
 */
function resolveNativeTag(rawTag, ctx, node) {
  const lower = rawTag.toLowerCase();

  if (EDGE_COMPONENT_MAP[lower]) {
    const comp = EDGE_COMPONENT_MAP[lower];
    ctx.edgeImports.add(comp);
    return comp;
  }
  if (EDGE_EXPORT_NAMES.has(rawTag)) {
    ctx.edgeImports.add(rawTag);
    return rawTag;
  }
  // `{if}` and `{for}` expand to <template>: a Fragment, so no extra box breaks a row or a gap.
  if (lower === 'template') return 'React.Fragment';
  if (lower === 'a' && node && node.attrs && node.attrs.some((a) => ['k-link', ':k-link', 'href', ':href'].includes(a.name))) {
    ctx.edgeImports.add('KreftLink');
    return 'KreftLink';
  }
  if (lower === 'button') { ctx.rnImports.add('Pressable'); return 'Pressable'; }
  if (lower === 'input') {
    const type = inputType(node);
    if (type === 'checkbox' || type === 'radio') { ctx.edgeImports.add('EdgeCheckbox'); return 'EdgeCheckbox'; }
    if (type === 'range') { ctx.edgeImports.add('EdgeSlider'); return 'EdgeSlider'; }
    if (NO_PICKER_TYPES.has(type)) {
      warnOnce(ctx, `${ctx.fileLabel}: <input type="${type}"> has no native picker on Expo; it is a text input`);
    }
    ctx.edgeImports.add('TextInput'); // edge.js: in the app's font
    return 'TextInput';
  }
  if (lower === 'textarea') { ctx.edgeImports.add('TextInput'); return 'TextInput'; }
  if (lower === 'select') { ctx.edgeImports.add('EdgeSelect'); return 'EdgeSelect'; }
  if (lower === 'hr') { ctx.edgeImports.add('EdgeDivider'); return 'EdgeDivider'; }
  if (lower === 'img') { ctx.rnImports.add('Image'); return 'Image'; }
  if (lower === 'scroll-view') { ctx.rnImports.add('ScrollView'); return 'ScrollView'; }
  if (TEXT_TAGS.has(lower)) { ctx.edgeImports.add('Text'); return 'Text'; } // edge.js: Text in the app's font
  if (VIEW_TAGS.has(lower)) {
    // React Native <View> ignores onPress; promote interactive containers to <Pressable>.
    const isInteractive = node && node.attrs && node.attrs.some((a) => /^@(?:click|tap|longpress)\b/.test(a.name));
    if (isInteractive) { ctx.rnImports.add('Pressable'); return 'Pressable'; }
    ctx.rnImports.add('View');
    return 'View';
  }

  // Custom PascalCase or kebab-case child component
  if (/^[A-Z]/.test(rawTag)) return rawTag;
  if (rawTag.includes('-')) {
    return rawTag.split('-').map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join('');
  }

  if (NO_NATIVE_TAGS.has(lower)) {
    warnOnce(ctx, `${ctx.fileLabel}: <${lower}> has no native equivalent on Expo; it renders as a plain View`);
  } else if (!KNOWN_TAGS.has(lower)) {
    warnOnce(ctx, `${ctx.fileLabel}: <${lower}> is not a tag Expo knows; it renders as a plain View`);
  }
  ctx.rnImports.add('View');
  return 'View';
}

function hoistStyleObj(obj, ctx) {
  const sig = JSON.stringify(obj);
  if (ctx.hoistedBySig.has(sig)) return `styles.${ctx.hoistedBySig.get(sig)}`;
  const key = `__s${ctx.hoistedCount++}`;
  ctx.hoistedBySig.set(sig, key);
  ctx.hoistedStyles[key] = obj;
  return `styles.${key}`;
}

// What a browser shows for these tags with no CSS; a class or a <style> rule for the tag still wins.
const TAG_DEFAULTS = {
  h1: { fontSize: 32, fontWeight: '700' }, h2: { fontSize: 26, fontWeight: '700' }, h3: { fontSize: 22, fontWeight: '700' },
  h4: { fontSize: 19, fontWeight: '700' }, h5: { fontSize: 17, fontWeight: '700' }, h6: { fontSize: 15, fontWeight: '700' },
  strong: { fontWeight: '700' }, b: { fontWeight: '700' }, em: { fontStyle: 'italic' }, i: { fontStyle: 'italic' },
  small: { fontSize: 13 },
};

/**
 * Builds the `style={...}` prop (and, with NativeWind, the `className` prop) of an element from `class`,
 * `:class`, `style`, `:style` and `k-show`.
 */
function buildStyleProp(node, ctx, localNames, nativeTag) {
  const classes = ctx.nativewind && CLASS_NAME_TAGS.has(nativeTag)
    ? nativewindClassParts(node, ctx, localNames)
    : { styleParts: builtInClassParts(node, ctx, localNames), classNameProp: '', setProperties: null };

  const styleParts = [...tagDefaultParts(node, ctx, classes.setProperties), ...classes.styleParts];

  const inlineStyle = getAttr(node, 'style');
  if (inlineStyle && typeof inlineStyle.value === 'string') {
    if (inlineStyle.dynamic) {
      const expr = rewriteScopeIdentifiers(inlineStyle.value, ctx.scopeNames, localNames);
      styleParts.push(`__resolveStyle(${expr})`);
    } else {
      const parsed = parseDeclarations(inlineStyle.value, ctx.fileLabel, `<${node.tag}>`, ctx.warnings);
      if (Object.keys(parsed).length > 0) styleParts.push(hoistStyleObj(parsed, ctx));
    }
  }

  const dynStyle = getAttr(node, ':style');
  if (dynStyle && typeof dynStyle.value === 'string') {
    const expr = rewriteScopeIdentifiers(dynStyle.value, ctx.scopeNames, localNames);
    styleParts.push(`__resolveStyle(${expr})`);
  }

  const showAttr = getAttr(node, 'k-show');
  if (showAttr && typeof showAttr.value === 'string') {
    const cond = rewriteScopeIdentifiers(showAttr.value, ctx.scopeNames, localNames);
    styleParts.push(`!(${cond}) && { display: 'none' }`);
  }

  let styleProp = '';
  if (styleParts.length === 1) styleProp = ` style={${styleParts[0]}}`;
  else if (styleParts.length > 1) styleProp = ` style={[${styleParts.join(', ')}]}`;
  return styleProp + classes.classNameProp;
}

/**
 * A tag's own look: the app's `<style>` rule for the tag, or else TAG_DEFAULTS. With NativeWind the default is
 * an inline style, which beats a className, so the properties the classes set (`setProperties`) are left out:
 * `<h1 class="text-sm">` is small.
 */
function tagDefaultParts(node, ctx, setProperties) {
  const tag = node.tag.toLowerCase();
  const tagKey = `__tag_${tag}`;
  if (ctx.styleKeys.has(tagKey)) return [`styles.${tagKey}`];
  if (!TAG_DEFAULTS[tag]) return [];
  const defaults = setProperties
    ? Object.fromEntries(Object.entries(TAG_DEFAULTS[tag]).filter(([prop]) => !setProperties.has(prop)))
    : TAG_DEFAULTS[tag];
  return Object.keys(defaults).length ? [hoistStyleObj(defaults, ctx)] : [];
}

/** `class` and `:class` with Kreft's own Tailwind (tailwind-rn.js): every class becomes a style. */
function builtInClassParts(node, ctx, localNames) {
  const styleParts = [];
  const classAttr = getAttr(node, 'class');
  if (classAttr && typeof classAttr.value === 'string') {
    if (classAttr.dynamic) {
      const expr = rewriteScopeIdentifiers(classAttr.value, ctx.scopeNames, localNames);
      styleParts.push(`__resolveClass(styles, ${expr}, themeStyles)`);
    } else {
      const twMerged = {};
      for (const cls of tailwindOrder(classAttr.value.trim().split(/\s+/).filter(Boolean))) {
        if (ctx.styleKeys.has(cls)) styleParts.push(`styles[${JSON.stringify(cls)}]`);
        else if (ctx.themeKeys.has(cls)) styleParts.push(`themeStyles[${JSON.stringify(cls)}]`);
        else {
          const tw = resolveTailwindToken(cls);
          if (tw) Object.assign(twMerged, tw);
        }
      }
      if (Object.keys(twMerged).length > 0) styleParts.push(hoistStyleObj(twMerged, ctx));
    }
  }

  const dynClass = getAttr(node, ':class');
  if (dynClass && typeof dynClass.value === 'string') {
    const expr = rewriteScopeIdentifiers(dynClass.value, ctx.scopeNames, localNames);
    styleParts.push(`__resolveClass(styles, ${expr}, themeStyles)`);
  }
  return styleParts;
}

/**
 * `class` and `:class` with NativeWind: a class from the file's `<style>` or from theme.css stays a style;
 * every other class goes to `className`, where NativeWind styles it (dark:, md:, any Tailwind class).
 * A style beats a className, so a `<style>` class wins over a Tailwind class that sets the same property.
 */
function nativewindClassParts(node, ctx, localNames) {
  const styleParts = [];
  const tailwindClasses = [];
  const dynamicExprs = [];

  const classAttr = getAttr(node, 'class');
  if (classAttr && typeof classAttr.value === 'string') {
    if (classAttr.dynamic) {
      dynamicExprs.push(rewriteScopeIdentifiers(classAttr.value, ctx.scopeNames, localNames));
    } else {
      for (const cls of classAttr.value.trim().split(/\s+/).filter(Boolean)) {
        if (ctx.styleKeys.has(cls)) styleParts.push(`styles[${JSON.stringify(cls)}]`);
        else if (ctx.themeKeys.has(cls)) styleParts.push(`themeStyles[${JSON.stringify(cls)}]`);
        else tailwindClasses.push(cls);
      }
    }
  }
  const dynClass = getAttr(node, ':class');
  if (dynClass && typeof dynClass.value === 'string') {
    dynamicExprs.push(rewriteScopeIdentifiers(dynClass.value, ctx.scopeNames, localNames));
  }

  // The `<style>` and theme.css classes of a dynamic class, as styles (false: no built-in Tailwind).
  for (const expr of dynamicExprs) styleParts.push(`__resolveClass(styles, ${expr}, themeStyles, false)`);

  const staticClasses = tailwindClasses.join(' ');
  let classNameProp = '';
  if (dynamicExprs.length) {
    const inputs = staticClasses ? [JSON.stringify(staticClasses), ...dynamicExprs] : dynamicExprs;
    classNameProp = ` className={__twClasses(styles, themeStyles, ${inputs.join(', ')})}`;
  } else if (staticClasses) {
    classNameProp = ` className=${JSON.stringify(staticClasses)}`;
  }

  const classWords = [...tailwindClasses, ...dynamicExprs.flatMap(classWordsInExpression)];
  return { styleParts, classNameProp, setProperties: new Set(classWords.flatMap(classProperties)) };
}

const MODAL_LIKE_COMPONENTS = new Set([
  'EdgeSideNav', 'EdgeModal', 'EdgeFullscreenModal', 'EdgeBottomSheet',
  'EdgeSheet', 'EdgeActionSheet', 'EdgeAlertDialog', 'EdgeMenu', 'EdgeLoadingModal',
]);
const BOOLEAN_MODEL_COMPONENTS = new Set(['EdgeToggle', 'EdgeCheckbox']);
const SELECT_MODEL_COMPONENTS = new Set(['EdgeSelect', 'EdgeTabRow', 'EdgeButtonGroup', 'EdgeRadioGroup', 'EdgeSlider']);
const NUMERIC_PROPS = { EdgeSlider: new Set(['min', 'max', 'step']) };

/**
 * An event handler: a name (`@click={add}`) or a statement (`@click="count++"`). After it runs the
 * component draws again, so a change made in place (`items.push(x)`, `item.done = true`) shows and is saved.
 */
function compileHandler(raw, ctx, localNames) {
  const rewritten = rewriteScopeIdentifiers(String(raw).trim(), ctx.scopeNames, localNames);
  const isFunctionValue = /^[A-Za-z_$][\w$.]*$/.test(rewritten)
    || /^(?:async\s+)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>/.test(rewritten)
    || /^(?:async\s+)?function\b/.test(rewritten);
  if (isFunctionValue) return `$.$wrap(${rewritten})`;
  return `($event) => { try { ${rewritten}; } finally { $.$touch(); } }`;
}

// `{ value, label }` for one <option>: its value (or its text) and its text.
function optionEntry(option, ctx, localNames) {
  const textExpr = (option.children || [])
    .filter((c) => c.type === 'text')
    .map((c) => splitTextInterpolation(c.value.replace(/\s+/g, ' ')).map((seg) => (seg.type === 'literal'
      ? JSON.stringify(seg.value)
      : `String(${compilePipeExpr(seg.value, ctx.scopeNames, localNames)} ?? '')`)).join(' + '))
    .filter(Boolean)
    .join(' + ') || "''";
  const label = `(${textExpr}).trim()`;
  const valueAttr = getAttr(option, 'value') || getAttr(option, ':value');
  let value = label;
  if (valueAttr) {
    value = valueAttr.dynamic || valueAttr.name === ':value'
      ? rewriteScopeIdentifiers(String(valueAttr.value), ctx.scopeNames, localNames)
      : JSON.stringify(valueAttr.value === true ? '' : valueAttr.value);
  }
  return `{ value: ${value}, label: ${label} }`;
}

// <select>'s options, static or from `{for}`: the `options` prop of EdgeSelect.
function selectOptions(node, ctx, localNames) {
  const entries = [];
  const visit = (children, locals) => {
    for (const child of children) {
      if (child.type !== 'element') continue;
      const lower = child.tag.toLowerCase();
      const each = getAttr(child, 'k-each');
      const match = each && typeof each.value === 'string' && each.value.match(EACH_RE);
      if (match) {
        const inner = new Set(locals);
        inner.add(match[1]);
        inner.add(match[2] || '__idx');
        const list = rewriteScopeIdentifiers(match[3].trim(), ctx.scopeNames, locals);
        const options = lower === 'option' ? [child] : child.children.filter((c) => c.type === 'element' && c.tag.toLowerCase() === 'option');
        for (const option of options) {
          entries.push(`...(${list} || []).map((${match[1]}, ${match[2] || '__idx'}) => (${optionEntry(option, ctx, inner)}))`);
        }
      } else if (lower === 'option') {
        entries.push(optionEntry(child, ctx, locals));
      } else if (lower === 'template' || lower === 'optgroup') {
        visit(child.children, locals);
      }
    }
  };
  visit(node.children, localNames);
  return `[${entries.join(', ')}]`;
}

/**
 * Compiles non-directive attributes on an element into JSX props.
 */
// the React Native prop an @event becomes: @click and @tap → onPress, @longpress → onLongPress, @select → onSelect
function eventProp(eventName) {
  if (eventName === 'click' || eventName === 'tap' || eventName === 'submit') return 'onPress';
  if (eventName === 'longpress') return 'onLongPress';
  return `on${eventName[0].toUpperCase()}${eventName.slice(1)}`;
}

// An attribute an Edge component has no prop for would be ignored on the phone without a word: say so.
// Only tags written as <edge-…> (or <EdgeButton>): an HTML tag that becomes one (<input type="checkbox">) has its
// attributes turned into props above. k-model, class, style and the k-* directives are Kreft's own.
function warnUnknownEdgeProps(node, nativeTag, ctx) {
  for (const attr of node.attrs) {
    const name = attr.name;
    if (name.startsWith('k-') || name === 'class' || name === ':class' || name === 'style' || name === ':style') continue;
    const prop = name.startsWith('@') ? eventProp(name.slice(1).split('.')[0]) : name.replace(/^:/, '');
    const message = unknownPropMessage(nativeTag, node.tag, prop);
    if (message) warnOnce(ctx, `${ctx.fileLabel}: ${message}`);
  }
}

function compileProps(node, nativeTag, ctx, localNames) {
  if (edgeProps().has(nativeTag) && (/^edge-/i.test(node.tag) || EDGE_EXPORT_NAMES.has(node.tag))) warnUnknownEdgeProps(node, nativeTag, ctx);
  const props = [];
  const skipNames = new Set(['k-if', 'k-elif', 'k-else', 'k-each', 'k-key', 'k-empty', 'k-show', 'class', ':class', 'style', ':style']);
  const lower = node.tag.toLowerCase();
  const isTextInput = nativeTag === 'TextInput';
  const type = lower === 'input' ? inputType(node) : '';
  let hasSubmit = false;

  if (lower === 'textarea') props.push('multiline', 'textAlignVertical="top"');
  if (isTextInput && INPUT_TYPE_PROPS[type]) props.push(...INPUT_TYPE_PROPS[type]);
  if (lower === 'select') props.push(`options={${selectOptions(node, ctx, localNames)}}`);

  for (const attr of node.attrs) {
    if (skipNames.has(attr.name)) continue;
    if (attr.name.startsWith('k-slot:')) continue;
    if (attr.name === 'k-link' || attr.name === ':k-link' || (nativeTag === 'KreftLink' && (attr.name === 'href' || attr.name === ':href'))) {
      if (attr.dynamic || attr.name.startsWith(':')) {
        const expr = rewriteScopeIdentifiers(String(attr.value), ctx.scopeNames, localNames);
        props.push(`to={${expr}}`);
      } else {
        props.push(`to=${JSON.stringify(attr.value)}`);
      }
      continue;
    }
    // Skip web-only k-* directives (k-animate, k-ref, k-cloak, etc.) and dotted modifiers.
    if (attr.name.startsWith('k-') && attr.name !== 'k-model' && !attr.name.startsWith('k-model.')) continue;

    if ((attr.name === 'k-model' || attr.name.startsWith('k-model.')) && typeof attr.value === 'string') {
      const target = rewriteScopeIdentifiers(attr.value.trim(), ctx.scopeNames, localNames);
      if (MODAL_LIKE_COMPONENTS.has(nativeTag)) {
        props.push(`open={Boolean(${target})}`);
        props.push(`onClose={() => { ${target} = false; $.$touch(); }}`);
      } else if (lower === 'input' && type === 'radio') {
        const valueAttr = getAttr(node, 'value') || getAttr(node, ':value');
        const value = !valueAttr ? "'on'" : (valueAttr.dynamic || valueAttr.name === ':value')
          ? rewriteScopeIdentifiers(String(valueAttr.value), ctx.scopeNames, localNames)
          : JSON.stringify(valueAttr.value);
        props.push(`value={${target} === ${value}}`);
        props.push(`onValueChange={() => { ${target} = ${value}; $.$touch(); }}`);
      } else if (BOOLEAN_MODEL_COMPONENTS.has(nativeTag)) {
        props.push(`value={Boolean(${target})}`);
        props.push(`onValueChange={(__val) => { ${target} = __val; $.$touch(); }}`);
      } else if (SELECT_MODEL_COMPONENTS.has(nativeTag)) {
        props.push(`value={${target}}`);
        props.push(`active={${target}}`);
        props.push(`onChange={(__val) => { ${target} = __val; $.$touch(); }}`);
      } else if (type === 'number' || attr.name === 'k-model.number') {
        // A number once it is one ("12", "1.5"); "1." and "-" stay text while they are typed.
        props.push(`value={String(${target} ?? '')}`);
        props.push(`onChangeText={(__val) => { ${target} = /^-?\\d+(?:\\.\\d+)?$/.test(__val) ? Number(__val) : __val; $.$touch(); }}`);
      } else {
        const trim = attr.name === 'k-model.trim' ? '.trim()' : '';
        props.push(`value={String(${target} ?? '')}`);
        props.push(`onChangeText={(__val) => { ${target} = __val${trim}; $.$touch(); }}`);
      }
      continue;
    }

    if (attr.name.startsWith('@')) {
      const [eventName, ...mods] = attr.name.slice(1).split('.');
      if (lower === 'form' && eventName === 'submit') continue; // given to the form's button and inputs
      let rnEvent;
      if (isTextInput && (eventName === 'submit' || (/^key(?:up|down|press)$/.test(eventName) && mods.includes('enter')))) {
        rnEvent = 'onSubmitEditing';
        hasSubmit = true;
      } else if (isTextInput && eventName === 'input') rnEvent = 'onChangeText';
      else if (isTextInput && eventName === 'change') rnEvent = 'onEndEditing';
      else rnEvent = eventProp(eventName);
      props.push(`${rnEvent}={${compileHandler(attr.value === true ? '' : attr.value, ctx, localNames)}}`);
      continue;
    }

    if ((isTextInput || lower === 'button') && attr.name === 'type') continue;
    if (lower === 'input' && (type === 'checkbox' || type === 'radio') && (attr.name === 'type' || attr.name === 'value' || attr.name === ':value')) continue;
    if (lower === 'textarea' && attr.name === 'rows') continue;
    if (lower === 'select' && attr.name === 'multiple') continue;
    if (lower === 'img' && (attr.name === 'alt' || attr.name === ':alt')) {
      props.push(attr.dynamic || attr.name === ':alt'
        ? `accessibilityLabel={${rewriteScopeIdentifiers(String(attr.value), ctx.scopeNames, localNames)}}`
        : `accessibilityLabel=${JSON.stringify(String(attr.value))}`);
      continue;
    }
    if (isTextInput) {
      const bare = attr.name.replace(/^:/, '');
      const expr = attr.dynamic || attr.name.startsWith(':') ? rewriteScopeIdentifiers(String(attr.value), ctx.scopeNames, localNames) : null;
      if (bare === 'disabled' || bare === 'readonly') { props.push(`editable={${expr ? `!(${expr})` : 'false'}}`); continue; }
      if (bare === 'maxlength') { props.push(`maxLength={${expr || Number(attr.value)}}`); continue; }
      if (bare === 'autofocus') { props.push(expr ? `autoFocus={${expr}}` : 'autoFocus'); continue; }
    }

    if (attr.name.startsWith(':')) {
      const propName = attr.name.slice(1);
      const rewritten = rewriteScopeIdentifiers(String(attr.value), ctx.scopeNames, localNames);
      if (nativeTag === 'Image' && propName === 'src') {
        ctx.edgeImports.add('kreftAsset');
        props.push(`source={kreftAsset(${rewritten})}`);
      } else {
        props.push(`${propName}={${rewritten}}`);
      }
      continue;
    }

    if (nativeTag === 'Image' && attr.name === 'src') {
      // An app image (frontend/logo.png) comes from the bundle; a web address loads from the network.
      ctx.edgeImports.add('kreftAsset');
      props.push(attr.dynamic
        ? `source={kreftAsset(${rewriteScopeIdentifiers(String(attr.value), ctx.scopeNames, localNames)})}`
        : `source={kreftAsset(${JSON.stringify(attr.value)})}`);
      continue;
    }
    if (nativeTag === 'TextInput' && attr.name === 'type' && attr.value === 'password') {
      props.push('secureTextEntry');
      continue;
    }

    if (attr.dynamic) {
      const rewritten = rewriteScopeIdentifiers(String(attr.value), ctx.scopeNames, localNames);
      props.push(`${attr.name}={${rewritten}}`);
    } else if (attr.value === true) {
      props.push(attr.name);
    } else if (NUMERIC_PROPS[nativeTag] && NUMERIC_PROPS[nativeTag].has(attr.name) && /^-?\d+(?:\.\d+)?$/.test(attr.value)) {
      props.push(`${attr.name}={${attr.value}}`);
    } else if (!attr.quoted && (attr.value === 'true' || attr.value === 'false')) {
      // Browser Kreft evaluates `floating=false` as the boolean false; keep native in step, or the
      // truthy string "false" turns the prop on (e.g. a bottom bar that floats when told not to).
      props.push(`${attr.name}={${attr.value}}`);
    } else {
      props.push(`${attr.name}=${JSON.stringify(attr.value)}`);
    }
  }

  // Inside <form @submit>: a button without its own handler, and the keyboard's return key, submit the form.
  const submit = ctx.formSubmit[ctx.formSubmit.length - 1];
  if (submit) {
    const ownPress = node.attrs.some((a) => /^@(?:click|tap)\b/.test(a.name));
    if (lower === 'button' && !ownPress && staticAttr(node, 'type') !== 'button') props.push(`onPress={${submit}}`);
    if (isTextInput && lower === 'input' && !hasSubmit) props.push(`onSubmitEditing={${submit}}`);
  }

  return props.length ? ' ' + props.join(' ') : '';
}

/**
 * Emits JSX for a list of sibling AST nodes, grouping `k-if` / `k-elif` / `k-else` chains
 * and a `{for}` with its `{empty}`.
 */
function emitChildren(nodes, parentTag, ctx, localNames, indent) {
  const out = [];
  const insideText = TEXT_CONTAINERS.has(parentTag);
  const nextElement = (from) => {
    let cursor = from;
    while (cursor < nodes.length && nodes[cursor].type === 'text' && !nodes[cursor].value.trim()) cursor++;
    return cursor;
  };

  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];

    if (node.type === 'text') {
      const collapsed = node.value.replace(/\s+/g, ' ');
      if (!collapsed.trim()) {
        // Inside text, the space between two inline elements is a space ("<b>a</b> <i>b</i>").
        if (insideText && collapsed && out.length && i < nodes.length - 1) out.push(' ');
        continue;
      }
      if (insideText) {
        // Keep the spaces next to inline elements: "Hello <b>x</b> world", not "Hellox world".
        const first = i === 0;
        const last = i === nodes.length - 1;
        const text = (first ? collapsed.trimStart() : collapsed);
        out.push(emitTextSegments(last ? text.trimEnd() : text, ctx, localNames));
      } else {
        const rendered = emitTextSegments(collapsed.trim(), ctx, localNames);
        ctx.edgeImports.add('Text');
        out.push(`${indent}<Text>${rendered}</Text>`);
      }
      continue;
    }

    // Group `k-if` -> `k-elif` -> `k-else` sibling chains into a single JSX ternary.
    const ifAttr = getAttr(node, 'k-if');
    if (ifAttr) {
      const branches = [{ cond: ifAttr.value, node }];
      let cursor = i + 1;
      while (cursor < nodes.length) {
        const next = nodes[cursor];
        if (next.type === 'text' && !next.value.trim()) { cursor++; continue; }
        if (next.type === 'element' && getAttr(next, 'k-elif')) {
          branches.push({ cond: getAttr(next, 'k-elif').value, node: next });
          cursor++;
          continue;
        }
        if (next.type === 'element' && getAttr(next, 'k-else')) {
          branches.push({ cond: null, node: next });
          cursor++;
          break;
        }
        break;
      }
      i = cursor - 1;
      out.push(`${insideText ? '' : indent}{${emitIfChain(branches, ctx, localNames, indent, parentTag)}}`);
      continue;
    }

    if (getAttr(node, 'k-empty')) {
      warnOnce(ctx, `${ctx.fileLabel}: {empty} without a {for} before it is left out`);
      continue;
    }

    let emptyNode = null;
    if (getAttr(node, 'k-each')) {
      const after = nextElement(i + 1);
      if (after < nodes.length && nodes[after].type === 'element' && getAttr(nodes[after], 'k-empty')) {
        emptyNode = nodes[after];
        i = after;
      }
    }

    const jsx = emitElement(node, ctx, localNames, indent, parentTag, emptyNode);
    if (jsx.trim()) out.push(insideText ? jsx.trim() : jsx);
  }

  // Inside text everything is inline, on one line: a line break in JSX would drop the spaces around it.
  return insideText ? out.join('').trim() : out.join('\n');
}

function emitTextSegments(text, ctx, localNames) {
  const segments = splitTextInterpolation(text);
  return segments.map((seg) => {
    if (seg.type === 'literal') return seg.value;
    // __text: an object or an Error never reaches <Text>, where React Native would throw.
    return `{__text(${compilePipeExpr(seg.value, ctx.scopeNames, localNames)})}`;
  }).join('');
}

function emitIfChain(branches, ctx, localNames, indent, parentTag) {
  let expr = 'null';
  for (let i = branches.length - 1; i >= 0; i--) {
    const { cond, node } = branches[i];
    const body = emitElement(node, ctx, localNames, indent + '  ', parentTag).trim() || 'null';
    if (cond == null) {
      expr = `(${body})`;
    } else {
      const test = rewriteScopeIdentifiers(String(cond), ctx.scopeNames, localNames);
      expr = `(${test}) ? (${body}) : ${expr}`;
    }
  }
  return expr;
}

function emitElement(node, ctx, localNames, indent, parentTag = 'View', emptyNode = null) {
  if (node.tag.toLowerCase() === 'slot') return `${indent}{props.children}`;

  // Handle `k-each="item in items"` wrapping this element.
  const eachAttr = getAttr(node, 'k-each');
  if (eachAttr && typeof eachAttr.value === 'string') {
    const match = eachAttr.value.match(EACH_RE);
    if (match) {
      const itemVar = match[1];
      const idxVar = match[2] || '__idx';
      const listExpr = rewriteScopeIdentifiers(match[3].trim(), ctx.scopeNames, localNames);
      const innerLocals = new Set(localNames);
      innerLocals.add(itemVar);
      innerLocals.add(idxVar);

      const keyAttr = getAttr(node, 'k-key');
      const keyExpr = keyAttr
        ? rewriteScopeIdentifiers(String(keyAttr.value), ctx.scopeNames, innerLocals)
        : idxVar;

      const withoutEach = { ...node, attrs: node.attrs.filter((a) => a.name !== 'k-each' && a.name !== 'k-key') };
      const innerJsx = emitElementWithKey(withoutEach, keyExpr, ctx, innerLocals, indent + '  ', parentTag).trim();
      const list = `(${listExpr} || [])`;
      const mapped = `${list}.map((${itemVar}, ${idxVar}) => (\n${indent}  ${innerJsx}\n${indent}))`;
      if (!emptyNode) return `${indent}{${mapped}}`;
      // `{for} … {empty} … {/for}`: the empty part shows only when the list has nothing.
      const withoutEmpty = { ...emptyNode, attrs: emptyNode.attrs.filter((a) => a.name !== 'k-empty') };
      const emptyJsx = emitElementWithKey(withoutEmpty, null, ctx, localNames, indent + '  ', parentTag).trim() || 'null';
      return `${indent}{${list}.length ? ${mapped} : (${emptyJsx})}`;
    }
  }

  return emitElementWithKey(node, null, ctx, localNames, indent, parentTag);
}

function extractNamedSlots(children, ctx, localNames, indent) {
  const slotProps = [];
  const defaultChildren = [];
  for (const child of children) {
    if (child.type === 'element' && child.tag.toLowerCase() === 'template') {
      const slotAttr = child.attrs.find((a) => a.name.startsWith('k-slot:'));
      if (slotAttr) {
        const slotName = slotAttr.name.slice('k-slot:'.length).trim();
        if (slotName && slotName !== 'default') {
          const inner = emitChildren(child.children, 'View', ctx, localNames, indent + '    ').trim();
          if (inner) slotProps.push(`${slotName}={<>${inner}</>}`);
          continue;
        }
      }
    }
    defaultChildren.push(child);
  }
  return { slotProps, defaultChildren };
}

/**
 * Reads `k-animate`, `k-animate.first` or `k-animate.after` and returns the native preset to play.
 * Expo has no CSS, so the Expo target renders an enter animation with `EdgeAnimate` instead; the
 * modifiers are accepted (the element always animates when it appears) but `after` has no meaning.
 */
function readNativeAnimate(node) {
  const attr = node.attrs.find((a) => a.name === 'k-animate' || a.name.startsWith('k-animate.'));
  if (!attr) return null;
  if (attr.dynamic) return { expr: String(attr.value).trim(), dynamic: true };
  const name = attr.value === true ? 'fade' : String(attr.value || '').trim() || 'fade';
  return { expr: name, dynamic: false };
}

function emitElementWithKey(node, keyExpr, ctx, localNames, indent, parentTag = 'View') {
  const lower = node.tag.toLowerCase();
  // <br> is a line break inside text, and nothing between boxes; a hidden input has nothing to show.
  if (lower === 'br') return TEXT_CONTAINERS.has(parentTag) ? '{"\\n"}' : '';
  if (lower === 'input' && inputType(node) === 'hidden') return '';
  if (lower === 'option') return '';

  const nativeTag = resolveNativeTag(node.tag, ctx, node);
  const keyProp = keyExpr ? ` key={${keyExpr}}` : '';

  if (nativeTag === 'React.Fragment') {
    // Text inside a {for} or {if} is text of the element around it.
    const inner = emitChildren(node.children, parentTag, ctx, localNames, indent + '  ');
    if (!inner.trim()) return keyProp ? `${indent}<React.Fragment${keyProp} />` : '';
    return `${indent}<React.Fragment${keyProp}>\n${inner}\n${indent}</React.Fragment>`;
  }

  const anim = readNativeAnimate(node);
  // A `k-animate` element is wrapped in <EdgeAnimate>; React needs the key on the wrapper.
  const innerKeyProp = anim ? '' : keyProp;
  const styleProp = buildStyleProp(node, ctx, localNames, nativeTag);
  const otherProps = compileProps(node, nativeTag, ctx, localNames);
  const { slotProps, defaultChildren } = extractNamedSlots(node.children, ctx, localNames, indent);
  const slotPropStr = slotProps.length ? ' ' + slotProps.join(' ') : '';

  // A <form @submit="…">: its handler goes to the button and inputs inside it (see compileProps).
  const submitAttr = lower === 'form' && node.attrs.find((a) => a.name === '@submit' || a.name.startsWith('@submit.'));
  if (submitAttr) ctx.formSubmit.push(compileHandler(submitAttr.value === true ? '' : submitAttr.value, ctx, localNames));

  // <select>'s options became its `options` prop; inputs and images have no children.
  const childNodes = (lower === 'select' || nativeTag === 'TextInput' || nativeTag === 'Image') ? [] : defaultChildren;
  let jsx;
  if (childNodes.length === 0) {
    jsx = `${indent}<${nativeTag}${innerKeyProp}${styleProp}${otherProps}${slotPropStr} />`;
  } else {
    const childrenJsx = emitChildren(childNodes, nativeTag, ctx, localNames, indent + '  ');
    if (!childrenJsx) {
      jsx = `${indent}<${nativeTag}${innerKeyProp}${styleProp}${otherProps}${slotPropStr} />`;
    } else if (TEXT_CONTAINERS.has(nativeTag) && !childrenJsx.includes('\n')) {
      jsx = `${indent}<${nativeTag}${innerKeyProp}${styleProp}${otherProps}${slotPropStr}>${childrenJsx}</${nativeTag}>`;
    } else {
      jsx = `${indent}<${nativeTag}${innerKeyProp}${styleProp}${otherProps}${slotPropStr}>\n${childrenJsx}\n${indent}</${nativeTag}>`;
    }
  }
  if (submitAttr) ctx.formSubmit.pop();

  if (!anim) return jsx;
  ctx.edgeImports.add('EdgeAnimate');
  const presetProp = anim.dynamic
    ? ` preset={${rewriteScopeIdentifiers(anim.expr, ctx.scopeNames, localNames)}}`
    : ` preset=${JSON.stringify(anim.expr)}`;
  return `${indent}<EdgeAnimate${presetProp}${keyProp}>\n${jsx}\n${indent}</EdgeAnimate>`;
}

/**
 * Compiles a `<view>` template string into React Native JSX and collects required imports.
 */
function compileView(template, { scopeNames, styleKeys, themeKeys = [], fileLabel = 'Component.kreft', nativewind = false }) {
  const ctx = {
    scopeNames,
    nativewind,
    styleKeys: new Set(styleKeys || []),
    themeKeys: new Set(themeKeys || []),
    fileLabel,
    rnImports: new Set(['View']),
    edgeImports: new Set(),
    hoistedStyles: {},
    hoistedBySig: new Map(),
    hoistedCount: 0,
    warnings: [],
    formSubmit: [],
  };

  const expanded = expandBlocks(template || '');
  const ast = parseTemplate(expanded);
  const nonEmpty = ast.filter((n) => n.type === 'element' || (n.type === 'text' && n.value.trim()));

  const onlyRoot = nonEmpty.length === 1 && nonEmpty[0].type === 'element' && !getAttr(nonEmpty[0], 'k-if')
    && !getAttr(nonEmpty[0], 'k-each') && nonEmpty[0].tag.toLowerCase() !== 'template';
  const rootJsx = onlyRoot ? emitElement(nonEmpty[0], ctx, new Set(), '    ') : '';
  let jsx;
  if (nonEmpty.length === 0) {
    jsx = '    <View />';
  } else if (rootJsx.trim()) {
    // A root that is an expression (`<slot />` alone) needs an element around it to be valid JSX.
    jsx = rootJsx.trim().startsWith('{') ? `    <>\n  ${rootJsx}\n    </>` : rootJsx;
  } else {
    const inner = emitChildren(nonEmpty, 'View', ctx, new Set(), '      ');
    jsx = `    <View style={{ flex: 1 }}>\n${inner}\n    </View>`;
  }

  return {
    jsx,
    rnImports: Array.from(ctx.rnImports).sort(),
    edgeImports: Array.from(ctx.edgeImports).sort(),
    hoistedStyles: ctx.hoistedStyles,
    warnings: ctx.warnings,
  };
}

module.exports = {
  compileView,
  parseTemplate,
  EDGE_COMPONENT_MAP,
};
