// News and release notes: the public list and the administrator's changes.
const { response, noContent, abort, stripTags, uniqueSlug, ValidationError } = require('kreftjs/server')
const News = require('../../Models/News')

function plain(value, max = 20000) {
  return stripTags(String(value ?? '')).trim().slice(0, max)
}

function newsRules(id) {
  const ignore = id == null ? '' : `,${id}`
  const required = id == null ? 'required' : 'sometimes|required'
  return {
    title: `${required}|min:2|max:200|unique:news,title${ignore}`,
    slug: `sometimes|required|alpha_dash|max:220|unique:news,slug${ignore}`,
    tag: 'sometimes|max:40',
    body: `${required}|max:20000`,
    published_at: 'sometimes|date',
    published: 'sometimes|boolean',
  }
}

async function cleanNews(data, current) {
  if (data.title !== undefined) data.title = plain(data.title, 200)
  if (data.body !== undefined) data.body = plain(data.body, 20000)
  if (data.tag !== undefined) data.tag = plain(data.tag, 40) || 'News'

  if (data.published_at !== undefined) {
    const date = new Date(data.published_at)
    data.published_at = Number.isNaN(date.getTime()) ? null : date.toISOString()
  } else if (!current) {
    data.published_at = new Date().toISOString()
  }

  if (data.slug !== undefined) {
    data.slug = current && data.slug === current.slug
      ? current.slug
      : await uniqueSlug(News, 'slug', data.slug)
  } else if (!current) {
    data.slug = await uniqueSlug(News, 'slug', data.title)
  }
  return data
}

class NewsController {
  // GET /api/news: published items, newest first
  async index() {
    return News.query()
      .where('published', true)
      .orderByDesc('published_at')
      .orderByDesc('id')
      .limit(50)
      .get()
  }

  // GET /api/admin/news: every item, also the unpublished ones
  async adminIndex() {
    return News.query().orderByDesc('published_at').orderByDesc('id').get()
  }

  // GET /api/news/{slug}
  async show(req, slug) {
    const item = await News.where('published', true).where('slug', slug).first()
    if (!item) abort(404, `No news item with the slug "${slug}".`)
    return item
  }

  // POST /api/admin/news
  async store(req) {
    const data = await req.validate(newsRules())
    await cleanNews(data, null)
    return response(await News.create(data), 201)
  }

  // PUT, PATCH /api/admin/news/{id}
  async update(req, id) {
    const item = await News.findOrFail(id)
    const data = await req.validate(newsRules(id))
    await cleanNews(data, item)
    return item.update(data)
  }

  // DELETE /api/admin/news/{id}
  async destroy(req, id) {
    const item = await News.findOrFail(id)
    await item.delete()
    return noContent()
  }
}

module.exports = NewsController
