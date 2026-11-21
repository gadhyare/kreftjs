// A forgotten administrator password, reset with a 6-digit code sent by email.
const { Hash, ValidationError, abort } = require('kreftjs/server')
const User = require('../../../Models/User')
const Otp = require('../../../Auth/Otp')
const Throttle = require('../../../Auth/Throttle')
const PersonalAccessToken = require('../../../Models/PersonalAccessToken')

class AdminPasswordController {
  // POST /api/admin/forgot-password { email }
  async forgot(req) {
    const { email } = await req.validate({ email: 'required|email' })
    const normalized = email.toLowerCase()

    const locked = await Throttle.wait('admin-forgot', normalized, 5)
    if (locked) abort(429, `A code was requested already. Try again in ${locked} seconds.`)
    await Throttle.hit('admin-forgot', normalized, 900)

    const user = await User.where('email', normalized).first()
    if (user && user.isAdmin()) {
      try {
        await Otp.issue(user, 'reset')
      } catch (error) {
        // do not tell a visitor whether the address has an account; the terminal keeps the reason
        console.error('Could not email an administrator reset code:', error.message)
      }
    }

    return { message: 'If that address belongs to an administrator, we emailed it a 6-digit code.' }
  }

  // POST /api/admin/reset-password { email, code, password, password_confirmation }
  async reset(req) {
    const data = await req.validate({
      email: 'required|email',
      code: 'required|digits:6',
      password: 'required|min:8|confirmed|not_common_password',
    })
    const user = await User.where('email', data.email.toLowerCase()).first()
    if (!user || !user.isAdmin()) throw new ValidationError({ code: ['That code is not valid.'] })

    const result = await Otp.check(user, 'reset', data.code)
    if (!result.ok) throw new ValidationError({ code: [result.message] })

    await user.update({ password: Hash.make(data.password) })
    await PersonalAccessToken.where('user_id', user.id).delete() // signed out everywhere
    return { message: 'Your password has been reset. Sign in with the new one.' }
  }
}

module.exports = AdminPasswordController
