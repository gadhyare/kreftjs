'use strict'
// The playground embeds the Kreft runtime in a sandboxed iframe. A shared host can block fetch() or a
// cross-origin script inside that opaque-origin frame, so ship the runtime as a normal same-origin script
// that the playground page loads, then inject its text once, inline. This keeps the preview sandboxed.
const fs = require('fs')
const path = require('path')
const root = path.join(__dirname, '..')
const source = fs.readFileSync(path.join(root, 'kreftjs.js'), 'utf8')
const out = '/* Generated from kreftjs.js by scripts/playground-runtime.js. Do not edit. */\n'
  + 'window.KREFT_PLAYGROUND_RUNTIME = ' + JSON.stringify(source) + ';\n'
fs.writeFileSync(path.join(root, 'demo', 'playground-runtime.js'), out)
console.log('wrote demo/playground-runtime.js (' + Math.round(out.length / 1024) + ' kB)')
