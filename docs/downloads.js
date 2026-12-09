// Downloadable English documentation files served on kreftjs.com (/docs#downloads).
// Only these five English developer guides are published for download on the website.
// File paths are relative to the site's docs/ folder (works in `kreft dev` via demo/docs and in dist/kreftjs-com/docs).

export const ENGLISH_DOC_DOWNLOADS = [
  {
    id: 'manual',
    category: 'Manual',
    title: 'Complete KreftJS Manual',
    summary: 'Full reference for the .kreft language, routing, Laravel-style backend, desktop, mobile, security, and CLI.',
    files: [
      { label: 'Word (.docx)', file: 'kreft-book-en.docx', format: 'DOCX', size: '285 KB', primary: true },
      { label: 'Markdown (.md)', file: 'README.md', format: 'MD', size: '390 KB' },
    ],
  },
  {
    id: 'mobile',
    category: 'Mobile',
    title: 'Mobile Guide (Android & iOS)',
    summary: 'Capacitor setup, 100% Native Expo (React Native) compiler, native plugins, offline SQLite migrations, maps, live reload, and store release.',
    files: [
      { label: 'Word (.docx)', file: 'kreft-mobile-en.docx', format: 'DOCX', size: '1.7 MB', primary: true },
      { label: 'Markdown (.md)', file: 'MOBILE.md', format: 'MD', size: '121 KB' },
    ],
  },
  {
    id: 'edge-elements',
    category: 'Mobile UI Kit',
    title: 'Mobile Edge Elements Guide',
    summary: 'Hands-on reference for all 44 <edge-*> mobile UI components with Light/Dark mode, RTL, and foldable/tablet support.',
    files: [
      { label: 'Word (.docx)', file: 'kreftjs-mobile-edge-elements.docx', format: 'DOCX', size: '754 KB', primary: true },
      { label: 'Markdown (.md)', file: 'EDGE_ELEMENTS.md', format: 'MD', size: '23 KB' },
    ],
  },
  {
    id: 'laravel-az',
    category: 'Backend & Laravel',
    title: 'KreftJS for Laravel Developers (A–Z)',
    summary: 'A–Z guide mapping Laravel routes, controllers, models, migrations, queues, and Blade workflows to KreftJS, with the same pages served by Laravel for Rust and Laravel for Go.',
    files: [
      { label: 'Word (.docx)', file: 'kreftjs-laravel-a-z.docx', format: 'DOCX', size: '134 KB', primary: true },
    ],
  },
  {
    id: 'extension',
    category: 'Browser extensions',
    title: 'Browser Extension Guide (Chrome, Edge & Firefox)',
    summary: 'From kreft add extension to the stores: the popup and options pages, storage, the background, messages, a side panel, content scripts and publishing.',
    files: [
      { label: 'Markdown (.md)', file: 'EXTENSION.md', format: 'MD', size: '21 KB', primary: true },
    ],
  },
];
