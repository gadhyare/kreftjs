'use strict';
// The documentation in four sections (docs/sections.js): Web, Desktop, Mobile and TV. Every chapter of the manual is in
// one of them, every chapter a section names exists, and the pieces the page shows add up to the whole manual.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const load = async () => {
  const { markdown } = await import(path.join(ROOT, 'docs', 'markdown.js'));
  const sections = await import(path.join(ROOT, 'docs', 'sections.js'));
  return { data: markdown(fs.readFileSync(path.join(ROOT, 'docs', 'README.md'), 'utf8')), ...sections };
};

test('the manual in pieces: parts and chapters joined in order are the whole page', async () => {
  const { data } = await load();
  assert.equal(data.chunks.map((c) => c.html).join('\n'), data.html);
  const chapters = data.toc.filter((t) => t.level === 2).map((t) => t.id);
  assert.deepEqual(data.chunks.filter((c) => c.kind === 'chapter').map((c) => c.id), chapters);
  for (const c of data.chunks.filter((x) => x.kind === 'chapter')) assert.match(c.html, new RegExp(`^<section class="doc-chapter" data-chapter="${c.id}">`));
});

test('four sections; every chapter is shown somewhere, and every chapter a section names exists', async () => {
  const { data, SECTIONS, sectionGroups, homeSection } = await load();
  assert.deepEqual(SECTIONS.map((s) => s.id), ['web', 'desktop', 'mobile', 'tv']);
  const all = data.toc.filter((t) => t.level === 2).map((t) => t.id);
  const shown = new Set();
  for (const s of SECTIONS) {
    for (const g of s.groups || []) for (const id of g.chapters) assert.ok(all.includes(id), `${s.id} names a chapter that does not exist: ${id}`);
    for (const id of s.highlights) assert.ok(all.includes(id), `${s.id} highlights a chapter that does not exist: ${id}`);
    for (const g of sectionGroups(s, data)) for (const c of g.items) shown.add(c.id);
  }
  assert.deepEqual(all.filter((id) => !shown.has(id)), [], 'a chapter in no section');
  // a platform chapter is not also in Web
  const web = sectionGroups(SECTIONS[0], data).flatMap((g) => g.items.map((c) => c.id));
  for (const id of ['desktop-apps-with-electron', 'desktop-apps-with-tauri', 'mobile-apps-ios-and-android', 'harmonyos-apps', 'tv-apps']) assert.ok(!web.includes(id), id);
  assert.equal(homeSection('desktop-apps-with-tauri'), 'desktop');
  assert.equal(homeSection('harmonyos-apps'), 'mobile');
  assert.equal(homeSection('tv-apps'), 'tv');
  assert.equal(homeSection('authentication'), 'web');
});

test('the TV section is honest: marked as coming soon, and no TV command is invented', async () => {
  const { SECTIONS } = await load();
  assert.equal(SECTIONS.find((s) => s.id === 'tv').soon, true);
  const docs = fs.readFileSync(path.join(ROOT, 'docs', 'README.md'), 'utf8');
  const tv = docs.split('\n## TV apps\n')[1].split('\n## ')[0];
  assert.match(tv, /\*\*not available yet\*\*/);
  assert.doesNotMatch(tv, /kreft tv:|kreft add tv|--tv\b/);
});

test('the site routes the sections; new apps link out to kreftjs.com instead of shipping the manual', () => {
  const site = fs.readFileSync(path.join(ROOT, 'demo', 'index.html'), 'utf8');
  for (const s of ['web', 'desktop', 'mobile', 'tv']) assert.match(site, new RegExp(`path: '/docs/${s}', component: '\\.\\./docs/Docs\\.kreft'`));
  const routes = fs.readFileSync(path.join(ROOT, 'templates', 'app', 'frontend', 'routes', 'web.kreft'), 'utf8');
  assert.doesNotMatch(routes, /docs\/Docs\.kreft|Route\.view\('\/docs/);
  const layout = fs.readFileSync(path.join(ROOT, 'templates', 'app', 'frontend', 'layouts', 'app.kreft'), 'utf8');
  assert.match(layout, /https:\/\/kreftjs\.com/);
});
