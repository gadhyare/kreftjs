const { Model } = require('kreftjs/server')

// A one-time 6-digit code sent to an administrator's email address.
class AdminOtpCode extends Model {
  static table = 'admin_otp_codes'
  static fillable = ['user_id', 'purpose', 'code_hash', 'expires_at', 'used_at', 'attempts']
  static casts = {
    expires_at: 'datetime',
    used_at: 'datetime',
    attempts: 'integer',
  }

  user() {
    return this.belongsTo(require('./User'))
  }
}

module.exports = AdminOtpCode
