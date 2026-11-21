// The 6-digit codes emailed to an administrator at sign-in and when a password is reset.
// A code works once, for ten minutes, with at most five wrong tries.
const crypto = require('crypto')
const { Hash, Mail } = require('kreftjs/server')
const AdminOtpCode = require('../Models/AdminOtpCode')

const MINUTES = 10
const MAX_ATTEMPTS = 5
const PURPOSE_TEXT = { login: 'sign-in', reset: 'password reset' }

function newCode() {
  return String(crypto.randomInt(0, 1000000)).padStart(6, '0')
}

// forget the older codes of this purpose, make one, and email it
async function issue(user, purpose) {
  const production = process.env.APP_ENV === 'production' || process.env.NODE_ENV === 'production'
  if (production && !process.env.MAIL_URL) {
    throw new Error(
      'MAIL_URL is not set: the administrator code would only be printed in the server log. ' +
      'Set MAIL_URL in .env and install the mailer with `kreft add nodemailer`.',
    )
  }

  await AdminOtpCode
    .where('user_id', user.id)
    .where('purpose', purpose)
    .whereNull('used_at')
    .delete()

  const code = newCode()
  await AdminOtpCode.create({
    user_id: user.id,
    purpose,
    code_hash: Hash.make(code),
    expires_at: new Date(Date.now() + MINUTES * 60000),
    attempts: 0,
  })

  const action = PURPOSE_TEXT[purpose] || 'sign-in'
  await Mail.send({
    to: user.email,
    subject: `Your Kreft administrator ${action} code`,
    text: [
      `Hello ${user.name || 'administrator'},`,
      '',
      `Your ${action} code is ${code}.`,
      '',
      `It works for ${MINUTES} minutes and can be used once.`,
      'If this was not you, change the password from the administrator sign-in page.',
    ].join('\n'),
  })

  return { expiresInMinutes: MINUTES }
}

// true when the code is right; a wrong code also uses up one of the five tries
async function check(user, purpose, code) {
  const record = await AdminOtpCode
    .where('user_id', user.id)
    .where('purpose', purpose)
    .whereNull('used_at')
    .orderByDesc('id')
    .first()

  if (!record) return { ok: false, message: 'That code is not valid. Ask for a new one.' }
  if (record.attempts >= MAX_ATTEMPTS) return { ok: false, message: 'Too many tries with this code. Ask for a new one.' }
  if (!record.expires_at || new Date(record.expires_at).getTime() < Date.now()) {
    return { ok: false, message: 'That code has expired. Ask for a new one.' }
  }
  if (!Hash.check(String(code), record.code_hash)) {
    record.attempts = (record.attempts || 0) + 1
    await record.save()
    return { ok: false, message: 'That code is not right.' }
  }

  record.used_at = new Date()
  await record.save()
  return { ok: true }
}

module.exports = { issue, check, MINUTES }
