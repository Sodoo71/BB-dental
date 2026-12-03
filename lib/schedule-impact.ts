import { overlaps } from "./domain";

export type ScheduleChange =
  /** New working hours for the day: bookings outside them are affected. */
  | { kind: "hours"; startTime: string; endTime: string }
  /** Blocked range (leave): bookings overlapping it are affected. */
  | { kind: "block"; startTime: string; endTime: string }
  /** Whole day off: every active booking is affected. */
  | { kind: "dayoff" };

type Booking = { id: string; startTime: string; endTime: string; status: string };

/** Active bookings a working-hours / leave change would conflict with. */
export function affectedAppointments<T extends Booking>(bookings: readonly T[], change: ScheduleChange) {
  const active = bookings.filter((b) => !["CANCELLED", "NO_SHOW", "COMPLETED"].includes(b.status));
  if (change.kind === "dayoff") return [...active];
  if (change.kind === "block")
    return active.filter((b) => overlaps(b.startTime, b.endTime, change.startTime, change.endTime));
  return active.filter((b) => b.startTime < change.startTime || b.endTime > change.endTime);
}
