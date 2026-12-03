import test from "node:test";
import assert from "node:assert/strict";
import { db } from "../lib/db";
import { receptionHome, doctorHome } from "../lib/role-dashboards";
import { navMetrics } from "../lib/nav-metrics";
import { dailySeries, noShowRate, periodRange } from "../lib/dashboard-math";
import type { Actor } from "../lib/auth";

/** Replaces Prisma delegates with recorders that return empty results. */
function stubDb() {
  const calls: { model: string; method: string; args: unknown }[] = [];
  const models = ["appointment", "queueEntry", "cashSession", "payment", "patientTransfer", "leave", "setting", "invoice", "auditLog", "user", "inventoryItem", "service"];
  const originals = new Map<string, unknown>();
  for (const model of models) {
    originals.set(model, (db as unknown as Record<string, unknown>)[model]);
    const delegate = new Proxy(
      {},
      {
        get: (_t, method: string) => async (args: unknown) => {
          calls.push({ model, method, args });
          return method === "count" ? 0 : method.startsWith("find") && method !== "findMany" ? null : [];
        },
      },
    );
    Object.defineProperty(db, model, { value: delegate, configurable: true });
  }
  return {
    calls,
    restore: () => {
      for (const [model, value] of originals) Object.defineProperty(db, model, { value, configurable: true });
    },
  };
}

const doctorActor = {
  id: "u-doc",
  role: "DOCTOR",
  doctor: { id: "doc-1", imageUrl: "", active: true },
  modules: [],
  extraModules: [],
} as unknown as Actor;
const receptionActor = { id: "u-rec", role: "RECEPTION", doctor: null, modules: [], extraModules: [] } as unknown as Actor;
const moneyKeys = /revenue|income|expense|collected(?!Today)|byService|methods/i;

test("doctor dashboard queries only the doctor's own data and has no money", async () => {
  const { calls, restore } = stubDb();
  try {
    const home = await doctorHome(doctorActor);
    const appointmentWheres = calls
      .filter((c) => c.model === "appointment")
      .map((c) => (c.args as { where?: { doctorId?: string } })?.where?.doctorId);
    assert.ok(appointmentWheres.length > 0);
    assert.ok(appointmentWheres.every((id) => id === "doc-1"), "every appointment query is doctor-scoped");
    assert.ok(!calls.some((c) => ["payment", "invoice", "cashSession"].includes(c.model)), "no finance queries");
    assert.doesNotMatch(Object.keys(home).join(","), moneyKeys);
    assert.deepEqual(Object.keys(home.kpis).sort(), ["remaining", "seen", "today", "unconfirmed"]);
  } finally {
    restore();
  }
});

test("reception dashboard shows only the cashier's own session, no clinic revenue", async () => {
  const { calls, restore } = stubDb();
  try {
    const home = await receptionHome(receptionActor);
    const payments = calls.filter((c) => c.model === "payment");
    assert.ok(payments.length > 0);
    for (const c of payments)
      assert.equal((c.args as { where: { createdById: string } }).where.createdById, "u-rec");
    const session = calls.find((c) => c.model === "cashSession");
    assert.equal((session?.args as { where: { receptionistId: string } }).where.receptionistId, "u-rec");
    assert.ok(!calls.some((c) => ["expense", "invoiceItem"].includes(c.model)));
    assert.doesNotMatch(Object.keys(home).join(","), /revenue|expense|doctorLoad|monthly/i);
    assert.deepEqual(Object.keys(home.cash).sort(), ["byMethod", "collectedToday", "open", "openedAt"]);
  } finally {
    restore();
  }
});

test("doctor badges count only the doctor's own appointments and leaves", async () => {
  const { calls, restore } = stubDb();
  try {
    const metrics = await navMetrics(doctorActor, "doctor");
    assert.deepEqual(Object.keys(metrics).sort(), ["pendingAppointments", "pendingLeaves"]);
    for (const c of calls) assert.equal((c.args as { where: { doctorId: string } }).where.doctorId, "doc-1");
  } finally {
    restore();
  }
});

test("period presets and custom ranges", () => {
  assert.deepEqual(periodRange("today", "2026-12-04").current, { from: "2026-12-04", to: "2026-12-04" });
  const week = periodRange("7d", "2026-12-04");
  assert.deepEqual(week.current, { from: "2026-11-28", to: "2026-12-04" });
  assert.deepEqual(week.previous, { from: "2026-11-21", to: "2026-11-27" });
  assert.equal(periodRange("month", "2026-12-04").current.from, "2026-12-01");
  const custom = periodRange("custom", "2026-12-04", "2026-12-10", "2026-11-20");
  assert.deepEqual(custom.current, { from: "2026-11-20", to: "2026-12-04" }, "swapped and clamped to today");
  assert.equal(periodRange("custom", "2026-12-04", "2020-01-01", "2026-12-04").days, 366, "at most a year");
});

test("30-day series fills missing days and no-show rate uses due visits", () => {
  const series = dailySeries([{ date: "2026-12-02", amount: 5 }, { date: "2026-12-02", amount: 7 }], "2026-12-01", "2026-12-03");
  assert.deepEqual(series.map((s) => s.amount), [0, 12, 0]);
  assert.equal(noShowRate(["COMPLETED", "COMPLETED", "NO_SHOW", "PENDING", "CANCELLED"]), 33.3);
  assert.equal(noShowRate(["PENDING"]), null);
});
