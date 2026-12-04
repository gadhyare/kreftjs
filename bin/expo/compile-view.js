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
const { rewriteScopeIdentifiers } = require('./compile-script.js');
const { parseDeclarations } = require('./compile-style.js');
const { resolveTailwindToken } = require('./tailwind-rn.js');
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
  if (lower === 'a' && node && node.attrs && node.attrs.some((a) => a.name === 'k-link' || a.name === ':k-link')) {
    ctx.edgeImports.add('KreftLink');
    return 'KreftLink';
  }
  if (lower === 'button') { ctx.rnImports.add('Pressable'); return 'Pressable'; }
  if (lower === 'input' || lower === 'textarea') { ctx.rnImports.add('TextInput'); return 'TextInput'; }
  if (lower === 'img') { ctx.rnImports.add('Image'); return 'Image'; }
  if (lower === 'scroll-view') { ctx.rnImports.add('ScrollView'); return 'ScrollView'; }
  if (TEXT_TAGS.has(lower)) { ctx.rnImports.add('Text'); return 'Text'; }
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

  ctx.rnImports.add('View');
  return 'View';
}

function getAttr(node, name) {
  return node.attrs.find((a) => a.name === name);
}

function hoistStyleObj(obj, ctx) {
  const sig = JSON.stringify(obj);
  if (ctx.hoistedBySig.has(sig)) return `styles.${ctx.hoistedBySig.get(sig)}`;
  const key = `__s${ctx.hoistedCount++}`;
  ctx.hoistedBySig.set(sig, key);
  ctx.hoistedStyles[key] = obj;
  return `styles.${key}`;
}

/**
 * Builds the `style={...}` prop expression for an element from `class`, `:class`, `style`, and `k-show`.
 */
function buildStyleProp(node, ctx, localNames) {
  const styleParts = [];
  const tagKey = `__tag_${node.tag.toLowerCase()}`;
  if (ctx.styleKeys.has(tagKey)) styleParts.push(`styles.${tagKey}`);

  const classAttr = getAttr(node, 'class');
  if (classAttr && typeof classAttr.value === 'string') {
    if (classAttr.dynamic) {
      const expr = rewriteScopeIdentifiers(classAttr.value, ctx.scopeNames, localNames);
      styleParts.push(`__resolveClass(styles, ${expr}, themeStyles)`);
    } else {
      const twMerged = {};
      for (const cls of classAttr.value.trim().split(/\s+/).filter(Boolean)) {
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

  if (styleParts.length === 0) return '';
  if (styleParts.length === 1) return ` style={${styleParts[0]}}`;
  return ` style={[${styleParts.join(', ')}]}`;
}

const MODAL_LIKE_COMPONENTS = new Set([
  'EdgeSideNav', 'EdgeModal', 'EdgeFullscreenModal', 'EdgeBottomSheet',
  'EdgeSheet', 'EdgeActionSheet', 'EdgeAlertDialog', 'EdgeMenu', 'EdgeLoadingModal',
]);
const BOOLEAN_MODEL_COMPONENTS = new Set(['EdgeSwitch', 'EdgeCheckbox']);
const SELECT_MODEL_COMPONENTS = new Set(['EdgeSelect', 'EdgeTabRow', 'EdgeButtonGroup', 'EdgeRadioGroup', 'EdgeSlider']);

/**
 * Compiles non-directive attributes on an element into JSX props.
 */
function compileProps(node, nativeTag, ctx, localNames) {
  const props = [];
  const skipNames = new Set(['k-if', 'k-elif', 'k-else', 'k-each', 'k-key', 'k-show', 'class', ':class', 'style', ':style']);

  for (const attr of node.attrs) {
    if (skipNames.has(attr.name)) continue;
    if (attr.name.startsWith('k-slot:')) continue;
    if (attr.name === 'k-link' || attr.name === ':k-link') {
      if (attr.dynamic || attr.name === ':k-link') {
        const expr = rewriteScopeIdentifiers(String(attr.value), ctx.scopeNames, localNames);
        props.push(`to={${expr}}`);
      } else {
        props.push(`to=${JSON.stringify(attr.value)}`);
      }
      continue;
    }
    // Skip web-only k-* directives (k-animate, k-ref, k-cloak, etc.) and dotted modifiers.
    if (attr.name.startsWith('k-') && attr.name !== 'k-model') continue;

    if (attr.name === 'k-model' && typeof attr.value === 'string') {
      const target = rewriteScopeIdentifiers(attr.value.trim(), ctx.scopeNames, localNames);
      if (MODAL_LIKE_COMPONENTS.has(nativeTag)) {
        props.push(`open={Boolean(${target})}`);
        props.push(`onClose={() => { ${target} = false; }}`);
      } else if (BOOLEAN_MODEL_COMPONENTS.has(nativeTag)) {
        props.push(`value={Boolean(${target})}`);
        props.push(`checked={Boolean(${target})}`);
        props.push(`onValueChange={(__val) => { ${target} = __val; }}`);
      } else if (SELECT_MODEL_COMPONENTS.has(nativeTag)) {
        props.push(`value={${target}}`);
        props.push(`active={${target}}`);
        props.push(`onChange={(__val) => { ${target} = __val; }}`);
      } else {
        props.push(`value={String(${target} ?? '')}`);
        props.push(`onChangeText={(__val) => { ${target} = __val; }}`);
      }
      continue;
    }

    if (attr.name.startsWith('@')) {
      const eventName = attr.name.slice(1).split('.')[0];
      const rnEvent = eventName === 'click' || eventName === 'tap' || eventName === 'submit'
        ? 'onPress'
        : eventName === 'longpress' ? 'onLongPress' : `on${eventName[0].toUpperCase()}${eventName.slice(1)}`;
      const rawHandler = String(attr.value).trim();
      const rewritten = rewriteScopeIdentifiers(rawHandler, ctx.scopeNames, localNames);
      const isDirectRef = /^[A-Za-z_$.][\w$.]*$/.test(rewritten);
      props.push(`${rnEvent}={${isDirectRef ? rewritten : `() => { ${rewritten}; }`}}`);
      continue;
    }

    if (attr.name.startsWith(':')) {
      const propName = attr.name.slice(1);
      const rewritten = rewriteScopeIdentifiers(String(attr.value), ctx.scopeNames, localNames);
      if (nativeTag === 'Image' && propName === 'src') {
        props.push(`source={{ uri: ${rewritten} }}`);
      } else {
        props.push(`${propName}={${rewritten}}`);
      }
      continue;
    }

    if (nativeTag === 'Image' && attr.name === 'src') {
      props.push(`source={{ uri: ${JSON.stringify(attr.value)} }}`);
      continue;
    }
    if (nativeTag === 'TextInput' && attr.name === 'type' && attr.value === 'password') {
      props.push('secureTextEntry');
      continue;
    }
    if (nativeTag === 'TextInput' && attr.name === 'type') continue;

    if (attr.dynamic) {
      const rewritten = rewriteScopeIdentifiers(String(attr.value), ctx.scopeNames, localNames);
      props.push(`${attr.name}={${rewritten}}`);
    } else if (attr.value === true) {
      props.push(attr.name);
    } else if (!attr.quoted && (attr.value === 'true' || attr.value === 'false')) {
      // Browser Kreft evaluates `floating=false` as the boolean false; keep native in step, or the
      // truthy string "false" turns the prop on (e.g. a bottom bar that floats when told not to).
      props.push(`${attr.name}={${attr.value}}`);
    } else {
      props.push(`${attr.name}=${JSON.stringify(attr.value)}`);
    }
  }

  return props.length ? ' ' + props.join(' ') : '';
}

/**
 * Emits JSX for a list of sibling AST nodes, grouping `k-if` / `k-elif` / `k-else` chains.
 */
function emitChildren(nodes, parentTag, ctx, localNames, indent) {
  const out = [];
  const insideText = TEXT_CONTAINERS.has(parentTag);

  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];

    if (node.type === 'text') {
      const trimmed = node.value.replace(/\s+/g, ' ');
      if (!trimmed.trim()) continue;
      const rendered = emitTextSegments(trimmed.trim(), ctx, localNames);
      if (insideText) {
        out.push(rendered);
      } else {
        ctx.rnImports.add('Text');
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
      out.push(`${indent}{${emitIfChain(branches, ctx, localNames, indent)}}`);
      continue;
    }

    out.push(emitElement(node, ctx, localNames, indent));
  }

  return out.join('\n');
}

function emitTextSegments(text, ctx, localNames) {
  const segments = splitTextInterpolation(text);
  return segments.map((seg) => {
    if (seg.type === 'literal') return seg.value;
    return `{${compilePipeExpr(seg.value, ctx.scopeNames, localNames)}}`;
  }).join('');
}

function emitIfChain(branches, ctx, localNames, indent) {
  let expr = 'null';
  for (let i = branches.length - 1; i >= 0; i--) {
    const { cond, node } = branches[i];
    const body = emitElement(node, ctx, localNames, indent + '  ').trim();
    if (cond == null) {
      expr = `(${body})`;
    } else {
      const test = rewriteScopeIdentifiers(String(cond), ctx.scopeNames, localNames);
      expr = `(${test}) ? (${body}) : ${expr}`;
    }
  }
  return expr;
}

function emitElement(node, ctx, localNames, indent) {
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
      const innerJsx = emitElementWithKey(withoutEach, keyExpr, ctx, innerLocals, indent + '  ').trim();
      return `${indent}{(${listExpr} || []).map((${itemVar}, ${idxVar}) => (\n${indent}  ${innerJsx}\n${indent}))}`;
    }
  }

  return emitElementWithKey(node, null, ctx, localNames, indent);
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

function emitElementWithKey(node, keyExpr, ctx, localNames, indent) {
  const nativeTag = resolveNativeTag(node.tag, ctx, node);
  const keyProp = keyExpr ? ` key={${keyExpr}}` : '';
  const anim = readNativeAnimate(node);
  // A `k-animate` element is wrapped in <EdgeAnimate>; React needs the key on the wrapper.
  const innerKeyProp = anim ? '' : keyProp;
  const styleProp = buildStyleProp(node, ctx, localNames);
  const otherProps = compileProps(node, nativeTag, ctx, localNames);
  const { slotProps, defaultChildren } = extractNamedSlots(node.children, ctx, localNames, indent);
  const slotPropStr = slotProps.length ? ' ' + slotProps.join(' ') : '';

  let jsx;
  if (defaultChildren.length === 0) {
    jsx = `${indent}<${nativeTag}${innerKeyProp}${styleProp}${otherProps}${slotPropStr} />`;
  } else {
    const childrenJsx = emitChildren(defaultChildren, nativeTag, ctx, localNames, indent + '  ');
    if (!childrenJsx) {
      jsx = `${indent}<${nativeTag}${innerKeyProp}${styleProp}${otherProps}${slotPropStr} />`;
    } else if (TEXT_CONTAINERS.has(nativeTag) && !childrenJsx.includes('\n')) {
      jsx = `${indent}<${nativeTag}${innerKeyProp}${styleProp}${otherProps}${slotPropStr}>${childrenJsx}</${nativeTag}>`;
    } else {
      jsx = `${indent}<${nativeTag}${innerKeyProp}${styleProp}${otherProps}${slotPropStr}>\n${childrenJsx}\n${indent}</${nativeTag}>`;
    }
  }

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
function compileView(template, { scopeNames, styleKeys, themeKeys = [], fileLabel = 'Component.kreft' }) {
  const ctx = {
    scopeNames,
    styleKeys: new Set(styleKeys || []),
    themeKeys: new Set(themeKeys || []),
    fileLabel,
    rnImports: new Set(['View']),
    edgeImports: new Set(),
    hoistedStyles: {},
    hoistedBySig: new Map(),
    hoistedCount: 0,
    warnings: [],
  };

  const expanded = expandBlocks(template || '');
  const ast = parseTemplate(expanded);
  const nonEmpty = ast.filter((n) => n.type === 'element' || (n.type === 'text' && n.value.trim()));

  let jsx;
  if (nonEmpty.length === 0) {
    jsx = '    <View />';
  } else if (nonEmpty.length === 1 && nonEmpty[0].type === 'element' && !getAttr(nonEmpty[0], 'k-if') && !getAttr(nonEmpty[0], 'k-each')) {
    jsx = emitElement(nonEmpty[0], ctx, new Set(), '    ');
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
