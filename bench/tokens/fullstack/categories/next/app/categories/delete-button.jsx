'use client'
import { useRouter } from 'next/navigation'

export default function DeleteButton({ id, name, redirectTo }) {
  const router = useRouter()

  async function remove() {
    if (!confirm(`Delete ${name}?`)) return
    await fetch(`/api/categories/${id}`, { method: 'DELETE' })
    if (redirectTo) router.push(redirectTo)
    else router.refresh()
  }

  return <button onClick={remove}>Delete</button>
}
