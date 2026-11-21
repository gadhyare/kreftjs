// The administrator dashboard's own data: who is signed in, and the counts it shows.
const Product = require('../../Models/Product')
const ProductDownload = require('../../Models/ProductDownload')
const News = require('../../Models/News')

class AdminController {
  // GET /api/admin/me
  async me(req) {
    return { user: req.user }
  }

  // GET /api/admin/stats
  async stats() {
    const [products, publishedProducts, news, downloads, totalDownloads] = await Promise.all([
      Product.count(),
      Product.where('published', true).count(),
      News.count(),
      ProductDownload.count(),
      Product.sum('download_count'),
    ])
    return {
      products,
      published_products: publishedProducts,
      news,
      downloads,
      total_downloads: Number(totalDownloads || 0),
    }
  }
}

module.exports = AdminController
