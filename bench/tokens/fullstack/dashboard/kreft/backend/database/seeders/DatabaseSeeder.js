const { Seeder } = require('kreftjs/server')
const OrderFactory = require('../factories/OrderFactory')

class DatabaseSeeder extends Seeder {
  async run() {
    await OrderFactory().count(24).create()
  }
}

module.exports = DatabaseSeeder
