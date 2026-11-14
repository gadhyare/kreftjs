// Who may listen to which real-time channel. Public channels need nothing here; private- and presence- channels do.
// The browser asks POST /api/broadcasting/auth (with its login: session cookie or API token) before it joins one.
//   Kreftjs.private(`App.Models.User.${user.id}`).notification((n) => …)    // the user's own notifications
//   Kreftjs.presence('chat.lobby').here((members) => …).joining((m) => …).leaving((m) => …)
// See them all: kreft channel:list
const { Broadcast } = require('kreftjs/server')

// a user's own channel (notifications with via() → ['broadcast'] go here)
Broadcast.channel('App.Models.User.{id}', (user, id) => String(user.id) === String(id))

// a presence channel: return what the others may see about this user (or false to refuse)
Broadcast.channel('chat.{room}', (user, room) => ({ id: user.id, name: user.name }))
