// The documentation is one manual (README.md) shown as five sections: Web, Desktop, Mobile, Extensions and TV.
// Each section lists the chapters (## headings, by their id) it shows, in groups for its menu.
// A chapter may be in more than one section (the platforms overview, "All platforms", is in every section but Web).
// Web takes every chapter no other section names, grouped by the manual's parts (# headings), so a new
// chapter is never lost: write it in README.md and it shows in Web until you list it somewhere else.

export const SECTIONS = [
  {
    id: 'web',
    title: 'Web',
    tagline: 'Websites and web apps, with the backend',
    summary: 'The Kreft language, pages and routing, the Laravel-style backend, server-drawn pages, building and deploying.',
    platforms: ['Browsers', 'Node.js', 'Bun'],
    highlights: ['installation', 'using-kreft-with-bun', 'your-first-app', 'components-and-the-kreft-file', 'routing', 'build-and-deploy'],
    groups: null, // the parts of the manual
  },
  {
    id: 'desktop',
    title: 'Desktop',
    tagline: 'Apps for macOS, Windows and Linux',
    summary: 'The same pages as a desktop app, with Electron (its own Chromium) or Tauri (small installers, the system web view).',
    platforms: ['macOS', 'Windows', 'Linux'],
    highlights: ['desktop-apps-with-electron', 'desktop-apps-with-tauri', 'desktop-configuration'],
    groups: [
      { title: 'Electron', chapters: ['desktop-apps-with-electron'] },
      { title: 'Tauri', chapters: ['desktop-apps-with-tauri'] },
      { title: 'Settings', chapters: ['desktop-configuration'] },
      { title: 'All platforms', chapters: ['one-codebase-every-screen'] },
    ],
  },
  {
    id: 'mobile',
    title: 'Mobile',
    tagline: 'Phone and tablet apps',
    summary: 'iOS and Android apps with Capacitor, HarmonyOS apps, the native bridge, and publishing to the stores.',
    platforms: ['iOS', 'Android', 'HarmonyOS'],
    highlights: ['mobile-apps-ios-and-android', 'how-to-use-mobile-ui-elements-and-edge', 'mobile-starters-offline-sqlite-and-instant-preview', 'mobile-performance-tree-shaking-and-slim-apks', 'kreft-mobile-vs-nativephp-mobile', 'harmonyos-apps'],
    groups: [
      { title: 'iOS and Android', chapters: ['mobile-apps-ios-and-android', 'how-to-use-mobile-ui-elements-and-edge', 'mobile-starters-offline-sqlite-and-instant-preview', 'mobile-performance-tree-shaking-and-slim-apks', 'kreft-mobile-vs-nativephp-mobile'] },
      { title: 'HarmonyOS', chapters: ['harmonyos-apps'] },
      { title: 'All platforms', chapters: ['one-codebase-every-screen'] },
    ],
  },
  {
    id: 'extension',
    title: 'Extensions',
    tagline: 'Browser extensions',
    summary: 'The popup, the options page and a side panel as .kreft pages, built into a Manifest V3 extension for each browser.',
    platforms: ['Chrome', 'Edge', 'Firefox'],
    highlights: ['browser-extensions-chrome-edge-and-firefox', 'browser-extension-pages-and-data', 'publishing-a-browser-extension'],
    groups: [
      { title: 'Browser extensions', chapters: ['browser-extensions-chrome-edge-and-firefox', 'browser-extension-pages-and-data', 'publishing-a-browser-extension'] },
      { title: 'All platforms', chapters: ['one-codebase-every-screen'] },
    ],
  },
  {
    id: 'tv',
    title: 'TV',
    tagline: 'Apps for smart TVs',
    summary: 'Android TV, tvOS, webOS and Tizen are planned. What is coming, and what works on a TV today.',
    platforms: ['Android TV', 'tvOS', 'webOS', 'Tizen'],
    highlights: ['tv-apps'],
    soon: true,
    groups: [
      { title: 'TV', chapters: ['tv-apps'] },
      { title: 'All platforms', chapters: ['one-codebase-every-screen'] },
    ],
  },
];

export const sectionById = (id) => SECTIONS.find((s) => s.id === id) || null;

// the menu of a section: [{ title, items: [chapter toc items] }], read from the parsed manual
export function sectionGroups(section, data) {
  if (!section || !data) return [];
  const byId = new Map(data.toc.filter((t) => t.level === 2).map((t) => [t.id, t]));
  if (section.groups) {
    return section.groups
      .map((g) => ({ title: g.title, items: g.chapters.map((id) => byId.get(id)).filter(Boolean) }))
      .filter((g) => g.items.length);
  }
  const taken = new Set(SECTIONS.filter((s) => s.groups).flatMap((s) => s.groups.flatMap((g) => g.chapters)));
  return data.parts
    .map((p) => ({ title: p.title, items: p.items.filter((c) => !taken.has(c.id)) }))
    .filter((g) => g.items.length);
}

// the section a chapter is read in (the first one that lists it; Web for the rest)
export function homeSection(chapterId) {
  for (const s of SECTIONS) if (s.groups && s.groups.some((g) => g.chapters.includes(chapterId))) return s.id;
  return 'web';
}
