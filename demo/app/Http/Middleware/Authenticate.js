// 'auth' in the routes: only a signed-in administrator gets through, and req.user is that account.
// The browser sends the HttpOnly kreft_session cookie (app/Auth/Session.js); scripts may use a Bearer token.
const { abort, Hash, Crypt, response, cookieSecure } = require('kreftjs/server')
const crypto = require('crypto')
const PersonalAccessToken = require('../../Models/PersonalAccessToken')
const User = require('../../Models/User')
const { SESSION, XSRF, xsrfFor } = require('../../Auth/Session')

const SAFE = ['GET', 'HEAD', 'OPTIONS']
const NEEDS = { GET: 'read', HEAD: 'read', OPTIONS: 'read', POST: 'create', PUT: 'update', PATCH: 'update', DELETE: 'delete' }
const same = (a, b) => Boolean(a) && Boolean(b) && a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b))

class Authenticate {
  async handle(req, next) {
    const bearer = req.bearerToken()
    const fromCookie = !bearer && req.cookie(SESSION)
    let sessionPayload = fromCookie
    if (fromCookie) {
      try {
        sessionPayload = Crypt.decryptString(fromCookie)
      } catch (_) {
        // APP_KEY was changed, or the cookie was altered: clear it instead of showing an error page
        abort(401, 'Unauthenticated.', { headers: { 'Set-Cookie': clearSessionCookies() } })
      }
    }

    const [id, plain] = String(bearer || sessionPayload || '').split('|')
    const token = id && plain ? await PersonalAccessToken.find(id) : null
    if (!token || !same(token.token, Hash.sha256(plain))) {
      abort(401, 'Unauthenticated.', fromCookie ? { headers: { 'Set-Cookie': clearSessionCookies() } } : {})
    }
    if (bearer && token.type !== 'api') abort(401, 'Unauthenticated.')
    if (bearer && !token.can(NEEDS[req.method] || '*')) abort(403, 'This token is not allowed to do that.')
    if (fromCookie && token.type !== 'session') {
      abort(401, 'Unauthenticated.', { headers: { 'Set-Cookie': clearSessionCookies() } })
    }

    // a cookie login proves the page is ours on every change: X-XSRF-TOKEN must be made from this login
    const expectedXsrf = fromCookie ? xsrfFor(sessionPayload) : null
    if (fromCookie && !SAFE.includes(req.method) && !same(req.header('x-xsrf-token'), expectedXsrf)) {
      abort(419, 'CSRF token mismatch. Reload the page and try again.')
    }

    const days = Number(process.env.AUTH_TOKEN_DAYS || 30)
    const sessionMinutes = Number(process.env.SESSION_LIFETIME || 120)
    const lastUsed = new Date(token.last_used_at || token.created_at).getTime()
    const isSessionExpired = token.type === 'session' && !token.remember
      && sessionMinutes > 0 && Date.now() - lastUsed > sessionMinutes * 60000
    const isDaysExpired = days > 0 && Date.now() - lastUsed > days * 86400000
    const isHardExpired = token.expires_at && new Date(token.expires_at).getTime() < Date.now()

    if (isSessionExpired || isDaysExpired || isHardExpired) {
      await token.delete()
      abort(401, 'Unauthenticated.', fromCookie ? { headers: { 'Set-Cookie': clearSessionCookies() } } : {})
    }

    const user = await User.find(token.user_id)
    if (!user) {
      abort(401, 'Unauthenticated.', fromCookie ? { headers: { 'Set-Cookie': clearSessionCookies() } } : {})
    }

    // remember when this device was last used, at most once a minute
    if (!token.last_used_at || Date.now() - new Date(token.last_used_at).getTime() > 60000) {
      token.last_used_at = new Date()
      token.ip_address = req.ip()
      await token.save()
    }

    req.user = user
    req.accessToken = token
    const res = await next(req)
    if (fromCookie && req.cookie(XSRF) !== expectedXsrf) {
      res.cookie(XSRF, expectedXsrf, {
        httpOnly: false,
        secure: cookieSecure(),
        sameSite: process.env.SESSION_SAME_SITE || 'Lax',
        path: '/',
        maxAge: token.remember ? days * 86400 : undefined,
      })
    }
    return res
  }
}

function clearSessionCookies() {
  return [response().withoutCookie(SESSION).withoutCookie(XSRF).headers['Set-Cookie']].flat()
}

module.exports = Authenticate
