import path from 'node:path'
import { PrismaClient } from '@prisma/client'

if (!process.env.DATABASE_URL) {
  const absoluteDbPath = path.resolve(process.cwd(), 'prisma/dev.db')
  process.env.DATABASE_URL = `file:${absoluteDbPath}`
}

const globalForPrisma = globalThis as unknown as {
  prismaInstance?: PrismaClient
}

export const prisma = globalForPrisma.prismaInstance ?? new PrismaClient()

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prismaInstance = prisma
}
