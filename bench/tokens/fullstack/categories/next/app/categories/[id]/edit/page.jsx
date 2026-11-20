import { notFound } from 'next/navigation'
import { categoryOptions } from '@/lib/categories'
import { prisma } from '@/lib/prisma'
import CategoryForm from '../../category-form'

export default async function EditCategoryPage({ params }) {
  const id = Number((await params).id)
  const [category, parents] = await Promise.all([prisma.category.findUnique({ where: { id } }), categoryOptions()])
  if (!category) notFound()
  return <CategoryForm category={category} parents={parents.filter((p) => p.id !== id)} />
}
