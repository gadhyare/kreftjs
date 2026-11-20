const { Seeder } = require('kreftjs/server')
const Category = require('../../app/Models/Category')

// five top categories with three under each. kreft db:seed --class CategorySeeder
class CategorySeeder extends Seeder {
  async run() {
    const parents = await Category.factory().count(5).create()
    for (const parent of parents) await Category.factory().count(3).create({ parent_id: parent.id })
  }
}

module.exports = CategorySeeder
