// GET /api/categories/:id
export default defineEventHandler(async (event) => {
  const category = await prisma.category.findUnique({
    where: { id: Number(getRouterParam(event, 'id')) },
    include: { parent: true, children: true },
  })
  if (!category) throw createError({ statusCode: 404, message: 'Category not found.' })
  return category
})
