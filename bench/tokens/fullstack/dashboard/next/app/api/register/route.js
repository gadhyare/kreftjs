import { NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { prisma } from '../../../lib/prisma'

export async function POST(req) {
  const { name, email, password } = await req.json()
  if (!name || !email || !password) return NextResponse.json({ message: 'Invalid input' }, { status: 422 })
  const hash = await bcrypt.hash(password, 10)
  const user = await prisma.user.create({ data: { name, email, password: hash } })
  return NextResponse.json({ id: user.id, name: user.name, email: user.email }, { status: 201 })
}
