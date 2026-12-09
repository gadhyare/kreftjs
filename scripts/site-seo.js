#!/usr/bin/env node
/*
 * Writes sitemap.xml, robots.txt, llms.txt and llms-full.txt into the built kreftjs.com site.
 * Run after `kreft build --prerender` (npm run build does both):
 *
 *   node scripts/site-seo.js dist/kreftjs-com https://kreftjs.com
 *
 * The sitemap lists the pages the build prerendered (folders with an index.html drawn by the build), so a page that
 * could not be drawn, or one that redirects, is never listed. llms.txt is the short guide that AI readers look for
 * (https://llmstxt.org): what Kreft is, the chapters of the manual, and where the whole manual is as plain Markdown.
 * llms-full.txt is that whole manual.
 */
const fs = require('fs');
const path = require('path');
const { SEO } = require('../bin/backend/support.js');

const dist = path.resolve(process.argv[2] || 'dist/kreftjs-com');
const site = (process.argv[3] || 'https://kreftjs.com').replace(/\/+$/, '');
if (!fs.existsSync(path.join(dist, 'index.html'))) {
  console.error(`  No built site in ${dist}. Run npm run build first.`);
  process.exit(1);
}

// ---- the prerendered pages
const pages = [];
(function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.name === 'index.html' && fs.readFileSync(full, 'utf8').includes('data-kreft-ssg')) {
      const rel = path.relative(dist, path.dirname(full)).split(path.sep).join('/');
      pages.push(rel ? '/' + rel : '/');
    }
  }
})(dist);
// the home page first, then the docs, then the rest in order
const rank = (p) => (p === '/' ? 0 : p === '/docs' ? 1 : p.startsWith('/docs/') ? 2 : 3);
pages.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
if (pages.length < 2) {
  console.error('  Only the home page was prerendered: build with --prerender (npm run build).');
  process.exit(1);
}

fs.writeFileSync(path.join(dist, 'sitemap.xml'), SEO.sitemap(pages, { baseUrl: site }));
fs.writeFileSync(path.join(dist, 'robots.txt'), SEO.robots({ allow: '/', sitemapUrl: `${site}/sitemap.xml` }));

// ---- llms.txt: the chapters of the manual, read from the prerendered section pages (/docs/web, /docs/desktop,
// /docs/mobile, /docs/extension, /docs/tv: the ids are the real anchors). Web keeps the manual's parts; the others are one part each.
const decode = (s) => s.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').trim();
const SECTION_PAGES = [['web', 'Web'], ['desktop', 'Desktop apps'], ['mobile', 'Mobile apps'], ['extension', 'Browser extensions'], ['tv', 'TV apps (coming soon)']];
const parts = [];
const listed = new Set(); // a chapter shown in several sections is listed once, in the first
for (const [sec, secTitle] of SECTION_PAGES) {
  const file = path.join(dist, 'docs', sec, 'index.html');
  if (!fs.existsSync(file)) continue;
  let own = null;
  for (const m of fs.readFileSync(file, 'utf8').matchAll(/<h([12]) id="([^"]+)"[^>]*>[\s\S]*?<span class="heading-title">([\s\S]*?)<\/span>/g)) {
    const title = decode(m[3]);
    if (m[1] === '1') { parts.push({ title, chapters: [] }); continue; }
    if (listed.has(m[2])) continue;
    listed.add(m[2]);
    if (sec !== 'web' && !own) parts.push((own = { title: secTitle, chapters: [] }));
    const part = sec === 'web' ? parts[parts.length - 1] : own;
    if (part) part.chapters.push({ title, id: m[2], sec });
  }
}
const manual = path.join(dist, 'docs', 'README.md');
if (!parts.length || !fs.existsSync(manual)) {
  console.error('  The docs section pages (/docs/web …) were not prerendered, or docs/README.md is missing: cannot write llms.txt.');
  process.exit(1);
}

const home = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
const summary = decode((home.match(/<meta name="description" content="([^"]*)"/) || [])[1] || '');
const pkg = require('../package.json');

const llms = [
  '# KreftJS',
  '',
  `> ${summary}`,
  '',
  'Kreft is a small reactive framework with its own component language (`.kreft` files: `state`, `derive`, `action` and a `<view>`), plus an optional Node.js backend (routes, controllers, models, migrations, queues, mail).',
  `It is installed from npm as \`kreftjs\` (current version ${pkg.version}); the command line tool is \`kreft\`.`,
  '',
  `The whole manual is one Markdown file: ${site}/docs/README.md (also at ${site}/llms-full.txt). Read it for anything not listed here.`,
  '',
  ...parts.flatMap((part) => [
    `## ${part.title}`,
    '',
    ...part.chapters.map((c) => `- [${c.title}](${site}/docs/${c.sec}#${c.id})`),
    '',
  ]),
  '## Downloadable English documentation',
  '',
  `- [Complete KreftJS Manual (DOCX)](${site}/docs/kreft-book-en.docx) · [Markdown](${site}/docs/README.md)`,
  `- [Mobile Guide (DOCX)](${site}/docs/kreft-mobile-en.docx) · [Markdown](${site}/docs/MOBILE.md)`,
  `- [Mobile Edge Elements Guide (DOCX)](${site}/docs/kreftjs-mobile-edge-elements.docx) · [Markdown](${site}/docs/EDGE_ELEMENTS.md)`,
  `- [KreftJS for Laravel Developers A–Z (DOCX)](${site}/docs/kreftjs-laravel-a-z.docx)`,
  `- [Browser Extension Guide (Markdown)](${site}/docs/EXTENSION.md)`,
  '',
  '## Optional',
  '',
  `- [Live examples](${site}/basics): every feature as a small working page`,
  `- [Platforms](${site}/platforms): web, desktop (Electron, Tauri) and mobile (iOS, Android, HarmonyOS)`,
  `- [Source code](${String(pkg.repository && pkg.repository.url || '').replace(/^git\+/, '').replace(/\.git$/, '')})`,
  '',
].join('\n');
fs.writeFileSync(path.join(dist, 'llms.txt'), llms);
fs.copyFileSync(manual, path.join(dist, 'llms-full.txt'));

console.log(`  sitemap.xml  ${pages.length} pages`);
console.log('  robots.txt');
console.log(`  llms.txt     ${parts.reduce((n, p) => n + p.chapters.length, 0)} chapters in ${parts.length} parts`);
console.log('  llms-full.txt');
