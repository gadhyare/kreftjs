const { Model } = require('kreftjs/server')

// A product built with Kreft (the products table). Its installers are in product_downloads.
class Product extends Model {
  static fillable = [
    'name', 'slug', 'code', 'kind', 'version', 'image', 'body', 'note',
    'tags', 'built_with', 'sort_order', 'published',
  ]

  static casts = {
    tags: 'json',
    built_with: 'json',
    sort_order: 'integer',
    published: 'boolean',
    download_count: 'integer',
  }

  downloads() {
    return this.hasMany(require('./ProductDownload'))
  }
}

module.exports = Product
