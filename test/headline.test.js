// The welcome pages rotate four headlines, each sliding in with a flash; people who asked for less motion get none
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const HEADLINES = [
  'Build full-stack apps in plain words.',
  'The JavaScript framework that reads like English.',
  'Components, backend and database in one small framework.',
  'A small framework for the whole stack.',
];
const PAGES = ['templates/app/frontend/pages/Welcome.kreft', 'demo/pages/Start.kreft'];

// the start page of kreftjs.com (the "Field Manual" design): one headline whose words rise in, the other three sentences
// run in the field-notes ticker, the sections below rise in when scrolled to, and the word KreftJS hugs a beating heart
test('demo/pages/Start.kreft: the headline rises word by word, the other sentences run in the ticker', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'demo/pages/Start.kreft'), 'utf8');
  const h1 = src.match(/<h1 class="hero-headline">([\s\S]*?)<\/h1>/);
  assert.ok(h1, 'the headline');
  assert.strictEqual(h1[1].replace(/<[^>]+>/g, ''), HEADLINES[0], 'crawlers and screen readers read the whole sentence');
  assert.match(src, /@keyframes word-up/);
  const ticker = fs.readFileSync(path.join(__dirname, '..', 'demo/components/FieldMarquee.kreft'), 'utf8');
  for (const h of HEADLINES.slice(1)) assert.ok(ticker.includes(`'${h}'`), `the ticker misses "${h}"`);
  assert.ok(!/The Enterprise/.test(src), 'the old headline is gone');
});

test('demo/pages/Start.kreft: motion that plays once, never hides content from crawlers, and stops for reduced motion', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'demo/pages/Start.kreft'), 'utf8');
  const index = fs.readFileSync(path.join(__dirname, '..', 'demo/index.html'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, '..', 'demo/ui.css'), 'utf8');
  assert.match(index, /\.directive\('reveal', reveal\)/);
  assert.match(index, /\.directive\('bump',/);
  assert.match(index, /__KREFT_PRERENDER__/, 'k-reveal hides nothing while a page is drawn at build time');
  assert.ok((src.match(/k-reveal/g) || []).length >= 8, 'the sections below the hero rise in');
  assert.match(css, /#app\[data-kreft-ssg\] \{ --ssg-wait/, 'the entrance waits for the app to draw the page again');
  assert.match(src, /var\(--ssg-wait, 0s\)/);
  // Specimen 02: the word KreftJS hugs a beating heart
  assert.match(src, /<text class="hug-word"[^>]*>Kreft<tspan class="hug-js">JS<\/tspan><\/text>/);
  assert.match(src, /@keyframes hug-beat/);
  const reduced = src.slice(src.lastIndexOf('@media (prefers-reduced-motion: reduce)'));
  for (const c of ['.hw > span', '.hug-heart', '.hug-arm-l', '.hug-float', '.glow-orb']) assert.ok(reduced.includes(c), `no motion for ${c}`);
});

for (const page of PAGES.filter((p) => p !== 'demo/pages/Start.kreft')) {
  test(`${page}: four headlines, a flash animation and a reduced-motion rule`, () => {
    const src = fs.readFileSync(path.join(__dirname, '..', page), 'utf8');
    for (const h of HEADLINES) assert.ok(src.includes(`'${h}'`), `${page} misses "${h}"`);
    assert.match(src, /@keyframes rotator-flash/);
    assert.match(src, /prefers-reduced-motion/);
    assert.match(src, /clearInterval\(rotTimer\)/, 'the timer is stopped when the page goes away');
    assert.ok(!/The Enterprise/.test(src), 'the old headline is gone');
  });
}

// the welcome pages fit every screen: no sideways scroll, the code window and live card stack on small screens
for (const page of PAGES) {
  test(`${page}: says it is a Laravel-friendly JavaScript framework and is built to be responsive`, () => {
    const src = fs.readFileSync(path.join(__dirname, '..', page), 'utf8');
    assert.match(src, /JavaScript framework · Laravel-friendly/);
    assert.match(src, /✓ Laravel-friendly/);
    assert.match(src, /familiar if you know Laravel/);
    assert.match(src, /grid-template-columns: minmax\(0, 1fr\)/, 'a one-column grid that may shrink');
    assert.match(src, /overflow-x: clip/, 'the glow circles cannot widen the page');
    assert.match(src, /\.hero-visual \{ flex-direction: column/, 'code window and live card stack on small screens');
    for (const w of ['1100px', '960px', '640px', '380px']) assert.ok(src.includes(`@media (max-width: ${w})`), `a rule for screens up to ${w}`);
    assert.match(src, /env\(safe-area-inset-left\)/, 'phones with a notch');
  });
}

// the phone layout is compact: smaller type, the main button on its own line and the other two side by side, two-column lists
for (const page of PAGES) {
  test(`${page}: a compact layout for phones`, () => {
    const src = fs.readFileSync(path.join(__dirname, '..', page), 'utf8');
    const phone = src.slice(src.indexOf('@media (max-width: 640px) {\n  .welcome-container'));
    assert.match(phone, /\.hero-headline \{ font-size: 26px/);
    assert.match(phone, /\.pill-btn\.primary \{ grid-column: 1 \/ -1/);
    assert.match(phone, /dl \{ grid-template-columns: 1fr 1fr/, 'the 12 words in two columns');
    assert.match(phone, /\.inside ul \{ grid-template-columns: 1fr 1fr/, 'the parts in two columns');
    assert.match(phone, /@media \(max-width: 340px\)/, 'one column only on the narrowest phones');
    // the rest of the page's styles must still be there (a wrong edit once cut them away)
    const rules = ['.hero-grid {', '.terminal-card {', '.floating-preview {', '.pill-btn {', '.version-pill {'];
    rules.push(page === 'demo/pages/Start.kreft' ? '.hw {' : '.rotator {'); // the start page has rising words, the template a rotator
    for (const rule of rules) {
      assert.ok(src.includes('\n' + rule) || src.includes(rule), `${page} lost ${rule}`);
    }
    assert.ok(src.split('\n').length > 600, 'the page is still whole');
  });
}
