import { validateCategory } from '@/lib/categories'
import { prisma } from '@/lib/prisma'

// PUT /api/categories/:id
export async function PUT(request, { params }) {
  const id = Number((await params).id)
  const category = await prisma.category.findUnique({ where: { id } })
  if (!category) return Response.json({ message: 'Category not found.' }, { status: 404 })
  const { data, errors } = await validateCategory(await request.json(), category)
  if (errors) return Response.json({ errors }, { status: 422 })
  return Response.json(await prisma.category.update({ where: { id }, data }))
}

// DELETE /api/categories/:id: its subcategories lose their parent
export async function DELETE(request, { params }) {
  const { count } = await prisma.category.deleteMany({ where: { id: Number((await params).id) } })
  return new Response(null, { status: count ? 204 : 404 })
}
