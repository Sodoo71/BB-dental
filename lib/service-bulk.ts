/**
 * Admin «олныг нэг дор засах» for services: merge edits per service (a later
 * edit of the same service wins) and group services that get the same change,
 * so the server runs one `UPDATE … WHERE id IN (…)` per distinct change.
 * Pure.
 */
export type ServiceBulkItem = { id: string; duration?: number; active?: boolean };
export type ServiceBulkGroup = { ids: string[]; duration?: number; active?: boolean };

export function groupServiceBulkItems(items: readonly ServiceBulkItem[]): ServiceBulkGroup[] {
  const merged = new Map<string, { duration?: number; active?: boolean }>();
  for (const item of items) {
    const prev = merged.get(item.id) ?? {};
    merged.set(item.id, {
      duration: item.duration ?? prev.duration,
      active: item.active ?? prev.active,
    });
  }
  const groups = new Map<string, ServiceBulkGroup>();
  for (const [id, change] of merged) {
    if (change.duration === undefined && change.active === undefined) continue;
    const key = `${change.duration ?? ""}|${change.active ?? ""}`;
    const group = groups.get(key) ?? { ids: [], duration: change.duration, active: change.active };
    group.ids.push(id);
    groups.set(key, group);
  }
  return [...groups.values()];
}
