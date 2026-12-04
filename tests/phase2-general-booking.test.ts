import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_GENERAL_MINUTES,
  GENERAL_APPOINTMENT_LABEL,
  appointmentDuration,
  parseGeneralMinutes,
  rankDoctorsForAutoAssign,
  serviceAllowsDoctor,
  serviceLabel,
} from "../lib/booking-rules";
import { availableTimes } from "../lib/available-times";
import { workIntervals } from "../lib/work-schedule";
import { serviceBulkSchema, serviceSchema } from "../lib/validation";
import { settingValue } from "../lib/clinic-settings";

const now = { date: "2026-12-01", time: "08:00" };
const day = "2026-12-03";
const UUID = "22222222-2222-4222-8222-222222222222";

test("general appointments use the admin's general minutes; services use their own duration", () => {
  assert.equal(appointmentDuration(null, 30), 30);
  assert.equal(appointmentDuration(undefined, 45), 45);
  assert.equal(appointmentDuration({ duration: 90 }, 30), 90);
});

test("generalAppointmentMinutes setting is parsed safely (default 30)", () => {
  assert.equal(parseGeneralMinutes("45"), 45);
  assert.equal(parseGeneralMinutes(undefined), DEFAULT_GENERAL_MINUTES);
  assert.equal(parseGeneralMinutes(""), 30);
  assert.equal(parseGeneralMinutes("7"), 30, "not a multiple of 5");
  assert.equal(parseGeneralMinutes("999"), 30, "above 480");
  assert.equal(parseGeneralMinutes("abc"), 30);
});

test("admin setting validation rejects invalid general minutes", () => {
  assert.equal(settingValue("generalAppointmentMinutes", "40"), "40");
  assert.throws(() => settingValue("generalAppointmentMinutes", "3"));
  assert.throws(() => settingValue("generalAppointmentMinutes", "33"));
  assert.throws(() => settingValue("generalAppointmentMinutes", "500"));
});

test("service-less appointments display as «Ерөнхий үзлэг»", () => {
  assert.equal(serviceLabel(null), GENERAL_APPOINTMENT_LABEL);
  assert.equal(serviceLabel(undefined), "Ерөнхий үзлэг");
  assert.equal(serviceLabel({ name: "Ломбо" }), "Ломбо");
});

test("general slots honour the configured length against existing bookings", () => {
  const work = [{ startTime: "09:00", endTime: "12:00" }];
  const booked = [{ startTime: "10:00", endTime: "10:45" }];
  // 30-minute general visits: 09:00, 09:30 fit before 10:00; next free 11:00.
  assert.deepEqual(availableTimes(day, 30, work, booked, now), [
    "09:00",
    "09:30",
    "11:00",
    "11:30",
  ]);
  // 60-minute general visits: only 09:00 and 11:00 fit.
  assert.deepEqual(availableTimes(day, 60, work, booked, now), [
    "09:00",
    "11:00",
  ]);
});

test("general slots respect the schedule and approved leave", () => {
  const schedule = { startTime: "09:00", endTime: "13:00" };
  const leave = [
    {
      kind: "BLOCKED_RANGE",
      status: "APPROVED",
      startTime: "10:00",
      endTime: "12:00",
    },
  ];
  const intervals = workIntervals(schedule, leave);
  const slots = availableTimes(day, 30, intervals, [], now);
  assert.ok(slots.includes("09:30"));
  assert.ok(!slots.includes("10:00"), "leave blocks the range");
  assert.ok(!slots.includes("11:30"));
  assert.ok(slots.includes("12:00"));
});

test("pending (unapproved) leave does not block general slots", () => {
  const intervals = workIntervals({ startTime: "09:00", endTime: "11:00" }, [
    { kind: "BLOCKED_RANGE", status: "PENDING", startTime: "09:00", endTime: "11:00" },
  ]);
  assert.ok(availableTimes(day, 30, intervals, [], now).includes("09:00"));
});

test("a service restricted to some doctors only allows those doctors", () => {
  assert.equal(serviceAllowsDoctor(null, "a"), true, "general visit: any doctor");
  assert.equal(serviceAllowsDoctor({ doctorIds: [] }, "a"), true);
  assert.equal(serviceAllowsDoctor({ doctorIds: ["a"] }, "a"), true);
  assert.equal(serviceAllowsDoctor({ doctorIds: ["a"] }, "b"), false);
});

test("«Аль ч эмч» tries the least-booked doctor first, then display order", () => {
  const doctors = [
    { id: "a", name: "Анар", sortOrder: 0 },
    { id: "b", name: "Бат", sortOrder: 1 },
    { id: "c", name: "Ганаа", sortOrder: 2 },
  ];
  assert.deepEqual(
    rankDoctorsForAutoAssign(doctors, { a: 3, b: 1, c: 1 }).map((d) => d.id),
    ["b", "c", "a"],
  );
  assert.deepEqual(
    rankDoctorsForAutoAssign(doctors, {}).map((d) => d.id),
    ["a", "b", "c"],
    "equal load keeps clinic order",
  );
});

test("service duration validation: 5-480 minutes, multiples of 5", () => {
  const base = { name: "Ломбо", category: "Эмчилгээ", price: 85000 };
  assert.equal(serviceSchema.parse({ ...base, duration: 45 }).duration, 45);
  assert.equal(serviceSchema.parse({ ...base, duration: 5 }).duration, 5);
  for (const bad of [0, 4, 12, 485, 30.5])
    assert.throws(() => serviceSchema.parse({ ...base, duration: bad }));
});

test("bulk service edits require a valid change", () => {
  assert.ok(serviceBulkSchema.parse({ items: [{ id: UUID, duration: 60 }] }));
  assert.ok(serviceBulkSchema.parse({ items: [{ id: UUID, active: false }] }));
  assert.throws(() => serviceBulkSchema.parse({ items: [{ id: UUID }] }));
  assert.throws(() => serviceBulkSchema.parse({ items: [{ id: UUID, duration: 7 }] }));
  assert.throws(() => serviceBulkSchema.parse({ items: [] }));
});
