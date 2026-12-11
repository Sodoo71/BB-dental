import test from "node:test";
import assert from "node:assert/strict";
import { planDeduction } from "../lib/bom-plan";
import { CONDITION_COLORS } from "../lib/odontogram";

test("BOM consumes only configured materials (no guessing by service name)", () => {
  // A service without a configured BOM takes nothing from stock.
  assert.deepEqual(planDeduction([], [{ id: "x", name: "Композит", quantity: 9, active: true }]), []);
  const plan = planDeduction([{ itemId: "x", quantity: 2 }], [{ id: "x", name: "Композит", quantity: 9, active: true }]);
  assert.equal(plan[0].deduct, 2);
});

test("Odontogram surface conditions contain all 5 required medical color codes", () => {
  const conditions = Object.keys(CONDITION_COLORS);
  assert.ok(conditions.includes("caries"), "Red caries active state");
  assert.ok(conditions.includes("restoration"), "Blue existing restoration state");
  assert.ok(conditions.includes("completed"), "Green BB Dental completed state");
  assert.ok(conditions.includes("extracted"), "Black/dark extracted state");
  assert.ok(conditions.includes("endodontic"), "Yellow endodontic/implant state");

  // Verify colors
  assert.equal(CONDITION_COLORS.caries.bg, "#ef4444");
  assert.equal(CONDITION_COLORS.restoration.bg, "#3b82f6");
  assert.equal(CONDITION_COLORS.completed.bg, "#10b981");
  assert.equal(CONDITION_COLORS.extracted.bg, "#1f2937");
  assert.equal(CONDITION_COLORS.endodontic.bg, "#f59e0b");
});
