import { faker } from '@faker-js/faker'
import slugify from 'slugify'

// prisma.category.create({ data: categoryFactory({ parentId: 1 }) })
export function categoryFactory(attributes = {}) {
  const name = faker.commerce.department()
  return {
    name,
    slug: `${slugify(name, { lower: true, strict: true })}-${faker.string.alphanumeric({ length: 6, casing: 'lower' })}`,
    description: faker.lorem.sentence(),
    status: faker.helpers.arrayElement(['active', 'active', 'hidden']),
    ...attributes,
  }
}
