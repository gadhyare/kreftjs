// GET /api/time — plain Node.js: the server's clock (and runtime details in local development)
const os = require('os')

exports.get = () => {
  const production = process.env.APP_ENV === 'production' || process.env.NODE_ENV === 'production'
  return {
    now: new Date().toISOString(),
    node: production ? 'Node.js' : process.version,
    platform: production ? 'server' : os.platform(),
    uptime: Math.round(process.uptime()),
  }
}
