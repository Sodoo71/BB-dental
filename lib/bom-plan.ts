/**
 * BOM (Bill of Materials) pure helpers: validation of a service's material
 * list and the stock deduction plan for one recorded treatment. Pure.
 */
export type BomLine = { itemId: string; quantity: number };
export type StockLine = { id: string; name: string; quantity: number; active: boolean };
export type Deduction = { itemId: string; name: string; deduct: number; short: number };

export const BOM_MAX_LINES = 50;
export const BOM_MAX_QTY = 1000;

/** Problems with a material list, in Mongolian; empty when valid. */
export function bomProblems(lines: readonly BomLine[]) {
  const problems: string[] = [];
  if (lines.length > BOM_MAX_LINES) problems.push(`Нэг үйлчилгээнд ${BOM_MAX_LINES}-аас олон материал оруулах боломжгүй.`);
  const seen = new Set<string>();
  for (const line of lines) {
    if (seen.has(line.itemId)) problems.push("Нэг материалыг хоёр удаа оруулсан байна.");
    seen.add(line.itemId);
    if (!Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > BOM_MAX_QTY)
      problems.push(`Тоо ширхэг 1–${BOM_MAX_QTY} бүхэл тоо байна.`);
  }
  return [...new Set(problems)];
}

/**
 * What to take from stock for one treatment: the configured quantity, never
 * below zero stock. `short` is how much was missing (shown in the movement).
 * Inactive or missing items are skipped.
 */
export function planDeduction(lines: readonly BomLine[], stock: readonly StockLine[]): Deduction[] {
  const byId = new Map(stock.map((s) => [s.id, s]));
  const plan: Deduction[] = [];
  for (const line of lines) {
    const item = byId.get(line.itemId);
    if (!item || !item.active) continue;
    const available = Math.max(0, item.quantity);
    const deduct = Math.min(available, line.quantity);
    const short = line.quantity - deduct;
    if (deduct > 0 || short > 0) plan.push({ itemId: item.id, name: item.name, deduct, short });
  }
  return plan;
}
