#!/usr/bin/env node
/*
 * The two Kreft books, the two mobile guides, the two Edge Elements guides, the Laravel A–Z guide, the Laravel (PHP, Rust & Go) guides,
 * and the Arabic browser extension guide, made from their Markdown:
 *   book/kreft-book-ar.docx                from book/ar/README.md and the chapters it lists (grouped by its parts)
 *   book/kreft-book-en.docx                from docs/README.md, the manual
 *   book/kreft-mobile-ar.docx              from book/ar/19-mobile.md, the phone chapter alone
 *   book/kreft-mobile-en.docx              from docs/MOBILE.md, the phone guide alone
 *   book/kreftjs-laravel-a-z.docx          from book/laravel-az, the Laravel integration guide
 *   book/kreft-laravel-php-rust-go-en.docx from docs/LARAVEL.md, Laravel (PHP, Rust & Go) in English
 *   book/kreft-laravel-php-rust-go-ar.docx from docs/LARAVEL_AR.md, Laravel (PHP, Rust & Go) in Arabic
 *   book/kreft-extension-ar.docx           from docs/EXTENSION_AR.md, browser extensions (Chrome, Edge, Firefox) in Arabic
 *   docs/kreftjs-mobile-edge-elements.docx     from docs/EDGE_ELEMENTS.md, every <edge-*> element
 *   docs/kreftjs-mobile-edge-elements-ar.docx  from docs/EDGE_ELEMENTS_AR.md, the same in Arabic
 *
 *   npm run book               every book
 *   npm run book:laravel       only the Laravel A–Z guide
 *   npm run book:laravel-guide only the Laravel (PHP, Rust & Go) guides in English and Arabic
 *   npm run book -- ar         only the Arabic book (or: en, mobile-ar, mobile-en, edge-ar, edge-en, laravel, laravel-guide-en, laravel-guide-ar, extension-ar)
 *   npm run book -- mobile     only the two mobile guides
 *   npm run book -- edge       only the two Edge Elements guides
 *   npm run book -- laravel-guide  only the two Laravel (PHP, Rust & Go) guides
 *   npm run book:extension     only the Arabic browser extension guide
 *   BOOK_OUT=/some/folder npm run book   write them elsewhere (the tests do)
 *
 * The version on the cover is the one in package.json. A chapter file in book/ar that the index does not list stops
 * the build, so no chapter is left out without a word. Needs the docx package (a dev dependency).
 */
const fs = require('fs')
const path = require('path')
const {
  Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType, Table, TableRow, TableCell,
  WidthType, ShadingType, BorderStyle, LevelFormat, Footer, PageNumber, ExternalHyperlink, ImageRun,
} = require('docx')

const REPO = path.join(__dirname, '..')
const OUT_DIR = process.env.BOOK_OUT || path.join(REPO, 'book')
const VERSION = JSON.parse(fs.readFileSync(path.join(REPO, 'package.json'), 'utf8')).version
const BODY_FONT = { ascii: 'Arial', hAnsi: 'Arial', cs: 'Arial', eastAsia: 'Arial' }
const CODE_FONT = { ascii: 'Courier New', hAnsi: 'Courier New', cs: 'Courier New', eastAsia: 'Courier New' }
const LOGO_FILE = path.join(REPO, 'assets', 'logo.png')
const CONTENT_W = 9638 // A4 (11906) minus 2 x 1134
const isAr = (s) => /[\u0600-\u06FF]/.test(s)
const unescape = (s) => s.replace(/\\([{}|*_#`<>])/g, '$1')

// ---------- inline ----------
function inline(text, base = {}) {
  const runs = []
  const re = /(\*\*(?:[^*]|\*(?!\*))+\*\*)|(`[^`]+`)|(\[[^\]]+\]\([^)]+\))|(<kbd>.*?<\/kbd>)/g
  let last = 0, m
  const plain = (t) => {
    t = unescape(t)
    if (!t) return
    runs.push(new TextRun({ text: t, font: BODY_FONT, size: base.size || 24, bold: base.bold, italics: base.italics,
      color: base.color, rightToLeft: isAr(t) ? true : undefined }))
  }
  while ((m = re.exec(text))) {
    plain(text.slice(last, m.index))
    if (m[1]) runs.push(...inline(m[1].slice(2, -2), { ...base, bold: true }))
    else if (m[2]) runs.push(new TextRun({ text: m[2].slice(1, -1), font: CODE_FONT, size: (base.size || 24) - 4,
      bold: base.bold, shading: { type: ShadingType.CLEAR, fill: 'EDEDED', color: 'auto' } }))
    else if (m[3]) {
      const mm = /\[([^\]]+)\]\(([^)]+)\)/.exec(m[3])
      if (/^https?:/.test(mm[2])) {
        runs.push(new ExternalHyperlink({ link: mm[2], children: [new TextRun({ text: mm[1], font: BODY_FONT, size: base.size || 24, color: '0563C1', underline: {} })] }))
      } else runs.push(...inline(mm[1], base))
    } else if (m[4]) runs.push(new TextRun({ text: m[4].replace(/<\/?kbd>/g, ''), font: CODE_FONT, size: 20,
      shading: { type: ShadingType.CLEAR, fill: 'EDEDED', color: 'auto' } }))
    last = m.index + m[0].length
  }
  plain(text.slice(last))
  return runs
}

let RTL = true
const rtlPara = (children, opts = {}) => new Paragraph({ bidirectional: RTL, children, ...opts })

// ---------- code ----------
function codeBlock(lines) {
  const out = lines.map((l, i) => new Paragraph({
    alignment: AlignmentType.LEFT,
    keepLines: true,
    spacing: { before: i === 0 ? 120 : 0, after: i === lines.length - 1 ? 160 : 0, line: 260 },
    shading: { type: ShadingType.CLEAR, fill: 'F3F4F6', color: 'auto' },
    border: { left: { style: BorderStyle.SINGLE, size: 12, color: 'B0B7C3', space: 6 } },
    children: [new TextRun({ text: l.length ? l : ' ', font: CODE_FONT, size: 18 })],
  }))
  return out
}

// ---------- tables ----------
function splitRow(line) {
  let s = line.trim()
  if (s.startsWith('|')) s = s.slice(1)
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1)
  const cells = []
  let cur = ''
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\\' && s[i + 1] === '|') { cur += '|'; i++ }
    else if (s[i] === '|') { cells.push(cur.trim()); cur = '' }
    else cur += s[i]
  }
  cells.push(cur.trim())
  return cells
}

function tableFrom(rows) {
  const header = rows[0]
  const body = rows.slice(2).map(splitRow)
  const n = header.length
  const all = [header, ...body]
  const weights = header.map((_, c) => {
    const w = Math.max(...all.map((r) => Math.min(Math.max((r[c] || '').replace(/[`*]/g, '').length, 6), 46)))
    return w
  })
  const total = weights.reduce((a, b) => a + b, 0)
  let widths = weights.map((w) => Math.floor((w / total) * CONTENT_W))
  widths[widths.length - 1] += CONTENT_W - widths.reduce((a, b) => a + b, 0)
  const border = { style: BorderStyle.SINGLE, size: 4, color: 'BFC5CE' }
  const borders = { top: border, bottom: border, left: border, right: border }
  const mkRow = (cells, head) => new TableRow({
    tableHeader: head,
    cantSplit: true,
    children: widths.map((w, c) => {
      const t = cells[c] || ''
      const codeish = !isAr(t) && /[`{}()=\\/.]/.test(t) && false
      return new TableCell({
        width: { size: w, type: WidthType.DXA },
        borders,
        margins: { top: 60, bottom: 60, left: 100, right: 100 },
        shading: head ? { type: ShadingType.CLEAR, fill: 'DCE6F2', color: 'auto' } : undefined,
        children: [rtlPara(inline(t, { size: 20, bold: head }), { spacing: { before: 0, after: 0 } })],
      })
    }),
  })
  return new Table({
    width: { size: CONTENT_W, type: WidthType.DXA },
    columnWidths: widths,
    visuallyRightToLeft: RTL,
    rows: [mkRow(header, true), ...body.map((r) => mkRow(r, false))],
  })
}

// ---------- pictures ----------
// A picture is one line of Markdown, ![caption](path), with the path relative to the file that has it. PNG only:
// the size comes from the IHDR header, so the picture keeps its proportions at any width.
function pngSize(file) {
  const b = fs.readFileSync(file)
  if (b.length < 24 || b.readUInt32BE(0) !== 0x89504e47 || b.toString('ascii', 12, 16) !== 'IHDR') return null
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }
}

// A phone screenshot (taller than wide) is shown 320 px wide; a wide banner may use the page's width (642 px).
function picture(file, caption) {
  const size = pngSize(file)
  if (!size) throw new Error('a picture must be a PNG: ' + file)
  const width = Math.min(size.width > size.height ? 600 : 320, size.width)
  const height = Math.round(size.height * (width / size.width))
  return [
    new Paragraph({ alignment: AlignmentType.CENTER, keepNext: Boolean(caption), spacing: { before: 200, after: caption ? 60 : 200 },
      children: [new ImageRun({ type: 'png', data: fs.readFileSync(file), transformation: { width, height } })] }),
    ...(caption ? [new Paragraph({ alignment: AlignmentType.CENTER, bidirectional: isAr(caption) ? true : undefined, spacing: { after: 200 },
      children: [new TextRun({ text: caption, font: BODY_FONT, size: 18, italics: true, color: '666666', rightToLeft: isAr(caption) ? true : undefined })] })] : []),
  ]
}

// ---------- markdown -> docx children ----------
const numberingConfigs = []
let listSeq = 0
function newOrderedRef() {
  const ref = 'num' + (++listSeq)
  numberingConfigs.push({
    reference: ref,
    levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1.',
      style: { paragraph: { indent: { left: 720, hanging: 360 } } } }],
  })
  return ref
}

function convert(md, opts = {}) {
  const lines = md.replace(/\r/g, '').split('\n')
  const out = []
  let i = 0
  let firstH1 = true
  while (i < lines.length) {
    const line = lines[i]
    if (/^\s*```/.test(line)) {
      const indent = /^\s*/.exec(line)[0].length
      const code = []
      i++
      while (i < lines.length && !/^\s*```/.test(lines[i])) { code.push(lines[i].slice(Math.min(indent, /^\s*/.exec(lines[i])[0].length))); i++ }
      i++
      out.push(...codeBlock(code))
      continue
    }
    if (/^\s*$/.test(line)) { i++; continue }
    if (/^---+\s*$/.test(line)) { i++; continue }
    let m
    if ((m = /^(#{1,4})\s+(.*)$/.exec(line))) {
      const level = Math.min(m[1].length, 3) // #### is styled like ###, as in the earlier editions
      const text = m[2].replace(/`/g, '')
      const heading = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3, HeadingLevel.HEADING_4][level - 1]
      out.push(new Paragraph({
        heading, bidirectional: RTL,
        pageBreakBefore: level === 1 && !opts.noBreak && !(firstH1 && opts.first),
        children: [new TextRun({ text, font: BODY_FONT, rightToLeft: isAr(text) ? true : undefined })],
      }))
      if (level === 1) firstH1 = false
      i++
      continue
    }
    if (/^\|/.test(line) && i + 1 < lines.length && /^\|\s*:?-+/.test(lines[i + 1])) {
      const rows = [splitRow(line), lines[i + 1]]
      i += 2
      while (i < lines.length && /^\|/.test(lines[i])) { rows.push(lines[i]); i++ }
      out.push(tableFrom(rows))
      out.push(new Paragraph({ spacing: { after: 120 }, children: [] }))
      continue
    }
    if (/^>\s?/.test(line)) {
      const buf = []
      while (i < lines.length && /^>\s?/.test(lines[i])) { buf.push(lines[i].replace(/^>\s?/, '')); i++ }
      const LABEL = RTL ? { NOTE: 'ملاحظة.', WARNING: 'تحذير.', TIP: 'نصيحة.', IMPORTANT: 'مهم.', CAUTION: 'تنبيه.' } : { NOTE: 'Note.', WARNING: 'Warning.', TIP: 'Tip.', IMPORTANT: 'Important.', CAUTION: 'Caution.' }
      const text = buf.join(' ').replace(/\[!(NOTE|WARNING|TIP|IMPORTANT|CAUTION)\]\s*/, (_, k) => '**' + LABEL[k] + '** ')
      out.push(rtlPara(inline(text, { size: 22 }), {
        spacing: { before: 120, after: 160 },
        shading: { type: ShadingType.CLEAR, fill: 'FFF6DD', color: 'auto' },
        indent: { left: 200, right: 200 },
      }))
      continue
    }
    if (/^\s*-\s+\[[ xX]\]\s+/.test(line)) {
      while (i < lines.length && /^\s*-\s+\[[ xX]\]\s+/.test(lines[i])) {
        const checked = /^\s*-\s+\[[xX]\]\s+/.test(lines[i])
        let t = lines[i].replace(/^\s*-\s+\[[ xX]\]\s+/, '')
        i++
        while (i < lines.length && /^\s{2,}\S/.test(lines[i]) && !/^\s*```/.test(lines[i]) && !/^\s*-\s+/.test(lines[i])) { t += ' ' + lines[i].trim(); i++ }
        out.push(new Paragraph({
          bidirectional: RTL, spacing: { after: 60 }, indent: { left: 720, hanging: 360 },
          children: [
            new TextRun({ text: checked ? '☑ ' : '☐ ', font: BODY_FONT, size: 24, rightToLeft: RTL ? true : undefined }),
            ...inline(t),
          ],
        }))
      }
      continue
    }
    if (/^\s*[-*]\s+/.test(line)) {
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        let t = lines[i].replace(/^\s*[-*]\s+/, '')
        i++
        while (i < lines.length && /^\s{2,}\S/.test(lines[i]) && !/^\s*```/.test(lines[i]) && !/^\s*[-*]\s+/.test(lines[i])) { t += ' ' + lines[i].trim(); i++ }
        out.push(new Paragraph({
          bidirectional: RTL, numbering: { reference: 'bullets', level: 0 }, spacing: { after: 60 },
          children: inline(t),
        }))
      }
      continue
    }
    if (/^\s*\d+\.\s+/.test(line)) {
      const ref = newOrderedRef()
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        let t = lines[i].replace(/^\s*\d+\.\s+/, '')
        i++
        while (i < lines.length && /^\s{2,}\S/.test(lines[i]) && !/^\s*```/.test(lines[i]) && !/^\s*\d+\.\s+/.test(lines[i])) { t += ' ' + lines[i].trim(); i++ }
        out.push(new Paragraph({
          bidirectional: RTL, numbering: { reference: ref, level: 0 }, spacing: { after: 60 },
          children: inline(t),
        }))
      }
      continue
    }
    // a picture on a line of its own: ![caption](path.png), the path relative to this file
    let pic
    if ((pic = /^!\[([^\]]*)\]\(([^)\s]+)\)\s*$/.exec(line))) {
      const file = path.resolve(opts.base || REPO, pic[2])
      if (!fs.existsSync(file)) throw new Error('picture not found: ' + pic[2])
      out.push(...picture(file, pic[1])); i++; continue
    }
    // paragraph (join following non-block lines)
    let t = line
    i++
    while (i < lines.length && !/^\s*$/.test(lines[i]) && !/^(#{1,4}\s|\s*```|\||>|\s*[-*]\s|\s*\d+\.\s|---|!\[)/.test(lines[i])) { t += ' ' + lines[i]; i++ }
    out.push(rtlPara(inline(t), { spacing: { after: 140, line: 300 } }))
  }
  return out
}


// ---------- one book ----------
const H = (size) => ({ run: { font: BODY_FONT, size, bold: true, color: '1F3864' } })
const coverLine = (text, size, extra = {}) => new Paragraph({ alignment: AlignmentType.CENTER, bidirectional: RTL, spacing: { after: 240 },
  children: [new TextRun({ text, font: BODY_FONT, size, rightToLeft: isAr(text) ? true : undefined, ...extra })] })

function book({ rtl, title, subtitle, note, contentsTitle, contents, body, footer, out, base }) {
  RTL = rtl
  const children = [
    new Paragraph({ spacing: { before: 1400 }, children: [] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 320 },
      children: [new ImageRun({ type: 'png', data: fs.readFileSync(LOGO_FILE), transformation: { width: 280, height: 186 } })] }),
    coverLine(title, 72, { bold: true }),
    coverLine(subtitle, 36),
    coverLine('kreftjs ' + VERSION, 28, { color: '666666' }),
    coverLine(note, 24, { color: '666666' }),
    new Paragraph({ heading: HeadingLevel.HEADING_1, bidirectional: RTL, pageBreakBefore: true,
      children: [new TextRun({ text: contentsTitle, font: BODY_FONT, rightToLeft: rtl ? true : undefined })] }),
  ]
  for (const c of contents) {
    if (c.part) children.push(rtlPara([new TextRun({ text: c.part, font: BODY_FONT, size: 26, bold: true, rightToLeft: isAr(c.part) ? true : undefined })], { spacing: { before: 200, after: 80 } }))
    else children.push(new Paragraph({ bidirectional: RTL, style: 'ListParagraph', numbering: { reference: 'bullets', level: 0 }, spacing: { after: 60 },
      children: [new TextRun({ text: c.title, font: BODY_FONT, size: 24, rightToLeft: isAr(c.title) ? true : undefined })] }))
  }
  for (const md of body) children.push(...convert(md, { noBreak: false, base }))
  const doc = new Document({
    creator: 'Kreft', title,
    numbering: { config: [
      { reference: 'bullets', levels: [{ level: 0, format: LevelFormat.BULLET, text: '•', style: { paragraph: { indent: { left: 720, hanging: 360 } } } }] },
      ...numberingConfigs,
    ] },
    styles: {
      default: { document: { run: { font: BODY_FONT, size: 24 } } },
      paragraphStyles: [
        { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true, ...H(40), paragraph: { spacing: { before: 360, after: 240 }, keepNext: true, outlineLevel: 0 } },
        { id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true, ...H(32), paragraph: { spacing: { before: 300, after: 160 }, keepNext: true, outlineLevel: 1 } },
        { id: 'Heading3', name: 'Heading 3', basedOn: 'Normal', next: 'Normal', quickFormat: true, ...H(26), paragraph: { spacing: { before: 240, after: 120 }, keepNext: true, outlineLevel: 2 } },
        { id: 'Heading4', name: 'Heading 4', basedOn: 'Normal', next: 'Normal', quickFormat: true, ...H(24), paragraph: { spacing: { before: 200, after: 100 }, keepNext: true, outlineLevel: 3 } },
        { id: 'ListParagraph', name: 'List Paragraph', basedOn: 'Normal', quickFormat: true },
      ],
    },
    sections: [{
      properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } },
      footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, bidirectional: RTL,
        children: [new TextRun({ children: [footer[0], PageNumber.CURRENT, footer[1], PageNumber.TOTAL_PAGES], font: BODY_FONT, size: 20, color: '666666', rightToLeft: rtl ? true : undefined })] })] }) },
      children,
    }],
  })
  return Packer.toBuffer(doc).then((buf) => { fs.writeFileSync(out, buf); console.log('  wrote', path.relative(process.cwd(), out), (buf.length / 1024).toFixed(0) + ' KB') })
}

// ---------- the Arabic book: book/ar, in the order of its index, grouped by its parts ----------
function arabic() {
  const dir = path.join(REPO, 'book', 'ar')
  const readme = fs.readFileSync(path.join(dir, 'README.md'), 'utf8')
  const index = readme.slice(readme.indexOf('## الفهرس'), readme.indexOf('## كيف تقرأ هذا الكتاب'))
  const contents = [], files = [], body = []
  let part = null
  for (const line of index.split('\n')) {
    const p = /^###\s+(.+)$/.exec(line)
    if (p) { part = p[1].trim(); contents.push({ part }); continue }
    const link = /\]\((\d+-[\w-]+\.md)\)/.exec(line)
    if (link && fs.existsSync(path.join(dir, link[1]))) {
      files.push(link[1])
      // each part opens with its own page, as in the earlier edition (the appendix is its own part already)
      if (part && part !== 'الملحق') { body.push('# ' + part + '\n'); part = null }
      body.push(fs.readFileSync(path.join(dir, link[1]), 'utf8'))
      const first = fs.readFileSync(path.join(dir, link[1]), 'utf8').split('\n').find((l) => /^# /.test(l))
      contents.push({ title: first.replace(/^# /, '').replace(/`/g, '') })
    }
  }
  const missing = fs.readdirSync(dir).filter((f) => /^\d+-.*\.md$/.test(f) && !files.includes(f))
  if (missing.length) throw new Error('chapters not in the index of book/ar/README.md: ' + missing.join(', '))
  const intro = readme.replace(/^# .*\n/, '').replace(/## الفهرس[\s\S]*?## كيف تقرأ هذا الكتاب/, '## كيف تقرأ هذا الكتاب')
  return book({
    rtl: true, title: 'كتاب Kreft بالعربية', subtitle: 'من الأساسيات إلى الأمثلة المتقدمة جدًا — مقسّمًا حسب المنصة',
    note: 'النسخة العربية: الأساسيات، ثم الويب، ثم الهاتف، ثم سطح المكتب، ثم الأدوات. الأمثلة المتقدمة جُرّبت فعليًا.',
    contentsTitle: 'الفهرس', contents, body: [intro, ...body],
    footer: ['صفحة ', ' من '], out: path.join(OUT_DIR, 'kreft-book-ar.docx'), base: dir,
  })
}

// ---------- the English book: the manual, docs/README.md ----------
function english() {
  const md = fs.readFileSync(path.join(REPO, 'docs', 'README.md'), 'utf8')
  const contents = []
  let inCode = false
  for (const l of md.split('\n')) {
    if (/^```/.test(l)) { inCode = !inCode; continue }
    if (inCode) continue
    const part = /^# (.+)$/.exec(l)
    if (part) { contents.push({ part: part[1].replace(/`/g, '').trim() }); continue }
    const chap = /^## (.+)$/.exec(l)
    if (chap) contents.push({ title: chap[1].replace(/`/g, '').trim() })
  }
  return book({
    rtl: false, title: 'The Kreft Book', subtitle: 'From the basics to the very advanced examples',
    note: 'The English edition. Built from the project documentation; the advanced examples were tested.',
    contentsTitle: 'Contents', contents, body: [md],
    footer: ['Page ', ' of '], out: path.join(OUT_DIR, 'kreft-book-en.docx'), base: path.join(REPO, 'docs'),
  })
}

// ---------- the mobile guides: the phone on its own, in both languages ----------
// a guide's table of contents is its sections (h2): it has one title, on the cover
function sectionsOf(md) {
  const sections = []
  let inCode = false
  for (const line of md.split('\n')) {
    if (/^```/.test(line)) { inCode = !inCode; continue }
    const m = !inCode && /^##\s+(.+)$/.exec(line)
    if (m) sections.push({ title: m[1].replace(/`/g, '').replace(/\*\*/g, '') })
  }
  return sections
}

function mobileEnglish() {
  const md = fs.readFileSync(path.join(REPO, 'docs', 'MOBILE.md'), 'utf8')
  return book({
    rtl: false, title: 'Kreft Mobile Guide', subtitle: 'Android and iOS apps from one .kreft codebase',
    note: 'The phone guide on its own: the 44 Edge components, the native APIs, the icon, the splash screen and the stores.',
    contentsTitle: 'Contents', contents: sectionsOf(md), body: [md],
    footer: ['Page ', ' of '], out: path.join(OUT_DIR, 'kreft-mobile-en.docx'), base: path.join(REPO, 'docs'),
  })
}

function mobileArabic() {
  // the chapter exactly as the book has it, so a cross-reference in it ("الفصل الحادي والعشرون") still finds its mark
  const md = fs.readFileSync(path.join(REPO, 'book', 'ar', '19-mobile.md'), 'utf8')
  return book({
    rtl: true, title: 'تطبيقات الموبايل (iOS وAndroid)', subtitle: 'من إنشاء المشروع إلى النشر على Google Play وApp Store',
    note: 'هذا هو فصل تطبيقات الموبايل (التاسع عشر) من كتاب Kreft بالعربية، وحده. أرقام الفصول في النص تشير إلى الكتاب.',
    contentsTitle: 'الفهرس', contents: sectionsOf(md), body: [md],
    footer: ['صفحة ', ' من '], out: path.join(OUT_DIR, 'kreft-mobile-ar.docx'), base: path.join(REPO, 'book', 'ar'),
  })
}

// ---------- the Edge Elements guides: every <edge-*> element, one by one, in both languages ----------
// They live in docs/ beside their Markdown (docs/EDGE_ELEMENTS.md, docs/EDGE_ELEMENTS_AR.md), where the site lists
// the English one for download; BOOK_OUT still sends them elsewhere.
const EDGE_OUT_DIR = process.env.BOOK_OUT || path.join(REPO, 'docs')

function edgeEnglish() {
  const md = fs.readFileSync(path.join(REPO, 'docs', 'EDGE_ELEMENTS.md'), 'utf8')
  return book({
    rtl: false, title: 'Kreft Edge Elements', subtitle: 'Every <edge-*> mobile component, one by one',
    note: 'Props, events, slots and an example for each element, with Light/Dark mode, RTL and tablets.',
    contentsTitle: 'Contents', contents: sectionsOf(md), body: [md],
    footer: ['Page ', ' of '], out: path.join(EDGE_OUT_DIR, 'kreftjs-mobile-edge-elements.docx'), base: path.join(REPO, 'docs'),
  })
}

function edgeArabic() {
  const md = fs.readFileSync(path.join(REPO, 'docs', 'EDGE_ELEMENTS_AR.md'), 'utf8')
  return book({
    rtl: true, title: 'عناصر Edge في Kreft', subtitle: 'كل مكوّنات <edge-*> للموبايل، واحدًا واحدًا',
    note: 'الخصائص والأحداث والخانات ومثال لكل عنصر، مع الوضع الداكن والعربية (RTL) والأجهزة اللوحية.',
    contentsTitle: 'الفهرس', contents: sectionsOf(md), body: [md],
    footer: ['صفحة ', ' من '], out: path.join(EDGE_OUT_DIR, 'kreftjs-mobile-edge-elements-ar.docx'), base: path.join(REPO, 'docs'),
  })
}

// ---------- the Laravel A–Z guide: book/laravel-az, one chapter per letter ----------
function laravel() {
  const dir = path.join(REPO, 'book', 'laravel-az')
  const files = ['README.md', '01-foundations.md', '02-interaction.md', '03-depth.md', '04-ship.md', '05-appendix.md']
  const body = files.map((f) => fs.readFileSync(path.join(dir, f), 'utf8'))
  const md = body.join('\n\n')
  const contents = []
  let inCode = false
  for (const line of md.split('\n')) {
    if (/^```/.test(line)) { inCode = !inCode; continue }
    if (inCode) continue
    const m = /^# (.+)$/.exec(line)
    if (!m) continue
    const title = m[1].replace(/`/g, '').trim()
    if (/^Part /.test(title)) contents.push({ part: title })
    else contents.push({ title })
  }
  return book({
    rtl: false, title: 'KreftJS + Laravel A–Z',
    subtitle: '26 letters, 26 chapters, one complete Task Board application',
    note: 'Full pages, Blade islands, forms, policies, queues, exports and deployment. Laravel for Rust and Go too.',
    contentsTitle: 'Contents', contents, body: [md],
    footer: ['Page ', ' of '], out: path.join(OUT_DIR, 'kreftjs-laravel-a-z.docx'), base: dir,
  })
}

// ---------- the standalone Laravel (PHP, Rust & Go) guides, in English and Arabic ----------
function laravelGuideEnglish() {
  const md = fs.readFileSync(path.join(REPO, 'docs', 'LARAVEL.md'), 'utf8')
  return book({
    rtl: false, title: 'KreftJS + Laravel (PHP, Rust & Go)',
    subtitle: 'One .kreft page across PHP Laravel, Laravel for Rust, and Laravel for Go',
    note: 'Commands (--vendor, --js, --auth, --admin), account & admin pages, server helpers, browser bridge, and security.',
    contentsTitle: 'Contents', contents: sectionsOf(md), body: [md],
    footer: ['Page ', ' of '], out: path.join(OUT_DIR, 'kreft-laravel-php-rust-go-en.docx'), base: path.join(REPO, 'docs'),
  })
}

function laravelGuideArabic() {
  const md = fs.readFileSync(path.join(REPO, 'docs', 'LARAVEL_AR.md'), 'utf8')
  return book({
    rtl: true, title: 'دليل KreftJS مع Laravel (PHP وRust وGo)',
    subtitle: 'صفحة .kreft واحدة تعمل مع PHP Laravel وLaravel for Rust وLaravel for Go',
    note: 'أوامر --vendor و--js و--auth و--admin، وصفحات الحسابات والإدارة، ومساعدات الخادم، وجسر المتصفح، والأمان.',
    contentsTitle: 'الفهرس', contents: sectionsOf(md), body: [md],
    footer: ['صفحة ', ' من '], out: path.join(OUT_DIR, 'kreft-laravel-php-rust-go-ar.docx'), base: path.join(REPO, 'docs'),
  })
}

// ---------- the browser extension guide in Arabic: Chrome, Edge and Firefox ----------
function extensionArabic() {
  const md = fs.readFileSync(path.join(REPO, 'docs', 'EXTENSION_AR.md'), 'utf8')
  return book({
    rtl: true, title: 'دليل إضافات المتصفح في KreftJS',
    subtitle: 'إضافة واحدة من تطبيق Kreft لـ Chrome وEdge وFirefox (Manifest V3)',
    note: 'النافذة المنبثقة وصفحة الخيارات واللوحة الجانبية صفحات .kreft، والتخزين والخلفية والرسائل وسكربتات المحتوى والنشر في المتاجر.',
    contentsTitle: 'الفهرس', contents: sectionsOf(md), body: [md],
    footer: ['صفحة ', ' من '], out: path.join(OUT_DIR, 'kreft-extension-ar.docx'), base: path.join(REPO, 'docs'),
  })
}

// Each document gets its own list numbering: a Word numbering reference cannot be shared by two files.
const builds = {
  ar: arabic, en: english, 'mobile-ar': mobileArabic, 'mobile-en': mobileEnglish,
  'edge-ar': edgeArabic, 'edge-en': edgeEnglish, laravel,
  'laravel-guide-en': laravelGuideEnglish, 'laravel-guide-ar': laravelGuideArabic, 'extension-ar': extensionArabic,
}
const choice = process.argv[2] || 'all'
const names = {
  all: ['ar', 'en', 'mobile-ar', 'mobile-en', 'edge-ar', 'edge-en', 'laravel', 'laravel-guide-en', 'laravel-guide-ar', 'extension-ar'],
  both: ['ar', 'en'],
  mobile: ['mobile-ar', 'mobile-en'],
  edge: ['edge-ar', 'edge-en'],
  laravel: ['laravel'],
  'laravel-guide': ['laravel-guide-en', 'laravel-guide-ar'],
  extension: ['extension-ar'],
}[choice] || [choice]
if (!builds[names[0]]) {
  console.error('unknown book "' + choice + '": use all, both, ar, en, mobile, mobile-ar, mobile-en, edge, edge-ar, edge-en, laravel, laravel-guide, laravel-guide-en, laravel-guide-ar, extension or extension-ar')
  process.exit(1)
}
;(async () => {
  for (const name of names) {
    numberingConfigs.length = 0
    listSeq = 0
    await builds[name]()
  }
})().catch((e) => { console.error(e.message); process.exit(1) })
