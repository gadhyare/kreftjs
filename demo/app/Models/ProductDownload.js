const { Model } = require('kreftjs/server')

// One installer for a product: macOS or Windows, the file and its size.
class ProductDownload extends Model {
  static fillable = ['product_id', 'os', 'file', 'size']
  static casts = { download_count: 'integer' }

  product() {
    return this.belongsTo(require('./Product'))
  }
}

module.exports = ProductDownload
