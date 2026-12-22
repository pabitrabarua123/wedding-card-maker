import type { Prisma } from "@prisma/client"
import { prisma } from "./prisma"

export async function freeLifetimeLimit(db: Prisma.TransactionClient = prisma) {
  const settings = await db.aISettings.findUniqueOrThrow({ where: { id: "global" } })
  return settings.freeLifetimeLimit
}
