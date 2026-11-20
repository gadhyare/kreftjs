// PUT /api/categories/:id
export default defineEventHandler(async (event) => {
  const id = Number(getRouterParam(event, 'id'))
  const category = await prisma.category.findUnique({ where: { id } })
  if (!category) throw createError({ statusCode: 404, message: 'Category not found.' })
  return prisma.category.update({ where: { id }, data: await validateCategory(event, category) })
})
