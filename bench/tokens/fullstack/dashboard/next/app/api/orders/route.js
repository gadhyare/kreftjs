import { NextResponse } from 'next/server'
import { auth } from '../../../auth'
import { prisma } from '../../../lib/prisma'

const VALID_STATUS = ['paid', 'pending', 'refunded']
const VALID_CHANNEL = ['web', 'mobile', 'pos']

export async function GET(req) {
  if (!(await auth())) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })
  const sp = new URL(req.url).searchParams
  // part: filters
  const status = sp.get('status')
  const q = sp.get('q') || ''
  const sort = sp.get('sort') === 'total' ? 'total' : 'id'
  const dir = sp.get('dir') === 'asc' ? 'asc' : 'desc'
  const page = Math.max(1, Number(sp.get('page')) || 1)
  const where = {
    ...(status && status !== 'all' ? { status } : {}),
    ...(q ? { OR: [{ orderNumber: { contains: q } }, { customer: { contains: q } }, { channel: { contains: q } }] } : {}),
  }
  // /part
  const [data, total] = await Promise.all([
    prisma.order.findMany({ where, orderBy: { [sort]: dir }, skip: (page - 1) * 10, take: 10 }),
    prisma.order.count({ where }),
  ])
  return NextResponse.json({ data, total, page, last_page: Math.max(1, Math.ceil(total / 10)) })
}

export async function POST(req) {
  if (!(await auth())) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })
  const body = await req.json()
  if (!body.order_number || !body.customer || typeof Number(body.total) !== 'number' || Number(body.total) < 0) {
    return NextResponse.json({ message: 'Validation failed' }, { status: 422 })
  }
  const status = VALID_STATUS.includes(body.status) ? body.status : 'pending'
  const channel = VALID_CHANNEL.includes(body.channel) ? body.channel : 'web'
  const order = await prisma.order.create({
    data: { orderNumber: String(body.order_number), customer: String(body.customer), total: Number(body.total), status, channel },
  })
  return NextResponse.json(order, { status: 201 })
}
