import { PrismaClient } from '@prisma/client'
import { categoryFactory } from './factories/category.js'

// five top categories with three under each. npx prisma db seed
const prisma = new PrismaClient()

for (let i = 0; i < 5; i++) {
  const parent = await prisma.category.create({ data: categoryFactory() })
  await prisma.category.createMany({ data: Array.from({ length: 3 }, () => categoryFactory({ parentId: parent.id })) })
}
await prisma.$disconnect()
