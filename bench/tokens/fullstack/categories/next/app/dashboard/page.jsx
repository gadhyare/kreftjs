import { auth } from '@/auth'

// only for signed-in users: middleware.js
export default async function DashboardPage() {
  const session = await auth()
  return (
    <>
      <h1>Dashboard</h1>
      <p>Hello, {session.user.name}. You are signed in.</p>
    </>
  )
}
