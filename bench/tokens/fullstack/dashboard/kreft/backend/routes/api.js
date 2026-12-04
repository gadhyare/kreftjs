const { Route } = require('kreftjs/server')
const DashboardController = require('../app/Http/Controllers/DashboardController')

Route.middleware('auth').group(() => {
  Route.get('/dashboard', [DashboardController, 'summary'])
  Route.get('/orders', [DashboardController, 'index'])
  Route.post('/orders', [DashboardController, 'store'])
  Route.patch('/orders/:id', [DashboardController, 'update'])
  Route.delete('/orders/:id', [DashboardController, 'destroy'])
})
