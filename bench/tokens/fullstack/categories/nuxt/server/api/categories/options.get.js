// GET /api/categories/options: every category, for the parent menus
export default defineEventHandler(() => {
  return prisma.category.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } })
})
