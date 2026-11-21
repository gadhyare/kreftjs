// Products built with Kreft, and the installers each one has.
// kreftjs dev runs this once by itself; kreftjs migrate:rollback runs down().
module.exports = {
  up(schema) {
    schema.create('products', (table) => {
      table.id()
      table.string('name', 120).unique()
      table.string('slug', 140).unique()
      table.string('code', 120).default('') // the small label beside the name
      table.string('kind', 140).default('') // what kind of app it is
      table.string('version', 40).default('')
      table.string('image', 255).nullable()
      table.text('body').nullable()
      table.string('note', 255).nullable()
      table.json('tags').nullable() // ["Vim engine", "Tauri"]
      table.json('built_with').nullable() // ["Kreft 0.0.82-beta", "Claude", "DeepSeek"]
      table.integer('sort_order').default(0)
      table.boolean('published').default(true)
      table.integer('download_count').default(0) // the total of this product's downloads
      table.timestamps()
    })

    schema.create('product_downloads', (table) => {
      table.id()
      table.foreignId('product_id').constrained().cascadeOnDelete().index()
      table.string('os', 40)
      table.string('file', 255)
      table.string('size', 40).default('')
      table.integer('download_count').default(0)
      table.timestamps()
    })
  },

  down(schema) {
    schema.dropIfExists('product_downloads')
    schema.dropIfExists('products')
  },
}
