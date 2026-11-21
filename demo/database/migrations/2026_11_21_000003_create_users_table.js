// The administrator accounts, and the signed-in browsers that belong to them.
// There is no register route: an account is made by database/seeders/AdminSeeder.js.
module.exports = {
  up(schema) {
    schema.create('users', (table) => {
      table.id()
      table.string('name')
      table.string('email').unique()
      table.string('password') // Hash.make(), never the password itself
      table.boolean('is_admin').default(true)
      table.string('role', 40).default('admin')
      table.timestamps()
    })

    // one row per signed-in browser. Only a hash of its token is kept.
    schema.create('personal_access_tokens', (table) => {
      table.id()
      table.foreignId('user_id').constrained().cascadeOnDelete().index()
      table.string('type', 20).default('session')
      table.string('name')
      table.string('token', 64).unique()
      table.text('abilities').nullable()
      table.string('ip_address', 45).nullable()
      table.string('user_agent', 255).nullable()
      table.boolean('remember').default(false)
      table.timestamp('last_used_at').nullable()
      table.timestamp('expires_at').nullable()
      table.timestamps()
    })
  },

  down(schema) {
    schema.dropIfExists('personal_access_tokens')
    schema.dropIfExists('users')
  },
}
