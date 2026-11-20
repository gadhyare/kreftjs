import { z } from 'zod'

const schema = z
  .object({
    name: z.string().trim().min(1, 'The name is required.').max(255),
    email: z.string().trim().toLowerCase().email().max(255),
    password: z.string().min(8, 'The password must be at least 8 characters.'),
    passwordConfirmation: z.string(),
  })
  .refine((d) => d.password === d.passwordConfirmation, { message: 'The password confirmation does not match.', path: ['password'] })

// POST /api/auth/register: make the account and sign it in
export default defineEventHandler(async (event) => {
  const result = await readValidatedBody(event, schema.safeParse)
  if (!result.success) throw createError({ statusCode: 422, data: { errors: result.error.flatten().fieldErrors } })
  const { name, email, password } = result.data
  if (await prisma.user.findUnique({ where: { email } })) {
    throw createError({ statusCode: 422, data: { errors: { email: ['The email has already been taken.'] } } })
  }
  const user = await prisma.user.create({ data: { name, email, password: await hashPassword(password) } })
  await setUserSession(event, { user: { id: user.id, name: user.name } })
  return {}
})
