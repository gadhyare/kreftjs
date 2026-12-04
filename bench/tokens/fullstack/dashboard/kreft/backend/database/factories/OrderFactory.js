const { Factory } = require('kreftjs/server')
const Order = require('../../app/Models/Order')

module.exports = Factory.define(Order, (fake) => ({
  order_number: 'ORD-' + fake.unique().number(1000, 9999),
  customer: fake.name(),
  total: Number((fake.number(25, 950) + 0.99).toFixed(2)),
  status: fake.pick(['paid', 'pending', 'refunded']),
  channel: fake.pick(['web', 'mobile', 'pos']),
}))
