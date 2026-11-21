const { Model } = require('kreftjs/server')

// A signed-in browser. Only a hash of its token is kept, never the token itself.
class PersonalAccessToken extends Model {
  static table = 'personal_access_tokens'
  static fillable = [
    'user_id', 'type', 'name', 'token', 'abilities',
    'ip_address', 'user_agent', 'remember', 'last_used_at', 'expires_at',
  ]

  static hidden = ['token']
  static casts = {
    abilities: 'json',
    remember: 'boolean',
    last_used_at: 'datetime',
    expires_at: 'datetime',
    created_at: 'datetime',
    updated_at: 'datetime',
  }

  user() {
    return this.belongsTo(require('./User'))
  }

  can(ability) {
    if (this.type === 'session') return true
    const list = this.abilities || ['*']
    return list.includes('*') || list.includes(ability)
  }
}

module.exports = PersonalAccessToken
