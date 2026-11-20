// POST /api/auth/login
export default defineEventHandler(async (event) => {
  const { email, password } = await readBody(event)
  const user = await prisma.user.findUnique({ where: { email: String(email) } })
  if (!user || !(await verifyPassword(user.password, String(password)))) {
    throw createError({ statusCode: 401, message: 'These credentials do not match our records.' })
  }
  await setUserSession(event, { user: { id: user.id, name: user.name } })
  return {}
})
