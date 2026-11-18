'use strict';
// scripts/build-books.js: the Arabic book from book/ar and the English one from docs/README.md, with every chapter and the
// version of package.json on the cover. Needs the docx dev dependency: skipped without it.   Run: npm test
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
let hasDocx = true;
try { require.resolve('docx', { paths: [ROOT] }); } catch (_) { hasDocx = false; }
const needDocx = hasDocx ? {} : { skip: 'the docx dev dependency is not installed (npm install)' };

// the text of word/document.xml in a .docx (a zip file), read with zlib alone
function documentText(file) {
  const buf = fs.readFileSync(file);
  let at = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06])); // end of central directory
  let entry = buf.readUInt32LE(at + 16);
  const count = buf.readUInt16LE(at + 10);
  for (let n = 0; n < count; n++) {
    const nameLen = buf.readUInt16LE(entry + 28), extraLen = buf.readUInt16LE(entry + 30), commentLen = buf.readUInt16LE(entry + 32);
    const name = buf.toString('utf8', entry + 46, entry + 46 + nameLen);
    if (name === 'word/document.xml') {
      const method = buf.readUInt16LE(entry + 10), size = buf.readUInt32LE(entry + 20), local = buf.readUInt32LE(entry + 42);
      const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
      const data = buf.subarray(start, start + size);
      const xml = (method === 8 ? zlib.inflateRawSync(data) : data).toString('utf8');
      return xml.replace(/<w:tab\/>/g, ' ').replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'");
    }
    entry += 46 + nameLen + extraLen + commentLen;
  }
  throw new Error('no word/document.xml in ' + file);
}

test('npm run book makes both books, with every chapter, the new sections and this version on the cover', needDocx, (t) => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-books-'));
  t.after(() => fs.rmSync(out, { recursive: true, force: true }));
  const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'build-books.js')], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, BOOK_OUT: out } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const version = require('../package.json').version;

  const ar = documentText(path.join(out, 'kreft-book-ar.docx'));
  assert.ok(ar.includes('kreftjs ' + version), 'the Arabic cover shows ' + version);
  for (const f of fs.readdirSync(path.join(ROOT, 'book', 'ar')).filter((n) => /^\d+-.*\.md$/.test(n))) {
    let inCode = false;
    for (const line of fs.readFileSync(path.join(ROOT, 'book', 'ar', f), 'utf8').split('\n')) { // its title and every section
      if (/^```/.test(line)) inCode = !inCode;
      else if (!inCode && /^#{1,2} /.test(line)) assert.ok(ar.includes(line.replace(/^#+ /, '').replace(/`/g, '')), `the Arabic book has ${f}: ${line}`);
    }
  }

  const en = documentText(path.join(out, 'kreft-book-en.docx'));
  assert.ok(en.includes('kreftjs ' + version), 'the English cover shows ' + version);
  const manual = fs.readFileSync(path.join(ROOT, 'docs', 'README.md'), 'utf8');
  let inCode = false;
  for (const line of manual.split('\n')) {
    if (/^```/.test(line)) inCode = !inCode;
    else if (!inCode && /^#{1,2} /.test(line)) assert.ok(en.includes(line.replace(/^#+ /, '').replace(/`/g, '')), 'the English book has ' + line);
  }
  assert.match(en, /Note\. /, 'callouts keep their label');
});

test('a chapter that the index of book/ar does not list stops the build', needDocx, (t) => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-books-'));
  const stray = path.join(ROOT, 'book', 'ar', '99-not-listed.md');
  t.after(() => { fs.rmSync(out, { recursive: true, force: true }); fs.rmSync(stray, { force: true }); });
  fs.writeFileSync(stray, '# الفصل غير المذكور\n');
  const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'build-books.js'), 'ar'], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, BOOK_OUT: out } });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /chapters not in the index of book\/ar\/README\.md: 99-not-listed\.md/);
});
