const { Model } = require('kreftjs/server')

class Order extends Model {
  static fillable = ['order_number', 'customer', 'total', 'status', 'channel']
  static casts = { total: 'number' }
  static scopeStatus(q, s) { if (s && s !== 'all') q.where('status', s) }
}

module.exports = Order
