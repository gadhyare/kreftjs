const { Model } = require('kreftjs/server')

// A news item or release note, shown at /news.
class News extends Model {
  static table = 'news'
  static fillable = ['title', 'slug', 'tag', 'body', 'published_at', 'published']
  static casts = { published_at: 'datetime', published: 'boolean' }
}

module.exports = News
