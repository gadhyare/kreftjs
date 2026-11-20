// POST /api/categories
export default defineEventHandler(async (event) => {
  const data = await validateCategory(event)
  setResponseStatus(event, 201)
  return prisma.category.create({ data })
})
