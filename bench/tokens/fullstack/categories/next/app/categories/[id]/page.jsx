import Link from 'next/link'
import { notFound } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import DeleteButton from '../delete-button'

// one category, its parent and its subcategories
export default async function CategoryPage({ params }) {
  const { id } = await params
  const category = await prisma.category.findUnique({ where: { id: Number(id) }, include: { parent: true, children: true } })
  if (!category) notFound()
  return (
    <>
      <h1>{category.name}</h1>
      <dl>
        <dt>Slug</dt><dd>{category.slug}</dd>
        <dt>Status</dt><dd>{category.status}</dd>
        <dt>Parent</dt>
        <dd>
          {category.parent ? <Link href={`/categories/${category.parent.id}`}>{category.parent.name}</Link> : 'None'}
        </dd>
        <dt>Description</dt><dd>{category.description || '—'}</dd>
        <dt>Created</dt><dd>{category.createdAt.toLocaleDateString()}</dd>
      </dl>
      <h2>Subcategories</h2>
      <ul>
        {category.children.map((child) => (
          <li key={child.id}><Link href={`/categories/${child.id}`}>{child.name}</Link></li>
        ))}
        {category.children.length === 0 && <li>None</li>}
      </ul>
      <Link href={`/categories/${category.id}/edit`}>Edit</Link>
      <DeleteButton id={category.id} name={category.name} redirectTo="/categories" />
    </>
  )
}
