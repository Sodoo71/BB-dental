import { Prisma } from "@/app/generated/prisma/client";
import { db } from "./db";
import { planDeduction, type BomLine } from "./bom-plan";

/**
 * BOM storage and consumption. The ServiceMaterial table is read with raw SQL
 * so this works with the current generated client; it becomes active once the
 * 202612070001_service_materials migration has run.
 */
export type ServiceMaterialRow = { itemId: string; quantity: number; name: string; unit: string; stock: number };

export async function getServiceMaterials(serviceId: string): Promise<ServiceMaterialRow[]> {
  return db.$queryRaw<ServiceMaterialRow[]>`
    SELECT m."itemId", m."quantity", i."name", i."unit", i."quantity" AS "stock"
    FROM "ServiceMaterial" m JOIN "InventoryItem" i ON i."id" = m."itemId"
    WHERE m."serviceId" = ${serviceId}
    ORDER BY i."name"`;
}

/** Material counts per service (for list badges); empty map before migration. */
export async function materialCounts(): Promise<Map<string, number>> {
  try {
    const rows = await db.$queryRaw<{ serviceId: string; n: number }[]>`
      SELECT "serviceId", count(*)::int AS n FROM "ServiceMaterial" GROUP BY "serviceId"`;
    return new Map(rows.map((r) => [r.serviceId, r.n]));
  } catch {
    return new Map();
  }
}

/** Replace a service's material list in one transaction (2 statements). */
export async function replaceServiceMaterials(serviceId: string, lines: readonly BomLine[]) {
  const statements: Prisma.PrismaPromise<number>[] = [
    db.$executeRaw`DELETE FROM "ServiceMaterial" WHERE "serviceId" = ${serviceId}`,
  ];
  if (lines.length)
    statements.push(
      db.$executeRaw`INSERT INTO "ServiceMaterial" ("id", "serviceId", "itemId", "quantity") VALUES ${Prisma.join(
        lines.map((l) => Prisma.sql`(gen_random_uuid()::text, ${serviceId}, ${l.itemId}, ${l.quantity})`),
      )}`,
    );
  await db.$transaction(statements);
}

/**
 * Deduct the service's configured materials for a recorded treatment.
 * Nothing is guessed: a service without a BOM consumes nothing. Never blocks
 * saving the treatment.
 */
export async function autoConsumeTreatmentBOM(treatmentId: string, serviceId: string, createdById: string) {
  try {
    const lines = await db.$queryRaw<BomLine[]>`
      SELECT "itemId", "quantity" FROM "ServiceMaterial" WHERE "serviceId" = ${serviceId}`;
    if (!lines.length) return;
    const [service, stock] = await Promise.all([
      db.service.findUnique({ where: { id: serviceId }, select: { name: true } }),
      db.inventoryItem.findMany({
        where: { id: { in: lines.map((l) => l.itemId) } },
        select: { id: true, name: true, quantity: true, active: true },
      }),
    ]);
    const plan = planDeduction(lines, stock);
    if (!plan.length) return;
    const label = `BOM: ${service?.name ?? "үйлчилгээ"} (эмчилгээ ${treatmentId.slice(0, 8)})`;
    await db.$transaction(
      plan.flatMap((p) => [
        db.inventoryItem.update({ where: { id: p.itemId }, data: { quantity: { decrement: p.deduct } } }),
        db.stockMovement.create({
          data: {
            itemId: p.itemId,
            quantity: -p.deduct,
            reason: p.short > 0 ? `${label} · ${p.short} дутсан` : label,
            createdById,
          },
        }),
      ]),
    );
  } catch (err) {
    // Non-blocking for treatment completion (e.g. migration not run yet).
    console.error("BOM consumption failed:", err instanceof Error ? err.message : err);
  }
}
