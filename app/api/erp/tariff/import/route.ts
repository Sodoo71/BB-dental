import { requireUser, audit } from "@/lib/auth";
import { db } from "@/lib/db";
import { ApiError, json, safe, sameOrigin } from "@/lib/http";
import { permitRoles, requireApiModule } from "@/lib/permissions";
import {
  TARIFF_MAX_BYTES,
  TARIFF_MAX_ROWS,
  parseTariffRows,
} from "@/lib/tariff-import";
import ExcelJS from "exceljs";
import { categoryIdFor } from "@/lib/service-category-sync";

function cellValue(value: ExcelJS.CellValue): unknown {
  if (value && typeof value === "object") {
    if ("result" in value) return value.result;
    if ("text" in value) return value.text;
    if ("richText" in value)
      return value.richText.map((part) => part.text).join("");
  }
  return value;
}

export async function POST(req: Request) {
  return safe(async () => {
    sameOrigin(req);
    const user = await requireUser();
    requireApiModule(user, "erp", "services");
    permitRoles(user, ["ADMIN"], "erp", "services");

    const declared = Number(req.headers.get("content-length") || 0);
    if (declared > TARIFF_MAX_BYTES + 64 * 1024)
      throw new ApiError(413, "Файл 2MB-аас их байна.");
    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File))
      throw new ApiError(400, "Excel файл (.xlsx) сонгоно уу.");
    if (file.size > TARIFF_MAX_BYTES)
      throw new ApiError(413, "Файл 2MB-аас их байна.");
    if (!/\.xlsx$/i.test(file.name))
      throw new ApiError(400, "Зөвхөн .xlsx файл оруулна уу.");

    const book = new ExcelJS.Workbook();
    try {
      await book.xlsx.load((await file.arrayBuffer()) as ArrayBuffer);
    } catch {
      throw new ApiError(400, "Excel файлыг уншиж чадсангүй.");
    }
    const sheet = book.worksheets[0];
    if (!sheet) throw new ApiError(400, "Excel хуудас хоосон байна.");
    if (sheet.rowCount - 1 > TARIFF_MAX_ROWS)
      throw new ApiError(400, `Мөрийн тоо ${TARIFF_MAX_ROWS}-аас хэтэрсэн байна.`);

    const rows: unknown[][] = [];
    for (let r = 2; r <= sheet.rowCount; r++) {
      const row = sheet.getRow(r);
      rows.push([1, 2, 3, 4, 5, 6].map((c) => cellValue(row.getCell(c).value)));
    }
    const { items, errors } = parseTariffRows(rows);
    if (errors.length)
      throw new ApiError(400, errors.slice(0, 10).join(" "));

    // All writes succeed or none do.
    const count = await db.$transaction(
      async (tx) => {
        let updated = 0;
        for (const item of items) {
          const existing =
            (item.id
              ? await tx.service.findUnique({ where: { id: item.id } })
              : null) ||
            (await tx.service.findFirst({
              where: { name: { equals: item.name, mode: "insensitive" } },
            }));
          if (existing) {
            await tx.service.update({
              where: { id: existing.id },
              data: {
                name: item.name,
                category: item.category || existing.category,
                categoryId: await categoryIdFor(tx, item.category || existing.category),
                price: item.price,
                active: item.active,
                ...(item.duration !== undefined
                  ? { duration: item.duration }
                  : {}),
              },
            });
          } else {
            await tx.service.create({
              data: {
                name: item.name,
                category: item.category || "Бусад үйлчилгээ",
                categoryId: await categoryIdFor(tx, item.category || "Бусад үйлчилгээ"),
                price: item.price,
                active: item.active,
                duration: item.duration ?? 30,
              },
            });
          }
          updated++;
        }
        return updated;
      },
      { timeout: 60_000 },
    );

    await audit(user, "TARIFF_EXCEL_IMPORTED", "service", `${count} items`);
    return json({
      success: true,
      count,
      message: `${count} үйлчилгээний үнийн тариф амжилттай шинэчлэгдлээ.`,
    });
  });
}
