// Shared Prisma client. In dev, Next.js hot-reloads server modules, which
// would otherwise create new PrismaClient instances on every reload and
// exhaust SQLite connection slots. The globalThis trick is the canonical
// Next.js + Prisma pattern.

import "dotenv/config";
import { PrismaClient } from "@/generated/prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
