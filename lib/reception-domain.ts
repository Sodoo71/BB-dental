import { z } from "zod";
import { dateSchema, moneySchema } from "./domain";
import {
  invoiceBalance as netBalance,
  invoicePaymentStatus,
} from "./invoice-math";
/**
 * A visit still waits at the POS while it has no finalized invoice. A draft
 * (e.g. from the doctor's «Төлбөрт илгээх») must not hide it from reception.
 */
export const awaitingInvoice = { every: { status: "DRAFT" } } as const;
export const receptionActionNames: Record<string, string> = {
  CREATE: "Шинэ бүртгэл",
  UPDATE: "Бүртгэл шинэчлэгдсэн",
  CHECK_IN: "Өвчтөн ирсэн",
  PAYMENT_RECEIVED: "Төлбөр бүртгэгдсэн",
  REFUND_REQUESTED: "Буцаалтын хүсэлт",
  QUEUE_CALLED: "Өвчтөн дуудагдсан",
  QUEUE_IN_PROGRESS: "Үзлэг эхэлсэн",
  QUEUE_COMPLETED: "Үзлэг дууссан",
  QUEUE_CANCELLED: "Дараалал цуцлагдсан",
  QUEUE_WAITING: "Хүлээлтэд шилжсэн",
  CASH_OPENED: "Кассын ээлж нээгдсэн",
  CASH_CLOSED: "Кассын ээлж хаагдсан",
  CASH_WITHDRAWAL: "Бэлэн мөнгө гаргасан",
  INVOICE_CREATED: "Нэхэмжлэх үүссэн",
  "INVOICE-FINALIZE": "Нэхэмжлэх баталгаажсан",
  "INVOICE-REMOVE-ITEM": "Нэхэмжлэхийн мөр хассан",
  PATIENT_ARCHIVED: "Өвчтөн архивлагдсан",
  APPOINTMENT_CONFIRMED: "Захиалга баталгаажсан",
  APPOINTMENT_CANCELLED: "Захиалга цуцлагдсан",
  APPOINTMENT_NO_SHOW: "Өвчтөн ирээгүй",
};
export const queueNames: Record<string, string> = {
  WAITING: "Хүлээж байна",
  CALLED: "Дуудагдсан",
  IN_PROGRESS: "Эмчлүүлж байна",
  COMPLETED: "Дууссан",
  CANCELLED: "Цуцалсан",
};
/** The same statuses worded as the button that moves a patient there. */
export const queueActionNames: Record<string, string> = {
  WAITING: "Буцаах",
  CALLED: "Дуудах",
  IN_PROGRESS: "Эмчилгээнд оруулах",
  COMPLETED: "Дуусгах",
  CANCELLED: "Цуцлах",
};
export const queueTransitions: Record<string, readonly string[]> = {
  WAITING: ["CALLED", "CANCELLED"],
  CALLED: ["WAITING", "IN_PROGRESS", "CANCELLED"],
  IN_PROGRESS: ["COMPLETED"],
  COMPLETED: [],
  CANCELLED: [],
};
export const invoiceBalance = (invoice: {
  total: number;
  payments: { amount: number; voidedAt: unknown }[];
}) => {
  const paid = invoice.payments
    .filter((p) => !p.voidedAt)
    .reduce((s, p) => s + p.amount, 0);
  // `total` is already net of discount (see lib/invoice-math.ts).
  return {
    paid,
    balance: netBalance(invoice.total, paid),
    credit: Math.max(0, paid - invoice.total),
    paymentStatus: invoicePaymentStatus(invoice.total, paid),
  };
};
export const expectedCash = (
  opening: number,
  payments: { amount: number; method: string; voidedAt: unknown }[],
  withdrawals: { amount: number }[],
) =>
  opening +
  payments
    .filter((p) => p.method === "CASH" && !p.voidedAt)
    .reduce((s, p) => s + p.amount, 0) -
  withdrawals.reduce((s, p) => s + p.amount, 0);
export const allocationSchema = z
  .object({
    paymentMethodId: z.string().uuid().optional(),
    method: z.enum(["CASH", "TRANSFER", "CARD", "QPAY"]).optional(),
    amount: moneySchema.refine((n) => n > 0),
    reference: z.string().trim().max(200).default(""),
  })
  .refine(
    (a) => Boolean(a.paymentMethodId || a.method),
    "Төлбөрийн хэлбэр сонгоно уу.",
  );
export const collectionSchema = z
  .object({
    invoiceId: z.string().min(1).max(100),
    idempotencyKey: z.string().uuid(),
    amount: moneySchema.refine((n) => n > 0),
    allocations: z.array(allocationSchema).min(1).max(12),
  })
  .refine(
    (d) => d.allocations.reduce((s, a) => s + a.amount, 0) === d.amount,
    "Төлбөрийн хуваарилалтын нийлбэр төлөх дүнтэй тэнцүү байна.",
  );
const invoiceLine = z.object({
  serviceId: z.string().uuid(),
  treatmentId: z.string().uuid().optional(),
  quantity: z.coerce.number().int().min(1).max(100),
});
export const invoiceAddItemsSchema = z.object({
  id: z.string().min(1).max(100),
  items: z.array(invoiceLine).min(1).max(100),
});
export const invoiceSchema = z.object({
  patientId: z.string().uuid(),
  appointmentId: z.string().uuid().optional(),
  dueDate: dateSchema,
  items: z
    .array(
      z.object({
        serviceId: z.string().uuid(),
        treatmentId: z.string().uuid().optional(),
        quantity: z.coerce.number().int().min(1).max(100),
      }),
    )
    .min(1)
    .max(100),
});

/** Allocation index from an idempotency key of the form `<uuid>:<n>`. */
export const allocationIndex = (key: string) => {
  const match = /:(\d+)$/.exec(key);
  return match ? Number(match[1]) : Number.POSITIVE_INFINITY;
};
/**
 * Orders split-payment rows by their numeric allocation index (0,1,2,…,10,11)
 * instead of the database's lexicographic order ("…:10" < "…:2").
 */
export const byAllocationIndex = <T extends { idempotencyKey: string }>(
  rows: readonly T[],
) =>
  [...rows].sort(
    (a, b) => allocationIndex(a.idempotencyKey) - allocationIndex(b.idempotencyKey),
  );
