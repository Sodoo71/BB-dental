/**
 * Accepts only an internal ERP path for the post-login `next` parameter, so
 * the login page can never be used to redirect somewhere else.
 */
export function safeNextPath(value?: string | null, fallback = "/erp") {
  if (!value || value.length > 512) return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\"))
    return fallback;
  if (/[\u0000-\u001f]/.test(value)) return fallback;
  let url: URL;
  try {
    url = new URL(value, "https://internal.invalid");
  } catch {
    return fallback;
  }
  if (url.origin !== "https://internal.invalid") return fallback;
  if (url.pathname !== "/erp" && !url.pathname.startsWith("/erp/")) return fallback;
  return `${url.pathname}${url.search}${url.hash}`;
}
