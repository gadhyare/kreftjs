// Products: the public list and the administrator's changes.
// A product has its installers in product_downloads; a click on one adds to its download count.
const { response, noContent, abort, stripTags, uniqueSlug, ValidationError, DB, Cache, Hash } = require('kreftjs/server')
const Product = require('../../Models/Product')
const ProductDownload = require('../../Models/ProductDownload')

const MAX_TAGS = 12
const MAX_DOWNLOADS = 10

function plain(value, max = 255) {
  return stripTags(String(value ?? '')).trim().slice(0, max)
}

function listOf(value, max = MAX_TAGS) {
  const items = Array.isArray(value) ? value : String(value ?? '').split(',')
  const list = []
  for (const item of items) {
    const text = plain(item, 60)
    if (text && !list.includes(text)) list.push(text)
    if (list.length >= max) break
  }
  return list
}

function assetOf(value) {
  const text = String(value ?? '').trim()
  if (!text) return ''
  if (/^https?:\/\//i.test(text)) return text
  if (/^assets\/[A-Za-z0-9._/-]+$/.test(text) && !text.includes('..')) return text
  return ''
}

function downloadOf(value) {
  const text = String(value ?? '').trim()
  if (!text) return ''
  if (/^https?:\/\//i.test(text)) return text
  if (/^downloads\/[A-Za-z0-9._/-]+$/.test(text) && !text.includes('..')) return text
  return ''
}

function downloadsOf(value) {
  if (!Array.isArray(value)) throw new ValidationError({ downloads: ['Downloads must be a list.'] })
  if (value.length > MAX_DOWNLOADS) {
    throw new ValidationError({ downloads: [`A product has at most ${MAX_DOWNLOADS} downloads.`] })
  }
  return value.map((item, index) => {
    const number = index + 1
    const file = downloadOf(item && item.file)
    const os = plain(item && item.os, 40)
    if (!file || !os) {
      throw new ValidationError({ downloads: [`Download ${number} needs an operating system and a file in downloads/.`] })
    }
    return { os, file, size: plain(item.size, 40) }
  })
}

function productRules(id) {
  const ignore = id == null ? '' : `,${id}`
  const required = id == null ? 'required' : 'sometimes|required'
  return {
    name: `${required}|min:2|max:120|unique:products,name${ignore}`,
    slug: `sometimes|required|alpha_dash|max:140|unique:products,slug${ignore}`,
    code: 'sometimes|max:120',
    kind: 'sometimes|max:140',
    version: 'sometimes|max:40',
    image: 'sometimes|max:255',
    body: 'sometimes|max:5000',
    note: 'sometimes|max:255',
    tags: 'sometimes|array|max:12',
    built_with: 'sometimes|array|max:12',
    sort_order: 'sometimes|integer',
    published: 'sometimes|boolean',
  }
}

async function cleanProduct(data, current) {
  if (data.name !== undefined) data.name = plain(data.name, 120)
  if (data.code !== undefined) data.code = plain(data.code, 120)
  if (data.kind !== undefined) data.kind = plain(data.kind, 140)
  if (data.version !== undefined) data.version = plain(data.version, 40)
  if (data.body !== undefined) data.body = plain(data.body, 5000)
  if (data.note !== undefined) data.note = plain(data.note, 255)
  if (data.tags !== undefined) data.tags = listOf(data.tags)
  if (data.built_with !== undefined) data.built_with = listOf(data.built_with)

  if (data.image !== undefined) {
    const image = assetOf(data.image)
    if (data.image && !image) {
      throw new ValidationError({ image: ['Use a path like assets/products/kudo.png, or an https:// link.'] })
    }
    data.image = image
  }

  if (data.slug !== undefined) {
    data.slug = current && data.slug === current.slug
      ? current.slug
      : await uniqueSlug(Product, 'slug', data.slug)
  } else if (!current) {
    data.slug = await uniqueSlug(Product, 'slug', data.name)
  }
  return data
}

async function replaceDownloads(product, value) {
  if (value === undefined) return
  const downloads = downloadsOf(value)
  await ProductDownload.where('product_id', product.id).delete()
  for (const download of downloads) {
    await ProductDownload.create({ ...download, product_id: product.id })
  }
}

class ProductController {
  // GET /api/products: the published products and their installers
  async index() {
    return Product.query()
      .with('downloads')
      .where('published', true)
      .orderBy('sort_order')
      .orderBy('name')
      .get()
  }

  // GET /api/admin/products: every product, also the unpublished ones
  async adminIndex() {
    return Product.query().with('downloads').orderBy('sort_order').orderBy('name').get()
  }

  // GET /api/products/{slug}
  async show(req, slug) {
    const product = await Product.query()
      .with('downloads')
      .where('published', true)
      .where('slug', slug)
      .first()
    if (!product) abort(404, `No product with the slug "${slug}".`)
    return product
  }

  // POST /api/admin/products
  async store(req) {
    const data = await req.validate(productRules())
    await cleanProduct(data, null)
    const product = await Product.create(data)
    await replaceDownloads(product, req.input('downloads'))
    return response(await Product.query().with('downloads').find(product.id), 201)
  }

  // PUT, PATCH /api/admin/products/{id}
  async update(req, id) {
    const product = await Product.findOrFail(id)
    const data = await req.validate(productRules(id))
    await cleanProduct(data, product)
    await product.update(data)
    await replaceDownloads(product, req.input('downloads'))
    return Product.query().with('downloads').find(product.id)
  }

  // DELETE /api/admin/products/{id}
  async destroy(req, id) {
    const product = await Product.findOrFail(id)
    await product.delete() // its downloads go too (the foreign key cascades)
    return noContent()
  }

  // POST /api/admin/products/{product}/downloads
  async addDownload(req, productId) {
    const product = await Product.findOrFail(productId)
    const data = await req.validate({ os: 'required|max:40', file: 'required|max:255', size: 'sometimes|max:40' })
    const file = downloadOf(data.file)
    if (!file) throw new ValidationError({ file: ['Use a file in downloads/, or an https:// link.'] })
    const download = await ProductDownload.create({
      product_id: product.id,
      os: plain(data.os, 40),
      file,
      size: plain(data.size, 40),
    })
    return response(download, 201)
  }

  // PATCH /api/admin/downloads/{id}
  async updateDownload(req, id) {
    const download = await ProductDownload.findOrFail(id)
    const data = await req.validate({
      os: 'sometimes|required|max:40',
      file: 'sometimes|required|max:255',
      size: 'sometimes|max:40',
    })
    if (data.file !== undefined) {
      const file = downloadOf(data.file)
      if (!file) throw new ValidationError({ file: ['Use a file in downloads/, or an https:// link.'] })
      data.file = file
    }
    if (data.os !== undefined) data.os = plain(data.os, 40)
    if (data.size !== undefined) data.size = plain(data.size, 40)
    return download.update(data)
  }

  // DELETE /api/admin/downloads/{id}
  async removeDownload(req, id) {
    const download = await ProductDownload.findOrFail(id)
    await download.delete()
    return noContent()
  }

  // POST /api/downloads/{id}/count: the public page calls this when a download starts.
  // One visitor address counts once per installer every ten minutes, so repeat clicks do not inflate totals.
  async countDownload(req, id) {
    const download = await ProductDownload.findOrFail(id)
    const visitor = Hash.sha256(String(req.ip() || 'unknown'))
    const firstClick = await Cache.add(`download-count:${download.id}:${visitor}`, 1, 600)
    if (firstClick) {
      await DB.transaction(async () => {
        await ProductDownload.where('id', download.id).increment('download_count')
        await Product.where('id', download.product_id).increment('download_count')
      })
    }
    const [fresh, product] = await Promise.all([
      ProductDownload.find(download.id),
      Product.find(download.product_id),
    ])
    return {
      download_count: Number(fresh.download_count || 0),
      product_download_count: Number(product.download_count || 0),
    }
  }
}

module.exports = ProductController
