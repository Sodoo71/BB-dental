import test from "node:test";
import assert from "node:assert/strict";
import { effectiveModules, canVisitSectionWith } from "../lib/modules";
import {
  grantedByOverride,
  moduleAccess,
  permitRoles,
  requireApiModule,
} from "../lib/permissions";
import { moduleMatrix, overrideChangeError } from "../lib/module-overrides";
import { ApiError } from "../lib/http";

const status = (fn: () => void) => {
  try {
    fn();
    return 200;
  } catch (e) {
    return e instanceof ApiError ? e.status : 500;
  }
};
const base = {
  actorId: "admin-1",
  targetId: "user-2",
  targetRole: "RECEPTION" as const,
  module: "inventory",
  enabled: true as boolean | null,
  targetIsLastActiveAdmin: false,
  otherActiveAdminsWithModule: 1,
};

test("effective access = role default + overrides", () => {
  const reception = effectiveModules("RECEPTION", [{ module: "inventory", enabled: true }]);
  assert.ok(reception.has("inventory"), "extra module added");
  assert.ok(canVisitSectionWith(reception, "inventory"));
  const noPos = effectiveModules("RECEPTION", [{ module: "pos", enabled: false }]);
  assert.equal(noPos.has("pos"), false, "default module removed");
  assert.equal(canVisitSectionWith(noPos, "payments"), false);
  const core = effectiveModules("DOCTOR", [{ module: "dashboard", enabled: false }]);
  assert.ok(core.has("dashboard"), "core module cannot be switched off");
  const unknown = effectiveModules("DOCTOR", [{ module: "bogus", enabled: true }]);
  assert.equal(unknown.has("bogus" as never), false);
});

test("a switched-off module makes its API return 403 — for admins too", () => {
  const admin = { role: "ADMIN" as const, ...moduleAccess("ADMIN", [{ module: "inventory", enabled: false }]) };
  assert.equal(status(() => requireApiModule(admin, "erp", "inventory")), 403);
  assert.equal(status(() => requireApiModule(admin, "erp", "patients")), 200);
  const reception = { role: "RECEPTION" as const, ...moduleAccess("RECEPTION", [{ module: "pos", enabled: false }]) };
  assert.equal(status(() => requireApiModule(reception, "reception", "collect")), 403);
  assert.equal(status(() => requireApiModule(reception, "reception", "queue")), 200);
});

test("an explicit grant satisfies a role check; a role default does not", () => {
  const reception = { role: "RECEPTION" as const, ...moduleAccess("RECEPTION", [{ module: "inventory", enabled: true }]) };
  assert.equal(grantedByOverride(reception, "erp", "inventory"), true);
  assert.equal(status(() => permitRoles(reception, ["ADMIN"], "erp", "inventory")), 200);
  assert.equal(status(() => permitRoles(reception, ["ADMIN"], "erp", "settings")), 403);
  // A doctor's default "schedules" module does not unlock the admin-only weekly template.
  const doctor = { role: "DOCTOR" as const, ...moduleAccess("DOCTOR", []) };
  assert.equal(grantedByOverride(doctor, "erp", "schedule-week"), false);
  assert.equal(status(() => permitRoles(doctor, ["ADMIN"], "erp", "schedule-week")), 403);
});

test("an admin cannot remove «Тохиргоо & Эрх» from themselves", () => {
  assert.match(
    overrideChangeError({
      ...base,
      targetId: "admin-1",
      targetRole: "ADMIN",
      module: "settings",
      enabled: false,
      otherActiveAdminsWithModule: 3,
    })!,
    /Өөрөөсөө/,
  );
});

test("the last active admin cannot lose any module", () => {
  assert.match(
    overrideChangeError({
      ...base,
      targetRole: "ADMIN",
      module: "inventory",
      enabled: false,
      targetIsLastActiveAdmin: true,
      otherActiveAdminsWithModule: 0,
    })!,
    /сүүлийн идэвхтэй админ/,
  );
  // Re-enabling or resetting to the (all-enabled) admin default is fine.
  assert.equal(
    overrideChangeError({ ...base, targetRole: "ADMIN", enabled: null, targetIsLastActiveAdmin: true }),
    null,
  );
});

test("settings/users must stay with at least one active admin", () => {
  assert.match(
    overrideChangeError({
      ...base,
      targetRole: "ADMIN",
      module: "users",
      enabled: false,
      otherActiveAdminsWithModule: 0,
    })!,
    /ядаж нэг идэвхтэй админ/,
  );
  assert.equal(
    overrideChangeError({ ...base, targetRole: "ADMIN", module: "users", enabled: false }),
    null,
    "another admin still has it",
  );
});

test("core modules cannot be changed; unknown modules are rejected", () => {
  assert.match(overrideChangeError({ ...base, module: "dashboard", enabled: false })!, /Үндсэн/);
  assert.match(overrideChangeError({ ...base, module: "nope" })!, /олдсонгүй/);
  assert.equal(overrideChangeError({ ...base, module: "inventory", enabled: true }), null);
});

test("matrix marks default vs changed modules", () => {
  const rows = moduleMatrix("RECEPTION", [
    { module: "inventory", enabled: true },
    { module: "pos", enabled: false },
  ]);
  const inv = rows.find((r) => r.key === "inventory")!;
  assert.deepEqual([inv.isDefault, inv.override, inv.enabled], [false, true, true]);
  const pos = rows.find((r) => r.key === "pos")!;
  assert.deepEqual([pos.isDefault, pos.override, pos.enabled], [true, false, false]);
  const queue = rows.find((r) => r.key === "queue")!;
  assert.deepEqual([queue.override, queue.enabled], [null, true]);
});
