// The 6-digit codes emailed to an administrator at sign-in and when a password is reset.
// Only a slow hash of each code is kept; a code works once and for ten minutes.
module.exports = {
  up(schema) {
    schema.create('admin_otp_codes', (table) => {
      table.id()
      table.foreignId('user_id').constrained().cascadeOnDelete().index()
      table.string('purpose', 20).default('login') // login | reset
      table.string('code_hash')
      table.timestamp('expires_at')
      table.timestamp('used_at').nullable()
      table.integer('attempts').default(0)
      table.timestamps()
    })
  },

  down(schema) {
    schema.dropIfExists('admin_otp_codes')
  },
}
