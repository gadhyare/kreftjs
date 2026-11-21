// 'admin' in the routes: only an account with is_admin (or role 'admin') gets through.
// Put it after 'auth', which loads req.user.
const { abort } = require('kreftjs/server')

class EnsureIsAdmin {
  async handle(req, next) {
    if (!req.user || !req.user.isAdmin()) abort(403, 'Only an administrator may do that.')
    return next(req)
  }
}

module.exports = EnsureIsAdmin
