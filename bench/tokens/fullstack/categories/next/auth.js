import bcrypt from 'bcryptjs'
import NextAuth from 'next-auth'
import Credentials from 'next-auth/providers/credentials'
import { prisma } from '@/lib/prisma'

// Auth.js (NextAuth v5): email and password, the session in a signed cookie (JWT)
export const { handlers, auth, signIn, signOut } = NextAuth({
  pages: { signIn: '/login' },
  providers: [
    Credentials({
      async authorize({ email, password }) {
        const user = await prisma.user.findUnique({ where: { email: String(email) } })
        if (!user || !(await bcrypt.compare(String(password), user.password))) return null
        return { id: String(user.id), name: user.name, email: user.email }
      },
    }),
  ],
  callbacks: {
    // middleware.js asks this: a signed-out visitor goes to /login, or gets a 401 from the API
    authorized({ auth, request }) {
      if (auth) return true
      if (request.nextUrl.pathname.startsWith('/api/')) return Response.json({ message: 'Unauthenticated.' }, { status: 401 })
      return false
    },
  },
})
