/**
 * Telegram booking message pieces (pure, unit-tested). Sending lives in
 * lib/booking.ts.
 */
export type BookingEvent = "created" | "changed" | "cancelled";

export const bookingEventTitle: Record<BookingEvent, string> = {
  created: "🦷 ШИНЭ ЦАГИЙН ЗАХИАЛГА",
  changed: "🔁 ЦАГ ӨӨРЧЛӨГДЛӨӨ",
  cancelled: "❌ ЦАГ ЦУЦЛАГДЛАА",
};

/**
 * Link that opens the appointment in the ERP calendar. Telegram only accepts
 * absolute http(s) URLs; without a valid APP_URL no link is added.
 */
export function appointmentWebUrl(appUrl: string | undefined, appointmentId: string) {
  if (!appUrl) return null;
  try {
    const base = new URL(appUrl);
    if (!["https:", "http:"].includes(base.protocol)) return null;
    const url = new URL("/erp/calendar", base);
    url.searchParams.set("appointment", appointmentId);
    return url.toString();
  } catch {
    return null;
  }
}

/** Inline keyboard: confirm/cancel (new or changed bookings) + open on web. */
export function bookingKeyboard(
  event: BookingEvent,
  appointmentId: string,
  tag: string,
  webUrl: string | null,
) {
  const rows: Record<string, string>[][] = [];
  if (event !== "cancelled")
    rows.push([
      { text: "✅ Баталгаажуулах", callback_data: `appt:confirm:${appointmentId}:${tag}` },
      { text: "❌ Цуцлах", callback_data: `appt:cancel:${appointmentId}:${tag}` },
    ]);
  if (webUrl) rows.push([{ text: "🌐 Веб дээр нээх", url: webUrl }]);
  return rows.length ? { inline_keyboard: rows } : undefined;
}
