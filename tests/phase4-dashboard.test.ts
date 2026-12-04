import test from "node:test";
import assert from "node:assert/strict";
import {
  allocateDiscount,
  intervalMinutes,
  pctChange,
  periodWindows,
  utilization,
} from "../lib/dashboard-math";
import { invoiceNetTotal } from "../lib/invoice-math";

test("period windows compare equal-length periods", () => {
  const w = periodWindows("2026-12-03"); // Thursday
  assert.deepEqual(w.today.previous, { from: "2026-12-02", to: "2026-12-02" });
  assert.deepEqual(w.week.current, { from: "2026-11-30", to: "2026-12-03" });
  assert.deepEqual(w.week.previous, { from: "2026-11-23", to: "2026-11-26" });
  assert.deepEqual(w.month.current, { from: "2026-12-01", to: "2026-12-03" });
  assert.deepEqual(w.month.previous, { from: "2026-11-01", to: "2026-11-03" });
});

test("month comparison clamps to the shorter previous month", () => {
  const w = periodWindows("2026-03-31");
  assert.deepEqual(w.month.previous, { from: "2026-02-01", to: "2026-02-28" });
  const jan = periodWindows("2026-01-15");
  assert.deepEqual(jan.month.previous, { from: "2025-12-01", to: "2025-12-15" });
});

test("percent change is null without a baseline", () => {
  assert.equal(pctChange(150, 100), 50);
  assert.equal(pctChange(50, 100), -50);
  assert.equal(pctChange(10, 0), null);
});

test("discount allocation sums to the net invoice total exactly", () => {
  const gross = [30_000, 30_000, 40_001];
  const discount = 10_000;
  const net = allocateDiscount(gross, discount);
  assert.equal(
    net.reduce((s, n) => s + n, 0),
    invoiceNetTotal(gross.reduce((s, g) => s + g, 0), discount),
  );
  assert.ok(net.every((n) => n >= 0));
  assert.deepEqual(allocateDiscount([100, 200], 0), [100, 200]);
  assert.deepEqual(allocateDiscount([100], 500), [0], "never below zero");
});

test("utilization is booked share of working minutes", () => {
  const minutes = intervalMinutes([
    { startTime: "09:00", endTime: "13:00" },
    { startTime: "14:00", endTime: "18:00" },
  ]);
  assert.equal(minutes, 480);
  assert.equal(utilization(240, minutes), 50);
  assert.equal(utilization(600, minutes), 100, "capped");
  assert.equal(utilization(30, 0), null, "no working hours");
});
