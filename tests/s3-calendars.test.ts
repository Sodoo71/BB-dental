import test from "node:test";
import assert from "node:assert/strict";
import { affectedAppointments } from "../lib/schedule-impact";
import { availableTimes } from "../lib/available-times";
import { workIntervals } from "../lib/work-schedule";
import { ensureScheduleEditable, saveLeave } from "../lib/schedule-actions";
import { today } from "../lib/domain";
import { addDays } from "../lib/dashboard-math";
import { ApiError } from "../lib/http";

const bookings = [
  { id: "a", startTime: "09:00", endTime: "09:30", status: "CONFIRMED" },
  { id: "b", startTime: "12:00", endTime: "12:30", status: "PENDING" },
  { id: "c", startTime: "17:30", endTime: "18:00", status: "CONFIRMED" },
  { id: "d", startTime: "15:00", endTime: "15:30", status: "CANCELLED" },
];

test("closing hours lists the bookings that would fall outside", () => {
  assert.deepEqual(
    affectedAppointments(bookings, { kind: "hours", startTime: "10:00", endTime: "17:00" }).map((b) => b.id),
    ["a", "c"],
  );
  assert.deepEqual(
    affectedAppointments(bookings, { kind: "block", startTime: "11:30", endTime: "13:00" }).map((b) => b.id),
    ["b"],
  );
  assert.deepEqual(affectedAppointments(bookings, { kind: "dayoff" }).map((b) => b.id), ["a", "b", "c"], "cancelled ignored");
});

test("no booking outside working hours or on an approved day off", () => {
  const now = { date: "2026-12-01", time: "08:00" };
  const day = "2026-12-10";
  const schedule = { startTime: "09:00", endTime: "12:00" };
  const slots = availableTimes(day, 30, workIntervals(schedule, []), [], now);
  assert.ok(slots.every((s) => s >= "09:00" && s <= "11:30"));
  assert.ok(!slots.includes("12:00"), "a 30-minute visit cannot start at closing time");
  const dayOff = workIntervals(schedule, [{ kind: "DAY_OFF", status: "APPROVED", startTime: "00:00", endTime: "23:59" }]);
  assert.deepEqual(availableTimes(day, 30, dayOff, [], now), []);
  // A staff-entered time outside hours is rejected too.
  assert.deepEqual(availableTimes(day, 30, workIntervals(schedule, []), [], now, "13:00"), slots);
});

test("moving onto an occupied time is refused", () => {
  const now = { date: "2026-12-01", time: "08:00" };
  const work = workIntervals({ startTime: "09:00", endTime: "12:00" }, []);
  const occupied = [{ startTime: "10:00", endTime: "10:30" }];
  const slots = availableTimes("2026-12-10", 30, work, occupied, now, "10:15");
  assert.ok(!slots.includes("10:00") && !slots.includes("10:15"), "overlap rejected even for an exact staff time");
  assert.ok(slots.includes("10:30"));
});

test("a doctor cannot submit leave for another doctor (403 before any write)", async () => {
  await assert.rejects(
    saveLeave(
      { doctorId: "22222222-2222-4222-8222-222222222222", date: addDays(today(), 30), kind: "DAY_OFF", reason: "x" },
      { id: "u", role: "DOCTOR", doctor: { id: "11111111-1111-4111-8111-111111111111" } },
    ),
    (e: unknown) => e instanceof ApiError && e.status === 403,
  );
});

test("protected (scheduleLockDays) dates cannot be edited by a doctor", async () => {
  const tx = { setting: { findUnique: async () => ({ key: "scheduleLockDays", value: "7" }) } };
  const doctor = { id: "u", role: "DOCTOR", doctor: { id: "d" } };
  await assert.rejects(
    ensureScheduleEditable(tx as never, addDays(today(), 3), doctor),
    (e: unknown) => e instanceof ApiError && e.status === 403,
  );
  await assert.doesNotReject(ensureScheduleEditable(tx as never, addDays(today(), 10), doctor));
  await assert.rejects(ensureScheduleEditable(tx as never, addDays(today(), -1), { ...doctor, role: "ADMIN" }));
  await assert.doesNotReject(ensureScheduleEditable(tx as never, addDays(today(), 1), { ...doctor, role: "ADMIN" }));
});
