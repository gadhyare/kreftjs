'use client'
import Link from 'next/link'
import { useActionState } from 'react'
import { login } from '../actions'

export default function LoginPage() {
  const [state, action, pending] = useActionState(login, undefined)
  return (
    <>
      <h1>Log in</h1>
      <form action={action}>
        <label>Email <input type="email" name="email" defaultValue={state?.email} /></label>
        <small>{state?.message}</small>
        <label>Password <input type="password" name="password" /></label>
        <button disabled={pending}>{pending ? 'Logging in…' : 'Log in'}</button>
      </form>
      <p>No account? <Link href="/register">Register</Link></p>
    </>
  )
}
