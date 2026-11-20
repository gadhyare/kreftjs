// the category API is for signed-in users only: a 401 otherwise
export default defineEventHandler(async (event) => {
  if (event.path.startsWith('/api/categories')) await requireUserSession(event)
})
