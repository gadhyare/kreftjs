'use client'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'

// new and edit: the API checks the fields; a 422 shows each message under its field
export default function CategoryForm({ category, parents }) {
  const router = useRouter()
  const [form, setForm] = useState({
    name: category?.name ?? '',
    slug: category?.slug ?? '',
    status: category?.status ?? 'active',
    parentId: category?.parentId ?? '',
    description: category?.description ?? '',
  })
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const field = (key) => ({ value: form[key], onChange: (e) => setForm({ ...form, [key]: e.target.value }) })

  async function save(event) {
    event.preventDefault()
    setBusy(true)
    const res = await fetch(category ? `/api/categories/${category.id}` : '/api/categories', {
      method: category ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    })
    const body = await res.json()
    setBusy(false)
    if (!res.ok) return setErrors(body.errors ?? {})
    router.push(`/categories/${body.id}`)
  }

  return (
    <>
      <h1>{category ? 'Edit category' : 'New category'}</h1>
      <form onSubmit={save}>
        <label>Name <input {...field('name')} /></label>
        <small>{errors.name?.[0]}</small>
        <label>Slug <input {...field('slug')} placeholder="Made from the name when empty" /></label>
        <small>{errors.slug?.[0]}</small>
        <label>
          Parent
          <select {...field('parentId')}>
            <option value="">None</option>
            {parents.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </label>
        <small>{errors.parentId?.[0]}</small>
        <label>
          Status
          <select {...field('status')}>
            <option value="active">Active</option>
            <option value="hidden">Hidden</option>
          </select>
        </label>
        <small>{errors.status?.[0]}</small>
        <label>Description <textarea {...field('description')} /></label>
        <small>{errors.description?.[0]}</small>
        <button disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        <Link href={category ? `/categories/${category.id}` : '/categories'}>Cancel</Link>
      </form>
    </>
  )
}
