/*
 * A small DOM for drawing Kreft pages on the server, with no dependency.
 *
 * It has what the Kreft runtime uses (nodes, attributes, <template> content, innerHTML parsing and serialising,
 * classList, style, dataset, simple selectors, events that never fire by themselves) and nothing a server does not
 * need: no layout, no painting, no network. `kreft serve` and `kreft dev` run each page in a fresh sandbox with a
 * document from here (bin/ssr/light.js); jsdom stays available as the heavier engine (KREFT_SSR_ENGINE=jsdom).
 */
'use strict';

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
const RAW = new Set(['script', 'style', 'textarea', 'title', 'xmp', 'iframe', 'noembed', 'noframes', 'plaintext']);
const ESCAPABLE_RAW = new Set(['textarea', 'title']);
const SVG_NS = 'http://www.w3.org/2000/svg', HTML_NS = 'http://www.w3.org/1999/xhtml';
// a <p> closes when one of these starts (the rule browsers follow, so server and browser draw the same tree)
const CLOSES_P = new Set(['address', 'article', 'aside', 'blockquote', 'details', 'div', 'dl', 'fieldset', 'figcaption', 'figure', 'footer', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hgroup', 'hr', 'main', 'menu', 'nav', 'ol', 'p', 'pre', 'section', 'table', 'ul']);

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', copy: '©', reg: '®', hellip: '…', mdash: '—', ndash: '–', laquo: '«', raquo: '»', times: '×', middot: '·', bull: '•', rarr: '→', larr: '←', trade: '™', euro: '€', deg: '°' };
function decode(s) {
  if (s.indexOf('&') < 0) return s;
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      try { return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m; } catch (_) { return m; }
    }
    const v = NAMED[e.toLowerCase()];
    return v === undefined ? m : v;
  });
}
const escText = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/ /g, '&nbsp;');
const escAttr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/ /g, '&nbsp;');

/* ------------------------------------------------------------------ events (kept, only fired when someone calls dispatchEvent) */
class Event {
  constructor(type, init = {}) { this.type = type; this.bubbles = !!init.bubbles; this.cancelable = !!init.cancelable; this.defaultPrevented = false; this.target = null; this.currentTarget = null; this.detail = init.detail; this._stop = false; this.timeStamp = Date.now(); }
  preventDefault() { if (this.cancelable) this.defaultPrevented = true; }
  stopPropagation() { this._stop = true; }
  stopImmediatePropagation() { this._stop = true; this._stopNow = true; }
}
class CustomEvent extends Event {}
class EventTarget {
  addEventListener(type, fn, opts) { if (!fn) return; const l = (this._listeners || (this._listeners = {})); (l[type] || (l[type] = [])).push({ fn, once: !!(opts && opts.once) }); }
  removeEventListener(type, fn) { const list = this._listeners && this._listeners[type]; if (list) this._listeners[type] = list.filter((x) => x.fn !== fn); }
  dispatchEvent(ev) {
    if (!ev.target) ev.target = this;
    for (let node = this; node; node = ev.bubbles ? node.parentNode : null) {
      const list = node._listeners && node._listeners[ev.type];
      ev.currentTarget = node;
      if (list) for (const l of [...list]) {
        if (l.once) node.removeEventListener(ev.type, l.fn);
        try { typeof l.fn === 'function' ? l.fn.call(node, ev) : l.fn.handleEvent(ev); } catch (e) { if (node.ownerDocument && node.ownerDocument._onError) node.ownerDocument._onError(e); }
        if (ev._stopNow) break;
      }
      if (ev._stop) break;
    }
    return !ev.defaultPrevented;
  }
}

/* ------------------------------------------------------------------ nodes */
class Node extends EventTarget {
  constructor(doc, type) { super(); this.ownerDocument = doc; this.nodeType = type; this.parentNode = null; this.childNodes = []; }
  get parentElement() { return this.parentNode && this.parentNode.nodeType === 1 ? this.parentNode : null; }
  get firstChild() { return this.childNodes[0] || null; }
  get lastChild() { return this.childNodes[this.childNodes.length - 1] || null; }
  get nextSibling() { const p = this.parentNode; if (!p) return null; const i = p.childNodes.indexOf(this); return p.childNodes[i + 1] || null; }
  get previousSibling() { const p = this.parentNode; if (!p) return null; const i = p.childNodes.indexOf(this); return i > 0 ? p.childNodes[i - 1] : null; }
  get isConnected() { let n = this; while (n.parentNode) n = n.parentNode; return n.nodeType === 9; }
  getRootNode() { let n = this; while (n.parentNode) n = n.parentNode; return n; }
  hasChildNodes() { return this.childNodes.length > 0; }
  contains(other) { for (let n = other; n; n = n.parentNode) if (n === this) return true; return false; }
  _adopt(child) {
    if (child.nodeType === 11) return [...child.childNodes].map((c) => { c.parentNode = null; return c; }).map((c) => { child.childNodes.length = 0; return c; });
    if (child.parentNode) child.parentNode.removeChild(child);
    return [child];
  }
  insertBefore(child, ref) {
    if (ref && ref.parentNode !== this) throw new Error('insertBefore: the reference node is not a child of this node');
    const nodes = child.nodeType === 11 ? [...child.childNodes] : [child];
    if (child.nodeType === 11) { child.childNodes.length = 0; nodes.forEach((n) => { n.parentNode = null; }); }
    else if (child.parentNode) child.parentNode.removeChild(child);
    let i = ref ? this.childNodes.indexOf(ref) : this.childNodes.length;
    for (const n of nodes) { n.parentNode = this; this.childNodes.splice(i++, 0, n); }
    return child;
  }
  appendChild(child) { return this.insertBefore(child, null); }
  removeChild(child) { const i = this.childNodes.indexOf(child); if (i < 0) throw new Error('removeChild: not a child'); this.childNodes.splice(i, 1); child.parentNode = null; return child; }
  replaceChild(child, old) { this.insertBefore(child, old); return this.removeChild(old); }
  remove() { if (this.parentNode) this.parentNode.removeChild(this); }
  before(...nodes) { const p = this.parentNode; if (p) for (const n of nodes) p.insertBefore(typeof n === 'string' ? this.ownerDocument.createTextNode(n) : n, this); }
  after(...nodes) { const p = this.parentNode; if (!p) return; let ref = this.nextSibling; for (const n of nodes) p.insertBefore(typeof n === 'string' ? this.ownerDocument.createTextNode(n) : n, ref); }
  replaceWith(...nodes) { const p = this.parentNode; if (!p) return; this.before(...nodes); this.remove(); }
  append(...nodes) { for (const n of nodes) this.appendChild(typeof n === 'string' ? this.ownerDocument.createTextNode(n) : n); }
  prepend(...nodes) { const ref = this.firstChild; for (const n of nodes) this.insertBefore(typeof n === 'string' ? this.ownerDocument.createTextNode(n) : n, ref); }
  normalize() {
    for (let i = 0; i < this.childNodes.length; i++) {
      const c = this.childNodes[i];
      if (c.nodeType === 3) { while (this.childNodes[i + 1] && this.childNodes[i + 1].nodeType === 3) { c.data += this.childNodes[i + 1].data; this.childNodes[i + 1].parentNode = null; this.childNodes.splice(i + 1, 1); } if (!c.data) { this.childNodes.splice(i, 1); c.parentNode = null; i--; } }
      else if (c.normalize) c.normalize();
    }
  }
  get textContent() { return this.childNodes.map((c) => (c.nodeType === 8 ? '' : c.textContent)).join(''); }
  set textContent(v) { for (const c of this.childNodes) c.parentNode = null; this.childNodes = []; if (v !== '' && v != null) this.appendChild(this.ownerDocument.createTextNode(String(v))); }
  cloneNode(deep) {
    const c = this._shallow();
    if (deep) for (const k of this.childNodes) c.appendChild(k.cloneNode(true));
    return c;
  }
}

class CharacterData extends Node {
  constructor(doc, type, data) { super(doc, type); this.data = String(data); }
  get nodeValue() { return this.data; } set nodeValue(v) { this.data = String(v); }
  get textContent() { return this.data; } set textContent(v) { this.data = String(v); }
  get length() { return this.data.length; }
}
class Text extends CharacterData {
  constructor(doc, data) { super(doc, 3, data); }
  get nodeName() { return '#text'; }
  get wholeText() { return this.data; }
  _shallow() { return new Text(this.ownerDocument, this.data); }
}
class Comment extends CharacterData {
  constructor(doc, data) { super(doc, 8, data); }
  get nodeName() { return '#comment'; }
  _shallow() { return new Comment(this.ownerDocument, this.data); }
}
class DocumentFragment extends Node {
  constructor(doc) { super(doc, 11); }
  get nodeName() { return '#document-fragment'; }
  get children() { return this.childNodes.filter((c) => c.nodeType === 1); }
  get firstElementChild() { return this.children[0] || null; }
  get innerHTML() { return serializeChildren(this); }
  _shallow() { return new DocumentFragment(this.ownerDocument); }
  querySelector(s) { return querySelectorAll(this, s, true)[0] || null; }
  querySelectorAll(s) { return querySelectorAll(this, s, false); }
  getElementById(id) { return querySelectorAll(this, null, true, (e) => e.getAttribute('id') === id)[0] || null; }
}

/* ------------------------------------------------------------------ attributes, classList, style, dataset */
class Attr { constructor(name, value) { this.name = name; this.localName = name; this.value = value; } get nodeValue() { return this.value; } }
function attributesOf(el) {
  const list = el._attrs;
  const view = new Proxy(list, {
    get(t, k) {
      if (k === 'length') return t.length;
      if (k === 'item') return (i) => t[i] || null;
      if (k === 'getNamedItem') return (n) => t.find((a) => a.name === String(n).toLowerCase()) || null;
      if (k === Symbol.iterator) return t[Symbol.iterator].bind(t);
      if (typeof k === 'string' && /^\d+$/.test(k)) return t[Number(k)];
      if (typeof k === 'string') return t.find((a) => a.name === k);
      return t[k];
    },
  });
  return view;
}
class DOMTokenList {
  constructor(el) { this.el = el; }
  _list() { return (this.el.getAttribute('class') || '').split(/\s+/).filter(Boolean); }
  _set(list) { this.el.setAttribute('class', list.join(' ')); }
  get length() { return this._list().length; }
  get value() { return this.el.getAttribute('class') || ''; }
  item(i) { return this._list()[i] || null; }
  contains(c) { return this._list().includes(c); }
  add(...cs) { const l = this._list(); for (const c of cs) if (!l.includes(c)) l.push(c); this._set(l); }
  remove(...cs) { const l = this._list().filter((x) => !cs.includes(x)); if (this.el.hasAttribute('class')) this._set(l); }
  toggle(c, force) { const has = this.contains(c); const want = force === undefined ? !has : !!force; if (want && !has) this.add(c); if (!want && has) this.remove(c); return want; }
  replace(a, b) { const l = this._list(); const i = l.indexOf(a); if (i < 0) return false; l[i] = b; this._set(l); return true; }
  forEach(fn) { this._list().forEach(fn); }
  [Symbol.iterator]() { return this._list()[Symbol.iterator](); }
  toString() { return this.value; }
}
const kebab = (p) => (p.startsWith('--') ? p : p.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase()).replace(/^(webkit|moz|ms)-/, '-$1-'));
function parseStyle(text) {
  const out = new Map();
  for (const part of String(text || '').split(';')) {
    const i = part.indexOf(':');
    if (i < 0) continue;
    const k = part.slice(0, i).trim(), v = part.slice(i + 1).trim();
    if (k) out.set(k.startsWith('--') ? k : k.toLowerCase(), v);
  }
  return out;
}
function styleOf(el) {
  const read = () => parseStyle(el.getAttribute('style'));
  const write = (m) => { const s = [...m].filter(([, v]) => v !== '' && v != null).map(([k, v]) => `${k}: ${v}`).join('; '); if (s) el.setAttribute('style', s + ';'); else el.removeAttribute('style'); };
  const api = {
    getPropertyValue: (p) => read().get(kebab(p)) || '',
    setProperty: (p, v, prio) => { const m = read(); m.set(kebab(p), v == null ? '' : String(v) + (prio === 'important' ? ' !important' : '')); write(m); },
    removeProperty: (p) => { const m = read(); const old = m.get(kebab(p)) || ''; m.delete(kebab(p)); write(m); return old; },
    item: (i) => [...read().keys()][i] || '',
  };
  return new Proxy(api, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'cssText') return el.getAttribute('style') || '';
      if (k === 'length') return read().size;
      if (typeof k !== 'string') return undefined;
      return read().get(kebab(k)) || '';
    },
    set(t, k, v) {
      if (k === 'cssText') { if (v) el.setAttribute('style', String(v)); else el.removeAttribute('style'); return true; }
      t.setProperty(k, v);
      return true;
    },
  });
}
const camel = (s) => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
const dashed = (s) => s.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());
function datasetOf(el) {
  return new Proxy({}, {
    get(_, k) { return typeof k === 'string' ? el.getAttribute('data-' + dashed(k)) ?? undefined : undefined; },
    set(_, k, v) { el.setAttribute('data-' + dashed(k), String(v)); return true; },
    deleteProperty(_, k) { el.removeAttribute('data-' + dashed(k)); return true; },
    has(_, k) { return el.hasAttribute('data-' + dashed(String(k))); },
    ownKeys() { return el._attrs.filter((a) => a.name.startsWith('data-')).map((a) => camel(a.name.slice(5))); },
    getOwnPropertyDescriptor(_, k) { const v = el.getAttribute('data-' + dashed(String(k))); return v == null ? undefined : { value: v, enumerable: true, configurable: true }; },
  });
}

/* ------------------------------------------------------------------ elements */
const BOOL_PROPS = ['checked', 'disabled', 'selected', 'hidden', 'readOnly', 'required', 'multiple', 'autofocus', 'open'];
class Element extends Node {
  constructor(doc, name, ns) {
    super(doc, 1);
    this.namespaceURI = ns || HTML_NS;
    this.localName = ns === SVG_NS ? name : name.toLowerCase();
    this._attrs = [];
    if (this.localName === 'template' && this.namespaceURI === HTML_NS) this.content = new DocumentFragment(doc);
  }
  get tagName() { return this.namespaceURI === HTML_NS ? this.localName.toUpperCase() : this.localName; }
  get nodeName() { return this.tagName; }
  get attributes() { return attributesOf(this); }
  getAttribute(n) { const a = this._attrs.find((x) => x.name === String(n).toLowerCase() || x.name === n); return a ? a.value : null; }
  getAttributeNames() { return this._attrs.map((a) => a.name); }
  hasAttribute(n) { return this.getAttribute(n) !== null; }
  hasAttributes() { return this._attrs.length > 0; }
  setAttribute(n, v) {
    const name = this.namespaceURI === HTML_NS ? String(n).toLowerCase() : String(n);
    const a = this._attrs.find((x) => x.name === name);
    if (a) a.value = String(v); else this._attrs.push(new Attr(name, String(v)));
  }
  setAttributeNS(_ns, n, v) { this.setAttribute(n, v); }
  removeAttribute(n) { const name = String(n).toLowerCase(); this._attrs = this._attrs.filter((x) => x.name !== name && x.name !== n); }
  removeAttributeNS(_ns, n) { this.removeAttribute(n); }
  toggleAttribute(n, force) { const has = this.hasAttribute(n); const want = force === undefined ? !has : !!force; if (want && !has) this.setAttribute(n, ''); if (!want && has) this.removeAttribute(n); return want; }
  get id() { return this.getAttribute('id') || ''; } set id(v) { this.setAttribute('id', v); }
  get className() { return this.getAttribute('class') || ''; } set className(v) { this.setAttribute('class', v); }
  get classList() { return new DOMTokenList(this); }
  get style() { return styleOf(this); }
  set style(v) { if (v) this.setAttribute('style', String(v)); else this.removeAttribute('style'); }
  get dataset() { return datasetOf(this); }
  get children() { return this.childNodes.filter((c) => c.nodeType === 1); }
  get childElementCount() { return this.children.length; }
  get firstElementChild() { return this.children[0] || null; }
  get lastElementChild() { const c = this.children; return c[c.length - 1] || null; }
  get nextElementSibling() { for (let n = this.nextSibling; n; n = n.nextSibling) if (n.nodeType === 1) return n; return null; }
  get previousElementSibling() { for (let n = this.previousSibling; n; n = n.previousSibling) if (n.nodeType === 1) return n; return null; }
  get innerHTML() { return serializeChildren(this.content || this); }
  set innerHTML(html) {
    const target = this.content || this;
    for (const c of target.childNodes) c.parentNode = null;
    target.childNodes = [];
    parseInto(String(html == null ? '' : html), target, this.ownerDocument, this.localName);
  }
  get outerHTML() { return serialize(this); }
  set outerHTML(html) { const f = this.ownerDocument.createDocumentFragment(); parseInto(String(html), f, this.ownerDocument, this.parentNode && this.parentNode.localName); this.replaceWith(f); }
  get innerText() { return this.textContent; } set innerText(v) { this.textContent = v; }
  insertAdjacentHTML(where, html) {
    const f = this.ownerDocument.createDocumentFragment();
    parseInto(String(html), f, this.ownerDocument, this.localName);
    const w = String(where).toLowerCase();
    if (w === 'beforebegin') this.before(f); else if (w === 'afterend') this.after(f); else if (w === 'afterbegin') this.prepend(f); else this.appendChild(f);
  }
  insertAdjacentElement(where, el) { const w = String(where).toLowerCase(); if (w === 'beforebegin') this.before(el); else if (w === 'afterend') this.after(el); else if (w === 'afterbegin') this.prepend(el); else this.appendChild(el); return el; }
  querySelector(s) { return querySelectorAll(this, s, true)[0] || null; }
  querySelectorAll(s) { return querySelectorAll(this, s, false); }
  getElementsByTagName(t) { const n = String(t).toLowerCase(); return querySelectorAll(this, null, false, (e) => n === '*' || e.localName === n); }
  getElementsByClassName(c) { return querySelectorAll(this, null, false, (e) => e.classList.contains(c)); }
  matches(s) { return parseSelector(s).some((sel) => matchComplex(this, sel)); }
  closest(s) { const sels = parseSelector(s); for (let n = this; n && n.nodeType === 1; n = n.parentNode) if (sels.some((sel) => matchComplex(n, sel))) return n; return null; }
  getBoundingClientRect() { return { x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0, toJSON() { return this; } }; }
  getClientRects() { return []; }
  get offsetWidth() { return 0; } get offsetHeight() { return 0; } get clientWidth() { return 0; } get clientHeight() { return 0; }
  get scrollTop() { return 0; } set scrollTop(_) {} get scrollLeft() { return 0; } set scrollLeft(_) {}
  get scrollHeight() { return 0; } get scrollWidth() { return 0; }
  focus() { if (this.ownerDocument) this.ownerDocument.activeElement = this; } blur() {} click() { this.dispatchEvent(new Event('click', { bubbles: true, cancelable: true })); }
  scrollIntoView() {} scrollTo() {} scroll() {} animate() { return { finished: Promise.resolve(), cancel() {}, finish() {}, onfinish: null, addEventListener() {} }; }
  attachShadow() { const f = new DocumentFragment(this.ownerDocument); this.shadowRoot = f; return f; }
  // form fields: the value lives in the attribute (that is what the server sends)
  get value() {
    const t = this.localName;
    if (t === 'textarea') return this._value !== undefined ? this._value : this.textContent;
    if (t === 'select') { const o = this.options.find((x) => x.selected) || this.options[0]; return o ? o.value : ''; }
    if (t === 'option') return this.hasAttribute('value') ? this.getAttribute('value') : this.textContent.trim();
    return this._value !== undefined ? this._value : (this.getAttribute('value') ?? '');
  }
  set value(v) {
    const t = this.localName, s = v == null ? '' : String(v);
    if (t === 'textarea') { this._value = s; this.textContent = s; return; }
    if (t === 'select') { for (const o of this.options) o.selected = o.value === s; return; }
    if (t === 'input' && /^(checkbox|radio)$/i.test(this.getAttribute('type') || '')) { this.setAttribute('value', s); return; }
    this._value = s; this.setAttribute('value', s);
  }
  get options() { return this.localName === 'select' ? querySelectorAll(this, null, false, (e) => e.localName === 'option') : undefined; }
  get selectedIndex() { const o = this.options || []; return o.findIndex((x) => x.selected); }
  set selectedIndex(i) { (this.options || []).forEach((o, j) => { o.selected = j === i; }); }
  get type() { return (this.getAttribute('type') || (this.localName === 'button' ? 'submit' : this.localName === 'input' ? 'text' : '')).toLowerCase(); }
  set type(v) { this.setAttribute('type', v); }
  get name() { return this.getAttribute('name') || ''; } set name(v) { this.setAttribute('name', v); }
  // like a browser: href and src read as full addresses (a <base> resolves against the page, everything else against <base>)
  get href() { return this._resolve('href'); } set href(v) { this.setAttribute('href', v); }
  get src() { return this._resolve('src'); } set src(v) { this.setAttribute('src', v); }
  _resolve(attr) {
    const v = this.getAttribute(attr);
    if (v == null) return '';
    const doc = this.ownerDocument;
    try { return new URL(v, this.localName === 'base' ? doc.URL : doc.baseURI).href; } catch (_) { return v; }
  }
  get tabIndex() { return Number(this.getAttribute('tabindex') || -1); } set tabIndex(v) { this.setAttribute('tabindex', v); }
  get title() { return this.getAttribute('title') || ''; } set title(v) { this.setAttribute('title', v); }
  get lang() { return this.getAttribute('lang') || ''; } set lang(v) { this.setAttribute('lang', v); }
  get dir() { return this.getAttribute('dir') || ''; } set dir(v) { this.setAttribute('dir', v); }
  get placeholder() { return this.getAttribute('placeholder') || ''; } set placeholder(v) { this.setAttribute('placeholder', v); }
  get form() { return this.closest('form'); }
  get labels() { return []; }
  get validity() { return { valid: true }; } checkValidity() { return true; } reportValidity() { return true; } setCustomValidity() {}
  select() {} setSelectionRange() {} submit() {} reset() {} showModal() { this.setAttribute('open', ''); } show() { this.setAttribute('open', ''); } close() { this.removeAttribute('open'); }
  play() { return Promise.resolve(); } pause() {} load() {}
  _shallow() { const c = new Element(this.ownerDocument, this.localName, this.namespaceURI); c._attrs = this._attrs.map((a) => new Attr(a.name, a.value)); if (this.content) for (const k of this.content.childNodes) c.content.appendChild(k.cloneNode(true)); if (this._value !== undefined) c._value = this._value; return c; }
}
for (const p of BOOL_PROPS) {
  const attr = p.toLowerCase();
  Object.defineProperty(Element.prototype, p, {
    get() { return this.hasAttribute(attr); },
    set(v) {
      if (v) this.setAttribute(attr, ''); else this.removeAttribute(attr);
      // one checked radio per group, one selected option in a single select
      if (v && p === 'selected' && this.parentNode) { const sel = this.closest('select'); if (sel && !sel.hasAttribute('multiple')) for (const o of sel.options) if (o !== this) o.removeAttribute('selected'); }
    },
    configurable: true,
  });
}

/* ------------------------------------------------------------------ document */
class Document extends Node {
  constructor(url) {
    super(null, 9);
    this.ownerDocument = null;
    this._url = url || 'http://localhost/';
    this.readyState = 'loading';
    this.cookie = '';
    this.activeElement = null;
    this.visibilityState = 'visible'; this.hidden = false;
    const html = this.createElement('html');
    html.appendChild(this.createElement('head'));
    html.appendChild(this.createElement('body'));
    this.appendChild(html);
  }
  get nodeName() { return '#document'; }
  get documentElement() { return this.childNodes.find((c) => c.nodeType === 1) || null; }
  get head() { const h = this.documentElement; return h && h.children.find((c) => c.localName === 'head') || null; }
  get body() { const h = this.documentElement; return h && h.children.find((c) => c.localName === 'body') || null; }
  get title() { const t = this.querySelector('title'); return t ? t.textContent.trim() : ''; }
  set title(v) { let t = this.querySelector('title'); if (!t) { t = this.createElement('title'); this.head.appendChild(t); } t.textContent = v; }
  get URL() { return this._url; } get documentURI() { return this._url; }
  get baseURI() { const b = this.querySelector('base[href]'); try { return b ? new URL(b.getAttribute('href'), this._url).href : this._url; } catch (_) { return this._url; } }
  get location() { return this.defaultView ? this.defaultView.location : null; }
  get children() { return this.childNodes.filter((c) => c.nodeType === 1); }
  createElement(name) { return new Element(this, String(name)); }
  createElementNS(ns, name) { return new Element(this, String(name), ns === SVG_NS ? SVG_NS : ns === HTML_NS || !ns ? HTML_NS : ns); }
  createTextNode(t) { return new Text(this, t); }
  createComment(t) { return new Comment(this, t); }
  createDocumentFragment() { return new DocumentFragment(this); }
  createEvent() { return new Event(''); }
  createRange() { const doc = this; return { selectNodeContents() {}, setStart() {}, setEnd() {}, collapse() {}, createContextualFragment(html) { const f = doc.createDocumentFragment(); parseInto(String(html), f, doc, 'body'); return f; }, getBoundingClientRect: () => ({ top: 0, left: 0, width: 0, height: 0 }) }; }
  createTreeWalker(root, _show, filter) {
    const all = querySelectorAll(root, null, false, () => true);
    let i = -1;
    const ok = (n) => !filter || (typeof filter === 'function' ? filter(n) : filter.acceptNode(n)) === 1;
    return { currentNode: root, nextNode() { while (++i < all.length) if (ok(all[i])) return (this.currentNode = all[i]); return null; } };
  }
  importNode(n, deep) { return n.cloneNode(deep); }
  adoptNode(n) { return n; }
  getElementById(id) { return querySelectorAll(this, null, true, (e) => e.getAttribute('id') === id)[0] || null; }
  getElementsByTagName(t) { const n = String(t).toLowerCase(); return querySelectorAll(this, null, false, (e) => n === '*' || e.localName === n); }
  getElementsByClassName(c) { return querySelectorAll(this, null, false, (e) => e.classList.contains(c)); }
  querySelector(s) { return querySelectorAll(this, s, true)[0] || null; }
  querySelectorAll(s) { return querySelectorAll(this, s, false); }
  hasFocus() { return false; }
  execCommand() { return false; }
  getSelection() { return { removeAllRanges() {}, addRange() {}, toString: () => '' }; }
  // a whole page: <!doctype html><html>…
  write() {}
  _shallow() { return new Document(this._url); }
}
// every node made by this document belongs to it
for (const C of [Text, Comment, DocumentFragment, Element]) void C;

/* ------------------------------------------------------------------ HTML parser */
// parseInto(html, parent): adds the nodes of html to parent (an element's children, or a fragment)
function parseInto(html, parent, doc, contextTag) {
  const stack = [parent];
  const top = () => stack[stack.length - 1];
  const container = (n) => (n.content ? n.content : n);
  const svgDepth = () => stack.filter((n) => n.namespaceURI === SVG_NS).length;
  let i = 0;
  const len = html.length;
  const text = (s) => { if (!s) return; const t = container(top()); const last = t.lastChild; if (last && last.nodeType === 3) last.data += decode(s); else t.appendChild(doc.createTextNode(decode(s))); };
  const closeTo = (name) => {
    for (let k = stack.length - 1; k > 0; k--) if (stack[k].localName === name) { stack.length = k; return true; }
    return false;
  };
  void contextTag;
  while (i < len) {
    const lt = html.indexOf('<', i);
    if (lt < 0) { text(html.slice(i)); break; }
    if (lt > i) text(html.slice(i, lt));
    i = lt;
    if (html.startsWith('<!--', i)) {
      const end = html.indexOf('-->', i + 4);
      container(top()).appendChild(doc.createComment(html.slice(i + 4, end < 0 ? len : end)));
      i = end < 0 ? len : end + 3;
      continue;
    }
    if (html[i + 1] === '!' || html[i + 1] === '?') { const end = html.indexOf('>', i); i = end < 0 ? len : end + 1; continue; } // doctype, processing instruction
    if (html[i + 1] === '/') {
      const m = /^<\/([a-zA-Z][^\s/>]*)\s*>/.exec(html.slice(i, i + 200));
      if (!m) { text('<'); i++; continue; }
      const name = m[1].toLowerCase();
      if (name === 'p' && !stack.some((n) => n.localName === 'p')) container(top()).appendChild(doc.createElement('p')); // </p> alone makes an empty <p>
      else closeTo(stack.some((n) => n.localName === name) ? name : m[1]);
      i += m[0].length;
      continue;
    }
    const m = /^<([a-zA-Z][^\s/>]*)/.exec(html.slice(i, i + 200));
    if (!m) { text('<'); i++; continue; }
    const rawName = m[1];
    let j = i + m[0].length;
    const attrs = [];
    let selfClose = false;
    // attributes: name, name=value, name="value", name='value' (names may hold @ : # . [ ] { } like Kreft's)
    for (;;) {
      while (j < len && /\s/.test(html[j])) j++;
      if (j >= len) break;
      if (html[j] === '>') { j++; break; }
      if (html[j] === '/' && html[j + 1] === '>') { selfClose = true; j += 2; break; }
      if (html[j] === '/') { j++; continue; }
      let k = j;
      while (k < len && !/[\s=>]/.test(html[k]) && !(html[k] === '/' && html[k + 1] === '>')) k++;
      const name = html.slice(j, k);
      j = k;
      while (j < len && /\s/.test(html[j])) j++;
      let value = '';
      if (html[j] === '=') {
        j++;
        while (j < len && /\s/.test(html[j])) j++;
        const q = html[j];
        if (q === '"' || q === "'") { const end = html.indexOf(q, j + 1); value = html.slice(j + 1, end < 0 ? len : end); j = end < 0 ? len : end + 1; }
        else { let e = j; while (e < len && !/[\s>]/.test(html[e])) e++; value = html.slice(j, e); j = e; }
      }
      if (name && !attrs.some((a) => a[0] === name.toLowerCase())) attrs.push([name, decode(value)]);
    }
    const lower = rawName.toLowerCase();
    const inSvg = svgDepth() > 0 && lower !== 'foreignobject';
    const el = lower === 'svg' || inSvg ? doc.createElementNS(SVG_NS, inSvg ? rawName : 'svg') : doc.createElement(lower);
    for (const [n, v] of attrs) el.setAttribute(el.namespaceURI === SVG_NS ? n : n.toLowerCase(), v);
    // the tags browsers close by themselves
    if (lower === 'li') closeIn('li', ['ul', 'ol', 'menu']);
    else if (lower === 'dt' || lower === 'dd') { closeIn('dt', ['dl']); closeIn('dd', ['dl']); }
    else if (lower === 'option') { if (top().localName === 'option') stack.pop(); }
    else if (lower === 'optgroup') { if (top().localName === 'option') stack.pop(); if (top().localName === 'optgroup') stack.pop(); }
    else if (lower === 'tr') closeIn('tr', ['table', 'tbody', 'thead', 'tfoot']);
    else if (lower === 'td' || lower === 'th') { closeIn('td', ['tr']); closeIn('th', ['tr']); }
    else if (lower === 'thead' || lower === 'tbody' || lower === 'tfoot') { closeIn('tbody', ['table']); closeIn('thead', ['table']); closeIn('tfoot', ['table']); }
    if (CLOSES_P.has(lower) && top().localName === 'p') stack.pop();
    container(top()).appendChild(el);
    if (VOID.has(lower) && el.namespaceURI === HTML_NS) { i = j; continue; }
    if (selfClose && (el.namespaceURI === SVG_NS || lower.includes('-') || /[A-Z]/.test(rawName))) { i = j; continue; }
    if (RAW.has(lower) && el.namespaceURI === HTML_NS) {
      const re = new RegExp('</' + lower + '\\s*>', 'i');
      const rest = html.slice(j);
      const mm = re.exec(rest);
      const body = mm ? rest.slice(0, mm.index) : rest;
      if (body) el.appendChild(doc.createTextNode(ESCAPABLE_RAW.has(lower) ? decode(body) : body));
      i = j + (mm ? mm.index + mm[0].length : rest.length);
      continue;
    }
    stack.push(el);
    i = j;
  }
  function closeIn(name, scopes) {
    for (let k = stack.length - 1; k > 0; k--) {
      const n = stack[k].localName;
      if (n === name) { stack.length = k; return; }
      if (scopes.includes(n)) return;
    }
  }
}

/* ------------------------------------------------------------------ serialiser */
function serialize(node) {
  if (node.nodeType === 3) {
    const p = node.parentNode;
    return p && p.nodeType === 1 && RAW.has(p.localName) && !ESCAPABLE_RAW.has(p.localName) && p.namespaceURI === HTML_NS ? node.data : escText(node.data);
  }
  if (node.nodeType === 8) return '<!--' + node.data + '-->';
  if (node.nodeType === 11 || node.nodeType === 9) return serializeChildren(node);
  const name = node.localName;
  let s = '<' + name;
  for (const a of node._attrs) s += a.value === '' && !/^(value|alt|content|href|src|action)$/.test(a.name) ? ' ' + a.name : ` ${a.name}="${escAttr(a.value)}"`;
  if (node.namespaceURI === HTML_NS && VOID.has(name)) return s + '>';
  if (node.namespaceURI === SVG_NS && !node.childNodes.length) return s + '/>';
  return s + '>' + serializeChildren(node.content || node) + '</' + name + '>';
}
function serializeChildren(node) { let s = ''; for (const c of node.childNodes) s += serialize(c); return s; }

/* ------------------------------------------------------------------ selectors (the simple ones the runtime and pages use) */
const selCache = new Map();
// 'a.b[c="d"] > e, f' → [ [ {compound, combinator}… ] … ]
function parseSelector(text) {
  const key = String(text);
  if (selCache.has(key)) return selCache.get(key);
  const groups = [];
  for (const part of splitTop(key, ',')) {
    const steps = [];
    let comb = ' ';
    const re = /\s*([>+~])\s*|\s+|([^\s>+~]+)/g;
    let m;
    const src = part.trim();
    let buf = '';
    // tokenise while keeping [ … ] and ( … ) together
    const tokens = [];
    let depth = 0, cur = '';
    for (const ch of src) {
      if (ch === '[' || ch === '(') depth++;
      if (ch === ']' || ch === ')') depth--;
      if (depth === 0 && /[\s>+~]/.test(ch)) { if (cur) tokens.push(cur); cur = ''; if (/[>+~]/.test(ch)) tokens.push(ch); continue; }
      cur += ch;
    }
    if (cur) tokens.push(cur);
    void re; void m; void buf;
    for (const t of tokens) {
      if (/^[>+~]$/.test(t)) { comb = t; continue; }
      steps.push({ comb, compound: parseCompound(t) });
      comb = ' ';
    }
    if (steps.length) groups.push(steps);
  }
  if (selCache.size > 500) selCache.clear();
  selCache.set(key, groups);
  return groups;
}
function splitTop(s, sep) {
  const out = []; let depth = 0, q = null, cur = '';
  for (const ch of s) {
    if (q) { if (ch === q) q = null; cur += ch; continue; }
    if (ch === '"' || ch === "'") { q = ch; cur += ch; continue; }
    if (ch === '[' || ch === '(') depth++;
    if (ch === ']' || ch === ')') depth--;
    if (ch === sep && depth === 0) { out.push(cur); cur = ''; continue; }
    cur += ch;
  }
  out.push(cur);
  return out;
}
function parseCompound(t) {
  const c = { tag: null, id: null, classes: [], attrs: [], nots: [] };
  const re = /^(\*|[a-zA-Z][\w-]*)|#([\w-]+)|\.([\w-]+)|\[\s*([^\s~|^$*=\]]+)\s*(?:([~|^$*]?=)\s*(?:"([^"]*)"|'([^']*)'|([^\]\s]*)))?\s*\]|:not\(([^)]*)\)|:([\w-]+)(?:\(([^)]*)\))?/g;
  let m;
  while ((m = re.exec(t))) {
    if (m[0] === '') break;
    if (m[1]) c.tag = m[1] === '*' ? null : m[1].toLowerCase();
    else if (m[2]) c.id = m[2];
    else if (m[3]) c.classes.push(m[3]);
    else if (m[4]) c.attrs.push({ name: m[4].toLowerCase(), op: m[5] || null, value: m[6] ?? m[7] ?? m[8] ?? '' });
    else if (m[9]) c.nots.push(parseSelector(m[9]));
    else if (m[10]) c.pseudo = m[10];
  }
  return c;
}
function matchCompound(el, c) {
  if (el.nodeType !== 1) return false;
  if (c.tag && el.localName.toLowerCase() !== c.tag) return false;
  if (c.id && el.getAttribute('id') !== c.id) return false;
  if (c.classes.length) { const cl = (el.getAttribute('class') || '').split(/\s+/); if (!c.classes.every((x) => cl.includes(x))) return false; }
  for (const a of c.attrs) {
    const v = el.getAttribute(a.name);
    if (v === null) return false;
    if (!a.op) continue;
    if (a.op === '=' && v !== a.value) return false;
    if (a.op === '~=' && !v.split(/\s+/).includes(a.value)) return false;
    if (a.op === '^=' && !v.startsWith(a.value)) return false;
    if (a.op === '$=' && !v.endsWith(a.value)) return false;
    if (a.op === '*=' && !v.includes(a.value)) return false;
    if (a.op === '|=' && v !== a.value && !v.startsWith(a.value + '-')) return false;
  }
  for (const n of c.nots) if (n.some((sel) => matchComplex(el, sel))) return false;
  if (c.pseudo === 'checked' && !el.hasAttribute('checked') && !el.hasAttribute('selected')) return false;
  if (c.pseudo === 'disabled' && !el.hasAttribute('disabled')) return false;
  if (c.pseudo === 'first-child' && el.previousElementSibling) return false;
  if (c.pseudo === 'last-child' && el.nextElementSibling) return false;
  if (c.pseudo === 'focus' || c.pseudo === 'hover' || c.pseudo === 'focus-visible' || c.pseudo === 'focus-within') return false;
  return true;
}
function matchComplex(el, steps, k = steps.length - 1) {
  if (!matchCompound(el, steps[k].compound)) return false;
  if (k === 0) return true;
  const comb = steps[k].comb;
  if (comb === '>') return el.parentNode && el.parentNode.nodeType === 1 ? matchComplex(el.parentNode, steps, k - 1) : false;
  if (comb === '+') { const p = el.previousElementSibling; return p ? matchComplex(p, steps, k - 1) : false; }
  if (comb === '~') { for (let p = el.previousElementSibling; p; p = p.previousElementSibling) if (matchComplex(p, steps, k - 1)) return true; return false; }
  for (let p = el.parentNode; p && p.nodeType === 1; p = p.parentNode) if (matchComplex(p, steps, k - 1)) return true;
  return false;
}
// every element under root (document order) that matches selector (or test)
function querySelectorAll(root, selector, first, test) {
  const sels = selector == null ? null : parseSelector(selector);
  const out = [];
  const walk = (n) => {
    for (const c of n.childNodes) {
      if (c.nodeType !== 1) continue;
      if (test ? test(c) : sels.some((s) => matchComplex(c, s))) { out.push(c); if (first) return true; }
      if (walk(c)) return true;
    }
    return false;
  };
  walk(root);
  return out;
}

// parse a whole page into a new Document
function parseDocument(source, url) {
  const doc = new Document(url);
  for (const c of [...doc.childNodes]) doc.removeChild(c);
  const tmp = doc.createDocumentFragment();
  parseInto(String(source), tmp, doc, null);
  // make sure there is <html><head><body>, and that loose nodes end up where a browser puts them
  let root = tmp.childNodes.find((c) => c.nodeType === 1 && c.localName === 'html');
  if (!root) { root = doc.createElement('html'); for (const c of [...tmp.childNodes]) root.appendChild(c); }
  doc.appendChild(root);
  let head = root.children.find((c) => c.localName === 'head');
  let body = root.children.find((c) => c.localName === 'body');
  if (!head) { head = doc.createElement('head'); root.insertBefore(head, root.firstChild); }
  if (!body) { body = doc.createElement('body'); root.appendChild(body); }
  // anything outside head and body (whitespace aside) belongs in body
  for (const c of [...root.childNodes]) if (c !== head && c !== body && !(c.nodeType === 3 && !c.data.trim())) body.appendChild(c);
  return doc;
}

module.exports = { Document, Element, Node, Text, Comment, DocumentFragment, Event, CustomEvent, EventTarget, parseDocument, parseInto, serialize, serializeChildren, SVG_NS, HTML_NS };
