// News and release notes, shown at /news and written from the administrator dashboard.
module.exports = {
  up(schema) {
    schema.create('news', (table) => {
      table.id()
      table.string('title', 200)
      table.string('slug', 220).unique()
      table.string('tag', 40).default('News')
      table.text('body')
      table.timestamp('published_at').nullable()
      table.boolean('published').default(true)
      table.timestamps()
    })
  },

  down(schema) {
    schema.dropIfExists('news')
  },
}
