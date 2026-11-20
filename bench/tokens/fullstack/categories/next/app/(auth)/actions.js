'use server'
import bcrypt from 'bcryptjs'
import { AuthError } from 'next-auth'
import { z } from 'zod'
import { signIn, signOut } from '@/auth'
import { prisma } from '@/lib/prisma'

const registerSchema = z
  .object({
    name: z.string().trim().min(1, 'The name is required.').max(255),
    email: z.string().trim().toLowerCase().email().max(255),
    password: z.string().min(8, 'The password must be at least 8 characters.'),
    passwordConfirmation: z.string(),
  })
  .refine((d) => d.password === d.passwordConfirmation, { message: 'The password confirmation does not match.', path: ['password'] })

export async function register(state, formData) {
  const values = Object.fromEntries(formData)
  const result = registerSchema.safeParse(values)
  if (!result.success) return { values, errors: result.error.flatten().fieldErrors }
  const { name, email, password } = result.data
  if (await prisma.user.findUnique({ where: { email } })) return { values, errors: { email: ['The email has already been taken.'] } }
  await prisma.user.create({ data: { name, email, password: await bcrypt.hash(password, 10) } })
  await signIn('credentials', { email, password, redirectTo: '/dashboard' })
}

export async function login(state, formData) {
  try {
    await signIn('credentials', { email: formData.get('email'), password: formData.get('password'), redirectTo: '/dashboard' })
  } catch (error) {
    if (error instanceof AuthError) return { email: formData.get('email'), message: 'These credentials do not match our records.' }
    throw error
  }
}

export async function logout() {
  await signOut({ redirectTo: '/login' })
}
