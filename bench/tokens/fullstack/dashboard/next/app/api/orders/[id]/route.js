import { NextResponse } from 'next/server'
import { auth } from '../../../../auth'
import { prisma } from '../../../../lib/prisma'

export async function PATCH(req, { params }) {
  if (!(await auth())) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })
  const { status } = await req.json()
  if (!['paid', 'pending', 'refunded'].includes(status)) return NextResponse.json({ message: 'Invalid status' }, { status: 422 })
  const order = await prisma.order.update({ where: { id: Number(params.id) }, data: { status } })
  return NextResponse.json(order)
}

export async function DELETE(_req, { params }) {
  if (!(await auth())) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })
  await prisma.order.delete({ where: { id: Number(params.id) } })
  return NextResponse.json({ ok: true })
}
