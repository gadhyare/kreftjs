/*
 * File-based routing: the pages in frontend/pages/ become routes by their file names (like Next.js and Nuxt).
 *
 *   pages/index.kreft               /
 *   pages/About.kreft               /about            (PascalCase becomes kebab-case: ForgotPassword → /forgot-password)
 *   pages/posts/index.kreft         /posts
 *   pages/posts/[slug].kreft        /posts/:slug      (the page gets the prop slug)
 *   pages/users/[[id]].kreft        /users/:id?       (optional)
 *   pages/docs/[...path].kreft      /docs/*           (everything below /docs)
 *   pages/(admin)/Reports.kreft     /reports          (a folder in brackets groups files without adding to the address)
 *   pages/_Card.kreft               not a page        (a name starting with _ is a part, not a route)
 *
 * A page says the rest of its route in its first lines:
 *   title 'Users'
 *   middleware auth, admin
 *   layout guest
 *
 * Turn it on in the router: Kreftjs.router({ routes: ['routes/web.kreft', 'pages/'] }). Routes written by hand come first
 * and win when an address is in both. kreft dev answers /__kreft/pages.json; kreft build puts the list into app.js.
 */
'use strict';
const fs = require('fs');
const path = require('path');

const kebab = (s) => s.replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/([A-Z])([A-Z][a-z])/g, '$1-$2').toLowerCase();

// one file or folder name → one address segment ('' for index and groups), or null when it is not part of a route
function segment(name) {
  if (/^\(.+\)$/.test(name)) return '';                         // (group)
  if (name === 'index') return '';
  let m;
  if ((m = /^\[\.\.\.([A-Za-z_$][\w$]*)\]$/.exec(name))) return { catchAll: m[1] };
  if ((m = /^\[\[([A-Za-z_$][\w$]*)\]\]$/.exec(name))) return ':' + m[1] + '?';
  if ((m = /^\[([A-Za-z_$][\w$]*)\]$/.exec(name))) return ':' + m[1];
  return kebab(name);
}

// the route lines at the top of a page (title, middleware, layout), read without running it
function pageInfo(source) {
  const info = {};
  const t = /^[ \t]*title[ \t]+(['"])([^'"\n]*)\1[ \t]*;?[ \t]*$/m.exec(source);
  if (t) info.title = t[2];
  const mw = /^[ \t]*middleware[ \t]+([\w.:-]+(?:[ \t]*,[ \t]*[\w.:-]+)*)[ \t]*;?[ \t]*$/m.exec(source);
  if (mw) info.middleware = mw[1].split(/[ \t]*,[ \t]*/);
  return info;
}

// scan(frontendRoot, 'pages') → [{ path, component, name, title?, middleware? }], most specific first
function scan(root, dir = 'pages') {
  const base = path.join(root, dir);
  const out = [];
  if (!fs.existsSync(base)) return out;
  const walk = (abs, segs, nameParts) => {
    for (const e of fs.readdirSync(abs, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (e.name.startsWith('.') || e.name.startsWith('_') || e.isSymbolicLink()) continue;
      const full = path.join(abs, e.name);
      if (e.isDirectory()) {
        const seg = segment(e.name);
        if (seg && typeof seg === 'object') continue; // a catch-all is a file, not a folder
        walk(full, seg ? [...segs, seg] : segs, /^\(.+\)$/.test(e.name) ? nameParts : [...nameParts, e.name]);
        continue;
      }
      if (!/\.kreft$/i.test(e.name)) continue;
      const stem = e.name.replace(/\.kreft$/i, '');
      const seg = segment(stem);
      let urlPath;
      if (seg && typeof seg === 'object') urlPath = '/' + [...segs, ''].filter(Boolean).join('/') + (segs.length ? '/*' : '*');
      else urlPath = '/' + [...segs, seg].filter(Boolean).join('/');
      if (urlPath === '/*') urlPath = '*';
      const rel = path.relative(root, full).split(path.sep).join('/');
      let source = '';
      try { source = fs.readFileSync(full, 'utf8').slice(0, 4000); } catch (_) {}
      const name = [...nameParts, stem].map((p) => p.replace(/^\[+\.{0,3}|\]+$/g, '')).map((p) => kebab(p)).join('.').replace(/(^|\.)index$/, '') || 'index';
      out.push({ path: urlPath, component: rel, name, ...pageInfo(source) });
    }
  };
  walk(base, [], []);
  // static before dynamic, deeper before shallower, the catch-all last
  const rank = (p) => (p === '*' || p.endsWith('/*') ? 2 : p.includes(':') ? 1 : 0);
  return out.sort((a, b) => rank(a.path) - rank(b.path) || b.path.split('/').length - a.path.split('/').length || a.path.localeCompare(b.path));
}

module.exports = { scan, segment, pageInfo, kebab };
