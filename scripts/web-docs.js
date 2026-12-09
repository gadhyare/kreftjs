#!/usr/bin/env node
/*
 * Prepares English-only downloadable documentation files for the KreftJS website (kreftjs.com).
 *
 *   node scripts/web-docs.js --sync
 *     Copies the English Word books from book/ into docs/ so both `kreft dev` (via demo/docs)
 *     and `kreft build --include docs` serve them. Never copies Arabic books.
 *
 *   node scripts/web-docs.js --clean-dist <distDir>
 *     Keeps only the viewer assets, prerendered section pages, and the English downloadable files
 *     listed in docs/downloads.js inside <distDir>/docs/. Removes all Arabic files and any
 *     unlisted internal/architecture/slide files so only approved English docs ship on the web.
 */
const fs = require('fs');
const path = require('path');

const REPO = path.join(__dirname, '..');
const DOCS_DIR = path.join(REPO, 'docs');
const BOOK_DIR = path.join(REPO, 'book');

// English books built by scripts/build-books.js that live in book/ and should be downloadable from /docs
const ENGLISH_BOOKS = [
  'kreft-book-en.docx',
  'kreft-mobile-en.docx',
  'kreftjs-laravel-a-z.docx',
];

// Site viewer assets & prerendered section directories inside dist/docs/
const ALLOWED_SITE_ENTRIES = new Set([
  'index.html',
  'markdown.js',
  'sections.js',
  'downloads.js',
  'images',
  'web',
  'desktop',
  'mobile',
  'extension',
  'tv',
]);

// Arabic documentation files and directories that must never be published in the web dist/
function isArabicDocEntry(name) {
  return /(?:^|[-_])ar(?:\.[^.]+)?$/i.test(name) || name === 'code-ar';
}

function listedDownloadFiles() {
  const catalogSrc = fs.readFileSync(path.join(DOCS_DIR, 'downloads.js'), 'utf8');
  return [...catalogSrc.matchAll(/\bfile:\s*'([^']+)'/g)].map((m) => m[1]);
}

function syncEnglishBooks() {
  let copied = 0;
  for (const name of ENGLISH_BOOKS) {
    const src = path.join(BOOK_DIR, name);
    const dest = path.join(DOCS_DIR, name);
    if (!fs.existsSync(src)) {
      console.error(`  Missing English book: book/${name}. Run "npm run book" first.`);
      process.exit(1);
    }
    fs.copyFileSync(src, dest);
    copied++;
  }
  console.log(`  web-docs: synced ${copied} English books into docs/`);
}

function cleanDistDocs(distDir) {
  const distDocs = path.join(path.resolve(distDir), 'docs');
  if (!fs.existsSync(distDocs)) {
    console.error(`  No docs folder in ${distDir}. Run kreft build --include docs first.`);
    process.exit(1);
  }

  const listedFiles = listedDownloadFiles();
  const allowed = new Set([...ALLOWED_SITE_ENTRIES, ...listedFiles]);

  let removed = 0;
  for (const entry of fs.readdirSync(distDocs, { withFileTypes: true })) {
    if (allowed.has(entry.name) && !isArabicDocEntry(entry.name)) continue;
    fs.rmSync(path.join(distDocs, entry.name), { recursive: true, force: true });
    removed++;
  }

  const missing = listedFiles.filter((file) => !fs.existsSync(path.join(distDocs, file)));
  if (missing.length) {
    console.error(`  web-docs: missing English doc files in ${distDocs}: ${missing.join(', ')}`);
    process.exit(1);
  }

  console.log(`  web-docs: removed ${removed} excluded entries from dist/docs/, verified ${listedFiles.length} English files`);
}

if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.includes('--sync')) {
    syncEnglishBooks();
  }
  const cleanIdx = args.indexOf('--clean-dist');
  if (cleanIdx !== -1) {
    const distDir = args[cleanIdx + 1] || 'dist/kreftjs-com';
    cleanDistDocs(distDir);
  }
  if (!args.includes('--sync') && cleanIdx === -1) {
    console.error('Usage: node scripts/web-docs.js --sync | --clean-dist <distDir>');
    process.exit(1);
  }
}

module.exports = { ENGLISH_BOOKS, isArabicDocEntry, listedDownloadFiles, syncEnglishBooks, cleanDistDocs };
