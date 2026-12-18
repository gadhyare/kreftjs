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

test('five sections; every chapter is shown somewhere, and every chapter a section names exists', async () => {
  const { data, SECTIONS, sectionGroups, homeSection } = await load();
  assert.deepEqual(SECTIONS.map((s) => s.id), ['web', 'desktop', 'mobile', 'extension', 'tv']);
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
  for (const id of ['desktop-apps-with-electron', 'desktop-apps-with-tauri', 'mobile-apps-ios-and-android', 'harmonyos-apps', 'browser-extensions-chrome-edge-and-firefox', 'browser-extension-pages-and-data', 'publishing-a-browser-extension', 'tv-apps']) assert.ok(!web.includes(id), id);
  assert.equal(homeSection('desktop-apps-with-tauri'), 'desktop');
  assert.equal(homeSection('harmonyos-apps'), 'mobile');
  assert.equal(homeSection('publishing-a-browser-extension'), 'extension');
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
  for (const s of ['web', 'desktop', 'mobile', 'extension', 'tv']) assert.match(site, new RegExp(`path: '/docs/${s}', component: '\\.\\./docs/Docs\\.kreft'`));
  const routes = fs.readFileSync(path.join(ROOT, 'templates', 'app', 'frontend', 'routes', 'web.kreft'), 'utf8');
  assert.doesNotMatch(routes, /docs\/Docs\.kreft|Route\.view\('\/docs/);
  const layout = fs.readFileSync(path.join(ROOT, 'templates', 'app', 'frontend', 'layouts', 'app.kreft'), 'utf8');
  assert.match(layout, /https:\/\/kreftjs\.com/);
});

test('web doc downloads list only the 5 approved English guides, and Arabic/unlisted files are excluded from dist', async () => {
  const { ENGLISH_DOC_DOWNLOADS } = await import(path.join(ROOT, 'docs', 'downloads.js'));
  const { isArabicDocEntry, cleanDistDocs } = require(path.join(ROOT, 'scripts', 'web-docs.js'));
  const os = require('node:os');

  assert.deepEqual(
    ENGLISH_DOC_DOWNLOADS.map((group) => group.title),
    [
      'Complete KreftJS Manual',
      'Mobile Guide (Android & iOS)',
      'Mobile Edge Elements Guide',
      'KreftJS for Laravel Developers (A–Z)',
      'Browser Extension Guide (Chrome, Edge & Firefox)',
    ],
  );
  const allFiles = ENGLISH_DOC_DOWNLOADS.flatMap((group) => group.files.map((f) => f.file));
  assert.deepEqual(allFiles, [
    'kreft-book-en.docx',
    'README.md',
    'kreft-mobile-en.docx',
    'MOBILE.md',
    'kreftjs-mobile-edge-elements.docx',
    'EDGE_ELEMENTS.md',
    'kreftjs-laravel-a-z.docx',
    'EXTENSION.md',
  ]);

  for (const file of allFiles) {
    assert.equal(isArabicDocEntry(file), false, `downloadable web doc must not be Arabic: ${file}`);
    assert.ok(fs.existsSync(path.join(ROOT, 'docs', file)), `docs/${file} exists for web download`);
  }

  // Arabic entries are detected and stripped from a built dist/docs folder
  for (const ar of ['ARCHITECTURE_AR.md', 'EDGE_ELEMENTS_AR.md', 'code-ar', 'kreftjs-architecture-ar.docx', 'kreftjs-mobile-edge-elements-ar.docx', 'kreftjs-slides-ar.html', 'kreftjs-slides-ar.pdf']) {
    assert.equal(isArabicDocEntry(ar), true, `Arabic entry is detected: ${ar}`);
  }

  const viewer = fs.readFileSync(path.join(ROOT, 'docs', 'Docs.kreft'), 'utf8');
  assert.match(viewer, /ENGLISH_DOC_DOWNLOADS/);
  assert.match(viewer, /id="downloads"/);
  assert.match(viewer, /download=\{f\.file\}/);
  assert.match(viewer, /\/api\/doc-downloads/);
  assert.match(viewer, /trackDocDownload\(f\.file\)/);

  const routes = fs.readFileSync(path.join(ROOT, 'demo', 'routes', 'api.js'), 'utf8');
  assert.match(routes, /Route\.get\('\/doc-downloads'/);
  assert.match(routes, /Route\.post\('\/doc-downloads\/count'/);
  assert.ok(fs.existsSync(path.join(ROOT, 'demo', 'app', 'Http', 'Controllers', 'DocDownloadController.js')));
  assert.ok(fs.existsSync(path.join(ROOT, 'demo', 'database', 'migrations', '2026_11_29_000001_create_doc_downloads_table.js')));

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-web-docs-'));
  try {
    const distDocs = path.join(tmp, 'docs');
    fs.mkdirSync(path.join(distDocs, 'code-ar'), { recursive: true });
    fs.mkdirSync(path.join(distDocs, 'images-ar'), { recursive: true });
    fs.writeFileSync(path.join(distDocs, 'code-ar', 'README.md'), 'ar');
    fs.writeFileSync(path.join(distDocs, 'images-ar', 'architecture.png'), 'ar');
    fs.writeFileSync(path.join(distDocs, 'ARCHITECTURE_AR.md'), 'ar');
    fs.writeFileSync(path.join(distDocs, 'kreftjs-slides-ar.pdf'), 'ar');
    fs.writeFileSync(path.join(distDocs, 'kreftjs-architecture-en.docx'), 'unlisted');
    fs.writeFileSync(path.join(distDocs, 'kreftjs-slides-en.pdf'), 'unlisted');
    for (const file of allFiles) fs.writeFileSync(path.join(distDocs, file), 'en');

    cleanDistDocs(tmp);

    const remaining = fs.readdirSync(distDocs);
    assert.ok(!remaining.some((name) => isArabicDocEntry(name)), 'no Arabic entries remain in dist/docs');
    assert.ok(!remaining.includes('images-ar'), 'the Arabic pictures folder is excluded');
    assert.ok(!remaining.includes('kreftjs-architecture-en.docx'), 'unlisted architecture docx is excluded');
    assert.ok(!remaining.includes('kreftjs-slides-en.pdf'), 'unlisted slides pdf is excluded');
    for (const file of allFiles) assert.ok(remaining.includes(file), `${file} stays in dist/docs`);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
