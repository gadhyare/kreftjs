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

test('the home page announces Laravel for Go and Rust and kreft init laravel --auth, links to their manual sections, and is not hidden by ad blockers', () => {
  const page = read('demo/pages/Start.kreft');
  const band = /<section class="announce"[\s\S]*?<\/section>/.exec(page);
  assert.ok(band, 'the announcement band is on the home page');
  assert.match(band[0], /We support Laravel for <strong class="announce-lang">Go<\/strong>[\s\S]*<strong class="announce-lang">Rust<\/strong>/);
  for (const code of ["Kreft::render('Users'", 'kreft.Page("Users")', 'kreft::page("Users")']) {
    assert.ok(band[0].includes(code), `the band shows ${code}`);
  }

  // Each link must land on a heading the manual really has (the docs page gives each heading an id from its text).
  const manual = read('docs/README.md');
  const headingIds = new Set(manual.split('\n').filter((line) => /^#{2,3} /.test(line))
    .map((line) => line.replace(/^#+ /, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')));
  const anchors = [...band[0].matchAll(/to="\/docs\/web#([a-z0-9-]+)"/g)].map((m) => m[1]);
  assert.ok(band[0].includes('<code>kreft init laravel --auth</code>'), 'the band shows the --auth command');
  assert.deepEqual(anchors.sort(), [
    'accounts-and-dashboard-pages-php-laravel-for-rust-and-go',
    'commands-and-pages-php-laravel-for-rust-and-laravel-for-go',
    'laravel-for-go',
    'laravel-for-rust',
  ]);
  for (const id of anchors) assert.ok(headingIds.has(id), `docs/README.md has a heading with the id ${id}`);

  // EasyList-style filters hide elements whose class is "ad", "ads" or starts with "ad-"/"ads-".
  const classes = [...band[0].matchAll(/class="([^"]+)"/g)].flatMap((m) => m[1].split(/\s+/));
  for (const name of classes) assert.doesNotMatch(name, /^(ad|ads)$|^ads?[-_]|[-_]ads?$/, `${name} looks like an ad to blockers`);
});

test('"From Africa to the world" is a moving line above the bar of every page, not a banner on the home page', () => {
  const line = read('demo/components/OriginLine.kreft');
  assert.match(line, /'From Africa to the world'/);
  assert.match(line, /@keyframes origin-move/, 'the words move');
  assert.match(line, /@keyframes origin-shine/, 'a shine passes over them');
  assert.match(line, /prefers-reduced-motion: reduce[\s\S]*animation: none/, 'it stands still for reduced motion');
  assert.match(read('demo/index.html'), /\.component\('OriginLine', 'components\/OriginLine\.kreft'\)/);
  for (const layout of ['demo/layouts/plain.kreft', 'demo/layouts/main.kreft']) {
    assert.match(read(layout), /<origin-line><\/origin-line>\n\s*<site-header/, `${layout} draws the line above the bar`);
  }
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
