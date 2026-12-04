import type { Role } from "./domain";
import { invoiceBalance } from "./invoice-math";

type SearchActor = {
  role: Role;
  doctor?: { id: string } | null;
};

/**
 * Patient scope for a doctor: own appointments, own treatments, or patients
 * transferred to them. Mirrors `patientScope` in lib/auth.ts, but takes a
 * minimal actor so it can be unit-tested without a session.
 */
export function doctorPatientScope(doctorId: string) {
  return {
    OR: [
      { appointments: { some: { doctorId } } },
      { treatments: { some: { doctorId } } },
      { transfers: { some: { targetDoctorId: doctorId } } },
    ],
  };
}

/**
 * Builds the Prisma `findMany` arguments for the ERP global search.
 * For DOCTOR every nested relation (appointments, treatments, invoices) is
 * also restricted to that doctor, so search never leaks other doctors' data.
 */
export function globalSearchArgs(user: SearchActor, q: string) {
  const isDoctor = user.role === "DOCTOR";
  const doctorId = user.doctor?.id || "none";
  const match = {
    OR: [
      { name: { contains: q, mode: "insensitive" as const } },
      { phone: { contains: q } },
    ],
  };
  return {
    where: isDoctor
      ? { active: true, AND: [match, doctorPatientScope(doctorId)] }
      : { active: true, ...match },
    include: {
      appointments: {
        where: isDoctor ? { doctorId } : {},
        orderBy: { date: "desc" as const },
        take: 3,
        include: { doctor: { select: { name: true } } },
      },
      invoices: {
        where: isDoctor
          ? { appointment: { doctorId }, status: { not: "VOID" } }
          : { status: { not: "VOID" } },
        include: {
          payments: {
            where: { voidedAt: null },
            select: { amount: true },
          },
        },
      },
      treatments: {
        where: isDoctor ? { doctorId } : {},
        orderBy: { date: "desc" as const },
        take: 1,
        select: { date: true, procedure: true },
      },
    },
    take: 12,
  };
}

type SearchRow = {
  id: string;
  name: string;
  phone: string;
  birthDate: string;
  appointments: {
    date: string;
    startTime: string;
    status: string;
    doctor?: { name: string } | null;
  }[];
  invoices: {
    status: string;
    total: number;
    payments: { amount: number }[];
  }[];
  treatments: { date: string }[];
};

export function summarizeSearchPatient(p: SearchRow, todayStr: string) {
  const todayAppt = p.appointments.find((a) => a.date === todayStr);
  const lastVisit = p.treatments[0]?.date || p.appointments[0]?.date || null;
  const unpaidBalance = p.invoices.reduce(
    (sum, inv) =>
      inv.status === "VOID"
        ? sum
        : sum +
          invoiceBalance(
            inv.total,
            inv.payments.reduce((s, pay) => s + pay.amount, 0),
          ),
    0,
  );
  return {
    id: p.id,
    name: p.name,
    phone: p.phone,
    birthYear: p.birthDate ? p.birthDate.slice(0, 4) : null,
    lastVisit,
    todayAppointment: todayAppt
      ? {
          time: todayAppt.startTime,
          status: todayAppt.status,
          doctor: todayAppt.doctor?.name,
        }
      : null,
    unpaidBalance,
  };
}
