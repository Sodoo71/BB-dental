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
type ServiceRow = { categoryId?: string | null; category?: string; price: number; active?: boolean };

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
        minPrice: own.length ? Math.min(...own.map((s) => s.price)) : null,
      };
    })
    .filter((c) => c.count > 0)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
}
