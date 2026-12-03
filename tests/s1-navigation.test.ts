import test from "node:test";
import assert from "node:assert/strict";
import { navigationModel, tabBadge } from "../lib/navigation";
import { effectiveModules } from "../lib/modules";
import { allowedNavMode } from "../lib/nav-metrics";

const ids = (items: { id: string }[]) => items.map((i) => i.id);
const tabIds = (role: "ADMIN" | "DOCTOR" | "RECEPTION", overrides = []) => {
  const model = navigationModel(role, effectiveModules(role, overrides), role);
  return model.tabs.map((t) => t.id);
};

test("reception: Самбар · Цаг · Дараалал · POS tabs, the rest under «Бусад»", () => {
  const model = navigationModel("RECEPTION", effectiveModules("RECEPTION"));
  assert.deepEqual(tabIds("RECEPTION"), ["dashboard", "appointments", "queue", "payments"]);
  assert.deepEqual(ids(model.more), ["patients", "visits", "transactions", "receivables", "notifications", "schedules"]);
  const badges = Object.fromEntries(model.tabs.map((t) => [t.id, t.badge]));
  assert.equal(badges.appointments, "pendingAppointments");
  assert.equal(badges.queue, "waitingQueue");
  assert.equal(badges.payments, "unbilledVisits");
});

test("doctor: Самбар · Цаг · Өвчтөн · Ажлын цаг, then Эмчилгээ and Профайл", () => {
  const model = navigationModel("DOCTOR", effectiveModules("DOCTOR"));
  assert.deepEqual(tabIds("DOCTOR"), ["dashboard", "calendar", "patients", "schedules"]);
  assert.deepEqual(ids(model.more), ["treatments", "profile"]);
});

test("admin: Самбар · Цаг · Санхүү · Баг (sheet) and six desktop groups", () => {
  const model = navigationModel("ADMIN", effectiveModules("ADMIN"));
  assert.deepEqual(tabIds("ADMIN"), ["dashboard", "calendar", "finance", "team"]);
  const team = model.tabs.find((t) => t.id === "team");
  assert.equal(team?.kind, "sheet");
  assert.deepEqual(team?.kind === "sheet" ? ids(team.items) : [], ["users", "doctors", "schedules"]);
  assert.deepEqual(
    model.groups.map((g) => g.title),
    ["Хяналт", "Үйл ажиллагаа", "Санхүү", "Нөөц", "Баг", "Вэб & систем"],
  );
  assert.ok(!ids(model.more).includes("finance"), "tab items are not repeated in «Бусад»");
});

test("switched-off modules disappear and empty groups are hidden", () => {
  const modules = effectiveModules("ADMIN", [{ module: "inventory", enabled: false }]);
  const model = navigationModel("ADMIN", modules);
  assert.ok(!model.groups.some((g) => g.title === "Нөөц"));
  const noPos = navigationModel("RECEPTION", effectiveModules("RECEPTION", [{ module: "pos", enabled: false }]));
  assert.ok(!noPos.tabs.some((t) => t.id === "payments"));
  assert.equal(noPos.tabs.length, 4, "a missing tab is backfilled from «Бусад»");
});

test("granted extra modules appear for that user only", () => {
  const model = navigationModel(
    "RECEPTION",
    effectiveModules("RECEPTION", [{ module: "inventory", enabled: true }]),
  );
  assert.ok(ids(model.more).includes("inventory"));
  assert.ok(model.groups.some((g) => g.title === "Нэмэлт модуль"));
  assert.ok(!ids(navigationModel("RECEPTION", effectiveModules("RECEPTION")).more).includes("inventory"));
});

test("admin in reception mode sees the reception navigation", () => {
  const model = navigationModel("RECEPTION", effectiveModules("ADMIN"), "ADMIN");
  assert.deepEqual(model.tabs.map((t) => t.id), ["dashboard", "appointments", "queue", "payments"]);
});

test("tab badges count only attention items", () => {
  const model = navigationModel("ADMIN", effectiveModules("ADMIN"));
  const team = model.tabs.find((t) => t.id === "team")!;
  assert.equal(tabBadge(team, { teamPending: 3, pendingLeaves: 2 }), 3, "no double counting");
  const cal = model.tabs.find((t) => t.id === "calendar")!;
  assert.equal(tabBadge(cal, {}), 0);
});

test("badge endpoint mode follows the real role", () => {
  assert.equal(allowedNavMode("DOCTOR", "admin", true), "doctor");
  assert.equal(allowedNavMode("RECEPTION", "doctor", false), "reception");
  assert.equal(allowedNavMode("ADMIN", "doctor", false), "admin", "no doctor profile");
  assert.equal(allowedNavMode("ADMIN", "doctor", true), "doctor");
  assert.equal(allowedNavMode("ADMIN", "reception", false), "reception");
});
