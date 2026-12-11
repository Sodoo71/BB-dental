/**
 * Public category cards: active categories with at least one active service,
 * their «-аас эхлэн» (lowest active price) and service count, in CMS order.
 * Pure (client + server).
 */
export type CategoryRow = {
  id: string;
  name: string;
  description: string;
  icon: string;
  imageUrl: string;
  sortOrder: number;
  active: boolean;
};
type ServiceRow = { categoryId?: string | null; category?: string; price?: number | null; active?: boolean };

export function categorySummaries<C extends CategoryRow>(categories: readonly C[], services: readonly ServiceRow[]) {
  return categories
    .filter((c) => c.active)
    .map((c) => {
      const own = services.filter(
        (s) => s.active !== false && (s.categoryId ? s.categoryId === c.id : s.category?.trim() === c.name),
      );
      return {
        ...c,
        count: own.length,
        // Public catalog no longer sends prices; minPrice is null then.
        minPrice: own.some((s) => typeof s.price === "number")
          ? Math.min(...own.flatMap((s) => (typeof s.price === "number" ? [s.price] : [])))
          : null,
      };
    })
    .filter((c) => c.count > 0)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
}

/**
 * Categories derived from Service.category text, in first-seen service order.
 * Used when the ServiceCategory table is not migrated yet, so the public home
 * still shows category cards instead of failing.
 */
export function categoriesFromServices(services: readonly { category?: string | null }[]): CategoryRow[] {
  const names: string[] = [];
  for (const s of services) {
    const name = (s.category || "").trim();
    if (name && !names.includes(name)) names.push(name);
  }
  return names.map((name, i) => ({
    id: `name:${name}`,
    name,
    description: "",
    icon: "",
    imageUrl: "",
    sortOrder: i,
    active: true,
  }));
}

/**
 * Display name for a category: ALL-CAPS names from the price list
 * («ХҮҮХЭД (0–12 НАС)») read better in sentence case («Хүүхэд (0–12 нас)»).
 * Mixed-case names the admin typed are shown as they are.
 */
export function displayCategoryName(name: string) {
  const clean = name.trim();
  if (!clean || clean !== clean.toLocaleUpperCase("mn") || clean === clean.toLocaleLowerCase("mn")) return clean;
  const lower = clean.toLocaleLowerCase("mn");
  return lower.charAt(0).toLocaleUpperCase("mn") + lower.slice(1);
}

/**
 * Short public summary of a category's services: the group before « — »
 * («Сувгийн эмчилгээ — Их араа» → «Сувгийн эмчилгээ»), without «(1 шүд)»-style
 * counts, de-duplicated in order. 79 price-list rows become a few plain lines.
 */
export function summarizeServiceNames(names: readonly string[]) {
  const out: string[] = [];
  for (const raw of names) {
    const head = raw.split(" — ")[0] ?? "";
    const clean = head.replace(/\s*\((?:\d+|бүх)\s*шүд\)\s*$/i, "").trim();
    if (clean && !out.includes(clean)) out.push(clean);
  }
  return out;
}
