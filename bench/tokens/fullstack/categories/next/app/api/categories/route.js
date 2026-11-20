import { listCategories, validateCategory } from '@/lib/categories'
import { prisma } from '@/lib/prisma'

// GET /api/categories?q=&status=&parentId=&sort=&page=
export async function GET(request) {
  return Response.json(await listCategories(Object.fromEntries(request.nextUrl.searchParams)))
}

// POST /api/categories
export async function POST(request) {
  const { data, errors } = await validateCategory(await request.json())
  if (errors) return Response.json({ errors }, { status: 422 })
  return Response.json(await prisma.category.create({ data }), { status: 201 })
}
