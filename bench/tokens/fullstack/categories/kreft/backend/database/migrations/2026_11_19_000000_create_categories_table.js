// kreft migrate runs up(); kreft migrate:rollback runs down()
module.exports = {
  up(schema) {
    schema.create('categories', (table) => {
      table.id()
      table.foreignId('parent_id').nullable().constrained('categories').nullOnDelete()
      table.string('name', 100)
      table.string('slug', 120).unique()
      table.text('description').nullable()
      table.string('status', 20).default('active')
      table.timestamps()
    })
  },

  down(schema) {
    schema.dropIfExists('categories')
  },
}
