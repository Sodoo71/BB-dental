/**
 * «Юу үзүүлэх вэ?» — the general reason a patient picks when booking online.
 * Plain words, not the price list; the doctor decides the actual services.
 * Pure (client + server).
 */
export const VISIT_REASONS = [
  "Ерөнхий үзлэг, зөвлөгөө",
  "Шүд өвдөж байна",
  "Цоорол, ломбо",
  "Шүд авахуулах",
  "Хүүхдийн шүд",
  "Шүдний чулуу, цэвэрлэгээ",
  "Шүд цайруулах, гоо засал",
  "Хиймэл шүд, бүрээс, имплант",
  "Буйл, ам өвдөх",
  "Бусад",
] as const;

export type VisitReason = (typeof VISIT_REASONS)[number];

export function isVisitReason(value: string): value is VisitReason {
  return (VISIT_REASONS as readonly string[]).includes(value);
}

/** Appointment note: «Үзүүлэх: <reason>» on the first line, the patient's own words below. */
export function composeBookingNote(reason: string, comment: string) {
  const lines = [reason.trim() ? `Үзүүлэх: ${reason.trim()}` : "", comment.trim()].filter(Boolean);
  return lines.join("\n").slice(0, 2000);
}
