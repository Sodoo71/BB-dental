import { validDuration } from "./tariff-import";

/** Label shown wherever an appointment has no service (serviceId = null). */
export const GENERAL_APPOINTMENT_LABEL = "Ерөнхий үзлэг";
export const DEFAULT_GENERAL_MINUTES = 30;

/** Parses the `generalAppointmentMinutes` setting; invalid → default 30. */
export function parseGeneralMinutes(value?: string | null) {
  const n = Number(value);
  return value && validDuration(n) ? n : DEFAULT_GENERAL_MINUTES;
}

/**
 * Length of an appointment: the chosen service's duration, or the admin's
 * general appointment length when no service is chosen.
 */
export function appointmentDuration(
  service: { duration: number } | null | undefined,
  generalMinutes: number,
) {
  return service ? service.duration : generalMinutes;
}

export function serviceLabel(service?: { name?: string | null } | null) {
  return service?.name || GENERAL_APPOINTMENT_LABEL;
}

/** A service may restrict which doctors perform it (empty list = everyone). */
export function serviceAllowsDoctor(
  service: { doctorIds: string[] } | null | undefined,
  doctorId: string,
) {
  return !service || !service.doctorIds.length || service.doctorIds.includes(doctorId);
}

/**
 * "Any doctor" assignment order: the least-booked doctor that day first, then
 * the clinic's display order, then name. Deterministic for equal loads.
 */
export function rankDoctorsForAutoAssign<
  D extends { id: string; name: string; sortOrder: number },
>(doctors: readonly D[], bookedCount: Record<string, number>) {
  return [...doctors].sort(
    (a, b) =>
      (bookedCount[a.id] || 0) - (bookedCount[b.id] || 0) ||
      a.sortOrder - b.sortOrder ||
      a.name.localeCompare(b.name),
  );
}
