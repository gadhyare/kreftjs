// The lines added to routes/api.js (the rest of the file comes with kreft new)
const { Route } = require('kreftjs/server')
const CategoryController = require('../app/Http/Controllers/CategoryController')

// part: auth
Route.middleware('auth').group(() => {
  // /part
  Route.get('/categories/options', [CategoryController, 'options'])
  Route.apiResource('categories', CategoryController)
  // part: auth
})
// /part
