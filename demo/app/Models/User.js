const { Model, Hash, Str } = require('kreftjs/server')
const PersonalAccessToken = require('./PersonalAccessToken')

// An administrator. Login is only for this table: there is no public register route.
class User extends Model {
  static fillable = ['name', 'email', 'password', 'is_admin', 'role']
  static hidden = ['password']
  static casts = { is_admin: 'boolean' }

  tokens() {
    return this.hasMany(PersonalAccessToken)
  }

  isAdmin() {
    return Boolean(this.is_admin || this.role === 'admin')
  }

  // The browser keeps "5|k3J9…"; the table keeps only a hash of it.
  async createToken(name = 'browser', {
    type = 'session', abilities = ['*'], ip = null, userAgent = null, remember = false, expiresAt = null,
  } = {}) {
    const plain = Str.random(40)
    const token = await PersonalAccessToken.create({
      user_id: this.id,
      type,
      name: String(name).slice(0, 255),
      token: Hash.sha256(plain),
      abilities,
      ip_address: ip,
      user_agent: userAgent ? String(userAgent).slice(0, 255) : null,
      remember,
      expires_at: expiresAt,
    })
    return { accessToken: token, plainTextToken: token.id + '|' + plain }
  }
}

module.exports = User
