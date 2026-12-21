// The sample products and news. Safe to run again: rows are matched by their slug.
const { Seeder } = require('kreftjs/server')
const Product = require('../../app/Models/Product')
const ProductDownload = require('../../app/Models/ProductDownload')
const News = require('../../app/Models/News')

const products = [
  {
    slug: 'kudo',
    data: {
      name: 'Kudo',
      slug: 'kudo',
      code: 'KODE',
      kind: 'Modal code editor',
      version: '0.1.4',
      image: 'assets/products/kudo.png',
      body: 'A Vim-first desktop editor with real modal keys, autocomplete, snippets, search, a file tree and 19 languages. The desktop shell is Tauri.',
      note: 'Windows build is not published yet.',
      tags: ['Vim engine', '19 languages', 'Autocomplete', 'Tauri'],
      built_with: ['Kreft 0.0.82-beta', 'Claude'],
      sort_order: 1,
      published: true,
    },
    downloads: [
      { os: 'macOS', file: 'downloads/kudo-0.1.4-macos-arm64.dmg', size: '3.9 MB' },
    ],
  },
  {
    slug: 'kreftdb',
    data: {
      name: 'KreftDB',
      slug: 'kreftdb',
      code: 'Database workstation',
      kind: 'Desktop database client',
      version: '0.1.0',
      image: 'assets/products/kreftdb.png',
      body: 'A keyboard-first MySQL, MariaDB and SQLite workspace: connection manager, schema explorer, read-only data viewer, SQL workspace, history and AI context you review first.',
      note: 'Windows build is not published yet.',
      tags: ['MySQL', 'MariaDB', 'SQLite', 'Electron'],
      built_with: ['Kreft 0.0.82-beta', 'DeepSeek'],
      sort_order: 2,
      published: true,
    },
    downloads: [
      { os: 'macOS', file: 'downloads/kreftdb-0.1.0-macos-arm64.dmg', size: '118 MB' },
    ],
  },
  {
    slug: 'devstore',
    data: {
      name: 'DevStore',
      slug: 'devstore',
      code: 'Package manager',
      kind: 'Multi-ecosystem desktop app',
      version: '0.1.0',
      image: 'assets/products/devstore.png',
      body: 'One place to find packages across JavaScript, PHP, Python, Rust, Go, Ruby, Java, .NET and containers, then hand installation to the package manager each ecosystem already uses.',
      note: '',
      tags: ['12 ecosystems', 'Package search', 'Local projects', 'Electron'],
      built_with: ['Kreft 0.0.82-beta', 'Codex'],
      sort_order: 3,
      published: true,
    },
    downloads: [
      { os: 'macOS', file: 'downloads/devstore-0.1.0-macos-arm64.dmg', size: '120 MB' },
      { os: 'Windows', file: 'downloads/devstore-0.1.0-windows-setup.exe', size: '113 MB' },
    ],
  },
]

const news = [
  {
    slug: 'kreft-0-1-20',
    data: {
      title: 'Kreft 0.1.20 is out',
      slug: 'kreft-0-1-20',
      tag: 'Release',
      published_at: '2026-12-18T15:00:00.000Z',
      published: true,
      body: 'Expo apps now style Tailwind classes with NativeWind: a class on a plain tag goes to className, so dark:, md:, shadows and every other Tailwind class work. Run npm install && npx expo install --fix in dist-expo/ once after your next build. The desktop apps are tested on macOS, Linux and Windows. Every book and guide has charts, diagrams and the Kreft logo on its cover. And kreftjs.com has a new look in ebony, gold, green and clay; its docs read like other framework docs, with a section switcher, On this page on a laptop screen, and coloured code.',
    },
  },
  {
    slug: 'kreft-0-1-19',
    data: {
      title: 'Kreft 0.1.19 is out',
      slug: 'kreft-0-1-19',
      tag: 'Release',
      published_at: '2026-12-16T15:00:00.000Z',
      published: true,
      body: 'Lists use less memory. In the js-framework-benchmark app, a page with 1,000 rows took 6.2 MB in 0.1.18 and now takes 4.1 MB, and 10,000 rows about 25 MB instead of 44, and making rows is faster. A list now hears its rows\' clicks with one listener instead of one per row; your handlers run as before, with event.currentTarget still the row. Read-only lists keep their items read-only, and a list of signals or derived values no longer leaks after its page is left. On kreftjs.com, every page gets the new "Afro-Chic" look and a shorter start page, the docs page shows images from the manual with Chrome, Edge and Firefox icons in the Browser extensions chapter and guides, and the Playground\'s Share button reports whether the link was copied. Update with npm i -g kreftjs@latest.',
    },
  },
  {
    slug: 'kreft-0-1-18',
    data: {
      title: 'Kreft 0.1.18 is out',
      slug: 'kreft-0-1-18',
      tag: 'Release',
      published_at: '2026-12-14T15:00:00.000Z',
      published: true,
      body: 'Ownership, as in Rust: a timer, a socket, an observer, a request or a desktop or phone listener that a component\'s script starts now stops when the component goes away, also in Expo apps, so a page you left no longer keeps working for nobody. kreft dev tells you what a removed component left running. Borrowing: receive reads what a parent shared, and receive mut says that a component changes it. kreft build --prerender draws pages that load their data with fetch or api, and the docs on kreftjs.com use more of a wide screen. Update with npm i -g kreftjs@latest.',
    },
  },
  {
    slug: 'kreft-0-1-17',
    data: {
      title: 'Kreft 0.1.17 is out',
      slug: 'kreft-0-1-17',
      tag: 'Release',
      published_at: '2026-12-14T12:00:00.000Z',
      published: true,
      body: 'Laravel for Rust and Laravel for Go apps load faster: kreft init laravel now copies a minified runtime and bridge, so a first visit downloads 216 KB of Kreft instead of 481 KB, and 76 KB behind a compressing proxy. kreft expo:dev starts on Windows again. An Ionicons name Kreft does not have is drawn as its outline, like Kreft\'s own icons. kreft build says when it did not minify, and a new app\'s Users page no longer offers Revoke Admin on your own account. Update with npm i -g kreftjs@latest.',
    },
  },
  {
    slug: 'kreft-0-1-16',
    data: {
      title: 'Kreft 0.1.16 is out',
      slug: 'kreft-0-1-16',
      tag: 'Release',
      published_at: '2026-12-10T12:00:00.000Z',
      published: true,
      body: 'Expo apps draw every text in your own font from frontend/fonts/, and APP_DIRECTION=rtl lays the whole app out right to left. Android no longer cuts an Arabic title to one letter. A layout from kreft publish expo-layout passes every edge.setup option on to its bars, and a top-bar button reads on a dark bar. <edge-fab> takes position and bottom on Expo too. On the web, a colour a page gives a bar now shows, and menu: true shows the menu button. Update with npm i -g kreftjs@latest.',
    },
  },
  {
    slug: 'kreft-0-1-15',
    data: {
      title: 'Kreft 0.1.15 is out',
      slug: 'kreft-0-1-15',
      tag: 'Release',
      published_at: '2026-12-09T12:00:00.000Z',
      published: true,
      body: 'The API answers about 30% more requests a second, and up to twice as many for small JSON answers: the throttle no longer spends a third of the server\'s time forgetting old visitors. With BROADCAST_CONNECTION=redis, pm2 runs the website on every CPU core (WEB_INSTANCES picks the number), throttle limits are shared through Redis, and several copies can open one SQLite file at the same moment. .kreft files have the same colors in VS Code, Cursor, Windsurf, Sublime Text, Vim and Zed. 0.1.15 is the latest release: npm i -g kreftjs.',
    },
  },
  {
    slug: 'kreft-0-1-14',
    data: {
      title: 'Kreft 0.1.14 is out',
      slug: 'kreft-0-1-14',
      tag: 'Release',
      published_at: '2026-12-07T17:00:00.000Z',
      published: true,
      body: 'kreft init laravel --auth adds sign-in, register, password reset, email verification, dashboard, profile and an optional admin area to Laravel for Go and Rust, styled like Laravel\'s starter kits in light and dark mode. --vendor puts the runtime files in public/vendor/kreft/, expired-session links go straight to login, unclosed { } expressions are reported clearly, and kreft add electron tauri installs both runtimes. 0.1.14 is the latest release: npm i -g kreftjs. The manual and the books are in step with it.',
    },
  },
  {
    slug: 'kreft-0-1-14-beta',
    data: {
      title: 'Kreft 0.1.14-beta is out',
      slug: 'kreft-0-1-14-beta',
      tag: 'Release',
      published_at: '2026-12-06T14:00:00.000Z',
      published: true,
      body: 'Kreft pages in Laravel for Rust and Laravel for Go: kreft init installs the helper for the app\'s language, and the app\'s own checks still pass. In PHP Laravel, a PUT, PATCH or DELETE that ends in back() is no longer sent twice, and the page protocol is written down. 0.1.14-beta is the latest release: npm i -g kreftjs. The manual and the books are in step with it.',
    },
  },
  {
    slug: 'kreft-pages-laravel-rust-go',
    data: {
      title: 'Kreft pages in Laravel for Rust and Laravel for Go',
      slug: 'kreft-pages-laravel-rust-go',
      tag: 'Integration',
      published_at: '2026-12-06T12:00:00.000Z',
      published: true,
      body: 'Run kreft init in a Laravel for Rust or Laravel for Go app and return .kreft pages from your handlers: kreft::page("Users") in Rust, kreft.Page("Users") in Go. Deferred and lazy props, flash toasts, validation errors, PUT and DELETE work as in PHP Laravel, and the app\'s own checks (cargo fmt, gofmt, npm run check) still pass. Out in Kreft 0.1.14-beta; the manual, the Laravel A–Z guide and the Arabic book cover it.',
    },
  },
  {
    slug: 'kreft-0-1-13',
    data: {
      title: 'Kreft 0.1.13 is out',
      slug: 'kreft-0-1-13',
      tag: 'Release',
      published_at: '2026-12-05T10:00:00.000Z',
      published: true,
      body: 'A web build that reloads any page on every host, not only Apache; pages that no longer load with the next page\'s params; and Expo apps that behave like the browser. 0.1.13 is the latest release: npm i -g kreftjs. The manual and the books are in step with it.',
    },
  },
  {
    slug: 'kreft-0-0-82-beta',
    data: {
      title: 'Kreft 0.0.82-beta is out',
      slug: 'kreft-0-0-82-beta',
      tag: 'Release',
      published_at: '2026-11-20T10:00:00.000Z',
      published: true,
      body: 'A smaller map for AI agents, a Search that knows the framework files, and a new example chapter on agents. The manual and both books are in step with the release.',
    },
  },
  {
    slug: 'devstore-windows-build',
    data: {
      title: 'DevStore 0.1.0 adds a Windows build',
      slug: 'devstore-windows-build',
      tag: 'Product',
      published_at: '2026-11-21T09:00:00.000Z',
      published: true,
      body: 'DevStore now ships an x64 setup for Windows beside the Apple Silicon DMG. Both installers are unsigned, so SmartScreen may ask before it opens.',
    },
  },
  {
    slug: 'kudo-0-1-4',
    data: {
      title: 'Kudo 0.1.4: 19 languages and a faster file tree',
      slug: 'kudo-0-1-4',
      tag: 'Product',
      published_at: '2026-11-18T15:00:00.000Z',
      published: true,
      body: 'The editor learns five more languages, opens large folders without a pause, and keeps the current search while the tree reloads.',
    },
  },
]

class ContentSeeder extends Seeder {
  async run() {
    for (const item of products) {
      const product = await Product.updateOrCreate({ slug: item.slug }, item.data)
      for (const download of item.downloads) {
        await ProductDownload.updateOrCreate(
          { product_id: product.id, os: download.os },
          { file: download.file, size: download.size },
        )
      }
    }

    for (const item of news) {
      await News.updateOrCreate({ slug: item.slug }, item.data)
    }
  }
}

module.exports = ContentSeeder
