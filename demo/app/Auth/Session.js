// Signing an administrator in and out with an HttpOnly cookie.
//
// The cookie holds an encrypted token, so page scripts can't read it. A change (POST, PUT, PATCH,
// DELETE) also needs the X-XSRF-TOKEN header to match the XSRF-TOKEN cookie, which only our own
// pages can read. Kreftjs.api sends it by itself.
const { response, Str, Crypt, Hash, cookieSecure } = require('kreftjs/server')
const PersonalAccessToken = require('../Models/PersonalAccessToken')

const SESSION = 'kreft_session'
const XSRF = 'XSRF-TOKEN'
const xsrfFor = (token) => Hash.sha256('xsrf|' + token)

const days = () => Number(process.env.AUTH_TOKEN_DAYS || 30)
const resolveSecure = () => {
  if (typeof cookieSecure === 'function') return cookieSecure()
  return process.env.SESSION_SECURE_COOKIE === 'true'
}
const resolveSameSite = () => process.env.SESSION_SAME_SITE || 'Lax'

// A new session for this browser. Any older session in it stops working first.
async function signIn(req, user, { remember = false, status = 200 } = {}) {
  const previous = req.cookie(SESSION)
  if (previous) {
    try {
      const payload = Crypt.decryptString(previous)
      const [oldId] = String(payload || '').split('|')
      if (oldId) await PersonalAccessToken.where('id', oldId).delete()
    } catch (_) {
      // a stale or rotated cookie: there is no session left to remove
    }
  }

  const token = Str.random(40)
  const accessToken = await PersonalAccessToken.create({
    user_id: user.id,
    type: 'session',
    name: browserName(req.header('user-agent', '')),
    token: Hash.sha256(token),
    abilities: ['*'],
    ip_address: req.ip(),
    user_agent: String(req.header('user-agent', '')).slice(0, 255),
    remember,
  })

  const maxAge = remember ? days() * 86400 : undefined
  const secure = resolveSecure()
  const sameSite = resolveSameSite()
  const res = response({ user }, status)
  res.cookie(SESSION, Crypt.encryptString(accessToken.id + '|' + token), { httpOnly: true, secure, sameSite, path: '/', maxAge })
  res.cookie(XSRF, xsrfFor(accessToken.id + '|' + token), { httpOnly: false, secure, sameSite, path: '/', maxAge })
  return res
}

function signOut(res) {
  return res.withoutCookie(SESSION).withoutCookie(XSRF)
}

const BROWSERS = [
  [/Edg\//, 'Edge'], [/OPR\//, 'Opera'], [/Firefox\//, 'Firefox'],
  [/Chrome\//, 'Chrome'], [/Safari\//, 'Safari'], [/curl|node|axios|python/i, 'Script'],
]
const SYSTEMS = [
  [/iPhone|iPad/, 'iOS'], [/Android/, 'Android'], [/Mac OS X/, 'macOS'],
  [/Windows/, 'Windows'], [/Linux/, 'Linux'],
]
const firstMatch = (list, text, fallback) => (list.find(([pattern]) => pattern.test(text)) || [, fallback])[1]

// "Chrome on macOS", for the list of signed-in browsers (and the administrator dashboard)
function browserName(ua) {
  const browser = firstMatch(BROWSERS, ua, 'Browser')
  const system = firstMatch(SYSTEMS, ua, '')
  return system ? `${browser} on ${system}` : browser
}

module.exports = { signIn, signOut, browserName, xsrfFor, SESSION, XSRF }
