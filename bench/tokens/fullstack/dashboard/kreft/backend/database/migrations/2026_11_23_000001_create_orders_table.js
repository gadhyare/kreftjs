module.exports = {
  up(schema) {
    schema.create('orders', (t) => {
      t.id()
      t.string('order_number', 40).unique()
      t.string('customer', 120)
      t.decimal('total', 10, 2)
      t.string('status', 20).default('pending')
      t.string('channel', 30).default('web')
      t.timestamps()
    })
  },
  down(schema) { schema.dropIfExists('orders') },
}
