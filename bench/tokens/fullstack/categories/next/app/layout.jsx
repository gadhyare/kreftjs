import Link from 'next/link'
// part: auth
import { auth } from '@/auth'
import { logout } from './(auth)/actions'
// /part

// every page sits in here: the menu, with who is signed in
export default async function RootLayout({ children }) {
  // part: auth
  const session = await auth()
  // /part
  return (
    <html lang="en">
      <body>
        <nav>
          <Link href="/dashboard">Dashboard</Link>
          <Link href="/categories">Categories</Link>
          {/* part: auth */}
          {session ? (
            <>
              <span>{session.user.name}</span>
              <form action={logout}>
                <button>Log out</button>
              </form>
            </>
          ) : (
            <>
              <Link href="/login">Log in</Link>
              <Link href="/register">Register</Link>
            </>
          )}
          {/* /part */}
        </nav>
        <main>{children}</main>
      </body>
    </html>
  )
}
