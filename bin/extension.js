/*
 * Browser extensions from a Kreft app: Chrome, Edge and Firefox (Manifest V3)
 *
 * Commands:
 *   kreft extension:init     Add extension/ to this project (alias: kreft add extension)
 *   kreft extension:build    Build the app into dist-extension/chrome (Chrome and Edge) and dist-extension/firefox
 *                            --api-url https://…   the server the extension talks to (it may also reach it)
 *                            --zip                 also the two zips to upload to the stores
 *   kreft extension:help     Files, options and how to load the extension
 *
 * How it works
 *   The pages of an extension (the popup, the options page, a side panel) are pages of the app. extension/pages.json
 *   says which route each one opens ("popup.html": "/popup"). extension:build runs kreft build --target extension, then
 *   writes each of those pages from the built index.html, with a <meta name="kreft-start"> that kreft-extension.js turns
 *   into the address (#/popup). extension/manifest.json is a real manifest that you edit; the build fills in the
 *   version from package.json and changes what Firefox does differently (a background script instead of a service
 *   worker, a sidebar instead of a side panel). Every other file in extension/ (background.js, icons, content scripts)
 *   is copied as it is.
 *
 *   Manifest V3 runs no code from other sites and no eval. A Kreft build has no eval, so the app runs as it is; a
 *   <script src="https://…"> in index.html stops the build, and a stylesheet from another site (Google Fonts) is left
 *   out, because the popup would stay blank until it loads and without a network it never does.
 */
const fs = require('fs');
const path = require('path');
const { runSync } = require('./win-spawn.js');
const { layout } = require('./layout.js');
const { zip } = require('../editors/jetbrains/build.js');

const SOURCE = 'extension';
const OUT = 'dist-extension';
const BROWSERS = ['chrome', 'firefox']; // Edge takes the Chrome folder as it is

// what kreft build writes for a website, which an extension has no use for
const WEBSITE_FILES = new Set(['index.html', 'sitemap.xml', 'robots.txt', 'llms.txt', '_redirects', 'web.config', 'nginx-kreft.conf', '404.html', '.htaccess', 'sw.js', 'manifest.webmanifest']);
// extension/ files that the build reads instead of copying
const SOURCE_ONLY = new Set(['manifest.json', 'pages.json']);

const slug = (s) => String(s || 'extension').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') || 'extension';
const title = (s) => (s ? String(s).replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : 'Kreft Extension');
const json = (o) => JSON.stringify(o, null, 2) + '\n';
// a store accepts one to four numbers ("1.2.3"); "1.2.3-beta" becomes "1.2.3"
const storeVersion = (v) => String(v || '1.0.0').replace(/[^0-9.].*$/, '').replace(/\.+$/, '') || '1.0.0';

function fail(message) {
  console.error('\n  ' + message.split('\n').join('\n  ') + '\n');
  process.exit(1);
}

function readPackage(root) {
  const file = path.join(root, 'package.json');
  if (!fs.existsSync(file)) fail('No package.json found. Run this inside a Kreft project.');
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    return fail(`${path.relative(process.cwd(), file) || file} is not valid JSON: ${err.message}`);
  }
}

function write(file, content) {
  if (fs.existsSync(file)) return false;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return true;
}

/* ---------------------------------------------------------------- extension:init */

function starterManifest(pkg) {
  const name = title(pkg.name);
  return {
    manifest_version: 3,
    name,
    description: `${name}, made with Kreft.`,
    icons: { 128: 'icon.png' },
    action: { default_title: name, default_popup: 'popup.html', default_icon: 'icon.png' },
    options_ui: { page: 'options.html', open_in_tab: true },
    background: { service_worker: 'background.js' },
    permissions: ['storage', 'activeTab'],
    // Firefox needs an id of its own: change it to an address you own before you send the add-on to addons.mozilla.org
    browser_specific_settings: { gecko: { id: `${slug(pkg.name)}@example.com`, strict_min_version: '109.0' } },
  };
}

const STARTER_PAGES = { 'popup.html': '/popup', 'options.html': '/options' };

const BACKGROUND = `// The extension's background. It has no page: Chrome and Edge run it as a service worker, Firefox as a background
// script. So it has no window, no document and no localStorage; keep what it shares with the pages in storage.local.
// Kreft copies this file into the extension as it is.
const browserApi = globalThis.browser || globalThis.chrome; // Firefox has browser.*, Chrome and Edge chrome.*

browserApi.runtime.onInstalled.addListener(async () => {
  const { greeting } = await browserApi.storage.local.get('greeting');
  if (!greeting) await browserApi.storage.local.set({ greeting: 'Hello' });
});
`;

const POPUP = `<!-- The extension's popup: it opens from the browser's toolbar (popup.html in extension/pages.json).
     A popup is small (at most 800 × 600) and closes when it loses focus: keep what must last in storage. -->

// Firefox has browser.*, Chrome and Edge chrome.*; in kreft dev (a normal web page) there is neither
const browserApi = globalThis.browser || globalThis.chrome

state greeting = ''
state tab = ''
state count = 0
state inExtension = Boolean(browserApi && browserApi.storage)

on ready {
  if (!inExtension) return
  browserApi.storage.local.get('greeting').then((saved) => { greeting = saved.greeting || 'Hello' })
  // the title of the tab you are on: the activeTab permission gives it while the popup is open
  browserApi.tabs.query({ active: true, currentWindow: true }).then((tabs) => { tab = (tabs[0] && tabs[0].title) || '' })
}

action add() { count++ }
action openOptions() { if (inExtension) browserApi.runtime.openOptionsPage() }

<view>
  <main class="popup">
    <h1>{greeting || 'Hello'}</h1>
    <p class="tab" k-if="tab">You are on: {tab}</p>
    <p class="tab" k-if="!inExtension">Open this page from the extension to see the tab you are on.</p>
    <button @click={add}>Clicked {count} times</button>
    <button class="link" @click={openOptions}>Options</button>
  </main>
</view>

<style scoped>
  .popup { width: 320px; padding: 16px; display: grid; gap: 10px; font: 14px/1.5 system-ui, sans-serif; }
  h1 { margin: 0; font-size: 18px; }
  .tab { margin: 0; color: #555; overflow-wrap: anywhere; }
  .link { justify-self: start; background: none; border: 0; box-shadow: none; padding: 0; color: #2563eb; cursor: pointer; }
</style>
`;

const OPTIONS = `<!-- The extension's options page (options.html in extension/pages.json): it opens in a tab of its own from the
     extension's menu, "Options". What it saves in storage.local is read by the popup and by background.js too. -->

state greeting = ''
state done = false

const browserApi = globalThis.browser || globalThis.chrome
const inExtension = Boolean(browserApi && browserApi.storage)

on ready {
  if (inExtension) browserApi.storage.local.get('greeting').then((saved) => { greeting = saved.greeting || 'Hello' })
}

action save() {
  if (!inExtension) return
  browserApi.storage.local.set({ greeting }).then(() => {
    done = true
    setTimeout(() => (done = false), 1500)
  })
}

<view>
  <main class="options">
    <h1>Options</h1>
    <label>The popup's greeting <input k-model.trim="greeting"></label>
    <button @click={save}>Save</button>
    <p k-if="done">Saved.</p>
  </main>
</view>

<style scoped>
  .options { max-width: 520px; margin: 40px auto; padding: 0 16px; display: grid; gap: 12px; font: 15px/1.5 system-ui, sans-serif; }
  label { display: grid; gap: 4px; }
</style>
`;

const ROUTES_NOTE = "// The browser extension's pages (extension/pages.json): popup.html opens /popup, options.html opens /options";
const ROUTES = {
  '/popup': "Route.view('/popup', 'pages/Popup.kreft').layout('none').name('extension.popup').title('Popup')",
  '/options': "Route.view('/options', 'pages/Options.kreft').layout('none').name('extension.options').title('Options')",
};

// Adds the routes of the starter pages that routes/web.kreft does not have. Returns the file, or null when nothing changed.
function addRoutes(frontend) {
  const file = path.join(frontend, 'routes', 'web.kreft');
  if (!fs.existsSync(file)) return null;
  const text = fs.readFileSync(file, 'utf8');
  const missing = Object.keys(ROUTES).filter((url) => !new RegExp(`Route\\.view\\(\\s*'${url}'`).test(text));
  if (!missing.length) return null;
  const lines = [text.includes(ROUTES_NOTE) ? null : ROUTES_NOTE, ...missing.map((url) => ROUTES[url])].filter(Boolean);
  fs.writeFileSync(file, text.replace(/\s*$/, '\n\n') + lines.join('\n') + '\n');
  return file;
}

function init(args = []) {
  const start = typeof args === 'string' ? args : (args[0] && !args[0].startsWith('-') ? args[0] : process.cwd());
  const lay = layout(start);
  const root = lay.project;
  const pkg = readPackage(root);
  const frontend = lay.frontend || root;
  const created = [];
  const made = (rel, content) => { if (write(path.join(root, rel), content)) created.push(rel); };

  made(`${SOURCE}/manifest.json`, json(starterManifest(pkg)));
  made(`${SOURCE}/pages.json`, json(STARTER_PAGES));
  made(`${SOURCE}/background.js`, BACKGROUND);
  const icon = require('./app-icon.js').ensureIcon(root);
  if (icon.made) created.push('build/icon.png');
  if (!fs.existsSync(path.join(root, SOURCE, 'icon.png'))) {
    fs.copyFileSync(icon.file, path.join(root, SOURCE, 'icon.png'));
    created.push(`${SOURCE}/icon.png`);
  }
  const pagesRel = path.relative(root, path.join(frontend, 'pages'));
  made(path.join(pagesRel, 'Popup.kreft'), POPUP);
  made(path.join(pagesRel, 'Options.kreft'), OPTIONS);

  const updated = [];
  const routes = addRoutes(frontend);
  if (routes) updated.push(`${path.relative(root, routes)}  (the routes /popup and /options)`);
  const router = require('./hash-router.js').useHashInApp(root, 'browser extension');
  if (router) updated.push(`${router}  (the router uses #/addresses inside the extension, normal addresses on the website)`);
  pkg.scripts = pkg.scripts || {};
  if (pkg.scripts['extension:build'] !== 'kreft extension:build') {
    pkg.scripts['extension:build'] = 'kreft extension:build';
    fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify(pkg, null, 2) + '\n');
    updated.push('package.json  (script: extension:build)');
  }
  writeGitignore(root);

  console.log(`
  Browser extension (Chrome, Edge, Firefox) configured for Kreft:
${created.map((f) => '    CREATED  ' + f).join('\n') || '    (extension/ already exists, nothing overwritten)'}
${updated.map((f) => '    UPDATED  ' + f).join('\n')}

  Next:
    kreft dev                 work on the pages at /popup and /options in the browser
    kreft extension:build     the extension, in ${OUT}/chrome (Chrome and Edge) and ${OUT}/firefox
    kreft extension:help      how to load it in each browser, and what each file does
`);
}

function writeGitignore(root) {
  const file = path.join(root, '.gitignore');
  const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  if (new RegExp(`^/?${OUT}/?$`, 'm').test(text)) return;
  fs.writeFileSync(file, text + (text && !text.endsWith('\n') ? '\n' : '') + `/${OUT}/\n`);
}

/* ---------------------------------------------------------------- extension:build */

// the manifest keys that name a page of the extension
function namedPages(manifest) {
  const named = [
    manifest.action && manifest.action.default_popup,
    manifest.options_ui && manifest.options_ui.page,
    manifest.options_page,
    manifest.side_panel && manifest.side_panel.default_path,
    manifest.sidebar_action && manifest.sidebar_action.default_panel,
    manifest.devtools_page,
    ...Object.values(manifest.chrome_url_overrides || {}),
  ];
  return [...new Set(named.filter((p) => typeof p === 'string' && p))];
}

// Reads extension/ and stops with the fix when the manifest or pages.json cannot work.
function readSource(root) {
  const dir = path.join(root, SOURCE);
  const manifest = readJson(path.join(dir, 'manifest.json'));
  const pagesFile = path.join(dir, 'pages.json');
  const pages = fs.existsSync(pagesFile) ? readJson(pagesFile) : {};
  if (manifest.manifest_version !== 3) fail(`${SOURCE}/manifest.json: "manifest_version" must be 3. Chrome no longer runs Manifest V2 extensions.`);
  for (const [file, route] of Object.entries(pages)) {
    if (!/^[\w.-]+\.html$/.test(file)) fail(`${SOURCE}/pages.json: "${file}" must be a file name ending in .html, like "popup.html".`);
    if (typeof route !== 'string' || !/^\/[^"<>\s]*$/.test(route)) fail(`${SOURCE}/pages.json: the route of "${file}" must start with /, like "/popup" (got ${JSON.stringify(route)}).`);
  }
  const missing = namedPages(manifest).filter((p) => !Object.prototype.hasOwnProperty.call(pages, p) && !fs.existsSync(path.join(dir, p)));
  if (missing.length) {
    fail(`${SOURCE}/manifest.json names ${missing.map((p) => `"${p}"`).join(', ')}, which is not a page of the app or a file in ${SOURCE}/.\n`
      + `Add it to ${SOURCE}/pages.json with the route it opens, like "${missing[0]}": "/popup", or put the file in ${SOURCE}/.`);
  }
  return { manifest, pages };
}

// Makes the built index.html fit an extension. A script from another site stops the build; stylesheets from another
// site are left out and named in `removed`.
function extensionPage(html) {
  const remote = /^(https?:)?\/\//i;
  const scripts = [...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi)].map((m) => m[1]).filter((src) => remote.test(src));
  if (scripts.length) {
    fail(`index.html loads a script from another site:\n${scripts.map((s) => '  ' + s).join('\n')}\n`
      + 'Manifest V3 extensions may only run their own code, so Chrome, Edge and Firefox refuse it.\n'
      + 'Download the file into the project and link it from there (for Tailwind, build the CSS file instead of using its browser script).');
  }
  const removed = [];
  const out = html.replace(/^[ \t]*<link\b[^>]*>[ \t]*\r?\n?/gim, (tag) => {
    const rel = (tag.match(/\brel=["']([^"']+)["']/i) || [])[1] || '';
    const href = (tag.match(/\bhref=["']([^"']+)["']/i) || [])[1] || '';
    if (!remote.test(href) || !/\b(stylesheet|preconnect|dns-prefetch|preload)\b/i.test(rel)) return tag;
    if (/stylesheet/i.test(rel)) removed.push(href);
    return '';
  });
  return { html: out, removed };
}

// The page for one file of pages.json: the app, opened at its route. Its <base> is the page itself: the router's
// #/addresses resolve against it, and with <base href="./"> they would lose the file name (…/#/popup, which a reload
// cannot find). Files next to the page (app.js, pages/…) load the same way with either.
function pageFor(html, file, route) {
  const meta = `<meta name="kreft-start" content="${route}">`;
  const based = /<base\b[^>]*>/i.test(html) ? html.replace(/<base\b[^>]*>/i, `<base href="${file}">`) : html.replace(/<head>/i, `<head>\n  <base href="${file}">`);
  const withMeta = /<meta charset[^>]*>/i.test(based) ? based.replace(/(<meta charset[^>]*>)/i, `$1\n  ${meta}`) : based.replace(/<head>/i, `<head>\n  ${meta}`);
  return withMeta.replace(/([ \t]*)<script\b/i, '$1<script src="kreft-extension.js"></script>\n$1<script');
}

const START_SCRIPT = `// Written by kreft extension:build. Every page of the extension (popup.html, options.html …) is the same app; this opens
// it at the page's own address, from <meta name="kreft-start"> (see extension/pages.json). An address already there stays.
(function () {
  var start = document.querySelector('meta[name="kreft-start"]');
  if (start && !location.hash) history.replaceState(null, '', location.pathname + location.search + '#' + start.getAttribute('content'));
})();
`;

// The manifest for one browser. Chrome and Edge read the same one; Firefox gets a background script instead of a
// service worker, and a sidebar instead of a side panel.
function manifestFor(browser, source, { version, apiUrl }) {
  const manifest = JSON.parse(JSON.stringify(source));
  if (!manifest.version) manifest.version = version;
  if (apiUrl) {
    const reach = new URL(apiUrl).origin + '/*';
    manifest.host_permissions = [...new Set([...(manifest.host_permissions || []), reach])];
  }
  if (browser === 'chrome') {
    delete manifest.browser_specific_settings;
    return manifest;
  }
  if (manifest.background && manifest.background.service_worker) {
    const { service_worker: worker, ...rest } = manifest.background;
    manifest.background = { ...rest, scripts: [worker] };
  }
  if (manifest.side_panel) {
    manifest.sidebar_action = { ...(manifest.sidebar_action || {}), default_panel: manifest.side_panel.default_path };
    delete manifest.side_panel;
  }
  if (manifest.permissions) manifest.permissions = manifest.permissions.filter((p) => p !== 'sidePanel');
  return manifest;
}

function copyDir(from, to, skip) {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    if (skip.has(entry.name) || entry.name === '.DS_Store') continue;
    const a = path.join(from, entry.name), b = path.join(to, entry.name);
    if (entry.isDirectory()) copyDir(a, b, new Set());
    else fs.copyFileSync(a, b);
  }
}

function filesOf(dir, prefix = '') {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...filesOf(file, prefix + entry.name + '/'));
    else out.push([prefix + entry.name, fs.readFileSync(file)]);
  }
  return out;
}

function build(args = []) {
  const root = layout('.').project;
  const pkg = readPackage(root);
  if (!fs.existsSync(path.join(root, SOURCE, 'manifest.json'))) { console.log('  extension/ not found. Initializing…'); init(root); }
  const i = args.indexOf('--api-url');
  if (i >= 0) require('./env.js').setApiUrl(root, args[i + 1] || '');
  const apiUrl = i >= 0 ? args[i + 1] : null;
  const { manifest, pages } = readSource(root);
  const version = storeVersion(pkg.version);

  console.log('\n  Step 1: Building the app for an extension…');
  const built = runSync(process.execPath, [path.join(__dirname, 'kreftjs.js'), 'build', '--base', './', '--no-deploy', '--no-htaccess', '--no-seo', '--target', 'extension'], { cwd: root, stdio: 'inherit' });
  if (built.status) fail('The build failed (see above).');

  console.log(`\n  Step 2: Writing ${OUT}/…`);
  const dist = path.join(root, 'dist');
  const page = extensionPage(fs.readFileSync(path.join(dist, 'index.html'), 'utf8'));
  const outRoot = path.join(root, OUT);
  for (const browser of BROWSERS) {
    const out = path.join(outRoot, browser);
    fs.rmSync(out, { recursive: true, force: true });
    copyDir(dist, out, WEBSITE_FILES);
    copyDir(path.join(root, SOURCE), out, SOURCE_ONLY);
    fs.writeFileSync(path.join(out, 'kreft-extension.js'), START_SCRIPT);
    for (const [file, route] of Object.entries(pages)) fs.writeFileSync(path.join(out, file), pageFor(page.html, file, route));
    fs.writeFileSync(path.join(out, 'manifest.json'), json(manifestFor(browser, manifest, { version, apiUrl })));
    if (args.includes('--zip')) {
      const file = path.join(outRoot, `${slug(pkg.name)}-${version}-${browser}.zip`);
      fs.writeFileSync(file, zip(filesOf(out)));
    }
  }

  for (const href of page.removed) console.log(`  Left out ${href}: a stylesheet from another site keeps the popup blank until it loads. Put the fonts in the project.`);
  const geckoId = manifest.browser_specific_settings && manifest.browser_specific_settings.gecko && manifest.browser_specific_settings.gecko.id;
  if (/@example\.com$/.test(geckoId || '')) console.log(`  Before you send it to addons.mozilla.org, change the Firefox id "${geckoId}" in ${SOURCE}/manifest.json to an address you own.`);
  console.log(`
  Done:
    ${OUT}/chrome     Chrome and Edge: chrome://extensions (edge://extensions), turn on Developer mode, "Load unpacked"
    ${OUT}/firefox    Firefox: about:debugging#/runtime/this-firefox, "Load Temporary Add-on…", pick its manifest.json${args.includes('--zip') ? `
    ${OUT}/*.zip      the files to upload to the Chrome Web Store, Edge Add-ons and addons.mozilla.org` : ''}
`);
}

function help() {
  console.log(`
  Browser extensions: Chrome, Edge and Firefox (Manifest V3)

    kreft extension:init     Add extension/ to this project (alias: kreft add extension)
    kreft extension:build    Build into ${OUT}/chrome (Chrome and Edge) and ${OUT}/firefox
                             --api-url https://api.example.com   the server it talks to (added to host_permissions)
                             --zip                               also the zips for the stores

  Files
    ${SOURCE}/manifest.json   the extension's manifest: name, permissions, the popup, the options page. The build adds the
                             version from package.json; Firefox gets background.scripts and sidebar_action
    ${SOURCE}/pages.json      which route each page opens: { "popup.html": "/popup", "options.html": "/options" }
    ${SOURCE}/background.js   runs without a page (a service worker): no document and no localStorage, use storage.local
    ${SOURCE}/…               every other file (icons, content scripts) is copied as it is
    frontend/pages/Popup.kreft, Options.kreft   the pages; work on them in kreft dev at /popup and /options

  Load it
    Chrome, Edge   chrome://extensions or edge://extensions > Developer mode > Load unpacked > ${OUT}/chrome
    Firefox        about:debugging#/runtime/this-firefox > Load Temporary Add-on… > ${OUT}/firefox/manifest.json

  Good to know
    The browser's own functions are chrome.* in Chrome and Edge and browser.* in Firefox:
    const browserApi = globalThis.browser || globalThis.chrome
    \`saved\` keeps data in localStorage, which the pages share but background.js cannot read: use storage.local for that.
    A script from another site (a CDN) stops the build: Manifest V3 runs only the extension's own code.
    Content scripts (code inside other sites' pages) are plain .js files in ${SOURCE}/: Kreft pages do not run there yet.
`);
}

module.exports = { init, build, help, manifestFor, extensionPage, pageFor, START_SCRIPT };
