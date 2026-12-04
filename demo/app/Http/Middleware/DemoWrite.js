// 'demo-write' in routes/api.js: the sample tasks table is writable in local development,
// and read-only on the public server unless DEMO_WRITES=true is set in .env.
const { abort } = require('kreftjs/server')

function isProduction() {
  return process.env.APP_ENV === 'production' || process.env.NODE_ENV === 'production'
}

class DemoWrite {
  async handle(req, next) {
    if (isProduction() && process.env.DEMO_WRITES !== 'true') {
      abort(403, 'Demo tasks are read-only on the public site. Run `npm run dev` locally to edit them.')
    }
    return next(req)
  }
}

module.exports = DemoWrite
