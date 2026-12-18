'use strict';
// scripts/build-books.js: the Arabic book, the English manual, the two mobile guides and the Laravel A–Z guide, with
// every chapter and the version of package.json on the cover. Needs the docx dev dependency: skipped without it. Run: npm test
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

// the names of the entries inside a .docx (a zip file), pictures included
function zipNames(file) {
  const buf = fs.readFileSync(file);
  let at = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  let entry = buf.readUInt32LE(at + 16);
  const count = buf.readUInt16LE(at + 10);
  const names = [];
  for (let n = 0; n < count; n++) {
    const nameLen = buf.readUInt16LE(entry + 28), extraLen = buf.readUInt16LE(entry + 30), commentLen = buf.readUInt16LE(entry + 32);
    names.push(buf.toString('utf8', entry + 46, entry + 46 + nameLen));
    entry += 46 + nameLen + extraLen + commentLen;
  }
  return names;
}

// one entry of a .docx, so a test can compare an embedded picture with its source file
function zipEntry(file, wanted) {
  const buf = fs.readFileSync(file);
  let at = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  let entry = buf.readUInt32LE(at + 16);
  const count = buf.readUInt16LE(at + 10);
  for (let n = 0; n < count; n++) {
    const nameLen = buf.readUInt16LE(entry + 28), extraLen = buf.readUInt16LE(entry + 30), commentLen = buf.readUInt16LE(entry + 32);
    const name = buf.toString('utf8', entry + 46, entry + 46 + nameLen);
    if (name === wanted) {
      const method = buf.readUInt16LE(entry + 10), size = buf.readUInt32LE(entry + 20), local = buf.readUInt32LE(entry + 42);
      const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
      const data = buf.subarray(start, start + size);
      return method === 8 ? zlib.inflateRawSync(data) : data;
    }
    entry += 46 + nameLen + extraLen + commentLen;
  }
  throw new Error('no ' + wanted + ' in ' + file);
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

  // every book opens with the Kreft logo, and the charts and diagrams are inside the files they belong to
  const logo = fs.readFileSync(path.join(ROOT, 'assets', 'logo.png'));
  const outputs = fs.readdirSync(out).filter((name) => name.endsWith('.docx'));
  assert.equal(outputs.length, 10, 'npm run book makes all ten books and guides');
  for (const name of outputs) {
    assert.deepEqual(zipEntry(path.join(out, name), 'word/media/image1.png'), logo, name + ' opens with the cover logo');
    assert.ok(zipNames(path.join(out, name)).some((entry) => entry.startsWith('word/media/')), name + ' has pictures');
  }
});

test('npm run book -- mobile makes the two phone guides alone, with every section and this version on the cover', needDocx, (t) => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-mobile-guides-'));
  t.after(() => fs.rmSync(out, { recursive: true, force: true }));
  const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'build-books.js'), 'mobile'], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, BOOK_OUT: out } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.deepEqual(fs.readdirSync(out).sort(), ['kreft-mobile-ar.docx', 'kreft-mobile-en.docx']);
  const version = require('../package.json').version;

  // each guide is made from its own source file, and its table of contents lists the sections it has
  for (const [file, source] of [
    ['kreft-mobile-en.docx', path.join(ROOT, 'docs', 'MOBILE.md')],
    ['kreft-mobile-ar.docx', path.join(ROOT, 'book', 'ar', '19-mobile.md')],
  ]) {
    const text = documentText(path.join(out, file));
    assert.ok(text.includes('kreftjs ' + version), file + ' shows ' + version);
    let inCode = false, sections = 0;
    for (const line of fs.readFileSync(source, 'utf8').split('\n')) {
      if (/^```/.test(line)) inCode = !inCode;
      else if (!inCode && /^## /.test(line)) {
        sections++;
        assert.ok(text.includes(line.replace(/^## /, '').replace(/`/g, '')), file + ' has ' + line);
      }
    }
    assert.ok(sections >= 10, file + ' lists only ' + sections + ' sections');
    if (file === 'kreft-mobile-en.docx') assert.ok(zipNames(path.join(out, file)).some((n) => n.startsWith('word/media/')), 'the guide carries the screenshot');
  }
});

test('npm run book -- edge makes both Edge Elements guides, with every element, its pictures and this version on the cover', needDocx, (t) => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-edge-guides-'));
  t.after(() => fs.rmSync(out, { recursive: true, force: true }));
  const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'build-books.js'), 'edge'], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, BOOK_OUT: out } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.deepEqual(fs.readdirSync(out).sort(), ['kreftjs-mobile-edge-elements-ar.docx', 'kreftjs-mobile-edge-elements.docx']);
  const version = require('../package.json').version;

  // both languages describe the same elements, and each guide has every one of them
  const elementsOf = (md) => [...md.matchAll(/^### `(<edge-[a-z-]+>)`/gm)].map((m) => m[1]);
  const en = fs.readFileSync(path.join(ROOT, 'docs', 'EDGE_ELEMENTS.md'), 'utf8');
  const ar = fs.readFileSync(path.join(ROOT, 'docs', 'EDGE_ELEMENTS_AR.md'), 'utf8');
  assert.deepEqual(elementsOf(ar), elementsOf(en), 'EDGE_ELEMENTS_AR.md has the same elements as EDGE_ELEMENTS.md');
  for (const [file, md] of [['kreftjs-mobile-edge-elements.docx', en], ['kreftjs-mobile-edge-elements-ar.docx', ar]]) {
    const text = documentText(path.join(out, file));
    assert.ok(text.includes('kreftjs ' + version), file + ' shows ' + version);
    for (const element of elementsOf(md)) assert.ok(text.includes(element), file + ' has ' + element);
    assert.equal(zipNames(path.join(out, file)).filter((n) => n.startsWith('word/media/')).length, 10,
      file + ' carries the cover logo, the category diagram and a picture for each of its 8 groups');
  }
});

test('the map example in the Arabic book builds into a phone app', (t) => {
  const index = fs.readFileSync(path.join(ROOT, 'book', 'ar', 'README.md'), 'utf8');
  assert.ok(index.includes('](29-maps.md)'), 'the index lists the maps chapter');
  const chapter = fs.readFileSync(path.join(ROOT, 'book', 'ar', '29-maps.md'), 'utf8');
  const m = /صفحة `pages\/Places\.kreft` كاملة:[\s\S]*?```html\n([\s\S]*?)```/.exec(chapter);
  assert.ok(m, 'the chapter holds the whole page');
  assert.ok(fs.readFileSync(path.join(ROOT, 'docs', 'MOBILE.md'), 'utf8').includes(m[1].trim()), 'the mobile guide has the same page');
  const shot = path.join(ROOT, 'docs', 'images', 'places-app.png');
  assert.ok(fs.statSync(shot).size > 10000, 'docs/images/places-app.png is the screenshot');
  assert.ok(chapter.includes('../../docs/images/places-app.png'), 'the chapter shows the screenshot');
  assert.ok(fs.readFileSync(path.join(ROOT, 'docs', 'MOBILE.md'), 'utf8').includes('images/places-app.png'), 'the mobile guide shows it too');

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-map-example-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const kreft = (args, cwd) => spawnSync(process.execPath, [path.join(ROOT, 'bin', 'kreftjs.js'), ...args], { cwd, encoding: 'utf8' });
  assert.equal(kreft(['new', 'places', '--js', '--mobile', '--no-auth'], dir).status, 0);
  const app = path.join(dir, 'places');
  fs.writeFileSync(path.join(app, 'frontend', 'pages', 'Places.kreft'), m[1]);
  fs.appendFileSync(path.join(app, 'frontend', 'routes', 'web.kreft'), "\nRoute.view('/places', 'pages/Places.kreft').name('places').title('Places').layout('mobile')\n");

  const built = kreft(['build'], app);
  assert.equal(built.status, 0, built.stdout + built.stderr);
  const page = fs.readFileSync(path.join(app, 'dist', 'pages', 'Places.js'), 'utf8');
  assert.ok(page.includes('edge-map'), 'the page shows the map');
  assert.ok(page.includes('CREATE TABLE IF NOT EXISTS places'), 'the places table is made once, on the phone');
  assert.ok(page.includes('Kreftjs.native.map.directions'), 'directions come from the phone');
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

test('npm run book -- laravel makes the A–Z guide, with every letter and this version on the cover', needDocx, (t) => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-laravel-book-'));
  t.after(() => fs.rmSync(out, { recursive: true, force: true }));
  const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'build-books.js'), 'laravel'], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, BOOK_OUT: out } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.deepEqual(fs.readdirSync(out), ['kreftjs-laravel-a-z.docx']);

  const text = documentText(path.join(out, 'kreftjs-laravel-a-z.docx'));
  const version = require('../package.json').version;
  assert.ok(text.includes('kreftjs ' + version), 'the cover shows ' + version);
  for (const letter of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
    assert.ok(text.includes(letter + ' — '), 'the guide has chapter ' + letter);
  }
  assert.ok(text.includes('Appendix I — The Complete Task Board, File by File'), 'the guide has the full example');
  assert.ok(text.includes('Appendix II — A–Z Quick Reference'), 'the guide has the quick reference');
  assert.ok(text.includes('Appendix V — Laravel for Rust and Laravel for Go'), 'the guide covers Laravel for Rust and Go');
});

test('npm run book -- laravel-guide makes both Laravel (PHP, Rust & Go) guides with Contents / الفهرس and this version on the cover', needDocx, (t) => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-laravel-guides-'));
  t.after(() => fs.rmSync(out, { recursive: true, force: true }));
  const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'build-books.js'), 'laravel-guide'], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, BOOK_OUT: out } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.deepEqual(fs.readdirSync(out).sort(), ['kreft-laravel-php-rust-go-ar.docx', 'kreft-laravel-php-rust-go-en.docx']);
  const version = require('../package.json').version;

  for (const [file, source, tocTitle] of [
    ['kreft-laravel-php-rust-go-en.docx', path.join(ROOT, 'docs', 'LARAVEL.md'), 'Contents'],
    ['kreft-laravel-php-rust-go-ar.docx', path.join(ROOT, 'docs', 'LARAVEL_AR.md'), 'الفهرس'],
  ]) {
    const text = documentText(path.join(out, file));
    assert.ok(text.includes('kreftjs ' + version), file + ' shows ' + version);
    assert.ok(text.includes(tocTitle), file + ' has ' + tocTitle);
    for (const cmd of ['kreft init laravel --vendor', 'kreft init laravel --auth', 'laravel kreft:admin']) {
      assert.ok(text.includes(cmd), file + ' includes ' + cmd);
    }
    let inCode = false;
    for (const line of fs.readFileSync(source, 'utf8').split('\n')) {
      if (/^```/.test(line)) inCode = !inCode;
      else if (!inCode && /^## /.test(line)) assert.ok(text.includes(line.replace(/^## /, '').replace(/`/g, '')), file + ' has ' + line);
    }
  }
});

test('npm run book:extension makes the Arabic browser extension guide with الفهرس, every section and this version on the cover', needDocx, (t) => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-extension-guide-'));
  t.after(() => fs.rmSync(out, { recursive: true, force: true }));
  const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'build-books.js'), 'extension'], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, BOOK_OUT: out } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.deepEqual(fs.readdirSync(out), ['kreft-extension-ar.docx']);
  const text = documentText(path.join(out, 'kreft-extension-ar.docx'));
  assert.ok(text.includes('kreftjs ' + require('../package.json').version), 'the cover shows the version');
  assert.ok(text.includes('الفهرس'), 'the guide has its contents');
  for (const cmd of ['kreft add extension', 'kreft extension:build --zip', 'dist-extension/firefox']) assert.ok(text.includes(cmd), 'the guide includes ' + cmd);
  let inCode = false;
  for (const line of fs.readFileSync(path.join(ROOT, 'docs', 'EXTENSION_AR.md'), 'utf8').split('\n')) {
    if (/^```/.test(line)) inCode = !inCode;
    else if (!inCode && /^## /.test(line)) assert.ok(text.includes(line.replace(/^## /, '').replace(/`/g, '')), 'the guide has ' + line);
  }
});
