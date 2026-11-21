import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_BOM_PRESETS } from "../lib/bom";
import { CONDITION_COLORS } from "../app/components/interactive-odontogram";

test("BOM defaults cover main clinical categories with valid positive consumption", () => {
  assert.ok(DEFAULT_BOM_PRESETS.length >= 4, "BOM should have at least 4 standard category presets");
  
  const categories = DEFAULT_BOM_PRESETS.map((p) => p.serviceCategory);
  assert.ok(categories.includes("Нөхөн сэргээх"), "Filling category covered");
  assert.ok(categories.includes("Сувгийн эмчилгээ"), "Endodontics covered");
  assert.ok(categories.includes("Мэс засал"), "Surgery covered");
  assert.ok(categories.includes("Урьдчилан сэргийлэх"), "Prevention/cleaning covered");

  for (const preset of DEFAULT_BOM_PRESETS) {
    assert.ok(preset.quantity > 0, "BOM deduction quantity must be positive");
    assert.ok(preset.itemKeyword.length > 0, "Item keyword must be non-empty");
  }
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
