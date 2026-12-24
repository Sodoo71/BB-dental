import test from "node:test";
import assert from "node:assert/strict";
import { adultRows, archLayout, babyRows, toothName, treatmentCondition } from "../lib/odontogram";
import { chartScale, shortMoney } from "../lib/dashboard-math";
import { greeting } from "../lib/greeting";
import { navigationModel, navigationPills } from "../lib/navigation";
import { effectiveModules } from "../lib/modules";

test("tooth names follow FDI quadrants (patient's own right and left)", () => {
  assert.equal(toothName(22), "Дээд зүүн хажуугийн үүдэн шүд");
  assert.equal(toothName(46), "Доод баруун 1-р их араа");
  assert.equal(toothName(55), "Дээд баруун 2-р араа шүд (сүүн)");
  assert.equal(toothName(59), "Шүд 59");
});

test("arch layout places every tooth once, right side on the left, without overlap", () => {
  for (const [primary, rows] of [
    [false, adultRows],
    [true, babyRows],
  ] as const) {
    const teeth = archLayout(primary);
    assert.deepEqual(teeth.map((t) => t.tooth), rows.flat());
    const half = rows[0].length;
    for (let i = 1; i < teeth.length; i++) {
      if (i === half) continue;
      const gap = Math.hypot(teeth[i].x - teeth[i - 1].x, teeth[i].y - teeth[i - 1].y);
      assert.ok(gap > (teeth[i].width + teeth[i - 1].width) * 0.42, `${teeth[i].tooth} overlaps`);
    }
    const right = teeth.find((t) => t.tooth === (primary ? 55 : 18))!;
    const left = teeth.find((t) => t.tooth === (primary ? 65 : 28))!;
    assert.ok(right.x < left.x);
  }
});

test("treatment condition is inferred from the doctor's wording", () => {
  assert.equal(treatmentCondition({ diagnosis: "Гүн цоорол" }), "caries");
  assert.equal(treatmentCondition({ procedure: "Сувгийн эмчилгээ: суваг цэвэрлэв" }), "endodontic");
  assert.equal(treatmentCondition({ procedure: "Шүд авах" }), "extracted");
  assert.equal(treatmentCondition({ procedure: "Фтор түрхэх" }), "completed");
});

test("chart axis is round, covers the maximum and survives no revenue", () => {
  assert.deepEqual(chartScale(0), { max: 1, ticks: [0] });
  const { max, ticks } = chartScale(1_430_000);
  assert.ok(max >= 1_430_000);
  assert.equal(ticks.at(-1), max);
  assert.equal(shortMoney(1_500_000), "1.5 сая");
  assert.equal(shortMoney(250_000), "250 мян");
});

test("greeting follows clinic time", () => {
  assert.equal(greeting("Болд", "08:10"), "Өглөөний мэнд, Болд");
  assert.equal(greeting("Болд", "13:00"), "Өдрийн мэнд, Болд");
  assert.equal(greeting("Болд", "19:00"), "Оройн мэнд, Болд");
});

test("top bar pills respect switched-off modules", () => {
  const pills = (off: "pos"[]) => {
    const modules = effectiveModules("RECEPTION", off.map((module) => ({ module, enabled: false })));
    return navigationPills("RECEPTION", navigationModel("RECEPTION", modules).groups).map((i) => i.id);
  };
  assert.ok(pills([]).includes("payments"));
  assert.ok(!pills(["pos"]).includes("payments"));
});
