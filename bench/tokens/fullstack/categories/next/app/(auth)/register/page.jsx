'use client'
import Link from 'next/link'
import { useActionState } from 'react'
import { register } from '../actions'

export default function RegisterPage() {
  const [state, action, pending] = useActionState(register, undefined)
  return (
    <>
      <h1>Register</h1>
      <form action={action}>
        <label>Name <input name="name" defaultValue={state?.values.name} /></label>
        <small>{state?.errors.name?.[0]}</small>
        <label>Email <input type="email" name="email" defaultValue={state?.values.email} /></label>
        <small>{state?.errors.email?.[0]}</small>
        <label>Password <input type="password" name="password" /></label>
        <small>{state?.errors.password?.[0]}</small>
        <label>Confirm password <input type="password" name="passwordConfirmation" /></label>
        <button disabled={pending}>{pending ? 'Creating…' : 'Register'}</button>
      </form>
      <p>Have an account? <Link href="/login">Log in</Link></p>
    </>
  )
}
