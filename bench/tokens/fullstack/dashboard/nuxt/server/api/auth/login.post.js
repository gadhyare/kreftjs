import bcrypt from 'bcryptjs'
import { prisma } from '../../utils/prisma'

export default defineEventHandler(async (event) => {
  const { email, password } = await readBody(event)
  const user = await prisma.user.findUnique({ where: { email: String(email || '') } })
  if (!user || !(await bcrypt.compare(String(password || ''), user.password))) {
    throw createError({ statusCode: 401, statusMessage: 'Invalid credentials' })
  }
  await setUserSession(event, { user: { id: user.id, name: user.name, email: user.email } })
  return { ok: true }
})
