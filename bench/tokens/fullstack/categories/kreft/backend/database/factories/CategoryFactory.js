const { Factory } = require('kreftjs/server')
const Category = require('../../app/Models/Category')

// await Category.factory().count(10).create()
module.exports = Factory.define(Category, (fake) => ({
  name: fake.unique().category(),
  slug: (attrs) => fake.slug(attrs.name),
  description: fake.sentence(),
  status: fake.pick(['active', 'active', 'hidden']),
}))
