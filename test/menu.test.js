// The website's top menu and footer link to the Playground, and the bar still fits a 320 px phone
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const read = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');

test('the top menu has Docs, Platforms, Extensions, News, Playground and Examples, in that order, linking to real pages (Products is hidden)', () => {
  const header = read('demo/components/SiteHeader.kreft');
  const nav = header.slice(header.indexOf('<nav class="top'), header.indexOf('</nav>'));
  const links = [...nav.matchAll(/to="([^"]+)"[^>]*>([^<]+)</g)].map((m) => [m[1], m[2]]);
  assert.deepStrictEqual(links, [['/docs', 'Docs'], ['/platforms', 'Platforms'], ['/docs/extension', 'Extensions'], ['/news', 'News'], ['/playground', 'Playground'], ['/basics', 'Examples']]);
  assert.ok(fs.existsSync(path.join(__dirname, '..', 'demo/pages/Playground.kreft')), 'the page behind /playground exists');
  assert.ok(fs.existsSync(path.join(__dirname, '..', 'demo/pages/News.kreft')), 'the page behind /news exists');
  assert.match(read('demo/layouts/main.kreft'), /to: '\/playground'/, 'and it is in the side menu too');
  assert.doesNotMatch(read('demo/layouts/main.kreft'), /to: '\/products'/, 'Products is hidden from the side menu');
  assert.doesNotMatch(read('demo/layouts/plain.kreft'), /to="\/products"/, 'Products is hidden from the plain drawer and footer');
  assert.match(read('demo/layouts/main.kreft'), /to: '\/news'/, 'News is in the side menu too');
  assert.match(read('demo/layouts/plain.kreft'), /<kreft-link to="\/docs\/extension">Extensions<\/kreft-link>/, 'Extensions is in the phone drawer too');
  assert.match(read('docs/sections.js'), /id: 'extension',\s*title: 'Extensions'/, 'the page behind /docs/extension is a docs section');
});

test('the footer of the start page links to the Playground', () => {
  assert.match(read('demo/layouts/plain.kreft'), /<kreft-link to="\/playground">Playground<\/kreft-link>/);
});

test('the bar fits small phones: the links move into the menu, and the 380 px rules tighten it', () => {
  const header = read('demo/components/SiteHeader.kreft');
  assert.match(header, /@media \(max-width: 760px\) \{[^}]*\}[\s\S]*?\.menu-button \{ display: inline-flex;/, 'the menu button comes in');
  assert.match(header, /@media \(max-width: 560px\) \{\s*\.top \{ display: none; \}/, 'the links (Examples too) leave the bar');
  assert.match(header, /@media \(max-width: 380px\) \{\s*\.bar-inner \{ padding: 0 10px; \}/);
  assert.match(header, /class="nav-extra">Examples</);
});

test('the administrator area is hidden from the public pages, has no register route, and uses the secret /kreft/administrator path', () => {
  const header = read('demo/components/SiteHeader.kreft');
  const plain = read('demo/layouts/plain.kreft');
  const main = read('demo/layouts/main.kreft');
  assert.doesNotMatch(header, /administrator|admin-login|\/login/i, 'the public bar does not link to a sign-in page');
  assert.doesNotMatch(plain, /administrator|admin-login/i, 'the plain drawer and footer do not link to the administrator');
  assert.doesNotMatch(main, /administrator|admin-login/i, 'the side menu does not link to the administrator');

  const index = read('demo/index.html');
  assert.match(index, /path: '\/kreft\/administrator\/login'/, 'the login page is at the secret address');
  assert.match(index, /path: '\/kreft\/administrator\/forgot-password'/);
  assert.match(index, /path: '\/kreft\/administrator\/reset-password'/);
  assert.match(index, /path: '\/kreft\/administrator', component: 'pages\/admin\/Dashboard.kreft'/, 'the dashboard is guarded');
  assert.match(index, /guard: adminOnly/);
  assert.doesNotMatch(index, /Register\.kreft/, 'there is no register page');
  assert.doesNotMatch(index, /path: '\/register'/, 'there is no register route');
  assert.doesNotMatch(read('demo/routes/api.js'), /\/register|register:/, 'there is no register API route');
});
