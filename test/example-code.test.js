'use strict'
// "Show code" on kreftjs.com's example pages shows the code of each section, from demo/example-code.js.
// These tests keep that file in step with the pages, and check what each section's code includes.
//   Run: node --test test/example-code.test.js   (after changing an example page: node scripts/example-code.js)
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')
const { spawnSync } = require('child_process')
const g = require('../scripts/example-code.js')

const ROOT = path.join(__dirname, '..')

test('demo/example-code.js is up to date, and every section of the example pages has a Show code button', () => {
  const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'example-code.js'), '--check'], { encoding: 'utf8' })
  assert.equal(r.status, 0, r.stdout + r.stderr)
})

test('the example pages are the side menu after Start, without the Playground', () => {
  const routes = g.examplePages().map((p) => p.route)
  assert.equal(routes[0], '/basics')
  assert.ok(routes.includes('/tools'))
  for (const r of ['/', '/docs', '/platforms', '/news', '/playground']) assert.ok(!routes.includes(r), r)
})

test('a section gets its markup and the script lines its code uses, and the lines those use', () => {
  const { code } = g.collect()
  const greeting = code.Home[0]
  assert.match(greeting, /^saved userName = ''\n\n<section class="b-card b-greeting">/)
  assert.doesNotMatch(greeting, /<show-code/, 'the button itself is not part of the code')
  assert.doesNotMatch(greeting, /saved todos/, 'lines the section does not use are left out')
  const todos = code.Home[1]
  assert.match(todos, /derive remaining = todos\.filter/)
  assert.match(todos, /saved todos = \[/, 'derive remaining uses todos, so todos comes too')
})

test('words in a section\'s text do not bring in script lines, only its { } code and k-, @ and : attributes', () => {
  const blocks = g.scriptBlocks("saved todos = []\naction remove(id) {\n  todos = []\n}\nstate open = false\n")
  assert.equal(g.usedScript(blocks, '<p>saved keeps state; remove deletes</p>'), '')
  assert.equal(g.usedScript(blocks, '<p>\\{open} is shown as text</p>'), '')
  assert.equal(g.usedScript(blocks, '<button @click="remove(1)">x</button>'), 'saved todos = []\naction remove(id) {\n  todos = []\n}')
  assert.equal(g.usedScript(blocks, '<p k-if="open">{open}</p>'), 'state open = false')
})

test('a line that starts at the margin inside a `template string` stays in its statement', () => {
  const blocks = g.scriptBlocks("state files = {\n  routes: `// routes/api.js\nconst T = require('x')\nRoute.get('/a', T)`,\n}\nstate other = 1\n")
  assert.equal(blocks.length, 2)
  assert.deepEqual(blocks[0].names, ['files'])
  assert.match(blocks[0].text, /const T = require\('x'\)\nRoute\.get/)
})

test('a code sample section opts out with data-no-show-code; the component and the site use the file', () => {
  assert.match(fs.readFileSync(path.join(ROOT, 'demo', 'pages', 'Home.kreft'), 'utf8'), /<section class="b-card b-code" data-no-show-code>/)
  assert.match(fs.readFileSync(path.join(ROOT, 'demo', 'components', 'ShowCode.kreft'), 'utf8'), /import \{ EXAMPLE_CODE \} from '\.\.\/example-code\.js'/)
  assert.match(fs.readFileSync(path.join(ROOT, 'demo', 'index.html'), 'utf8'), /\.component\('ShowCode', 'components\/ShowCode\.kreft'\)/)
  assert.match(require('../package.json').scripts.prebuild, /node scripts\/example-code\.js/, 'the site build writes it first')
})
