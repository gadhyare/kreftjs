// The first administrator account. There is no register route: an account is made here.
// In development the defaults are printed. In production set ADMIN_EMAIL and ADMIN_PASSWORD.
const { Seeder, Hash } = require('kreftjs/server')
const User = require('../../app/Models/User')

const DEFAULT_EMAIL = 'admin@kreftjs.com'
const DEFAULT_PASSWORD = 'admin12345'

class AdminSeeder extends Seeder {
  async run() {
    const production = process.env.APP_ENV === 'production' || process.env.NODE_ENV === 'production'
    const email = String(process.env.ADMIN_EMAIL || DEFAULT_EMAIL).trim().toLowerCase()
    const password = process.env.ADMIN_PASSWORD || DEFAULT_PASSWORD
    if (production && (!process.env.ADMIN_PASSWORD || process.env.ADMIN_PASSWORD === DEFAULT_PASSWORD)) {
      throw new Error('Set a real ADMIN_EMAIL and ADMIN_PASSWORD in .env before seeding an administrator in production.')
    }

    const existing = await User.where('email', email).first()
    if (existing) {
      if (!existing.isAdmin()) await existing.update({ is_admin: true, role: 'admin' })
      console.log(`  admin     ${email} (already there)`)
      return
    }

    await User.create({
      name: 'Kreft Administrator',
      email,
      password: Hash.make(password),
      is_admin: true,
      role: 'admin',
    })
    console.log(`  admin     ${email} / ${process.env.ADMIN_PASSWORD ? 'ADMIN_PASSWORD from .env' : DEFAULT_PASSWORD}`)
  }
}

module.exports = AdminSeeder
