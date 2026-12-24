// The API the server benchmark asks: one plain route, one among many, and two that read the database.
const { Route, DB } = require('kreftjs/server')
const PostController = require('../app/Http/Controllers/PostController')

const EXTRA_RESOURCES = 40 // 200 routes, the size of a real app

Route.get('/hello', () => ({ hello: 'world' }))

for (let i = 0; i < EXTRA_RESOURCES; i++) Route.apiResource(`resource-${i}`, PostController)

Route.get('/posts/{post}', [PostController, 'show'])
Route.get('/rows', () => DB.table('posts').orderBy('id').limit(20).get())
Route.middleware('pass').group(() => {
  Route.get('/guarded/{id}', (req) => ({ id: req.route('id') }))
})
