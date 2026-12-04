// Counts downloads of the English documentation files offered on /docs#downloads.
module.exports = {
  up(schema) {
    schema.create('doc_downloads', (table) => {
      table.id()
      table.string('file', 160).unique()
      table.integer('download_count').default(0)
      table.timestamps()
    })
  },

  down(schema) {
    schema.dropIfExists('doc_downloads')
  },
}
