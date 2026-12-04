import { z } from "zod";

/**
 * Home-page featured services: a JSON array of up to 12 service ids in
 * display order. `strict` throws on bad input (admin save); otherwise an
 * invalid stored value reads as an empty list.
 */
export function parseFeaturedServiceIds(value?: string | null, strict = false) {
  if (!value) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    if (strict) throw new Error("Гол үйлчилгээний жагсаалт буруу байна.");
    return [];
  }
  const result = z.array(z.string().uuid()).max(12).safeParse(parsed);
  if (!result.success) {
    if (strict) throw new Error("Гол үйлчилгээ 12 хүртэл, зөв ID-тай байна.");
    return [];
  }
  return [...new Set(result.data)];
}

/** Featured services in the chosen order; falls back to the first ones. */
export function pickFeaturedServices<T extends { id?: string }>(
  services: readonly T[],
  featuredIds: readonly string[],
  fallback = 6,
) {
  const chosen = featuredIds
    .map((id) => services.find((s) => s.id === id))
    .filter((s): s is T => Boolean(s));
  return chosen.length ? chosen : services.slice(0, fallback);
}
