export { auth as middleware } from './auth'
export const config = { matcher: ['/', '/api/dashboard', '/api/orders/:path*'] }
