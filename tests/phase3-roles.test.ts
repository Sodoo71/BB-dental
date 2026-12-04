import test from "node:test";
import assert from "node:assert/strict";
import {
  apiModules,
  canUseApi,
  canVisitSectionWith,
  effectiveModules,
  roleDefaultModules,
} from "../lib/modules";
import {
  parseRegistrationPolicy,
  registrationOutcome,
} from "../lib/registration-policy";
import {
  canDeleteAppointment,
  doctorStatusTransitions,
  receptionStatusTransitions,
} from "../lib/appointment-rules";
import { worksAsDoctor } from "../lib/staff-roles";
import { modeRole } from "../lib/workspace-mode";
import { settingValue } from "../lib/clinic-settings";

const none = { payments: 0, invoices: 0, treatments: 0, repeats: 0 };

test("ADMIN reaches every reception section by default", () => {
  const admin = effectiveModules("ADMIN");
  for (const section of [
    "queue",
    "visits",
    "payments",
    "transactions",
    "receivables",
    "notifications",
    "appointments",
  ])
    assert.ok(canVisitSectionWith(admin, section), section);
  for (const resource of ["collect", "invoice-create", "check-in", "notifications"])
    assert.ok(canUseApi(admin, "reception", resource), resource);
});

test("role defaults keep reception and doctor in their own areas", () => {
  const reception = roleDefaultModules("RECEPTION");
  assert.ok(canVisitSectionWith(reception, "payments"));
  assert.equal(canVisitSectionWith(reception, "settings"), false);
  assert.equal(canVisitSectionWith(reception, "inventory"), false);
  const doctor = roleDefaultModules("DOCTOR");
  assert.ok(canVisitSectionWith(doctor, "schedules"));
  assert.ok(canVisitSectionWith(doctor, "calendar"));
  assert.equal(canVisitSectionWith(doctor, "payments"), false);
  assert.equal(canUseApi(doctor, "reception", "collect"), false);
  assert.ok(canVisitSectionWith(doctor, "profile"), "profile is always open");
});

test("a resource shared by several modules is reachable through any of them", () => {
  assert.deepEqual(apiModules("erp", "availability").sort(), ["appointments", "calendar"]);
  assert.ok(canUseApi(roleDefaultModules("RECEPTION"), "erp", "availability"));
  assert.ok(canUseApi(roleDefaultModules("DOCTOR"), "erp", "availability"));
  assert.ok(canUseApi(new Set(), "erp", "unknown-resource"), "ungated resource");
});

test("workspace mode only changes the UI role, and only for admins", () => {
  assert.equal(modeRole("ADMIN", "doctor", true), "DOCTOR");
  assert.equal(modeRole("ADMIN", "doctor", false), "ADMIN", "needs a doctor profile");
  assert.equal(modeRole("ADMIN", "reception", false), "RECEPTION");
  assert.equal(modeRole("RECEPTION", "admin", false), "RECEPTION");
  assert.equal(modeRole("DOCTOR", "reception", true), "DOCTOR");
});

test("an admin may also work as a doctor; reception may not", () => {
  assert.equal(worksAsDoctor("DOCTOR"), true);
  assert.equal(worksAsDoctor("ADMIN", true), true);
  assert.equal(worksAsDoctor("ADMIN", false), false);
  assert.equal(worksAsDoctor("RECEPTION", true), false);
});

test("registration approval policy: none / doctors / all", () => {
  assert.deepEqual(registrationOutcome("none", "DOCTOR", false), {
    role: "DOCTOR",
    approved: false,
  });
  assert.equal(registrationOutcome("doctors", "DOCTOR", false).approved, true);
  assert.equal(registrationOutcome("doctors", "RECEPTION", false).approved, false);
  assert.equal(registrationOutcome("all", "RECEPTION", false).approved, true);
  assert.deepEqual(
    registrationOutcome("none", "RECEPTION", true),
    { role: "ADMIN", approved: true },
    "first account is the approved admin",
  );
  assert.equal(parseRegistrationPolicy("true"), "none", "unknown → safest");
  assert.equal(parseRegistrationPolicy(undefined), "none");
  assert.equal(settingValue("autoApproveRegistrations", "all"), "all");
  assert.throws(() => settingValue("autoApproveRegistrations", "true"));
});

test("only an untouched PENDING appointment may be deleted", () => {
  assert.equal(canDeleteAppointment("PENDING", none, false), true);
  for (const status of ["CONFIRMED", "ARRIVED", "COMPLETED", "CANCELLED", "NO_SHOW"])
    assert.equal(canDeleteAppointment(status, none, false), false, status);
  assert.equal(canDeleteAppointment("PENDING", { ...none, invoices: 1 }, false), false);
  assert.equal(canDeleteAppointment("PENDING", { ...none, repeats: 1 }, false), false);
  assert.equal(canDeleteAppointment("PENDING", none, true), false, "checked in");
});

test("doctor and reception status transitions", () => {
  assert.ok(doctorStatusTransitions.PENDING.includes("CONFIRMED"));
  assert.ok(doctorStatusTransitions.PENDING.includes("CANCELLED"));
  assert.equal(doctorStatusTransitions.CANCELLED.length, 0, "no reopening");
  assert.equal(receptionStatusTransitions.CONFIRMED.includes("ARRIVED"), false, "arrival is check-in");
  assert.ok(receptionStatusTransitions.PENDING.includes("CONFIRMED"));
});
