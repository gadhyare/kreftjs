import { PrismaClient } from '@prisma/client'

// server/utils is imported by itself in every server file
export const prisma = new PrismaClient()
