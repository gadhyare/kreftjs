// The demo's API: every address here starts with /api.
// kreft dev --backend demo loads it (see package.json). List them: node bin/kreftjs.js route:list --backend demo
const { Route, DB, Cache, config, getMemoryStats } = require('kreftjs/server')
const TaskController = require('../app/Http/Controllers/TaskController')
const ProductController = require('../app/Http/Controllers/ProductController')
const NewsController = require('../app/Http/Controllers/NewsController')
const AdminController = require('../app/Http/Controllers/AdminController')
const AdminLoginController = require('../app/Http/Controllers/Auth/AdminLoginController')
const AdminPasswordController = require('../app/Http/Controllers/Auth/AdminPasswordController')

// GET, POST /api/tasks · GET, PUT, PATCH /api/tasks/{task}  (TaskController)
Route.apiResource('tasks', TaskController, { except: ['destroy'] }).middleware('throttle:120,1')

// DELETE /api/tasks/{task} only with the demo key: app/Http/Middleware/DemoKey.js
Route.middleware('demo-key').group(() => {
  Route.delete('/tasks/{task}', [TaskController, 'destroy']).name('tasks.destroy')
})

// POST /api/tasks/complete-all — atomic batch update inside a DB.transaction + Cache lock
Route.post('/tasks/complete-all', async () => {
  const Task = require('../app/Models/Task')
  await Cache.lock('tasks:bulk-complete', 5).block(2, async () => {
    await DB.transaction(async () => {
      await Task.where('done', false).update({ done: true })
    })
  })
  await Cache.forget('tasks:summary')
  return { ok: true, total: await Task.count(), done: await Task.where('done', true).count() }
})

// GET /api/tasks-summary — model counts + runtime config & memory stats
Route.get('/tasks-summary', async () => {
  const Task = require('../app/Models/Task')
  const total = await Task.count()
  const done = await Task.where('done', true).count()
  const mem = getMemoryStats()
  return {
    total,
    done,
    driver: config('database.default', 'sqlite'),
    heapMB: mem.heapUsedMB,
  }
})

/* ---------- Products (products + product_downloads) ---------- */
// The Products page reads this list; the administrator dashboard changes it under /api/admin.
Route.get('/products', [ProductController, 'index']).name('products.index')
  .middleware('throttle:120,1')
Route.get('/products/{product}', [ProductController, 'show']).name('products.show')
// Called when a visitor starts a download: adds one to the product and to that installer.
Route.post('/downloads/{download}/count', [ProductController, 'countDownload']).name('downloads.count')
  .middleware('throttle:60,1')

/* ---------- News ---------- */
Route.get('/news', [NewsController, 'index']).name('news.index').middleware('throttle:120,1')
Route.get('/news/{news}', [NewsController, 'show']).name('news.show')

/* ---------- Administrator sign-in: email + password, then a code by email ---------- */
Route.middleware('throttle:6,1').group(() => {
  Route.post('/admin/login', [AdminLoginController, 'store']).name('admin.login')
  Route.post('/admin/verify-otp', [AdminLoginController, 'verify']).name('admin.otp.verify')
  Route.post('/admin/resend-otp', [AdminLoginController, 'resend']).name('admin.otp.resend')
  Route.post('/admin/forgot-password', [AdminPasswordController, 'forgot']).name('admin.password.email')
  Route.post('/admin/reset-password', [AdminPasswordController, 'reset']).name('admin.password.reset')
})

/* ---------- Signed-in administrators only (no register route anywhere) ---------- */
Route.middleware(['auth', 'admin']).group(() => {
  Route.get('/admin/me', [AdminController, 'me']).name('admin.me')
  Route.get('/admin/stats', [AdminController, 'stats']).name('admin.stats')

  Route.get('/admin/products', [ProductController, 'adminIndex']).name('admin.products.index')
  Route.post('/admin/products', [ProductController, 'store']).name('admin.products.store')
  Route.put('/admin/products/{id}', [ProductController, 'update']).name('admin.products.update')
  Route.patch('/admin/products/{id}', [ProductController, 'update'])
  Route.delete('/admin/products/{id}', [ProductController, 'destroy']).name('admin.products.destroy')

  Route.post('/admin/products/{product}/downloads', [ProductController, 'addDownload']).name('admin.downloads.store')
  Route.patch('/admin/downloads/{id}', [ProductController, 'updateDownload']).name('admin.downloads.update')
  Route.delete('/admin/downloads/{id}', [ProductController, 'removeDownload']).name('admin.downloads.destroy')

  Route.get('/admin/news', [NewsController, 'adminIndex']).name('admin.news.index')
  Route.post('/admin/news', [NewsController, 'store']).name('admin.news.store')
  Route.put('/admin/news/{id}', [NewsController, 'update']).name('admin.news.update')
  Route.patch('/admin/news/{id}', [NewsController, 'update'])
  Route.delete('/admin/news/{id}', [NewsController, 'destroy']).name('admin.news.destroy')

  Route.post('/admin/logout', [AdminLoginController, 'destroy']).name('admin.logout')
})
