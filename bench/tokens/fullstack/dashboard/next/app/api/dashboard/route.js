import { NextResponse } from 'next/server'
import { auth } from '../../../auth'
import { prisma } from '../../../lib/prisma'

export async function GET() {
  if (!(await auth())) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })
  const all = await prisma.order.findMany({ orderBy: { id: 'asc' } })
  const revenue = all.filter((o) => o.status === 'paid').reduce((s, o) => s + Number(o.total), 0)
  const pending = all.filter((o) => o.status === 'pending').length
  const paid = all.filter((o) => o.status === 'paid').length
  const refunded = all.filter((o) => o.status === 'refunded').length
  return NextResponse.json({
    revenue: Number(revenue.toFixed(2)),
    orders: all.length,
    pending,
    conversionRate: all.length ? Math.round((paid / all.length) * 100) : 0,
    byStatus: { paid, pending, refunded },
    recent: all.slice(-5).reverse(),
  })
}
