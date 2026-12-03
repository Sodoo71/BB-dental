/**
 * Display URL for an uploaded Cloudinary image with automatic format and
 * quality (`f_auto,q_auto`) and an optional resize. Stored URLs stay
 * untouched; non-Cloudinary sources (local fallbacks) are returned as-is.
 * Client-safe: no server imports.
 */
export function cloudinaryUrl(
  src: string | null | undefined,
  options: { width?: number; height?: number; crop?: "fill" | "limit" | "fit" } = {},
) {
  if (!src) return "";
  let url: URL;
  try {
    url = new URL(src);
  } catch {
    return src;
  }
  const marker = "/image/upload/";
  const index = url.pathname.indexOf(marker);
  if (url.hostname !== "res.cloudinary.com" || index < 0) return src;
  const parts = ["f_auto", "q_auto"];
  const dpr = (n: number) => Math.min(4000, Math.round(n));
  if (options.width || options.height) {
    parts.push(`c_${options.crop ?? (options.width && options.height ? "fill" : "limit")}`);
    if (options.width) parts.push(`w_${dpr(options.width)}`);
    if (options.height) parts.push(`h_${dpr(options.height)}`);
  }
  const head = url.pathname.slice(0, index + marker.length);
  const rest = url.pathname.slice(index + marker.length);
  // Do not stack transformations on an already-transformed URL.
  if (/^(?:[a-z]{1,3}_[^/]+,?)+\//.test(rest)) return src;
  url.pathname = `${head}${parts.join(",")}/${rest}`;
  return url.toString();
}
