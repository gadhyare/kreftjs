// The docs page colours its code blocks: docs/markdown.js highlight() wraps tags, attributes, texts in quotes, the { }
// of a Kreft view, keywords and comments in <span class="tk-…">. It must keep every character of the code, escape it
// like before, and never let the code put its own HTML on the page.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const load = () => import(path.join(ROOT, 'docs', 'markdown.js'));
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const plain = (html) => html.replace(/<span class="tk-[a-z]+">/g, '').replace(/<\/span>/g, '');

test('every code block in the manual keeps its text, escaped, with only colour spans added', async () => {
  const { highlight } = await load();
  const manual = fs.readFileSync(path.join(ROOT, 'docs', 'README.md'), 'utf8');
  let blocks = 0;
  for (const [, lang, code] of manual.matchAll(/^```(\w*)\n([\s\S]*?)\n```\s*$/gm)) {
    blocks++;
    const html = highlight(code, lang);
    assert.equal(plain(html), esc(code), `a ${lang || 'plain'} block changed: ${code.slice(0, 60)}`);
    assert.doesNotMatch(html, /<(?!\/?span\b)/, 'no HTML of its own');
  }
  assert.ok(blocks > 200, 'the manual has its code blocks');
});

test('a Kreft component: script words, tags, attributes, { } values and {for} blocks get their colours', async () => {
  const { highlight } = await load();
  const html = highlight('state count = 0\n<view>\n  <button @click={add} class="big">Clicks: {count}</button>\n  {for t in todos key t.id}<li>{t.text}</li>{/for}\n  <!-- a note -->\n</view>', 'html');
  assert.match(html, /^<span class="tk-key">state<\/span> count = 0/);
  assert.match(html, /<span class="tk-tag">&lt;button<\/span> <span class="tk-attr">@click<\/span>=<span class="tk-expr">\{<\/span>add<span class="tk-expr">\}<\/span>/);
  assert.match(html, /<span class="tk-attr">class<\/span>=<span class="tk-str">&quot;big&quot;<\/span>/);
  assert.match(html, /Clicks: <span class="tk-expr">\{<\/span>count<span class="tk-expr">\}<\/span>/);
  assert.match(html, /<span class="tk-expr">\{for t in todos key t\.id\}<\/span>/);
  assert.match(html, /<span class="tk-com">&lt;!-- a note --&gt;<\/span>/);
});

test('JavaScript, a shell and an unknown language', async () => {
  const { highlight } = await load();
  assert.equal(highlight('const a = "x" // b', 'js'), '<span class="tk-key">const</span> a = <span class="tk-str">&quot;x&quot;</span> <span class="tk-com">// b</span>');
  assert.equal(highlight('kreft new my-app --db sqlite # go', 'bash'), '<span class="tk-key">kreft</span> new my-app <span class="tk-attr">--db</span> sqlite <span class="tk-com"># go</span>');
  // a word that starts like a keyword is not one
  assert.equal(highlight('constant', 'js'), 'constant');
  assert.equal(highlight('<b>x</b>', 'text'), '&lt;b&gt;x&lt;/b&gt;');
  assert.equal(highlight('<b>x</b>', ''), '&lt;b&gt;x&lt;/b&gt;');
});

test('a code block in the page shows its language as a file tab, with the coloured code', async () => {
  const { markdown } = await load();
  const { html } = markdown('```js\nconst a = 1\n```');
  assert.match(html, /<span class="code-lang">js<\/span>/);
  assert.match(html, /<code><span class="tk-key">const<\/span> a = <span class="tk-num">1<\/span><\/code>/);
});
