import type { Prisma } from "@/app/generated/prisma/client";

/** Category id for a service's category text, creating the category if new. */
export async function categoryIdFor(tx: Prisma.TransactionClient, name: string) {
  const clean = name.trim().slice(0, 100);
  if (!clean) return null;
  const existing = await tx.serviceCategory.findUnique({ where: { name: clean }, select: { id: true } });
  if (existing) return existing.id;
  const last = await tx.serviceCategory.aggregate({ _max: { sortOrder: true } });
  const created = await tx.serviceCategory.create({
    data: { name: clean, sortOrder: (last._max.sortOrder ?? -1) + 1 },
    select: { id: true },
  });
  return created.id;
}
