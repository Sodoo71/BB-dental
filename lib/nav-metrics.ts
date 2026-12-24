import { db } from "./db";
import { today } from "./domain";
import { invoiceBalance } from "./invoice-math";
import type { Actor } from "./auth";
import type { BadgeKey } from "./navigation";
import { awaitingInvoice } from "./reception-domain";

export type NavMode = "admin" | "doctor" | "reception";

/** Which workspace's badges a user may request (admins may cover any). */
export function allowedNavMode(role: Actor["role"], requested: string | null, hasDoctor: boolean): NavMode {
  if (role === "DOCTOR") return "doctor";
  if (role === "RECEPTION") return "reception";
  if (requested === "doctor" && hasDoctor) return "doctor";
  if (requested === "reception") return "reception";
  return "admin";
}

const daysAgo = (n: number) =>
  new Date(Date.parse(`${today()}T12:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);

/**
 * Badge counts — only things that need someone's attention. One endpoint
 * per workspace; a doctor's counts are always limited to their own data.
 */
export async function navMetrics(user: Actor, mode: NavMode): Promise<Partial<Record<BadgeKey, number>>> {
  const day = today();
  if (mode === "doctor") {
    const doctorId = user.doctor?.id || "none";
    const [pendingAppointments, pendingLeaves] = await Promise.all([
      db.appointment.count({ where: { doctorId, status: "PENDING", date: { gte: day } } }),
      db.leave.count({ where: { doctorId, status: "PENDING" } }),
    ]);
    return { pendingAppointments, pendingLeaves };
  }
  if (mode === "reception") {
    const read = await db.setting.findUnique({ where: { key: `reception-notifications:${user.id}` } });
    const since = read?.value ? new Date(read.value) : new Date(0);
    const [pendingAppointments, waitingQueue, unbilledVisits, invoices, unreadNotifications] = await Promise.all([
      db.appointment.count({ where: { status: "PENDING", date: { gte: day } } }),
      db.queueEntry.count({ where: { date: day, status: { in: ["WAITING", "CALLED"] } } }),
      db.appointment.count({
        where: { status: { in: ["ARRIVED", "COMPLETED"] }, invoices: awaitingInvoice, date: { gte: daysAgo(30), lte: day } },
      }),
      db.invoice.findMany({
        where: { status: "FINALIZED", dueDate: { lt: day } },
        select: { total: true, payments: { where: { voidedAt: null }, select: { amount: true } } },
      }),
      db.auditLog.count({
        where: {
          createdAt: { gt: since },
          actorId: { not: user.id },
          OR: [
            { entity: { in: ["appointments", "reschedule", "payments", "leaves", "queue", "payment"] } },
            { action: { in: ["CHECK_IN", "PAYMENT_RECEIVED", "REFUND_REQUESTED"] } },
          ],
        },
      }),
    ]);
    const overdueReceivables = invoices.filter(
      (i) => invoiceBalance(i.total, i.payments.reduce((s, p) => s + p.amount, 0)) > 0,
    ).length;
    return { pendingAppointments, waitingQueue, unbilledVisits, overdueReceivables, unreadNotifications };
  }
  const [registrations, pendingLeaves, inventory, unconfiguredServices, pendingAppointments] = await Promise.all([
    db.user.count({ where: { approvalStatus: "PENDING" } }),
    db.leave.count({ where: { status: "PENDING" } }),
    db.inventoryItem.findMany({ where: { active: true }, select: { quantity: true, minimum: true } }),
    db.service.count({ where: { active: true, durationConfigured: false } }),
    db.appointment.count({ where: { status: "PENDING", date: { gte: day } } }),
  ]);
  return {
    teamPending: registrations + pendingLeaves,
    pendingLeaves,
    lowStock: inventory.filter((i) => i.minimum > 0 && i.quantity <= i.minimum).length,
    unconfiguredServices,
    pendingAppointments,
  };
}
