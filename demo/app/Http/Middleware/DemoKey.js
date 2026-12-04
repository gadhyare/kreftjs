const { abort, same } = require('kreftjs/server')

// 'demo-key' in routes/api.js: the request must send X-Demo-Key (DEMO_KEY in .env, or 'kreftjs' locally)
class DemoKey {
  async handle(req, next) {
    const expected = process.env.DEMO_KEY || 'kreftjs'
    if (!same(req.header('x-demo-key'), expected)) abort(403, 'Send the header X-Demo-Key: kreftjs to delete.')
    const response = await next(req)
    return response.header('X-Checked-By', 'DemoKey')   // after the controller
  }
}

module.exports = DemoKey
