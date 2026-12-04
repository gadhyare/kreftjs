import { prisma } from '../../utils/prisma'

export default defineEventHandler(async (event) => {
  const id = Number(getRouterParam(event, 'id'))
  const { status } = await readBody(event)
  if (!['paid', 'pending', 'refunded'].includes(status)) throw createError({ statusCode: 422, statusMessage: 'Invalid status' })
  return await prisma.order.update({ where: { id }, data: { status } })
})
