/**
 * Single source of truth for invoice money math.
 *
 * `Invoice.total` always stores the NET amount (subtotal − discount), written
 * once when the invoice is finalized. Every balance, dashboard, report and
 * export reads `total`, so they all agree on the discounted figure.
 */

export const MAX_INVOICE_AMOUNT = 1_000_000_000;

export class InvoiceMathError extends Error {}

export function invoiceSubtotal(
  items: readonly { quantity: number; unitPrice: number }[],
) {
  return items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
}

/**
 * Validates the discount against the subtotal and returns the net total.
 * Discount must be a non-negative integer no larger than the subtotal, so the
 * result is never negative.
 */
export function invoiceNetTotal(subtotal: number, discount = 0) {
  if (!Number.isSafeInteger(subtotal) || subtotal < 0)
    throw new InvoiceMathError("Нэхэмжлэхийн дүн буруу байна.");
  if (!Number.isSafeInteger(discount) || discount < 0)
    throw new InvoiceMathError("Хөнгөлөлт 0-ээс бага байж болохгүй.");
  if (discount > subtotal)
    throw new InvoiceMathError("Хөнгөлөлт нийт дүнгээс их байж болохгүй.");
  return subtotal - discount;
}

/** Remaining amount owed; never negative. */
export function invoiceBalance(total: number, paid: number) {
  return Math.max(0, total - paid);
}

export function invoicePaymentStatus(total: number, paid: number) {
  if (total <= 0 || paid >= total) return "PAID"; // 100% discount is settled
  return paid <= 0 ? "UNPAID" : "PARTIAL";
}
