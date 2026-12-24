import { db } from "./db";
import type { AppointmentStatus } from "@/app/generated/prisma/client";
import { minutes, today as clinicToday } from "./domain";
import { invoiceBalance } from "./invoice-math";
import { serviceLabel } from "./booking-rules";
import { awaitingInvoice } from "./reception-domain";
import { workIntervals } from "./work-schedule";
import {
  addDays,
  allocateDiscount,
  inWindow,
  intervalMinutes,
  pctChange,
  periodWindows,
  periodRange,
  dailySeries,
  noShowRate,
  type PeriodPreset,
  utilization,
} from "./dashboard-math";

const ACTIVE_STATUSES: AppointmentStatus[] = ["PENDING", "CONFIRMED", "ARRIVED", "COMPLETED"];

/**
 * Everything the admin dashboard shows, computed from one place:
 * - revenue = collected, non-voided payments (cash basis);
 * - receivables = balances of finalized invoices whose `total` is already
 *   net of discount (lib/invoice-math.ts);
 * - service revenue = invoice lines with the invoice discount allocated.
 */
export async function adminDashboard(
  day = clinicToday(),
  selection: { preset?: PeriodPreset; from?: string | null; to?: string | null } = {},
) {
  const w = periodWindows(day);
  const range = periodRange(selection.preset ?? "month", day, selection.from, selection.to);
  const seriesFrom = addDays(day, -29);
  const earliest = [w.month.previous.from, w.week.previous.from, range.previous.from, seriesFrom].sort()[0];
  const thirtyDaysAgo = addDays(day, -30);

  const [
    payments,
    finalized,
    todaysAppointments,
    weekAppointments,
    monthAppointments,
    doctors,
    schedules,
    leaves,
    pendingUsers,
    pendingLeaves,
    pendingRefunds,
    inventory,
    unconfiguredServices,
    unbilledVisits,
  ] = await Promise.all([
    db.payment.findMany({
      where: { voidedAt: null, date: { gte: earliest, lte: day } },
      select: { amount: true, date: true, appointment: { select: { doctorId: true } } },
    }),
    db.invoice.findMany({
      where: { status: "FINALIZED" },
      select: {
        id: true,
        total: true,
        discount: true,
        dueDate: true,
        finalizedAt: true,
        payments: { where: { voidedAt: null }, select: { amount: true } },
        items: { select: { serviceId: true, description: true, quantity: true, unitPrice: true } },
      },
    }),
    db.appointment.findMany({ where: { date: day }, select: { status: true } }),
    db.appointment.findMany({
      where: { date: { gte: w.week.current.from, lte: day }, status: { in: ACTIVE_STATUSES } },
      select: { doctorId: true, date: true, startTime: true, endTime: true },
    }),
    db.appointment.findMany({
      where: { date: { gte: w.month.current.from, lte: day }, status: { in: ACTIVE_STATUSES } },
      select: { patientId: true },
    }),
    db.doctor.findMany({
      where: { active: true },
      select: { id: true, name: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    }),
    db.schedule.findMany(),
    db.leave.findMany({ where: { date: { gte: w.week.current.from, lte: day } } }),
    db.user.count({ where: { approvalStatus: "PENDING" } }),
    db.leave.count({ where: { status: "PENDING" } }),
    db.refundRequest.count({ where: { status: "REQUESTED" } }),
    db.inventoryItem.findMany({
      where: { active: true },
      select: { id: true, name: true, quantity: true, minimum: true, unit: true },
    }),
    db.service.count({ where: { active: true, durationConfigured: false } }),
    db.appointment.count({
      where: {
        status: { in: ["ARRIVED", "COMPLETED"] },
        invoices: awaitingInvoice,
        date: { gte: thirtyDaysAgo, lte: day },
      },
    }),
  ]);

  const sum = (from: string, to: string) =>
    payments.filter((p) => inWindow(p.date, { from, to })).reduce((s, p) => s + p.amount, 0);
  const [periodAppointments, periodPatients, expenses, unlinkedDoctors, pendingLeaveList] = await Promise.all([
    db.appointment.findMany({
      where: { date: { gte: range.current.from, lte: range.current.to } },
      select: { status: true, patientId: true },
    }),
    db.appointment.groupBy({
      by: ["patientId"],
      where: { status: { in: ACTIVE_STATUSES } },
      _min: { date: true },
      having: { date: { _min: { gte: range.current.from, lte: range.current.to } } },
    }),
    db.expense.findMany({
      where: { date: { gte: range.current.from, lte: range.current.to } },
      select: { amount: true },
    }),
    db.doctor.findMany({
      where: { active: true, telegramChatId: "" },
      select: { id: true, name: true },
    }),
    db.leave.findMany({
      where: { status: "PENDING" },
      select: { id: true, date: true, kind: true, startTime: true, endTime: true, reason: true, doctor: { select: { name: true } } },
      orderBy: { date: "asc" },
      take: 10,
    }),
  ]);
  const periodRevenue = {
    current: sum(range.current.from, range.current.to),
    previous: sum(range.previous.from, range.previous.to),
  };

  // Revenue per period with comparison.
  const revenue = Object.fromEntries(
    (["today", "week", "month"] as const).map((key) => {
      const current = sum(w[key].current.from, w[key].current.to);
      const previous = sum(w[key].previous.from, w[key].previous.to);
      return [key, { current, previous, change: pctChange(current, previous) }];
    }),
  ) as Record<"today" | "week" | "month", { current: number; previous: number; change: number | null }>;

  // Receivables from net invoice totals.
  let receivables = 0;
  let overdue = 0;
  let overdueCount = 0;
  for (const invoice of finalized) {
    const balance = invoiceBalance(invoice.total, invoice.payments.reduce((s, p) => s + p.amount, 0));
    receivables += balance;
    if (balance > 0 && invoice.dueDate < day) {
      overdue += balance;
      overdueCount += 1;
    }
  }

  // Today's appointments by status.
  const statuses = ["PENDING", "CONFIRMED", "ARRIVED", "COMPLETED", "NO_SHOW", "CANCELLED"];
  const appointmentsToday = Object.fromEntries(
    statuses.map((s) => [s, todaysAppointments.filter((a) => a.status === s).length]),
  );

  // Doctor load this week: appointment count, revenue, utilization.
  const weekDays: string[] = [];
  for (let d = w.week.current.from; d <= day; d = addDays(d, 1)) weekDays.push(d);
  const doctorLoad = doctors.map((doctor) => {
    const own = weekAppointments.filter((a) => a.doctorId === doctor.id);
    const booked = own.reduce((s, a) => s + Math.max(0, minutes(a.endTime) - minutes(a.startTime)), 0);
    const available = weekDays.reduce((s, date) => {
      const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
      return (
        s +
        intervalMinutes(
          workIntervals(
            schedules.find((x) => x.doctorId === doctor.id && x.weekday === weekday),
            leaves.filter((l) => l.doctorId === doctor.id && l.date === date),
          ),
        )
      );
    }, 0);
    return {
      id: doctor.id,
      name: doctor.name,
      appointments: own.length,
      revenue: payments
        .filter((p) => p.appointment?.doctorId === doctor.id && inWindow(p.date, w.week.current))
        .reduce((s, p) => s + p.amount, 0),
      utilization: utilization(booked, available),
    };
  });

  // Top services this month (net of allocated discounts).
  const monthStart = new Date(`${w.month.current.from}T00:00:00+08:00`);
  const services = new Map<string, { name: string; count: number; revenue: number }>();
  for (const invoice of finalized) {
    if (!invoice.finalizedAt || invoice.finalizedAt < monthStart) continue;
    const gross = invoice.items.map((i) => i.quantity * i.unitPrice);
    const net = allocateDiscount(gross, invoice.discount);
    invoice.items.forEach((item, index) => {
      const row = services.get(item.serviceId) ?? { name: item.description, count: 0, revenue: 0 };
      row.count += item.quantity;
      row.revenue += net[index];
      services.set(item.serviceId, row);
    });
  }
  const serviceRows = [...services.entries()].map(([id, row]) => ({ id, ...row }));

  // New vs returning patients this month.
  const monthPatients = [...new Set(monthAppointments.map((a) => a.patientId))];
  const seenBefore = monthPatients.length
    ? await db.appointment.groupBy({
        by: ["patientId"],
        where: {
          patientId: { in: monthPatients },
          date: { lt: w.month.current.from },
          status: { in: ACTIVE_STATUSES },
        },
      })
    : [];

  return {
    date: day,
    windows: w,
    period: {
      ...range,
      revenue: { ...periodRevenue, change: pctChange(periodRevenue.current, periodRevenue.previous) },
      appointments: periodAppointments.filter((a) => !["CANCELLED"].includes(a.status)).length,
      newPatients: periodPatients.length,
      noShowRate: noShowRate(periodAppointments.map((a) => a.status)),
      expenses: expenses.reduce((s, e) => s + e.amount, 0),
    },
    revenueSeries: dailySeries(payments, seriesFrom, day),
    alerts: {
      telegramUnlinkedDoctors: unlinkedDoctors,
      pendingLeaves: pendingLeaveList.map((l) => ({ ...l, doctorName: l.doctor.name })),
    },
    revenue,
    receivables: { total: receivables, overdue, overdueCount },
    appointmentsToday,
    doctorLoad,
    approvals: {
      registrations: pendingUsers,
      leaves: pendingLeaves,
      refunds: pendingRefunds,
    },
    lowStock: inventory
      .filter((i) => i.minimum > 0 && i.quantity <= i.minimum)
      .sort((a, b) => a.quantity - b.quantity)
      .slice(0, 8),
    topServicesByCount: [...serviceRows].sort((a, b) => b.count - a.count).slice(0, 5),
    topServicesByRevenue: [...serviceRows].sort((a, b) => b.revenue - a.revenue).slice(0, 5),
    patients: {
      total: monthPatients.length,
      returning: seenBefore.length,
      new: monthPatients.length - seenBefore.length,
    },
    setup: {
      unconfiguredServices,
      unbilledVisits,
    },
    generalLabel: serviceLabel(null),
  };
}
