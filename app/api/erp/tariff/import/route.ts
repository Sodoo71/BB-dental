import { requireUser, audit } from "@/lib/auth";
import { db } from "@/lib/db";
import { ApiError, json, safe, sameOrigin } from "@/lib/http";
import ExcelJS from "exceljs";

export async function POST(req: Request) {
  return safe(async () => {
    sameOrigin(req);
    const user = await requireUser(["ADMIN"]);

    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    if (!file) {
      throw new ApiError(400, "Excel файл (.xlsx) сонгоно уу.");
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(buffer as unknown as ArrayBuffer);

    const sheet = book.worksheets[0];
    if (!sheet) {
      throw new ApiError(400, "Excel хуудас хоосон байна.");
    }

    let updatedCount = 0;

    for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber++) {
      const row = sheet.getRow(rowNumber);
      const idRaw = String(row.getCell(1).value || "").trim();
      const category = String(row.getCell(2).value || "").trim();
      const name = String(row.getCell(3).value || "").trim();
      const priceRaw = Number(row.getCell(4).value) || 0;
      const durationRaw = Number(row.getCell(5).value) || 30;
      const activeRaw = String(row.getCell(6).value || "").toLowerCase();
      const active = !["үгүй", "no", "false", "0"].includes(activeRaw);

      if (!name) continue;

      const price = Math.max(0, Math.round(priceRaw));
      const duration = Math.max(5, Math.min(480, Math.round(durationRaw)));

      // If valid UUID id provided and exists
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idRaw);

      if (isUuid) {
        const existing = await db.service.findUnique({ where: { id: idRaw } });
        if (existing) {
          await db.service.update({
            where: { id: idRaw },
            data: {
              name,
              category: category || existing.category,
              price,
              duration,
              active,
            },
          });
          updatedCount++;
          continue;
        }
      }

      // Match by name
      const byName = await db.service.findFirst({
        where: { name: { equals: name, mode: "insensitive" } },
      });

      if (byName) {
        await db.service.update({
          where: { id: byName.id },
          data: {
            category: category || byName.category,
            price,
            duration,
            active,
          },
        });
        updatedCount++;
      } else {
        await db.service.create({
          data: {
            name,
            category: category || "Бусад үйлчилгээ",
            price,
            duration,
            active,
          },
        });
        updatedCount++;
      }
    }

    await audit(user, "TARIFF_EXCEL_IMPORTED", "service", `${updatedCount} items`);

    return json({
      success: true,
      count: updatedCount,
      message: `${updatedCount} үйлчилгээний үнийн тариф амжилттай шинэчлэгдлээ.`,
    });
  });
}
