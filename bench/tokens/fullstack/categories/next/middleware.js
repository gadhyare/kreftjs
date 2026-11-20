// only signed-in users reach these (auth.js: callbacks.authorized)
export { auth as middleware } from '@/auth'

export const config = {
  runtime: 'nodejs',
  matcher: ['/dashboard', '/categories/:path*', '/api/categories/:path*'],
}
