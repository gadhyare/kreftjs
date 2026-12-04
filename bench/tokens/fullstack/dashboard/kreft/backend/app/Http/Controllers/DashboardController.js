const Order = require('../../Models/Order')

const RULES = {
  order_number: 'required|string|max:40',
  customer: 'required|string|max:120',
  total: 'required|numeric|min:0',
  status: 'in:paid,pending,refunded',
  channel: 'in:web,mobile,pos',
}

class DashboardController {
  async summary(req) {
    const all = await Order.all()
    const revenue = all.filter((o) => o.status === 'paid').reduce((s, o) => s + Number(o.total), 0)
    const pending = all.filter((o) => o.status === 'pending').length
    const paid = all.filter((o) => o.status === 'paid').length
    const refunded = all.filter((o) => o.status === 'refunded').length
    return {
      revenue: Number(revenue.toFixed(2)),
      orders: all.length,
      pending,
      conversionRate: all.length ? Math.round((paid / all.length) * 100) : 0,
      byStatus: { paid, pending, refunded },
      recent: all.slice(-5).reverse(),
    }
  }

  async index(req) {
    const q = Order.query()
    // part: filters
    if (req.query.status && req.query.status !== 'all') q.where('status', req.query.status)
    if (req.query.q) q.search(['order_number', 'customer', 'channel'], req.query.q)
    const sort = req.query.sort === 'total' ? 'total' : 'id'
    q.orderBy(sort, req.query.dir === 'asc' ? 'asc' : 'desc')
    // /part
    return await q.paginate(10, Number(req.query.page) || 1)
  }

  async store(req) {
    const data = await req.validate(RULES)
    return await Order.create(data)
  }

  async update(req) {
    const order = await Order.findOrFail(req.params.id)
    const data = await req.validate({ status: 'required|in:paid,pending,refunded' })
    return await order.update(data)
  }

  async destroy(req) {
    const order = await Order.findOrFail(req.params.id)
    await order.delete()
    return { ok: true }
  }
}

module.exports = DashboardController
