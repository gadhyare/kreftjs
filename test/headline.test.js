// The start page of kreftjs.com: short and modern. The twelve words are a word wall that moves on by itself only
// while it is seen and nobody has chosen a word; motion plays once and stops for people who asked for less; and the
// page fits every screen.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const HEADLINE = 'Build full-stack apps in plain words.';

const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const START = 'demo/pages/Start.kreft';

test(`${START}: the headline is the whole first sentence`, () => {
  const src = read(START);
  const h1 = src.match(/<h1 class="headline">([\s\S]*?)<\/h1>/);
  assert.ok(h1, 'the headline');
  assert.strictEqual(h1[1].replace(/<[^>]+>/g, ''), HEADLINE, 'crawlers and screen readers read the whole sentence');
  assert.ok(!/The Enterprise/.test(src), 'the old headline is gone');
  assert.doesNotMatch(src, /kreel|kremlin/, 'no dictionary guide words: readers took them for spelling mistakes');
});

test(`${START}: the hero's component runs, and the values beside its source follow it`, () => {
  const src = read(START);
  assert.match(src, /<input k-model="name" aria-label="Name">/);
  assert.match(src, /<button type="button" @click=\{add\}>Clicks: \{count\}<\/button>/);
  assert.match(src, /<span class="val"[^>]*k-bump=\{count\}>\{count\}<\/span>/);
  assert.match(src, /<code>kreft new my-app --db sqlite<\/code>/);
});

test(`${START}: the word index shows all twelve words with their meanings, and the chosen word's example`, () => {
  const src = read(START);
  for (const w of ['state', 'saved', 'derive', 'load', 'action', 'when', 'watch', 'on', 'prop', 'event', 'use', 'shared']) {
    assert.match(src, new RegExp(`\\{ word: '${w}', says: '[^']+', example: ['"]`), `the index has ${w}`);
  }
  assert.doesNotMatch(src, /word: 'share',/, 'the keyword is "shared", as the Sharing page writes it');
  // every cell shows its number, the word and its meaning: nothing is faded or hidden
  assert.match(src, /<span class="wall-num">\{String\(i \+ 1\)\.padStart\(2, '0'\)\}<\/span>\s*<span class="wall-name">\{w\.word\}<\/span>\s*<span class="wall-says">\{w\.says\}<\/span>/);
  assert.match(src, /aria-pressed=\{i === active \? 'true' : 'false'\} @click="pick\(i\)"/);
  assert.doesNotMatch(src, /\.wall-word \{[^}]*opacity/, 'the words not chosen are not faded');
  assert.match(src, /\.wall-words \{ display: grid; grid-template-columns: repeat\(4, minmax\(0, 1fr\)\);/, 'four tiles in a row on a wide screen');
  assert.ok(src.indexOf('<div class="wall-card">') < src.indexOf('<ol class="wall-words">'), 'the chosen word comes first, above the tiles');
  assert.match(src, /\.wall-words \{ grid-template-columns: repeat\(3, minmax\(0, 1fr\)\); \}/, 'three tiles in a row on a tablet');
  assert.match(src, /\.wall-words \{ grid-template-columns: repeat\(2, minmax\(0, 1fr\)\); \}/, 'two tiles in a row on a phone');
  // the example line is made again for each word (a list of one, keyed by the word), so its entrance replays
  assert.match(src, /derive shown = \[words\[active\]\]/);
  assert.match(src, /\{for w in shown key w\.word\}/);
});

test(`${START}: the word index moves by itself only while it is seen, until a word is chosen, and never for reduced motion`, () => {
  const src = read(START);
  const ready = src.slice(src.indexOf('on ready {'), src.indexOf('on destroy {'));
  assert.match(ready, /__KREFT_PRERENDER__/, 'not while the page is drawn at build time');
  assert.match(ready, /prefers-reduced-motion: reduce/, 'not for people who asked for less motion');
  assert.match(ready, /new IntersectionObserver/, 'only while the wall is on the screen');
  assert.match(ready, /entry\.isIntersecting && !chosen\) startCycle\(\)/);
  assert.match(src, /action pick\(i\) \{\n  active = i\n  stopCycle\(\)/, 'choosing a word stops it');
  const destroy = src.slice(src.indexOf('on destroy {'));
  assert.match(destroy, /clearInterval\(cycle\)/);
  assert.match(destroy, /seen\.disconnect\(\)/);
  // the timer bar and the cycle take the same time
  assert.match(src, /const WALL_STEP = 2800/);
  assert.match(src, /animation: wall-timer 2\.8s linear/);
});

test(`${START}: motion that plays once, never hides content from crawlers, and stops for reduced motion`, () => {
  const src = read(START);
  const index = read('demo/index.html');
  const css = read('demo/ui.css');
  assert.match(index, /\.directive\('reveal', reveal\)/);
  assert.match(index, /\.directive\('bump',/);
  assert.match(index, /__KREFT_PRERENDER__/, 'k-reveal hides nothing while a page is drawn at build time');
  assert.ok((src.match(/k-reveal/g) || []).length >= 4, 'the sections below the hero rise in');
  assert.match(css, /#app\[data-kreft-ssg\] \{ --ssg-wait/, 'the entrance waits for the app to draw the page again');
  assert.match(src, /var\(--ssg-wait, 0s\)/);
  const reduced = src.slice(src.lastIndexOf('@media (prefers-reduced-motion: reduce)'));
  for (const c of ['.hero-copy > *', '.hero-art', '.wall-detail', '.wall-timer']) assert.ok(reduced.includes(c), `no motion for ${c}`);
});

test(`${START}: follows the site's theme and square corners, with no fonts of its own`, () => {
  const src = read(START);
  assert.doesNotMatch(src, /border-radius/, 'ui.css makes every corner square; a rule against it would do nothing');
  assert.doesNotMatch(read('demo/index.html'), /Fraunces|Bodoni|Cormorant|Caveat/, 'only the site\'s own families are loaded: Newsreader, Geist and Geist Mono');
  for (const v of ['var(--foreground)', 'var(--primary)', 'var(--display)']) assert.ok(src.includes(v), v);
  // the hero and the chosen word are ebony panels in both themes: their colours are named once, in ui.css, for every
  // page that uses the start page's look
  assert.match(read('demo/ui.css'), /:root \{\n  --ebony: #1a120b;/, 'ui.css names the panels\' colours');
  assert.doesNotMatch(src, /--ebony: #/, 'the start page does not keep its own copy of them');
  assert.doesNotMatch(src, /var\(--cloth\)/, 'no indigo panel any more');
});

test(`${START}: says it is a Laravel-friendly JavaScript framework and fits every screen`, () => {
  const src = read(START);
  assert.match(src, /JavaScript framework · Laravel-friendly/);
  assert.match(src, /familiar if you know Laravel/);
  assert.match(src, /grid-template-columns: minmax\(0, 1fr\)/, 'a one-column grid that may shrink');
  assert.match(src, /overflow-x: clip/, 'the glow behind the hero cannot widen the page');
  for (const w of ['960px', '760px', '380px']) assert.ok(src.includes(`@media (max-width: ${w})`), `a rule for screens up to ${w}`);
  assert.match(src, /env\(safe-area-inset-left\)/, 'phones with a notch');
});
