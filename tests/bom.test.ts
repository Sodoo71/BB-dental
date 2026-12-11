import { test } from "node:test";
import assert from "node:assert/strict";
import { bomProblems, planDeduction } from "../lib/bom-plan";

test("bomProblems rejects duplicates and bad quantities", () => {
  assert.deepEqual(bomProblems([{ itemId: "a", quantity: 2 }]), []);
  assert.equal(bomProblems([{ itemId: "a", quantity: 1 }, { itemId: "a", quantity: 1 }]).length, 1);
  assert.equal(bomProblems([{ itemId: "a", quantity: 0 }]).length, 1);
  assert.equal(bomProblems([{ itemId: "a", quantity: 1.5 }]).length, 1);
});

test("planDeduction takes the configured amount, never below zero", () => {
  const plan = planDeduction(
    [
      { itemId: "glove", quantity: 2 },
      { itemId: "composite", quantity: 3 },
      { itemId: "gone", quantity: 1 },
      { itemId: "off", quantity: 1 },
    ],
    [
      { id: "glove", name: "Бээлий", quantity: 10, active: true },
      { id: "composite", name: "Композит", quantity: 1, active: true },
      { id: "off", name: "Хуучин", quantity: 5, active: false },
    ],
  );
  assert.deepEqual(plan, [
    { itemId: "glove", name: "Бээлий", deduct: 2, short: 0 },
    { itemId: "composite", name: "Композит", deduct: 1, short: 2 },
  ]);
});

test("empty stock records the shortage without a negative deduction", () => {
  const plan = planDeduction([{ itemId: "x", quantity: 2 }], [{ id: "x", name: "X", quantity: 0, active: true }]);
  assert.deepEqual(plan, [{ itemId: "x", name: "X", deduct: 0, short: 2 }]);
});
