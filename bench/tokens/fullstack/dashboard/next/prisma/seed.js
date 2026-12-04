import { PrismaClient } from '@prisma/client'
import { makeOrder } from './factories/order.js'

const prisma = new PrismaClient()
async function main() {
  for (let i = 0; i < 24; i++) await prisma.order.create({ data: makeOrder() })
}
main().finally(() => prisma.$disconnect())
