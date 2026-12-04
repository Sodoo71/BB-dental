import { db } from "./db";

export type BomRule = {
  serviceId?: string;
  serviceCategory?: string;
  itemKeyword: string;
  quantity: number; // Positive quantity to deduct
};

// Default dental clinic BOM presets for common procedures
export const DEFAULT_BOM_PRESETS: BomRule[] = [
  // Filling / Restoration
  { serviceCategory: "Нөхөн сэргээх", itemKeyword: "композит", quantity: 1 },
  { serviceCategory: "Нөхөн сэргээх", itemKeyword: "бонд", quantity: 1 },
  // Endodontics (Root canal)
  { serviceCategory: "Сувгийн эмчилгээ", itemKeyword: "гуттаперч", quantity: 1 },
  { serviceCategory: "Сувгийн эмчилгээ", itemKeyword: "сийлер", quantity: 1 },
  // Surgery / Extraction
  { serviceCategory: "Мэс засал", itemKeyword: "анестези", quantity: 1 },
  { serviceCategory: "Мэс засал", itemKeyword: "марль", quantity: 1 },
  // Preventive / Cleaning
  { serviceCategory: "Урьдчилан сэргийлэх", itemKeyword: "паст", quantity: 1 },
  { serviceCategory: "Урьдчилан сэргийлэх", itemKeyword: "сойз", quantity: 1 },
];

/**
 * Automatically consumes inventory materials for a recorded treatment.
 */
export async function autoConsumeTreatmentBOM(
  treatmentId: string,
  serviceId: string,
  createdById: string,
) {
  try {
    const service = await db.service.findUnique({
      where: { id: serviceId },
      select: { id: true, name: true, category: true },
    });
    if (!service) return;

    // Check custom clinic settings for configured BOM mappings
    let rules: BomRule[] = [];
    const customSetting = await db.setting.findUnique({
      where: { key: "bom_mappings" },
    });
    if (customSetting?.value) {
      try {
        rules = JSON.parse(customSetting.value) as BomRule[];
      } catch {
        rules = [];
      }
    }

    if (!rules.length) {
      // Use defaults matching service category or service name
      rules = DEFAULT_BOM_PRESETS.filter(
        (r) =>
          r.serviceCategory === service.category ||
          (r.serviceId && r.serviceId === service.id) ||
          service.name.toLowerCase().includes(r.itemKeyword.toLowerCase()),
      );
    } else {
      rules = rules.filter(
        (r) =>
          (r.serviceId && r.serviceId === service.id) ||
          (r.serviceCategory && r.serviceCategory === service.category),
      );
    }

    if (!rules.length) {
      // Fallback matching by keyword in service name
      const sName = service.name.toLowerCase();
      if (sName.includes("пломб") || sName.includes("ломбо") || sName.includes("цоорол")) {
        rules.push({ itemKeyword: "композит", quantity: 1 });
      } else if (sName.includes("суваг") || sName.includes("эндо")) {
        rules.push({ itemKeyword: "гуттаперч", quantity: 1 });
      } else if (sName.includes("авах") || sName.includes("авалт")) {
        rules.push({ itemKeyword: "анестези", quantity: 1 });
      } else if (sName.includes("түүш") || sName.includes("өнгөлгөө") || sName.includes("цэвэрлэгээ")) {
        rules.push({ itemKeyword: "паст", quantity: 1 });
      }
    }

    // Match inventory items and execute deduction
    for (const rule of rules) {
      const item = await db.inventoryItem.findFirst({
        where: {
          active: true,
          OR: [
            { name: { contains: rule.itemKeyword, mode: "insensitive" } },
            { sku: { contains: rule.itemKeyword, mode: "insensitive" } },
          ],
        },
      });

      if (!item || item.quantity <= 0) continue;

      const deductAmount = Math.min(item.quantity, Math.max(1, rule.quantity));
      const reason = `BOM авто-зарцуулалт: ${service.name} (Эмчилгээ: ${treatmentId.slice(0, 8)})`;

      await db.$transaction(async (tx) => {
        await tx.inventoryItem.update({
          where: { id: item.id },
          data: { quantity: { decrement: deductAmount } },
        });

        await tx.stockMovement.create({
          data: {
            itemId: item.id,
            quantity: -deductAmount,
            reason,
            createdById,
          },
        });
      });
    }
  } catch (err) {
    // Non-blocking for treatment completion
    console.error("BOM consumption failed:", err);
  }
}
