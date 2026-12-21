// The site's content lives in SQLite, and the administrator pages are hidden from the public menu.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const read = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
const exists = (rel) => fs.existsSync(path.join(__dirname, '..', rel));

test('the Products page reads the products table and shows Built with and download counts', () => {
  const page = read('demo/pages/Products.kreft');
  assert.match(page, /api\.get\('\/api\/products'\)/, 'the list comes from the API');
  assert.match(page, /Built with/, 'the card names the field');
  assert.match(page, /built_with/, 'the field comes from the product');
  assert.match(page, /download_count/, 'each product shows how many times it was downloaded');
  assert.match(page, /\/downloads\/' \+ download\.id \+ '\/count/, 'a click adds to the count');
});

test('the News page reads the news table and the API route exists', () => {
  assert.ok(exists('demo/pages/News.kreft'), 'the page exists');
  assert.match(read('demo/pages/News.kreft'), /api\.get\('\/api\/news'\)/);
  assert.match(read('demo/index.html'), /path: '\/news'/, 'the route exists');
});

test('the products, installers and news have tables with the columns the pages use', () => {
  const products = read('demo/database/migrations/2026_11_21_000001_create_products_table.js');
  for (const column of ['built_with', 'tags', 'download_count', 'published', 'sort_order']) {
    assert.match(products, new RegExp(`'${column}'`), `products has ${column}`);
  }
  assert.match(products, /product_downloads/);
  assert.match(products, /download_count/, 'each installer counts its own downloads');

  const news = read('demo/database/migrations/2026_11_21_000002_create_news_table.js');
  for (const column of ['title', 'slug', 'tag', 'body', 'published_at']) {
    assert.match(news, new RegExp(`'${column}'`), `news has ${column}`);
  }
});

test('the administrator routes, tables and pages are in place, and there is no register route', () => {
  assert.ok(exists('demo/database/migrations/2026_11_21_000003_create_users_table.js'));
  assert.ok(exists('demo/database/migrations/2026_11_21_000004_create_admin_otp_codes_table.js'));
  assert.ok(exists('demo/pages/admin/Login.kreft'));
  assert.ok(exists('demo/pages/admin/ForgotPassword.kreft'));
  assert.ok(exists('demo/pages/admin/ResetPassword.kreft'));
  assert.ok(exists('demo/pages/admin/Dashboard.kreft'));

  const routes = read('demo/routes/api.js');
  assert.match(routes, /Route\.post\('\/admin\/login'/);
  assert.match(routes, /Route\.post\('\/admin\/verify-otp'/);
  assert.match(routes, /Route\.post\('\/admin\/forgot-password'/);
  assert.match(routes, /Route\.post\('\/admin\/reset-password'/);
  assert.match(routes, /Route\.middleware\(\['auth', 'admin'\]\)/);
  assert.doesNotMatch(routes, /\/register/, 'there is no register API route');

  const index = read('demo/index.html');
  assert.match(index, /path: '\/kreft\/administrator\/login'/);
  assert.match(index, /path: '\/kreft\/administrator\/forgot-password'/);
  assert.match(index, /path: '\/kreft\/administrator\/reset-password'/);
  assert.match(index, /path: '\/kreft\/administrator', component: 'pages\/admin\/Dashboard\.kreft'/);
  assert.match(index, /\.\.\.\(window\.__KREFT_PRERENDER__ \? \[\] : \[/, 'the build does not draw or list the administrator pages');
  assert.doesNotMatch(index, /Register\.kreft/);
});

test('the sample content shows the tools it was built with', () => {
  const seeder = read('demo/database/seeders/ContentSeeder.js');
  assert.match(seeder, /built_with: \['Kreft 0\.0\.82-beta', 'Claude'\]/);
  assert.match(seeder, /built_with: \['Kreft 0\.0\.82-beta', 'DeepSeek'\]/);
  assert.match(seeder, /built_with: \['Kreft 0\.0\.82-beta', 'Codex'\]/);
  assert.match(seeder, /downloads\/kudo-0\.1\.4-macos-arm64\.dmg/);
});

test('the home page links to the Laravel chapter of the manual, at a heading it really has', () => {
  const page = read('demo/pages/Start.kreft');
  const link = /\{ title: 'Laravel', text: '[^']+', to: '\/docs\/web#([a-z0-9-]+)' \}/.exec(page);
  assert.ok(link, 'a "see also" line for Laravel');
  // the docs page gives each heading an id from its text
  const manual = read('docs/README.md');
  const headingIds = new Set(manual.split('\n').filter((line) => /^#{2,3} /.test(line))
    .map((line) => line.replace(/^#+ /, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')));
  assert.ok(headingIds.has(link[1]), `docs/README.md has a heading with the id ${link[1]}`);
  assert.ok(manual.includes('kreft init laravel --auth'), 'the chapter still has the --auth command the page used to show');
});

test('"From Africa to the world" is a still line above the bar of every page, not a banner on the home page', () => {
  const line = read('demo/components/OriginLine.kreft');
  assert.match(line, /'Made in Africa'/);
  assert.match(line, /'From Africa to the world'/);
  assert.match(line, /<div class="kente" aria-hidden="true"><\/div>/, 'a narrow hand-woven rule under the words');
  const kente = read('demo/ui.css').slice(read('demo/ui.css').indexOf('.kente {'));
  for (const c of ['var(--africa-gold)', 'var(--africa-green)', 'var(--africa-red)', 'var(--africa-ebony)']) assert.ok(kente.includes(c), `the band has ${c}`);
  assert.match(read('demo/layouts/plain.kreft'), /<div class="kente" aria-hidden="true"><\/div>\n\s*<footer>/, 'the band is above the footer too');
  assert.doesNotMatch(line, /@keyframes/, 'it stands still: the site is simple, and nothing moves at the top of every page');
  assert.match(line, /\.origin-line \{[^}]*background: var\(--africa-ebony\);[^}]*color: var\(--africa-gold\);/, 'gold words on ebony, in both themes');
  assert.doesNotMatch(read('demo/components/SiteHeader.kreft'), /Kreftjs\.version/, 'the bar shows the name only, without the version');
  assert.match(read('demo/index.html'), /\.component\('OriginLine', 'components\/OriginLine\.kreft'\)/);
  for (const layout of ['demo/layouts/plain.kreft', 'demo/layouts/main.kreft']) {
    assert.match(read(layout), /<origin-line><\/origin-line>\n\s*<site-header/, `${layout} draws the line above the bar`);
    assert.doesNotMatch(read(layout), /field-marquee/, `${layout} has no field-notes ticker any more`);
  }
  assert.ok(!exists('demo/components/FieldMarquee.kreft'), 'the ticker is gone');
  assert.doesNotMatch(read('demo/index.html'), /FieldMarquee/);
  assert.doesNotMatch(read('demo/pages/Start.kreft'), /origin-banner/, 'the home page no longer has the large banner');
});

async function mountPlayground(clipboard) {
  const { JSDOM } = require('jsdom');
  const dom = new JSDOM('<main id="app"></main>', {
    url: 'https://kreft.test/playground/',
    runScripts: 'outside-only',
  });
  const win = dom.window;
  try {
    Object.defineProperty(win.navigator, 'clipboard', { value: clipboard });
    win.eval(read('kreftjs.js'));
    const definition = await win.Kreftjs.compile(read('demo/pages/Playground.kreft'), 'Playground.kreft');
    win.Kreftjs.app(definition).mount('#app');
    return dom;
  } catch (error) {
    win.close();
    throw error;
  }
}

test('the playground confirms a shared link after writing it to the clipboard', async (t) => {
  let copiedLink;
  let finishCopy;
  const pendingCopy = new Promise((resolve) => { finishCopy = resolve; });
  const dom = await mountPlayground({ writeText: (link) => {
    copiedLink = link;
    return pendingCopy;
  } });
  t.after(() => dom.window.close());
  const { document, location } = dom.window;
  const shareButton = document.querySelector('button[title="Copy a link that contains this code"]');
  shareButton.click();
  await new Promise(setImmediate);
  assert.equal(shareButton.disabled, true);
  assert.doesNotMatch(shareButton.textContent, /Link copied/);
  const status = document.querySelector('#playground-share-status');
  assert.equal(status.textContent, '');
  assert.match(location.hash, /^#code=/);
  assert.equal(copiedLink, location.href);
  finishCopy();
  await new Promise(setImmediate);
  assert.equal(status.textContent, 'Link copied.');
  assert.equal(shareButton.disabled, false);
});

test('the playground shows an address-bar fallback if clipboard access is unavailable', async (t) => {
  for (const [name, clipboard] of [
    ['write denied', { writeText: async () => { throw new Error('denied'); } }],
    ['API absent', undefined],
  ]) {
    await t.test(name, async (subtest) => {
      const dom = await mountPlayground(clipboard);
      subtest.after(() => dom.window.close());
      const { document, location } = dom.window;
      document.querySelector('button[title="Copy a link that contains this code"]').click();
      await new Promise(setImmediate);
      assert.match(location.hash, /^#code=/);
      assert.equal(document.querySelector('#playground-share-status').textContent, 'Copy the link from the address bar.');
    });
  }
});

test('Docs, Platforms, Playground, Basics and News wear the start page look: an ebony hero and bold headings', () => {
  const css = read('demo/ui.css');
  for (const c of ['.k-bold h1', '.ebony {', '.page-hero {', '.k-eyebrow {', '.k-section {', '.zigzag {', '.k-btn {']) {
    assert.ok(css.includes(c), `ui.css has ${c}`);
  }
  const pages = {
    'docs/Docs.kreft': 'Docs and Extensions',
    'demo/pages/Platforms.kreft': 'Platforms',
    'demo/pages/Playground.kreft': 'Playground',
    'demo/pages/Home.kreft': 'Basics',
    'demo/pages/News.kreft': 'News',
  };
  for (const [file, page] of Object.entries(pages)) {
    const src = read(file);
    assert.match(src, /class="[^"]*\bk-bold\b/, `${page}: bold Geist headings`);
    assert.match(src, /class="[^"]*\bebony page-hero\b/, `${page}: an ebony hero`);
    assert.match(src, /<p class="k-eyebrow">/, `${page}: the small label above the title`);
  }
  // each docs section (/docs/web, /docs/desktop …) reads like other framework docs ("Paper"): no hero, the chapter's
  // title first; the sections in a switcher at the top of the menu instead of a second bar of tabs; the search and
  // "Edit this page on GitHub"; callouts in the palette, not the old blue and purple
  const docs = read('docs/Docs.kreft');
  assert.doesNotMatch(docs, /dv-section-hero/, 'no hero above a section page');
  assert.match(docs, /<h1 class="dv-sr">\{section\.title\} documentation<\/h1>/, 'the page still has an h1, for screen readers');
  assert.match(docs, /<nav k-if="!section" class="dv-tabs"/, 'the tabs bar only on the docs start page');
  assert.match(docs, /class=\{'dv-switch-btn dv-card-' \+ section\.id\}/);
  assert.match(docs, /class="dv-side-search" @click="openSearch"/);
  assert.match(docs, /href="https:\/\/github\.com\/gadhyare\/kreftjs\/blob\/main\/docs\/README\.md"/);
  assert.match(docs, /\.dv-grid::before \{[^}]*background: var\(--dv-side-bg\)/, 'the menu on an ivory column');
  assert.doesNotMatch(docs, /#6d28d9|#2563eb/, 'no purple or blue callouts');
  // the manual's table of contents: a card per part, chapters numbered one per row, the " · " between them hidden
  assert.match(docs, /\.dv-body #table-of-contents \+ ul > li \{[^}]*font-size: 0;/);
  assert.match(docs, /#table-of-contents \+ ul > li > a:not\(:first-child\)::before \{ content: counter\(chapter, decimal-leading-zero\)/);
  assert.match(read('docs/README.md'), /### Table of contents\n\n- \[Start here\]\(#start-here\): /, 'the Markdown stays a plain list');
});
