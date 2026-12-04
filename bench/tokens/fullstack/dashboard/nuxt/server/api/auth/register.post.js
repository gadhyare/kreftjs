import bcrypt from 'bcryptjs'
import { prisma } from '../../utils/prisma'

export default defineEventHandler(async (event) => {
  const { name, email, password } = await readBody(event)
  if (!name || !email || !password) throw createError({ statusCode: 422, statusMessage: 'Invalid input' })
  const hash = await bcrypt.hash(password, 10)
  const user = await prisma.user.create({ data: { name, email, password: hash } })
  await setUserSession(event, { user: { id: user.id, name: user.name, email: user.email } })
  return { ok: true }
})
