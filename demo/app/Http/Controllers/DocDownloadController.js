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

// the doc_downloads table comes from its migration (2026_11_29_000001): run `kreft migrate` on the server
async function readAllCounts() {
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
