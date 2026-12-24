import { db } from "./db";
import { minutes, nowTime, today } from "./domain";
import { serviceLabel } from "./booking-rules";
import { patientAge } from "./patient-demographics";
import { addDays } from "./dashboard-math";
import type { Actor } from "./auth";
import { awaitingInvoice } from "./reception-domain";

/**
 * Role dashboards. Each returns only what that role may see:
 * - reception: today's front-desk work and the cashier's OWN session — never
 *   clinic monthly/annual revenue, doctor performance or expenses;
 * - doctor: own appointments/patients only — never revenue or cash.
 */

const appointmentCard = {
  id: true,
  date: true,
  startTime: true,
  endTime: true,
  status: true,
  note: true,
  doctorId: true,
  patientId: true,
  patient: { select: { id: true, name: true, phone: true } },
  doctor: { select: { id: true, name: true } },
  service: { select: { name: true } },
  queueEntry: { select: { id: true, status: true, arrivedAt: true } },
} as const;

export async function receptionHome(actor: Actor) {
  const day = today();
  const tomorrow = addDays(day, 1);
  const [todays, queue, unbilled, completedToday, tomorrowList, session] = await Promise.all([
    db.appointment.findMany({
      where: { date: day },
      select: appointmentCard,
      orderBy: [{ startTime: "asc" }],
    }),
    db.queueEntry.findMany({
      where: { date: day, status: { in: ["WAITING", "CALLED", "IN_PROGRESS"] } },
      select: {
        id: true,
        number: true,
        status: true,
        arrivedAt: true,
        doctorId: true,
        patient: { select: { id: true, name: true } },
      },
      orderBy: { number: "asc" },
    }),
    db.appointment.findMany({
      where: {
        status: { in: ["ARRIVED", "COMPLETED"] },
        invoices: awaitingInvoice,
        date: { gte: addDays(day, -30), lte: day },
      },
      select: appointmentCard,
      orderBy: [{ date: "desc" }, { startTime: "desc" }],
      take: 20,
    }),
    db.appointment.findMany({
      where: { date: day, status: "COMPLETED" },
      select: { ...appointmentCard, patient: { select: { id: true, name: true, phone: true, appointments: { where: { date: { gt: day }, status: { in: ["PENDING", "CONFIRMED"] } }, select: { id: true }, take: 1 } } } },
    }),
    db.appointment.findMany({
      where: { date: tomorrow, status: { in: ["PENDING", "CONFIRMED"] } },
      select: appointmentCard,
      orderBy: { startTime: "asc" },
    }),
    db.cashSession.findFirst({
      where: { receptionistId: actor.id, closedAt: null },
      select: { id: true, openedAt: true, openingCash: true },
      orderBy: { openedAt: "desc" },
    }),
  ]);
  const myPayments = await db.payment.findMany({
    where: { createdById: actor.id, date: day, voidedAt: null },
    select: { amount: true, methodName: true, method: true },
  });
  const byMethod = new Map<string, number>();
  for (const p of myPayments) byMethod.set(p.methodName || p.method, (byMethod.get(p.methodName || p.method) ?? 0) + p.amount);
  const mapCard = (a: (typeof todays)[number]) => ({ ...a, serviceName: serviceLabel(a.service) });
  return {
    date: day,
    kpis: {
      today: todays.filter((a) => !["CANCELLED", "NO_SHOW"].includes(a.status)).length,
      unconfirmed: todays.filter((a) => a.status === "PENDING").length,
      waiting: queue.filter((q) => q.status === "WAITING" || q.status === "CALLED").length,
      awaitingPayment: unbilled.length,
    },
    appointments: todays.map(mapCard),
    queue,
    awaitingPayment: unbilled.map(mapCard),
    needsRepeat: completedToday
      .filter((a) => a.patient.appointments.length === 0)
      .map((a) => ({ id: a.id, startTime: a.startTime, doctorId: a.doctorId, doctor: a.doctor, patient: { id: a.patient.id, name: a.patient.name, phone: a.patient.phone } })),
    tomorrow: tomorrowList.map(mapCard),
    cash: {
      open: Boolean(session),
      openedAt: session?.openedAt ?? null,
      collectedToday: myPayments.reduce((s, p) => s + p.amount, 0),
      byMethod: [...byMethod.entries()].map(([name, amount]) => ({ name, amount })),
    },
  };
}

export async function doctorHome(actor: Actor) {
  const doctorId = actor.doctor?.id || "none";
  const day = today();
  const now = nowTime();
  const monthStart = `${day.slice(0, 8)}01`;
  const [todays, pending, upcoming, transfers, leaves, monthSeen] = await Promise.all([
    db.appointment.findMany({
      where: { doctorId, date: day, status: { notIn: ["CANCELLED"] } },
      select: {
        ...appointmentCard,
        patient: {
          select: {
            id: true,
            name: true,
            phone: true,
            birthDate: true,
            allergies: true,
            medicalHistory: true,
            appointments: {
              where: { doctorId, date: { lt: day }, status: "COMPLETED" },
              select: { id: true },
              take: 1,
            },
          },
        },
      },
      orderBy: { startTime: "asc" },
    }),
    db.appointment.findMany({
      where: { doctorId, status: "PENDING", date: { gte: day } },
      select: appointmentCard,
      orderBy: [{ date: "asc" }, { startTime: "asc" }],
      take: 10,
    }),
    db.appointment.findMany({
      where: { doctorId, date: { gte: day, lte: addDays(day, 6) }, status: { in: ["PENDING", "CONFIRMED", "ARRIVED", "COMPLETED"] } },
      select: { date: true },
    }),
    db.patientTransfer.findMany({
      where: { targetDoctorId: doctorId },
      select: { id: true, createdAt: true, reason: true, patient: { select: { id: true, name: true } }, sourceDoctor: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    db.leave.findMany({
      where: { doctorId, date: { gte: day }, kind: { in: ["DAY_OFF", "BLOCKED_RANGE"] } },
      select: { id: true, date: true, kind: true, status: true, startTime: true, endTime: true },
      orderBy: { date: "asc" },
      take: 5,
    }),
    db.appointment.count({ where: { doctorId, date: { gte: monthStart, lte: day }, status: "COMPLETED" } }),
  ]);
  const active = todays.filter((a) => a.status !== "NO_SHOW");
  const remaining = active.filter((a) => ["PENDING", "CONFIRMED", "ARRIVED"].includes(a.status));
  const current =
    active.find((a) => a.queueEntry?.status === "IN_PROGRESS") ||
    active.find((a) => a.status === "ARRIVED") ||
    active.find((a) => ["CONFIRMED", "PENDING"].includes(a.status) && a.startTime <= now && a.endTime > now) ||
    null;
  const next = remaining.find((a) => a.startTime > now && a.id !== current?.id) || null;
  const load = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(day, i);
    return { date, count: upcoming.filter((a) => a.date === date).length };
  });
  const card = (a: (typeof todays)[number]) => ({
    id: a.id,
    date: a.date,
    startTime: a.startTime,
    endTime: a.endTime,
    status: a.status,
    note: a.note,
    serviceName: serviceLabel(a.service),
    queueStatus: a.queueEntry?.status ?? null,
    patient: {
      id: a.patient.id,
      name: a.patient.name,
      phone: a.patient.phone,
      age: a.patient.birthDate ? patientAge(a.patient.birthDate) : null,
      returning: a.patient.appointments.length > 0,
      alerts: [a.patient.allergies && `Харшил: ${a.patient.allergies}`, a.patient.medicalHistory && `Эрүүл мэнд: ${a.patient.medicalHistory}`].filter(Boolean) as string[],
    },
  });
  return {
    date: day,
    next: next ? { ...card(next), minutesUntil: Math.max(0, minutes(next.startTime) - minutes(now)) } : null,
    current: current ? card(current) : null,
    kpis: {
      today: active.length,
      seen: active.filter((a) => a.status === "COMPLETED").length,
      remaining: remaining.length,
      unconfirmed: active.filter((a) => a.status === "PENDING").length,
    },
    patients: active.map(card),
    pending: pending.map((a) => ({ ...a, serviceName: serviceLabel(a.service) })),
    load,
    transfers,
    leaves,
    monthSeen,
  };
}
