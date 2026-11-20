'use client'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useState } from 'react'

// the filters live in the address: ?q=&status=&parentId=&sort=
export default function Filters({ parents }) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [q, setQ] = useState(searchParams.get('q') ?? '')

  function filter(key, value) {
    const params = new URLSearchParams(searchParams)
    if (value) params.set(key, value)
    else params.delete(key)
    params.delete('page')
    router.replace(`${pathname}?${params}`)
  }

  useEffect(() => {
    if (q === (searchParams.get('q') ?? '')) return
    const timer = setTimeout(() => filter('q', q), 300)
    return () => clearTimeout(timer)
  }, [q])

  return (
    <p>
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name" />
      <select value={searchParams.get('status') ?? ''} onChange={(e) => filter('status', e.target.value)}>
        <option value="">Any status</option>
        <option value="active">Active</option>
        <option value="hidden">Hidden</option>
      </select>
      <select value={searchParams.get('parentId') ?? ''} onChange={(e) => filter('parentId', e.target.value)}>
        <option value="">Any parent</option>
        <option value="none">No parent</option>
        {parents.map((p) => (
          <option key={p.id} value={p.id}>{p.name}</option>
        ))}
      </select>
      <select value={searchParams.get('sort') ?? 'newest'} onChange={(e) => filter('sort', e.target.value)}>
        <option value="newest">Newest</option>
        <option value="oldest">Oldest</option>
        <option value="name">Name A–Z</option>
        <option value="-name">Name Z–A</option>
      </select>
    </p>
  )
}
