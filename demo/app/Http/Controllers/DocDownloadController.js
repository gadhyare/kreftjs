// Tracks download counts for the four English developer guides served on /docs#downloads.
const { DB, Cache, Hash, ValidationError } = require('kreftjs/server')

const ALLOWED_FILES = new Set([
  'kreft-book-en.docx',
  'README.md',
  'kreft-mobile-en.docx',
  'MOBILE.md',
  'kreftjs-mobile-edge-elements.docx',
  'EDGE_ELEMENTS.md',
  'kreftjs-laravel-a-z.docx',
])

let tableReady = false

async function ensureTable() {
  if (tableReady) return
  await DB.raw(`
    CREATE TABLE IF NOT EXISTS doc_downloads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      file VARCHAR(160) NOT NULL UNIQUE,
      download_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `)
  tableReady = true
}

async function readAllCounts() {
  await ensureTable()
  const rows = await DB.table('doc_downloads').select('file', 'download_count').get()
  const counts = {}
  let total = 0
  for (const file of ALLOWED_FILES) counts[file] = 0
  for (const row of rows) {
    if (!ALLOWED_FILES.has(row.file)) continue
    const n = Number(row.download_count || 0)
    counts[row.file] = n
    total += n
  }
  return { counts, total }
}

class DocDownloadController {
  // GET /api/doc-downloads: returns { counts: { [file]: number }, total: number }
  async index() {
    return readAllCounts()
  }

  // POST /api/doc-downloads/count: increments a guide file's download count (once per visitor per 10 min)
  async count(req) {
    const file = String(req.input('file') || '').trim()
    if (!ALLOWED_FILES.has(file)) {
      throw new ValidationError({ file: ['Unknown documentation file.'] })
    }
    await ensureTable()
    const visitor = Hash.sha256(String(req.ip() || 'unknown'))
    const firstClick = await Cache.add(`doc-download-count:${file}:${visitor}`, 1, 600)
    if (firstClick) {
      const existing = await DB.table('doc_downloads').where('file', file).first()
      if (existing) {
        await DB.table('doc_downloads').where('file', file).increment('download_count')
      } else {
        await DB.table('doc_downloads').insert({ file, download_count: 1 })
      }
    }
    const { counts, total } = await readAllCounts()
    return {
      file,
      download_count: counts[file] || 0,
      total,
      counts,
    }
  }
}

module.exports = DocDownloadController
