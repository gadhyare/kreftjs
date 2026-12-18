#!/usr/bin/env node
/*
 * Draws the charts and diagrams used by the books and guides in docs/ and book/.
 *
 * The PNG files are committed, so reading the books does not need this script. Run it only when the numbers in
 * bench/README.md or the pictures themselves change:
 *
 *   node scripts/doc-visuals.js              every chart and diagram, English and Arabic
 *   CHROME_PATH=/path/to/chrome node scripts/doc-visuals.js
 *
 * English pictures go to docs/images/ and Arabic ones to docs/images-ar/, so the website's docs folder never ships
 * the Arabic copies. It needs Google Chrome or Chromium, which renders the HTML below to a PNG. The browser is used
 * for the Arabic shaping and the layout; no npm package is added for that.
 */
const fs = require('fs')
const os = require('os')
const path = require('path')
const { spawnSync } = require('child_process')
const { pathToFileURL } = require('url')

const REPO = path.join(__dirname, '..')
const DOCS_IMAGES = path.join(REPO, 'docs', 'images')
const DOCS_IMAGES_AR = path.join(REPO, 'docs', 'images-ar')
const BENCHMARKS = fs.readFileSync(path.join(REPO, 'bench', 'README.md'), 'utf8')
const HEIGHTS = { chart: 760, panels: 760, flow: 520, grid: 620 }

// ---------- the data, read from bench/README.md so a new run updates both charts ----------
function cells(line) {
  return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|')
    .map((cell) => cell.trim().replace(/\*\*/g, '').replace(/`/g, ''))
}

function tablesOf(markdown) {
  const lines = markdown.split('\n')
  const tables = []
  for (let i = 0; i < lines.length - 1; i++) {
    if (!/^\|/.test(lines[i]) || !/^\|\s*:?-+/.test(lines[i + 1])) continue
    const headers = cells(lines[i])
    const rows = []
    let j = i + 2
    while (j < lines.length && /^\|/.test(lines[j])) { rows.push(cells(lines[j])); j++ }
    tables.push({ headers, rows })
    i = j - 1
  }
  return tables
}

function benchmarkRow(markdown, requiredHeader, rowLabel) {
  for (const table of tablesOf(markdown)) {
    if (!table.headers.includes(requiredHeader)) continue
    const row = table.rows.find((cellsInRow) => cellsInRow[0] === rowLabel)
    if (!row) continue
    const values = {}
    table.headers.forEach((header, index) => { values[header] = row[index] })
    return values
  }
  throw new Error('bench/README.md has no table with the column "' + requiredHeader + '" and the row "' + rowLabel + '"')
}

function number(text, label) {
  const value = Number(text)
  if (!Number.isFinite(value)) throw new Error('bench/README.md: ' + label + ' is not a number: "' + text + '"')
  return value
}

function speedBars() {
  const row = benchmarkRow(BENCHMARKS, 'Kreft after', 'Geometric mean vs vanilla')
  return [
    { value: number(row.vanilla, 'vanilla'), label: { en: 'Vanilla', ar: 'Vanilla' } },
    { value: number(row.Svelte, 'Svelte'), label: { en: 'Svelte 5', ar: 'Svelte 5' } },
    { value: number(row.Vue, 'Vue'), label: { en: 'Vue 3.5', ar: 'Vue 3.5' } },
    { value: number(row['Kreft after'], 'Kreft after'), label: { en: 'Kreft', ar: 'Kreft' }, tone: 'primary' },
    { value: number(row.Preact, 'Preact'), label: { en: 'Preact 11', ar: 'Preact 11' } },
    { value: number(row.React, 'React'), label: { en: 'React 19', ar: 'React 19' } },
    { value: number(row['Kreft before'], 'Kreft before'), label: { en: 'Kreft (before)', ar: 'Kreft (قبل)' }, tone: 'muted' },
  ]
}

function memoryBars() {
  const row = benchmarkRow(BENCHMARKS, 'Kreft built, first round', '22 run memory (1,000 rows)')
  return [
    { value: number(row.vanilla, 'vanilla'), label: { en: 'Vanilla', ar: 'Vanilla' } },
    { value: number(row.Solid, 'Solid'), label: { en: 'Solid 1.9', ar: 'Solid 1.9' } },
    { value: number(row.Svelte, 'Svelte'), label: { en: 'Svelte 5', ar: 'Svelte 5' } },
    { value: number(row.Preact, 'Preact'), label: { en: 'Preact 11', ar: 'Preact 11' } },
    { value: number(row['Kreft built, first round'], 'Kreft built'), label: { en: 'Kreft (built)', ar: 'Kreft (مبني)' }, tone: 'primary' },
    { value: number(row.Vue, 'Vue'), label: { en: 'Vue 3.5', ar: 'Vue 3.5' } },
    { value: number(row.React, 'React'), label: { en: 'React 19', ar: 'React 19' } },
  ]
}

// ---------- the visuals ----------
const CHART_CSS = `
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; background: #ffffff; }
body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, "Noto Sans Arabic", sans-serif; color: #0F172A; }
.canvas { width: 1200px; height: 760px; padding: 46px 58px; background: #ffffff; display: flex; flex-direction: column; }
.kicker { font-size: 17px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; color: #C2410C; }
h1 { font-size: 43px; line-height: 1.12; margin: 8px 0; letter-spacing: -.02em; }
.sub { font-size: 21px; color: #475569; margin-bottom: 22px; }
.rows { flex: 1; display: flex; flex-direction: column; justify-content: center; gap: 11px; }
.row { display: flex; align-items: center; gap: 16px; }
.label { width: 172px; flex: none; font-size: 21px; font-weight: 600; }
.track { flex: 1; height: 32px; background: #F1F5F9; border-radius: 7px; overflow: hidden; }
.bar { height: 100%; background: #94A3B8; border-radius: 7px; }
.row.primary .bar { background: #F97316; }
.row.primary .label { color: #C2410C; }
.row.muted .bar { background: #CBD5E1; }
.row.muted .label { color: #94A3B8; }
.value { width: 62px; flex: none; text-align: end; font-size: 21px; font-variant-numeric: tabular-nums; }
.note { border-top: 1px solid #E2E8F0; padding-top: 13px; font-size: 15px; color: #64748B; }
`

const DIAGRAM_CSS = `
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; background: #ffffff; }
body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, "Noto Sans Arabic", sans-serif; color: #0F172A; }
.canvas { width: 1200px; height: 760px; padding: 46px 58px; background: #ffffff; display: flex; flex-direction: column; }
.kicker { font-size: 17px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; color: #C2410C; }
h1 { font-size: 40px; line-height: 1.15; margin: 8px 0 22px; letter-spacing: -.02em; }
.note { border-top: 1px solid #E2E8F0; padding-top: 13px; font-size: 15px; color: #64748B; }
.panels { flex: 1; display: flex; align-items: stretch; justify-content: center; }
.panel { flex: 1; min-width: 0; background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 16px; padding: 20px; display: flex; flex-direction: column; justify-content: center; }
.panel-title { font-size: 23px; font-weight: 800; margin-bottom: 14px; }
.panel ul { margin: 0; padding: 0; list-style: none; }
.panel li { position: relative; font-size: 19px; line-height: 1.34; color: #334155; margin: 0 0 10px; padding-inline-start: 16px; }
.panel li::before { content: "•"; position: absolute; inset-inline-start: 0; color: #F97316; }
.arrow { flex: none; width: 44px; display: flex; align-items: center; justify-content: center; font-size: 30px; color: #F97316; font-weight: 700; }
.flow { flex: 1; display: flex; align-items: stretch; justify-content: center; }
.stage { flex: 1; min-width: 0; background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 14px; padding: 14px 12px; display: flex; flex-direction: column; justify-content: center; text-align: center; }
.stage-title { font-size: 19px; font-weight: 800; line-height: 1.2; }
.stage-hint { font-size: 15px; color: #64748B; margin-top: 7px; line-height: 1.3; }
.flow .arrow { width: 30px; font-size: 26px; }
.grid { flex: 1; display: grid; grid-template-columns: repeat(4, 1fr); grid-auto-rows: 1fr; gap: 16px; }
.card { background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 14px; padding: 18px; display: flex; flex-direction: column; justify-content: space-between; min-width: 0; }
.card .count { font-size: 42px; font-weight: 800; color: #F97316; line-height: 1; }
.card .card-title { font-size: 19px; font-weight: 700; line-height: 1.25; margin-top: 12px; }
`

const charts = [
  {
    name: 'charts/benchmark-speed',
    bars: speedBars(),
    en: {
      kicker: 'Kreft · benchmark',
      title: 'List rendering speed',
      subtitle: 'Geometric mean vs vanilla JS · lower is better',
      note: 'Local js-framework-benchmark run · Chrome headless, Apple M5, 8 iterations · bench/README.md',
    },
    ar: {
      kicker: 'Kreft · قياس الأداء',
      title: 'سرعة عرض القوائم',
      subtitle: 'المتوسط الهندسي مقارنةً بـ Vanilla · الأقل أسرع',
      note: 'قياس محلي لـ js-framework-benchmark · Chrome بلا واجهة، Apple M5، 8 تكرارات · bench/README.md',
    },
  },
  {
    name: 'charts/benchmark-memory',
    bars: memoryBars(),
    en: {
      kicker: 'Kreft · benchmark',
      title: 'Memory after 1,000 rows',
      subtitle: 'Run memory in MB · lower is better',
      note: 'Chrome for Testing 153, Apple M5 · median of 10 samples · bench/README.md',
    },
    ar: {
      kicker: 'Kreft · قياس الأداء',
      title: 'الذاكرة بعد 1000 صف',
      subtitle: 'ذاكرة التشغيل بالميغابايت · الأقل أفضل',
      note: 'Chrome for Testing 153، Apple M5 · وسيط 10 قياسات · bench/README.md',
    },
  },
]

const diagrams = [
  {
    name: 'diagrams/architecture',
    kind: 'panels',
    en: {
      rtl: false,
      title: 'How Kreft fits together',
      note: 'One codebase, no runtime dependencies.',
      arrow: '→',
      panels: [
        { title: 'Your application', items: ['.kreft pages: state, actions, templates', 'Routes and layouts', 'Backend: controllers, models, migrations'] },
        { title: 'Kreft runtime and tools', items: ['.kreft compiler and reactivity', 'Router, stores, API client, i18n', 'CLI: dev, build, check, map', 'Security defaults'] },
        { title: 'Every screen', items: ['Web and PWA', 'Desktop: Electron, Tauri', 'Mobile: iOS, Android, HarmonyOS', 'Browser extensions', 'TV (coming soon)'] },
      ],
    },
    ar: {
      rtl: true,
      title: 'كيف تجتمع أجزاء Kreft',
      note: 'قاعدة كود واحدة، بلا اعتماديات وقت التشغيل.',
      arrow: '←',
      panels: [
        { title: 'تطبيقك', items: ['صفحات .kreft: الحالة والأفعال والقوالب', 'المسارات والتخطيطات', 'الخلفية: المتحكمات والنماذج والترحيلات'] },
        { title: 'محرك Kreft وأدواته', items: ['مصرّف .kreft والتفاعلية', 'الموجّه والمخازن وعميل API والترجمة', 'الأوامر: dev وbuild وcheck وmap', 'الأمان افتراضيًا'] },
        { title: 'كل الشاشات', items: ['الويب وPWA', 'سطح المكتب: Electron وTauri', 'الهاتف: iOS وAndroid وHarmonyOS', 'إضافات المتصفح', 'التلفاز (قريبًا)'] },
      ],
    },
  },
  {
    name: 'diagrams/request-flow',
    kind: 'flow',
    en: {
      rtl: false,
      title: 'A request, end to end',
      note: 'Pages can also be rendered on the server or prerendered at build time.',
      arrow: '→',
      stages: [
        { title: 'Browser', hint: 'HTML or JSON' },
        { title: 'Server', hint: 'kreft dev / serve' },
        { title: 'Router', hint: 'routes and groups' },
        { title: 'Middleware', hint: 'auth, CSRF, limits' },
        { title: 'Controller', hint: 'returns data' },
        { title: 'Model / ORM', hint: 'Active Record' },
        { title: 'Database', hint: 'SQLite · MySQL · Postgres' },
      ],
    },
    ar: {
      rtl: true,
      title: 'طلب من البداية إلى النهاية',
      note: 'يمكن أيضًا رسم الصفحات على الخادم أو إنشاؤها مسبقًا عند البناء.',
      arrow: '←',
      stages: [
        { title: 'المتصفح', hint: 'HTML أو JSON' },
        { title: 'الخادم', hint: 'kreft dev / serve' },
        { title: 'الموجّه', hint: 'المسارات والمجموعات' },
        { title: 'الوسائط', hint: 'المصادقة وCSRF والحدود' },
        { title: 'المتحكم', hint: 'يعيد البيانات' },
        { title: 'النموذج / ORM', hint: 'Active Record' },
        { title: 'قاعدة البيانات', hint: 'SQLite · MySQL · Postgres' },
      ],
    },
  },
  {
    name: 'diagrams/build-pipeline',
    kind: 'flow',
    en: {
      rtl: false,
      title: 'From .kreft files to a deployable build',
      note: 'Optional steps: --prerender, --pwa, and the Electron, Tauri and mobile builds.',
      arrow: '→',
      stages: [
        { title: '.kreft + JS + CSS', hint: 'your source' },
        { title: 'Compile .kreft', hint: 'templates to DOM code' },
        { title: 'Bundle runtime', hint: 'minified and pruned' },
        { title: 'Write pages and assets', hint: 'fingerprinted files' },
        { title: 'dist/', hint: 'CSP-safe, any host' },
      ],
    },
    ar: {
      rtl: true,
      title: 'من ملفات .kreft إلى بناء جاهز للنشر',
      note: 'خطوات اختيارية: --prerender و--pwa وبناء Electron وTauri والهاتف.',
      arrow: '←',
      stages: [
        { title: '.kreft + JS + CSS', hint: 'المصدر' },
        { title: 'تجميع .kreft', hint: 'القوالب إلى كود DOM' },
        { title: 'تعبئة المحرك', hint: 'مصغّر ومقلّم' },
        { title: 'كتابة الصفحات والأصول', hint: 'ملفات ببصمات' },
        { title: 'dist/', hint: 'آمن لـ CSP وعلى أي استضافة' },
      ],
    },
  },
  {
    name: 'diagrams/mobile-flow',
    kind: 'flow',
    en: {
      rtl: false,
      title: 'One page, from .kreft to the phone',
      note: 'The same pages run on the web; the mobile shell adds native APIs.',
      arrow: '→',
      stages: [
        { title: '.kreft pages', hint: 'use edge' },
        { title: 'Edge components', hint: '44 touch-first elements' },
        { title: 'Mobile build', hint: 'kreft mobile:build' },
        { title: 'Phone APIs', hint: 'camera, maps, SQLite, notifications' },
      ],
    },
    ar: {
      rtl: true,
      title: 'صفحة واحدة من .kreft إلى الهاتف',
      note: 'الصفحات نفسها تعمل على الويب، وغلاف الهاتف يضيف الواجهات الأصلية.',
      arrow: '←',
      stages: [
        { title: 'صفحات .kreft', hint: 'use edge' },
        { title: 'عناصر Edge', hint: '44 عنصرًا للمس' },
        { title: 'بناء الهاتف', hint: 'kreft mobile:build' },
        { title: 'واجهات الهاتف', hint: 'الكاميرا والخرائط وSQLite والإشعارات' },
      ],
    },
  },
  {
    name: 'diagrams/extension-flow',
    kind: 'flow',
    en: {
      rtl: false,
      title: 'One build, three browsers',
      note: 'Manifest V3 for Chrome, Edge and Firefox.',
      arrow: '→',
      stages: [
        { title: 'Popup, options, side panel', hint: 'written as .kreft pages' },
        { title: 'kreft extension:build', hint: 'one command' },
        { title: 'Manifest V3 folders', hint: 'zip for each store' },
        { title: 'Chrome · Edge · Firefox', hint: 'three stores' },
      ],
    },
    ar: {
      rtl: true,
      title: 'بناء واحد وثلاثة متصفحات',
      note: 'Manifest V3 لـ Chrome وEdge وFirefox.',
      arrow: '←',
      stages: [
        { title: 'النافذة والخيارات واللوحة الجانبية', hint: 'تُكتب كصفحات .kreft' },
        { title: 'kreft extension:build', hint: 'أمر واحد' },
        { title: 'مجلدات Manifest V3', hint: 'ملف zip لكل متجر' },
        { title: 'Chrome · Edge · Firefox', hint: 'ثلاثة متاجر' },
      ],
    },
  },
  {
    name: 'diagrams/laravel-flow',
    kind: 'flow',
    en: {
      rtl: false,
      title: 'Laravel keeps the server, Kreft takes the page',
      note: 'The same page protocol works with Laravel for PHP, Rust and Go.',
      arrow: '→',
      stages: [
        { title: 'Laravel route', hint: 'or a Blade view' },
        { title: 'Kreft::render()', hint: 'or an <x-kreft> island' },
        { title: '.kreft page', hint: 'in public/kreft/' },
        { title: 'Browser', hint: 'island or SPA navigation' },
      ],
    },
    ar: {
      rtl: true,
      title: 'Laravel يحتفظ بالخادم وKreft يأخذ الصفحة',
      note: 'بروتوكول الصفحة نفسه يعمل مع Laravel لـ PHP وRust وGo.',
      arrow: '←',
      stages: [
        { title: 'مسار Laravel', hint: 'أو عرض Blade' },
        { title: 'Kreft::render()', hint: 'أو جزيرة <x-kreft>' },
        { title: 'صفحة .kreft', hint: 'في public/kreft/' },
        { title: 'المتصفح', hint: 'جزيرة أو تنقّل SPA' },
      ],
    },
  },
  {
    name: 'diagrams/edge-elements',
    kind: 'grid',
    en: {
      rtl: false,
      title: 'The 44 Edge elements',
      note: 'Built for touch, light and dark mode, RTL and tablets.',
      items: [
        { title: 'Shell & Navigation', count: 5 },
        { title: 'Layout', count: 7 },
        { title: 'Buttons & Actions', count: 5 },
        { title: 'Forms & Inputs', count: 6 },
        { title: 'Lists, Grids & Paging', count: 7 },
        { title: 'Overlays & Menus', count: 3 },
        { title: 'Text, Media & Feedback', count: 7 },
        { title: 'Gestures, Map, Canvas & WebView', count: 4 },
      ],
    },
    ar: {
      rtl: true,
      title: 'عناصر Edge الـ 44',
      note: 'مصممة للمس والوضعين الفاتح والداكن وRTL والأجهزة اللوحية.',
      items: [
        { title: 'الهيكل والتنقل', count: 5 },
        { title: 'التخطيط', count: 7 },
        { title: 'الأزرار والإجراءات', count: 5 },
        { title: 'النماذج والمدخلات', count: 6 },
        { title: 'القوائم والشبكات والصفحات', count: 7 },
        { title: 'النوافذ والقوائم', count: 3 },
        { title: 'النصوص والوسائط والتنبيهات', count: 7 },
        { title: 'الإيماءات والخرائط والرسم والويب', count: 4 },
      ],
    },
  },
]

// ---------- HTML ----------
function escapeHtml(text) {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function page(language, css, body, height) {
  const lang = language === 'ar' ? 'ar' : 'en'
  const direction = language === 'ar' ? ' dir="rtl"' : ''
  return '<!doctype html><html lang="' + lang + '"' + direction + '><head><meta charset="utf-8"><style>' + css +
    '\n.canvas { height: ' + height + 'px; }\n</style></head><body>' + body + '</body></html>'
}

function chartBody(chart, language) {
  const text = chart[language]
  const max = Math.max(...chart.bars.map((bar) => bar.value))
  const rows = chart.bars.map((bar) => {
    const width = ((bar.value / max) * 100).toFixed(2)
    const tone = bar.tone ? ' ' + bar.tone : ''
    return '<div class="row' + tone + '"><div class="label">' + escapeHtml(bar.label[language]) + '</div>' +
      '<div class="track"><div class="bar" style="width:' + width + '%"></div></div>' +
      '<div class="value">' + bar.value.toFixed(2) + '</div></div>'
  }).join('\n')
  return '<div class="canvas"><div class="kicker">' + escapeHtml(text.kicker) + '</div>' +
    '<h1>' + escapeHtml(text.title) + '</h1><div class="sub">' + escapeHtml(text.subtitle) + '</div>' +
    '<div class="rows">' + rows + '</div><div class="note">' + escapeHtml(text.note) + '</div></div>'
}

function panelsBody(diagram, language) {
  const text = diagram[language]
  const panels = text.panels.map((panel) => '<div class="panel"><div class="panel-title">' +
    escapeHtml(panel.title) + '</div><ul>' +
    panel.items.map((item) => '<li>' + escapeHtml(item) + '</li>').join('') + '</ul></div>').join(
    '<div class="arrow">' + escapeHtml(text.arrow) + '</div>')
  return '<div class="canvas"><div class="kicker">Kreft · architecture</div>' +
    '<h1>' + escapeHtml(text.title) + '</h1><div class="panels">' + panels + '</div>' +
    '<div class="note">' + escapeHtml(text.note) + '</div></div>'
}

function flowBody(diagram, language) {
  const text = diagram[language]
  const stages = text.stages.map((stage) => '<div class="stage"><div class="stage-title">' +
    escapeHtml(stage.title) + '</div><div class="stage-hint">' + escapeHtml(stage.hint) + '</div></div>').join(
    '<div class="arrow">' + escapeHtml(text.arrow) + '</div>')
  return '<div class="canvas"><div class="kicker">Kreft · flow</div>' +
    '<h1>' + escapeHtml(text.title) + '</h1><div class="flow">' + stages + '</div>' +
    '<div class="note">' + escapeHtml(text.note) + '</div></div>'
}

function gridBody(diagram, language) {
  const text = diagram[language]
  const cards = text.items.map((item) => '<div class="card"><div class="count">' + item.count +
    '</div><div class="card-title">' + escapeHtml(item.title) + '</div></div>').join('')
  return '<div class="canvas"><div class="kicker">Kreft · Edge</div>' +
    '<h1>' + escapeHtml(text.title) + '</h1><div class="grid">' + cards + '</div>' +
    '<div class="note">' + escapeHtml(text.note) + '</div></div>'
}

function visualHtml(kind, spec, language) {
  if (kind === 'chart') return page(language, CHART_CSS, chartBody(spec, language), HEIGHTS.chart)
  if (spec.kind === 'panels') return page(language, DIAGRAM_CSS, panelsBody(spec, language), HEIGHTS.panels)
  if (spec.kind === 'flow') return page(language, DIAGRAM_CSS, flowBody(spec, language), HEIGHTS.flow)
  return page(language, DIAGRAM_CSS, gridBody(spec, language), HEIGHTS.grid)
}

// ---------- rendering ----------
function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  ].filter(Boolean)
  for (const candidate of candidates) if (fs.existsSync(candidate)) return candidate
  throw new Error('Chrome was not found. Set CHROME_PATH to a Chrome or Chromium executable and run again.')
}

function renderVisual(chrome, workDir, name, html, height, outRoot, variant) {
  const htmlFile = path.join(workDir, name.replace(/\//g, '-') + '-' + variant + '.html')
  const outFile = path.join(outRoot, name + '.png')
  fs.mkdirSync(path.dirname(outFile), { recursive: true })
  fs.writeFileSync(htmlFile, html)
  const result = spawnSync(chrome, [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--force-device-scale-factor=2',
    '--user-data-dir=' + path.join(workDir, 'profile-' + variant + '-' + name.replace(/\//g, '-')),
    '--window-size=1200,' + height,
    '--screenshot=' + outFile,
    pathToFileURL(htmlFile).href,
  ], { encoding: 'utf8' })
  if (result.status !== 0 || !fs.existsSync(outFile)) {
    const reason = String(result.error ? result.error.message : result.stderr || '').trim()
    throw new Error('Could not render ' + name + ' with Chrome. ' + reason)
  }
  console.log('  wrote', path.relative(process.cwd(), outFile))
}

function copyProductImages() {
  const copies = [
    ['assets/kreft-comparison.png', 'docs/images/kreft-comparison.png'],
  ]
  for (const [from, to] of copies) {
    fs.copyFileSync(path.join(REPO, from), path.join(REPO, to))
    console.log('  copied', to)
  }
}

function main() {
  const chrome = findChrome()
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kreft-doc-visuals-'))
  try {
    for (const chart of charts) {
      renderVisual(chrome, workDir, chart.name, visualHtml('chart', chart, 'en'), HEIGHTS.chart, DOCS_IMAGES, 'en')
      renderVisual(chrome, workDir, chart.name, visualHtml('chart', chart, 'ar'), HEIGHTS.chart, DOCS_IMAGES_AR, 'ar')
    }
    for (const diagram of diagrams) {
      const height = HEIGHTS[diagram.kind]
      renderVisual(chrome, workDir, diagram.name, visualHtml('diagram', diagram, 'en'), height, DOCS_IMAGES, 'en')
      renderVisual(chrome, workDir, diagram.name, visualHtml('diagram', diagram, 'ar'), height, DOCS_IMAGES_AR, 'ar')
    }
    copyProductImages()
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true })
  }
}

main()
