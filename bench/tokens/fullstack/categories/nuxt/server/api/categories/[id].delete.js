// DELETE /api/categories/:id: its subcategories lose their parent
export default defineEventHandler(async (event) => {
  const { count } = await prisma.category.deleteMany({ where: { id: Number(getRouterParam(event, 'id')) } })
  if (!count) throw createError({ statusCode: 404, message: 'Category not found.' })
  return sendNoContent(event)
})
