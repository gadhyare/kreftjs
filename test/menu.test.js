// The website's top menu and footer link to the Playground, and the bar still fits a 320 px phone
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const read = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');

test('the top menu has Docs, Platforms, Playground and Examples, in that order, linking to real pages', () => {
  const header = read('demo/components/SiteHeader.kreft');
  const nav = header.slice(header.indexOf('<nav class="top'), header.indexOf('</nav>'));
  const links = [...nav.matchAll(/to="([^"]+)"[^>]*>([^<]+)</g)].map((m) => [m[1], m[2]]);
  assert.deepStrictEqual(links, [['/docs', 'Docs'], ['/platforms', 'Platforms'], ['/playground', 'Playground'], ['/basics', 'Examples']]);
  assert.ok(fs.existsSync(path.join(__dirname, '..', 'demo/pages/Playground.kreft')), 'the page behind /playground exists');
  assert.match(read('demo/layouts/main.kreft'), /to: '\/playground'/, 'and it is in the side menu too');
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
