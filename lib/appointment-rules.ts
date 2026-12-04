/**
 * Appointment management rules shared by the API and tests.
 */

/** Only an untouched PENDING booking may be deleted; everything else is cancelled. */
export function canDeleteAppointment(
  status: string,
  related: { payments: number; invoices: number; treatments: number; repeats: number },
  hasQueueEntry: boolean,
) {
  return (
    status === "PENDING" &&
    !hasQueueEntry &&
    related.payments === 0 &&
    related.invoices === 0 &&
    related.treatments === 0 &&
    related.repeats === 0
  );
}

/** Status changes a doctor may make on their own appointments. */
export const doctorStatusTransitions: Record<string, readonly string[]> = {
  PENDING: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["CANCELLED", "NO_SHOW", "COMPLETED"],
  ARRIVED: ["COMPLETED", "NO_SHOW"],
  COMPLETED: [],
  CANCELLED: [],
  NO_SHOW: [],
};

/** Status changes reception may make (arrival goes through check-in). */
export const receptionStatusTransitions: Record<string, readonly string[]> = {
  PENDING: ["CONFIRMED", "CANCELLED", "NO_SHOW"],
  CONFIRMED: ["CANCELLED", "NO_SHOW"],
  ARRIVED: [],
  COMPLETED: [],
  CANCELLED: [],
  NO_SHOW: [],
};
