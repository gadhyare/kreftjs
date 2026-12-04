export default defineEventHandler(async (event) => {
  const url = event.path || ''
  if (url.startsWith('/api/dashboard') || url.startsWith('/api/orders')) {
    await requireUserSession(event)
  }
})
