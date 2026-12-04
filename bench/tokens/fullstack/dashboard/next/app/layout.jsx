import Link from 'next/link'
import { signOut } from '../auth'

export default function RootLayout({ children }) {
  return (
    <html>
      <body>
        <header>
          <Link href="/">Dashboard</Link>
          <form action={async () => { 'use server'; await signOut({ redirectTo: '/login' }) }}>
            <button type="submit">Sign out</button>
          </form>
        </header>
        <main>{children}</main>
      </body>
    </html>
  )
}
