/*
 * Inside an app that ships its own files (a HarmonyOS app, a browser extension) the pages do not come from a web server,
 * so an address like /login does not exist there and a reload would find nothing. The hash mode (#/login) works there.
 *
 * useHashInApp adds one line to the router in frontend/index.html: the hash mode when the page was not loaded over
 * http(s), the normal addresses on the website. A router that already has a mode is left as it is.
 */
const fs = require('fs');
const path = require('path');

// `where` is said in the line's comment, like "HarmonyOS app" or "browser extension"
function useHashInApp(root, where) {
  const file = [path.join(root, 'frontend', 'index.html'), path.join(root, 'index.html')].find((f) => fs.existsSync(f));
  if (!file) return null;
  const html = fs.readFileSync(file, 'utf8');
  const m = html.match(/Kreftjs\.router\(\{[ \t]*\n?/);
  if (!m) return null;
  const body = html.slice(m.index, html.indexOf('})', m.index));
  if (/\bmode\s*:/.test(body)) return null; // the project chose a mode already
  const at = m.index + m[0].length;
  const indent = (html.slice(at).match(/^[ \t]*/) || [''])[0] || '      ';
  const nl = m[0].endsWith('\n') ? '' : '\n';
  const line = `mode: /^https?:$/.test(location.protocol) ? 'history' : 'hash', // ${where}: addresses like #/login`;
  fs.writeFileSync(file, html.slice(0, at) + nl + indent + line + '\n' + (nl ? indent : '') + html.slice(at));
  return path.relative(root, file);
}

module.exports = { useHashInApp };
