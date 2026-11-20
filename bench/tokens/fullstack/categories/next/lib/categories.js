import slugify from 'slugify'
import { z } from 'zod'
import { prisma } from './prisma'

// part: filters
const SORTS = { newest: { id: 'desc' }, oldest: { id: 'asc' }, name: { name: 'asc' }, '-name': { name: 'desc' } }
const PER_PAGE = 10
// /part

// ?q=&status=&parentId=&sort=&page=
export async function listCategories({ q, status, parentId, sort, page }) {
  // part: filters
  const where = {
    name: q ? { contains: q } : undefined,
    status: status || undefined,
    parentId: parentId === 'none' ? null : parentId ? Number(parentId) : undefined,
  }
  const current = Math.max(1, Number(page) || 1)
  // /part
  const [data, total] = await Promise.all([
    prisma.category.findMany({
      where,
      include: { parent: true },
      // part: filters
      orderBy: SORTS[sort] ?? SORTS.newest,
      skip: (current - 1) * PER_PAGE,
      take: PER_PAGE,
      // /part
    }),
    // part: filters
    prisma.category.count({ where }),
  ])
  return { data, total, page: current, lastPage: Math.max(1, Math.ceil(total / PER_PAGE)) }
  // /part
}

// every category, for the parent menus
export function categoryOptions() {
  return prisma.category.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } })
}

const schema = z.object({
  name: z.string().trim().min(1, 'The name is required.').max(100),
  slug: z.string().trim().max(120).regex(/^[\w-]*$/, 'Use only letters, numbers, dashes and underscores.').optional(),
  description: z.string().max(1000).optional(),
  status: z.enum(['active', 'hidden']),
  parentId: z.preprocess((value) => value || null, z.coerce.number().int().nullable()),
})

// { data } or { errors }; an empty slug is made from the name (a new category) or kept (an edit)
export async function validateCategory(body, category) {
  const result = schema.safeParse(body)
  if (!result.success) return { errors: result.error.flatten().fieldErrors }
  const data = result.data
  const errors = {}
  if (data.slug && (await prisma.category.findFirst({ where: { slug: data.slug, id: { not: category?.id } } }))) {
    errors.slug = ['The slug has already been taken.']
  }
  if (data.parentId && !(await prisma.category.findUnique({ where: { id: data.parentId } }))) {
    errors.parentId = ['The selected parent does not exist.']
  }
  if (category && data.parentId === category.id) errors.parentId = ['A category cannot be its own parent.']
  if (Object.keys(errors).length) return { errors }
  data.slug ||= category ? category.slug : await uniqueSlug(data.name)
  return { data }
}

async function uniqueSlug(name) {
  const base = slugify(name, { lower: true, strict: true })
  let slug = base
  for (let i = 1; await prisma.category.findUnique({ where: { slug } }); i++) slug = `${base}-${i}`
  return slug
}
