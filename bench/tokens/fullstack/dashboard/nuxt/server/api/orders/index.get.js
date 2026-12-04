import { prisma } from '../../utils/prisma'

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  // part: filters
  const status = String(query.status || 'all')
  const q = String(query.q || '')
  const sort = query.sort === 'total' ? 'total' : 'id'
  const dir = query.dir === 'asc' ? 'asc' : 'desc'
  const page = Math.max(1, Number(query.page) || 1)
  const where = {
    ...(status !== 'all' ? { status } : {}),
    ...(q ? { OR: [{ orderNumber: { contains: q } }, { customer: { contains: q } }, { channel: { contains: q } }] } : {}),
  }
  // /part
  const [data, total] = await Promise.all([
    prisma.order.findMany({ where, orderBy: { [sort]: dir }, skip: (page - 1) * 10, take: 10 }),
    prisma.order.count({ where }),
  ])
  return { data, total, page, last_page: Math.max(1, Math.ceil(total / 10)) }
})
