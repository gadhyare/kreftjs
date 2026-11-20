import { categoryOptions } from '@/lib/categories'
import CategoryForm from '../category-form'

export default async function NewCategoryPage() {
  return <CategoryForm parents={await categoryOptions()} />
}
