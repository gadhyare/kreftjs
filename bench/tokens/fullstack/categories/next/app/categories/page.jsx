import Link from 'next/link'
import { categoryOptions, listCategories } from '@/lib/categories'
import DeleteButton from './delete-button'
// part: filters
import Filters from './filters'
// /part

export default async function CategoriesPage({ searchParams }) {
  const params = await searchParams
  const list = await listCategories(params)
  // part: filters
  const parents = await categoryOptions()
  // /part
  return (
    <>
      <h1>Categories</h1>
      <Link href="/categories/new">New category</Link>
      {/* part: filters */}
      <Filters parents={parents} />
      {/* /part */}
      <table>
        <thead>
          <tr><th>Name</th><th>Parent</th><th>Status</th><th></th></tr>
        </thead>
        <tbody>
          {list.data.map((category) => (
            <tr key={category.id}>
              <td><Link href={`/categories/${category.id}`}>{category.name}</Link></td>
              <td>{category.parent?.name ?? '—'}</td>
              <td>{category.status}</td>
              <td>
                <Link href={`/categories/${category.id}/edit`}>Edit</Link>
                <DeleteButton id={category.id} name={category.name} />
              </td>
            </tr>
          ))}
          {list.data.length === 0 && (
            <tr><td colSpan={4}>No categories match.</td></tr>
          )}
        </tbody>
      </table>
      {/* part: filters */}
      <p>
        {list.page > 1 && <Link href={{ query: { ...params, page: list.page - 1 } }}>Previous</Link>}
        {' '}Page {list.page} of {list.lastPage} ({list.total} categories){' '}
        {list.page < list.lastPage && <Link href={{ query: { ...params, page: list.page + 1 } }}>Next</Link>}
      </p>
      {/* /part */}
    </>
  )
}
