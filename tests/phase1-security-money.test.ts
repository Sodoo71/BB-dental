import test from "node:test";
import assert from "node:assert/strict";
import {
  InvoiceMathError,
  invoiceBalance,
  invoiceNetTotal,
  invoicePaymentStatus,
  invoiceSubtotal,
} from "../lib/invoice-math";
import {
  allocationIndex,
  byAllocationIndex,
  invoiceBalance as receptionInvoiceBalance,
} from "../lib/reception-domain";
import {
  doctorPatientScope,
  globalSearchArgs,
  summarizeSearchPatient,
} from "../lib/global-search";
import { handoffInvoiceItem, intercomSchema } from "../lib/intercom";
import {
  TARIFF_MAX_ROWS,
  parseTariffRows,
  validDuration,
} from "../lib/tariff-import";
import { loginRateLimits } from "../lib/login-limits";

const DOCTOR_ID = "11111111-1111-4111-8111-111111111111";
const UUID = "22222222-2222-4222-8222-222222222222";

// ---------- Invoice discount ----------

test("invoice net total subtracts the discount", () => {
  const subtotal = invoiceSubtotal([
    { quantity: 2, unitPrice: 30_000 },
    { quantity: 1, unitPrice: 40_000 },
  ]);
  assert.equal(subtotal, 100_000);
  assert.equal(invoiceNetTotal(subtotal, 15_000), 85_000);
  assert.equal(invoiceNetTotal(subtotal), 100_000);
  assert.equal(invoiceNetTotal(subtotal, subtotal), 0, "100% discount is allowed");
});

test("discount must be >= 0, an integer, and not exceed the subtotal", () => {
  assert.throws(() => invoiceNetTotal(100, -1), InvoiceMathError);
  assert.throws(() => invoiceNetTotal(100, 101), InvoiceMathError);
  assert.throws(() => invoiceNetTotal(100, 1.5), InvoiceMathError);
  assert.throws(() => invoiceNetTotal(-5, 0), InvoiceMathError);
});

test("net total is never negative and balances use the discounted total", () => {
  for (const [subtotal, discount] of [
    [0, 0],
    [50, 50],
    [1_000_000, 999_999],
  ])
    assert.ok(invoiceNetTotal(subtotal, discount) >= 0);
  // Reception balance reads the stored (net) total.
  const total = invoiceNetTotal(100_000, 20_000);
  const b = receptionInvoiceBalance({
    total,
    payments: [
      { amount: 50_000, voidedAt: null },
      { amount: 70_000, voidedAt: new Date() }, // voided: ignored
    ],
  });
  assert.equal(b.balance, 30_000);
  assert.equal(b.paymentStatus, "PARTIAL");
  assert.equal(invoiceBalance(80_000, 90_000), 0);
  assert.equal(invoicePaymentStatus(0, 0), "PAID", "fully discounted invoice is settled");
  assert.equal(invoicePaymentStatus(10, 0), "UNPAID");
});

// ---------- Allocation retry ordering ----------

test("split-payment rows sort numerically, not lexicographically", () => {
  const key = "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d";
  const rows = [0, 1, 10, 11, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => ({
    idempotencyKey: `${key}:${i}`,
  }));
  // What the database's ORDER BY idempotencyKey ASC returns:
  const lexical = [...rows].sort((a, b) =>
    a.idempotencyKey.localeCompare(b.idempotencyKey),
  );
  assert.notDeepEqual(
    lexical.map((r) => allocationIndex(r.idempotencyKey)),
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  );
  assert.deepEqual(
    byAllocationIndex(lexical).map((r) => allocationIndex(r.idempotencyKey)),
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  );
});

test("an 11-12 allocation retry matches the original request order", () => {
  const key = "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d";
  const allocations = Array.from({ length: 12 }, (_, i) => ({ amount: 1000 + i }));
  const stored = allocations
    .map((a, i) => ({ idempotencyKey: `${key}:${i}`, amount: a.amount }))
    .sort((a, b) => a.idempotencyKey.localeCompare(b.idempotencyKey));
  const ordered = byAllocationIndex(stored);
  assert.ok(ordered.every((p, i) => p.amount === allocations[i].amount));
});

// ---------- Doctor global search scope ----------

test("doctor global search is restricted to own + transferred patients", () => {
  const args = globalSearchArgs(
    { role: "DOCTOR", doctor: { id: DOCTOR_ID } },
    "Бат",
  );
  const where = args.where as { AND?: unknown[] };
  assert.ok(Array.isArray(where.AND), "doctor query must AND the scope");
  assert.deepEqual(where.AND![1], doctorPatientScope(DOCTOR_ID));
  assert.deepEqual(doctorPatientScope(DOCTOR_ID).OR, [
    { appointments: { some: { doctorId: DOCTOR_ID } } },
    { treatments: { some: { doctorId: DOCTOR_ID } } },
    { transfers: { some: { targetDoctorId: DOCTOR_ID } } },
  ]);
});

test("doctor search scopes appointments, treatments and receivables too", () => {
  const { include } = globalSearchArgs(
    { role: "DOCTOR", doctor: { id: DOCTOR_ID } },
    "99",
  );
  assert.deepEqual(include.appointments.where, { doctorId: DOCTOR_ID });
  assert.deepEqual(include.treatments.where, { doctorId: DOCTOR_ID });
  assert.deepEqual(include.invoices.where, {
    appointment: { doctorId: DOCTOR_ID },
    status: { not: "VOID" },
  });
});

test("doctor without a doctor profile matches nothing", () => {
  const args = globalSearchArgs({ role: "DOCTOR", doctor: null }, "99");
  assert.deepEqual(
    (args.where as { AND: unknown[] }).AND[1],
    doctorPatientScope("none"),
  );
});

test("admin and reception search is not doctor-scoped", () => {
  for (const role of ["ADMIN", "RECEPTION"] as const) {
    const args = globalSearchArgs({ role }, "99");
    assert.equal((args.where as { AND?: unknown }).AND, undefined);
    assert.deepEqual(args.include.appointments.where, {});
  }
});

test("search summary uses discounted totals for unpaid balance", () => {
  const item = summarizeSearchPatient(
    {
      id: UUID,
      name: "Бат",
      phone: "99112233",
      birthDate: "1990-05-01",
      appointments: [],
      treatments: [],
      invoices: [
        { status: "FINALIZED", total: 80_000, payments: [{ amount: 30_000 }] },
        { status: "VOID", total: 999_999, payments: [] },
      ],
    },
    "2026-12-03",
  );
  assert.equal(item.unpaidBalance, 50_000);
  assert.equal(item.birthYear, "1990");
});

// ---------- Intercom handoff ----------

test("intercom handoff validates input and ignores client prices", () => {
  const parsed = intercomSchema.parse({
    type: "HANDOFF_INVOICE",
    patientId: UUID,
    amount: 1, // attacker-supplied price must be dropped
    serviceName: "Free",
  });
  assert.equal("amount" in parsed, false);
  assert.equal("serviceName" in parsed, false);
  assert.throws(() => intercomSchema.parse({ type: "HANDOFF_INVOICE" }));
  assert.throws(() => intercomSchema.parse({ type: "DROP_TABLE" }));
  assert.throws(() =>
    intercomSchema.parse({ type: "CALL_NEXT", patientId: "not-a-uuid" }),
  );
});

test("handoff invoice line is priced from the stored service", () => {
  assert.deepEqual(
    handoffInvoiceItem({ id: UUID, name: "Ломбо", price: 85_000, active: true }),
    { serviceId: UUID, description: "Ломбо", quantity: 1, unitPrice: 85_000 },
  );
  assert.equal(
    handoffInvoiceItem({ id: UUID, name: "Old", price: 1, active: false }),
    null,
  );
});

// ---------- Tariff import ----------

test("tariff import rejects too many rows", () => {
  const rows = Array.from({ length: TARIFF_MAX_ROWS + 1 }, () => [
    "",
    "Ангилал",
    "Нэр",
    1000,
    30,
    "",
  ]);
  const { items, errors } = parseTariffRows(rows);
  assert.equal(items.length, 0);
  assert.equal(errors.length, 1);
});

test("tariff import keeps duration when empty and reports invalid values", () => {
  const { items, errors } = parseTariffRows([
    ["", "Эмчилгээ", "Ломбо", 85000, "", ""],
    ["", "Эмчилгээ", "Сувгийн эмчилгээ", 120000, 45, "үгүй"],
    ["", "", "", "", "", ""], // blank row skipped
    ["", "Эмчилгээ", "Буруу", -5, 7, ""],
  ]);
  assert.equal(items[0].duration, undefined, "empty duration is not guessed");
  assert.equal(items[1].duration, 45);
  assert.equal(items[1].active, false);
  assert.equal(items.length, 3);
  assert.equal(errors.length, 2, "negative price and bad duration both reported");
});

test("service duration must be 5-480 minutes in steps of 5", () => {
  for (const ok of [5, 30, 45, 480]) assert.ok(validDuration(ok));
  for (const bad of [0, 4, 7, 485, 30.5, -5]) assert.equal(validDuration(bad), false);
});

// ---------- Login rate limit ----------

test("login limits combine phone and IP so one IP cannot lock out a user", () => {
  const a = loginRateLimits("99112233", "1.1.1.1");
  const b = loginRateLimits("99112233", "2.2.2.2");
  const pairA = a.find((r) => r.key.startsWith("login:pair:"))!;
  const pairB = b.find((r) => r.key.startsWith("login:pair:"))!;
  assert.notEqual(pairA.key, pairB.key);
  assert.equal(pairA.limit, 8);
  const phoneCeiling = a.find((r) => r.key.startsWith("login:phone:"))!;
  assert.ok(phoneCeiling.limit > pairA.limit, "phone-wide ceiling is looser");
  assert.ok(a.some((r) => r.key === "login:ip:1.1.1.1"));
});
