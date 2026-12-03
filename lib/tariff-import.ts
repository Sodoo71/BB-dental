export const TARIFF_MAX_BYTES = 2 * 1024 * 1024; // 2 MB
export const TARIFF_MAX_ROWS = 1000;

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type TariffRow = {
  row: number;
  id?: string;
  category: string;
  name: string;
  price: number;
  /** undefined = column empty → keep existing duration (new rows default 30). */
  duration?: number;
  active: boolean;
};

/** Service duration rule shared by import, admin forms and API validation. */
export function validDuration(value: number) {
  return Number.isInteger(value) && value >= 5 && value <= 480 && value % 5 === 0;
}

/**
 * Parses spreadsheet rows (already read as plain cell values, header row
 * excluded). Never guesses values: invalid rows are reported, not fixed.
 */
export function parseTariffRows(rows: readonly (readonly unknown[])[]) {
  if (rows.length > TARIFF_MAX_ROWS)
    return {
      items: [] as TariffRow[],
      errors: [`Мөрийн тоо ${TARIFF_MAX_ROWS}-аас хэтэрсэн байна.`],
    };
  const items: TariffRow[] = [];
  const errors: string[] = [];
  rows.forEach((cells, index) => {
    const row = index + 2; // spreadsheet row number (header is row 1)
    const text = (i: number) => String(cells[i] ?? "").trim();
    const name = text(2);
    if (!name) return;
    if (name.length > 200) errors.push(`${row}-р мөр: нэр хэт урт.`);
    const idRaw = text(0);
    const priceText = text(3);
    const price = Number(priceText);
    if (!priceText || !Number.isFinite(price) || price < 0 || price > 100_000_000)
      errors.push(`${row}-р мөр: үнэ буруу байна.`);
    const durationText = text(4);
    let duration: number | undefined;
    if (durationText) {
      duration = Number(durationText);
      if (!validDuration(duration))
        errors.push(
          `${row}-р мөр: хугацаа 5–480 минут, 5-д хуваагддаг байх ёстой.`,
        );
    }
    const activeRaw = text(5).toLowerCase();
    items.push({
      row,
      id: UUID.test(idRaw) ? idRaw : undefined,
      category: text(1).slice(0, 100),
      name: name.slice(0, 200),
      price: Math.round(price),
      duration,
      active: !["үгүй", "no", "false", "0"].includes(activeRaw),
    });
  });
  return { items, errors };
}
