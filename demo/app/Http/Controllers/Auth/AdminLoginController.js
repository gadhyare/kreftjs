// Signing an administrator in: email and password first, then a 6-digit code sent by email.
// There is no register route; accounts are made by database/seeders/AdminSeeder.js.
const { Hash, ValidationError, abort, noContent } = require('kreftjs/server')
const User = require('../../../Models/User')
const Otp = require('../../../Auth/Otp')
const Throttle = require('../../../Auth/Throttle')
const { signIn, signOut } = require('../../../Auth/Session')

const MAX_FAILURES = Number(process.env.LOGIN_MAX_FAILURES || 8)
const WINDOW_SECONDS = Number(process.env.LOGIN_WINDOW_SECONDS || 900)

// Check the email and password, counting wrong tries per account. Returns the administrator.
async function checkPassword(req) {
  const data = await req.validate({ email: 'required|email', password: 'required|string' })
  const email = data.email.toLowerCase()

  const locked = await Throttle.wait('admin-login', email, MAX_FAILURES)
  if (locked) abort(429, `Too many failed attempts. Try again in ${locked} seconds.`)

  const user = await User.where('email', email).first()
  const passwordOk = user ? Hash.check(data.password, user.password) : Hash.dummyCheck(data.password)
  if (!user || !user.isAdmin() || !passwordOk) {
    await Throttle.hit('admin-login', email, WINDOW_SECONDS)
    throw new ValidationError({ email: ['These credentials do not match our records.'] })
  }

  await Throttle.clear('admin-login', email)
  return user
}

class AdminLoginController {
  // POST /api/admin/login { email, password }: emails a code, and does not sign in yet
  async store(req) {
    const user = await checkPassword(req)
    await Otp.issue(user, 'login')
    return {
      otp: true,
      email: user.email,
      message: `We emailed a 6-digit code to ${user.email}. It works for ${Otp.MINUTES} minutes.`,
    }
  }

  // POST /api/admin/verify-otp { email, code, remember }
  async verify(req) {
    const data = await req.validate({ email: 'required|email', code: 'required|digits:6' })
    const user = await User.where('email', data.email.toLowerCase()).first()
    if (!user || !user.isAdmin()) throw new ValidationError({ code: ['That code is not valid.'] })

    const result = await Otp.check(user, 'login', data.code)
    if (!result.ok) throw new ValidationError({ code: [result.message] })
    return signIn(req, user, { remember: req.boolean('remember') })
  }

  // POST /api/admin/resend-otp { email, password }: a new code, at most five a quarter of an hour
  async resend(req) {
    const user = await checkPassword(req)
    const locked = await Throttle.wait('admin-otp-resend', user.email, 5)
    if (locked) abort(429, `A new code was sent already. Try again in ${locked} seconds.`)
    await Throttle.hit('admin-otp-resend', user.email, WINDOW_SECONDS)
    await Otp.issue(user, 'login')
    return { otp: true, message: 'We emailed a new 6-digit code.' }
  }

  // POST /api/admin/logout: this browser's session stops working
  async destroy(req) {
    await req.accessToken.delete()
    return signOut(noContent())
  }
}

module.exports = AdminLoginController
