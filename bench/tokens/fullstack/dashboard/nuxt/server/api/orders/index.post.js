import { prisma } from '../../utils/prisma'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  if (!body?.order_number || !body?.customer || Number(body.total) < 0) {
    throw createError({ statusCode: 422, statusMessage: 'Validation failed' })
  }
  const status = ['paid', 'pending', 'refunded'].includes(body.status) ? body.status : 'pending'
  const channel = ['web', 'mobile', 'pos'].includes(body.channel) ? body.channel : 'web'
  return await prisma.order.create({
    data: { orderNumber: String(body.order_number), customer: String(body.customer), total: Number(body.total), status, channel },
  })
})
