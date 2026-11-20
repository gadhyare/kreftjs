const { Model } = require('kreftjs/server')

// The categories table: a category may sit under a parent category.
class Category extends Model {
  static fillable = ['name', 'slug', 'description', 'status', 'parent_id']

  parent() { return this.belongsTo(Category, 'parent_id') }
  children() { return this.hasMany(Category, 'parent_id') }
}

module.exports = Category
