// The docs page shows images from the manual: ![alt](path) becomes an <img> found next to the .md file, with the
// same safe-address rules as links. The Browser extensions chapter uses it for the Chrome, Edge and Firefox icons.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const load = () => import(path.join(ROOT, 'docs', 'markdown.js'));

test('an image is found next to the manual, and keeps its alt text', async () => {
  const { markdown } = await load();
  const { html } = markdown('![Chrome](images/browsers/chrome.svg) works.', { imageBase: 'docs/' });
  assert.match(html, /<img src="docs\/images\/browsers\/chrome\.svg" alt="Chrome" loading="lazy" decoding="async"> works\./);
  // with no folder given, the path is used as it is
  assert.match(markdown('![](a.png)').html, /<img src="a\.png" alt=""/);
});

test('a full address and a site path are used as they are; an unsafe address shows only the alt text', async () => {
  const { markdown } = await load();
  const opts = { imageBase: 'docs/' };
  assert.match(markdown('![x](https://kreftjs.com/a.png)', opts).html, /<img src="https:\/\/kreftjs\.com\/a\.png"/);
  assert.match(markdown('![x](/logo.svg)', opts).html, /<img src="\/logo\.svg"/);
  for (const bad of ['javascript:alert(1)', '//evil.example/a.png', 'data:image/svg+xml,x']) {
    const { html } = markdown(`![bad](${bad})`, opts);
    assert.doesNotMatch(html, /<img/, `${bad} is not drawn`);
    assert.match(html, /<p>bad\)?<\/p>/); // an address with its own ')' ends early, as a link's does
  }
  // the alt text is escaped like all other text
  assert.match(markdown('![<b>x</b>](a.png)').html, /alt="&lt;b&gt;x&lt;\/b&gt;"/);
  // links still work, also next to an image
  assert.match(markdown('![i](a.png) [docs](https://kreftjs.com)').html, /<img src="a\.png" alt="i"[^>]*> <a href="https:\/\/kreftjs\.com"/);
});

test('the docs page tells the reader which folder the manual came from', () => {
  assert.match(read('docs/Docs.kreft'), /markdown\(await res\.text\(\), \{ imageBase: path\.slice\(0, path\.lastIndexOf\('\/'\) \+ 1\) \}\)/);
  assert.match(read('docs/Docs.kreft'), /\.dv-body img \{ max-width: 100%;/);
});

test('the Browser extensions chapter shows the Chrome, Edge and Firefox icons, and so do both copies of the guide', () => {
  const icons = '![](images/browsers/chrome.svg) **Chrome** · ![](images/browsers/edge.svg) **Edge** · ![](images/browsers/firefox.svg) **Firefox**';
  assert.ok(read('docs/README.md').includes('## Browser extensions (Chrome, Edge and Firefox)\n\n' + icons + '\n'));
  for (const guide of ['docs/EXTENSION.md', 'docs/EXTENSION_AR.md']) assert.ok(read(guide).split('\n')[2] === icons, guide);
  for (const name of ['chrome', 'edge', 'firefox']) {
    const svg = read(`docs/images/browsers/${name}.svg`);
    assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="24" height="24" viewBox="0 0 48 48" role="img"/, name);
    assert.match(svg, /<title id="t">(Google Chrome|Microsoft Edge|Mozilla Firefox)<\/title>/, name);
    assert.doesNotMatch(svg, /<script|href=/, `${name} is only a drawing`);
  }
  // the line that pointed to the separate guide was taken out of the chapter
  assert.doesNotMatch(read('docs/README.md'), /These three chapters are also one guide of their own/);
});
