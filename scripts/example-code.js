'use strict'
// "Show code" on kreftjs.com's example pages (demo/components/ShowCode.kreft) shows the code of the section it
// sits in. This script copies that code out of the pages into demo/example-code.js, so what a visitor reads is
// what runs on the page: for each <section> that holds <show-code page="Home" n="0">, the section's markup and
// the lines of the page's script it uses (state, saved, derive, action, imports... and the ones those use).
//
//   node scripts/example-code.js          write demo/example-code.js
//   node scripts/example-code.js --check  fail when it is out of date, or a section has no button
//
// The example pages are the ones in the side menu (demo/layouts/main.kreft) after its Start group, except the
// Playground, which is code already. A section with no <show-code> is reported, unless it is a code sample itself
// and says so with data-no-show-code (<section class="b-card b-code" data-no-show-code>).
const fs = require('fs')
const path = require('path')

const ROOT = path.join(__dirname, '..')
const DEMO = path.join(ROOT, 'demo')
const OUT = path.join(DEMO, 'example-code.js')
const SKIPPED_ROUTES = new Set(['/playground'])

// [{ name: 'Home', route: '/basics', file }] for every page the side menu lists after its Start group
function examplePages() {
  const menu = fs.readFileSync(path.join(DEMO, 'layouts', 'main.kreft'), 'utf8')
  const afterStart = menu.slice(menu.indexOf("{ title: '", menu.indexOf("{ title: 'Start'") + 1))
  const routes = [...afterStart.matchAll(/to: '([^']+)'/g)].map((m) => m[1]).filter((r) => !SKIPPED_ROUTES.has(r))
  const index = fs.readFileSync(path.join(DEMO, 'index.html'), 'utf8')
  const fileOf = new Map([...index.matchAll(/\{ path: '([^']+)', component: 'pages\/([A-Za-z]+)\.kreft'/g)].map((m) => [m[1], m[2]]))
  const pages = []
  for (const route of routes) {
    const name = fileOf.get(route)
    if (!name) throw new Error(`demo/layouts/main.kreft links to ${route}, which demo/index.html does not route to a page in demo/pages/.`)
    if (!pages.some((p) => p.name === name)) pages.push({ name, route, file: path.join(DEMO, 'pages', name + '.kreft') })
  }
  return pages
}

// the script before <view>, without the page's opening <!-- comment -->, and the markup inside <view>
function splitPage(source) {
  const open = source.search(/^<view>/m)
  const close = source.search(/^<\/view>/m)
  if (open < 0 || close < 0) return { script: '', view: '' }
  const script = source.slice(0, open).replace(/^\s*<!--[\s\S]*?-->\s*/, '')
  return { script, view: source.slice(open + '<view>'.length, close) }
}

// the <section> elements that are not inside another <section>, each from the start of its first line
function topSections(view) {
  const found = []
  let depth = 0
  let start = 0
  for (const m of view.matchAll(/<(\/?)section\b[^>]*>/g)) {
    if (!m[1]) {
      if (depth === 0) start = view.lastIndexOf('\n', m.index) + 1
      depth++
    } else if (depth > 0 && --depth === 0) {
      found.push(view.slice(start, m.index + m[0].length))
    }
  }
  return found
}

const WORD = /[A-Za-z_$][\w$]*/g
const words = (text) => new Set(text.match(WORD) || [])

// the script's statements: a statement starts on a line with no indent, and comment lines just above it go with it.
// A line inside a `template string` belongs to the statement it is in, wherever it starts.
const backticks = (line) => (line.replace(/\\./g, '').match(/`/g) || []).length
function scriptBlocks(script) {
  const blocks = []
  let comments = []
  let inTemplate = false
  for (const line of script.split('\n')) {
    const wasInTemplate = inTemplate
    if (backticks(line) % 2) inTemplate = !inTemplate
    if (wasInTemplate) { if (blocks.length) blocks[blocks.length - 1].lines.push(line); continue }
    const starts = /^[^\s})\]]/.test(line) && !line.startsWith('//')
    if (line.startsWith('//')) comments.push(line)
    else if (starts) { blocks.push({ lines: [...comments, line] }); comments = [] }
    else if (blocks.length && line.trim()) blocks[blocks.length - 1].lines.push(...comments, line), comments = []
    else if (!line.trim()) comments = []
  }
  return blocks.map((b) => {
    const text = b.lines.join('\n')
    const head = b.lines.find((l) => !l.startsWith('//')) || ''
    return { text, names: declaredNames(head), uses: words(text) }
  })
}
function declaredNames(head) {
  // the .kreft keywords that name something (keywordRe in kreftjs.js has them all), and plain JavaScript ones
  let m = head.match(/^(?:prop|state|derive|derived|action|shared|share|receive|event|saved|session|secure|query|load|const|let|var|class|(?:async\s+)?function)\s+([A-Za-z_$][\w$]*)/)
  if (m) return [m[1]]
  if ((m = head.match(/^import\s+([A-Za-z_$][\w$]*)\s+from/))) return [m[1]]
  if ((m = head.match(/^import\s*\{([^}]*)\}/))) return m[1].split(',').map((s) => s.trim().split(/\s+as\s+/).pop()).filter(Boolean)
  if ((m = head.match(/^use\s+([\w$,\s]+)$/))) return m[1].split(/[\s,]+/).filter(Boolean)
  return []
}

// the names the markup's code uses: inside { } (not an escaped \{ shown as text) and in k-*, @event and :bind
// attributes. The words of its text do not count, so "saved" in a sentence does not bring in `saved todos`.
function markupWords(markup) {
  const html = markup.replace(/<!--[\s\S]*?-->/g, '')
  const code = [
    ...[...html.matchAll(/(^|[^\\])\{([^{}]*)\}/g)].map((m) => m[2]),
    ...[...html.matchAll(/\s(?:k-[\w.-]+|@[\w.-]+|:[\w.-]+)="([^"]*)"/g)].map((m) => m[1]),
  ]
  return words(code.join('\n'))
}

// the statements the markup uses, then the ones those use, in the page's order. A statement that declares
// nothing (watch, when, on...) goes in when it names something that is in.
function usedScript(blocks, markup) {
  const wanted = markupWords(markup)
  const taken = new Set()
  for (let grew = true; grew;) {
    grew = false
    blocks.forEach((b, i) => {
      if (taken.has(i)) return
      const declares = b.names.length > 0
      const hit = declares ? b.names.some((n) => wanted.has(n)) : blocks.some((o, j) => taken.has(j) && o.names.some((n) => b.uses.has(n)))
      if (!hit) return
      taken.add(i)
      b.uses.forEach((w) => wanted.add(w))
      grew = true
    })
  }
  return blocks.filter((_, i) => taken.has(i)).map((b) => b.text).join('\n')
}

function dedent(text) {
  const lines = text.replace(/\s+$/, '').split('\n')
  const pad = Math.min(...lines.filter((l) => l.trim()).map((l) => l.match(/^ */)[0].length))
  return lines.map((l) => l.slice(pad)).join('\n')
}

const SHOW_CODE = /^[ \t]*<show-code\b([^>]*)><\/show-code>[ \t]*\n?/m

// { Home: ['saved userName = ...\n\n<section ...>...</section>', ...], ... } and the problems found
function collect() {
  const code = {}
  const problems = []
  for (const page of examplePages()) {
    const rel = path.relative(ROOT, page.file)
    const { script, view } = splitPage(fs.readFileSync(page.file, 'utf8'))
    const blocks = scriptBlocks(script)
    const list = []
    topSections(view).forEach((section) => {
      const tag = section.match(SHOW_CODE)
      if (!tag) {
        if (!/^[^>]*\bdata-no-show-code\b/.test(section.trim())) problems.push(`${rel}: a <section> has no <show-code page="${page.name}" n="${list.length}"></show-code>: ${section.trim().split('\n')[0].trim()}`)
        return
      }
      const want = `page="${page.name}" n="${list.length}"`
      if (tag[1].trim() !== want) problems.push(`${rel}: <show-code ${tag[1].trim()}> should be <show-code ${want}> (the sections with a button are counted from 0, in order)`)
      const markup = dedent(section.replace(SHOW_CODE, ''))
      list.push([usedScript(blocks, markup), markup].filter(Boolean).join('\n\n'))
    })
    if (list.length) code[page.name] = list
  }
  return { code, problems }
}

function render(code) {
  return '// Generated from the example pages by scripts/example-code.js. Do not edit: change the page, then run\n'
    + '// node scripts/example-code.js\n'
    + 'export const EXAMPLE_CODE = ' + JSON.stringify(code, null, 2) + '\n'
}

function main() {
  const check = process.argv.includes('--check')
  const { code, problems } = collect()
  if (problems.length) {
    console.error(problems.map((p) => '  ' + p).join('\n'))
    process.exit(1)
  }
  const text = render(code)
  const sections = Object.values(code).reduce((n, list) => n + list.length, 0)
  if (check) {
    const current = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : ''
    if (current !== text) { console.error('  demo/example-code.js is out of date. Run: node scripts/example-code.js'); process.exit(1) }
    return console.log(`demo/example-code.js is up to date (${sections} sections)`)
  }
  fs.writeFileSync(OUT, text)
  console.log(`wrote demo/example-code.js (${sections} sections on ${Object.keys(code).length} pages)`)
}

if (require.main === module) main()
module.exports = { examplePages, splitPage, topSections, scriptBlocks, usedScript, collect }
