import { test } from "node:test";
import assert from "node:assert/strict";
import { categoriesFromServices, categorySummaries } from "../lib/service-categories";

test("categoriesFromServices keeps first-seen order and skips blanks/duplicates", () => {
  const cats = categoriesFromServices([
    { category: "ХҮҮХЭД (0–12 НАС)" },
    { category: " МЭС ЗАСАЛ " },
    { category: "ХҮҮХЭД (0–12 НАС)" },
    { category: "" },
    { category: null },
  ]);
  assert.deepEqual(
    cats.map((c) => [c.name, c.sortOrder, c.active]),
    [
      ["ХҮҮХЭД (0–12 НАС)", 0, true],
      ["МЭС ЗАСАЛ", 1, true],
    ],
  );
});

test("fallback categories still produce «-аас эхлэн» summaries by name", () => {
  const services = [
    { category: "МЭС ЗАСАЛ", price: 350000 },
    { category: "МЭС ЗАСАЛ", price: 35000 },
    { category: "ХҮҮХЭД (0–12 НАС)", price: 3000 },
  ];
  const sums = categorySummaries(categoriesFromServices(services), services);
  assert.deepEqual(
    sums.map((c) => [c.name, c.count, c.minPrice]),
    [
      ["МЭС ЗАСАЛ", 2, 35000],
      ["ХҮҮХЭД (0–12 НАС)", 1, 3000],
    ],
  );
});

test("displayCategoryName turns ALL-CAPS names into sentence case only", async () => {
  const { displayCategoryName } = await import("../lib/service-categories");
  assert.equal(displayCategoryName("ХҮҮХЭД (0–12 НАС)"), "Хүүхэд (0–12 нас)");
  assert.equal(displayCategoryName("ШҮДНИЙ ГОО ЗАСАЛ"), "Шүдний гоо засал");
  assert.equal(displayCategoryName("Авагддаг хиймэл шүдэлбэр"), "Авагддаг хиймэл шүдэлбэр");
  assert.equal(displayCategoryName("0–12"), "0–12");
});

test("summarizeServiceNames groups price-list rows into short lines", async () => {
  const { summarizeServiceNames } = await import("../lib/service-categories");
  assert.deepEqual(
    summarizeServiceNames([
      "Сувгийн эмчилгээ — Үүдэн шүд",
      "Сувгийн эмчилгээ — Их араа",
      "Цоорол зогсоох хар түрхлэг (1 шүд)",
      "Эрдэсжүүлэх фторт түрхлэг (бүх шүд)",
      "Имплант суулгац — Солонгос Osstem — Араа шүд",
      "Буйл нөхөх",
    ]),
    ["Сувгийн эмчилгээ", "Цоорол зогсоох хар түрхлэг", "Эрдэсжүүлэх фторт түрхлэг", "Имплант суулгац", "Буйл нөхөх"],
  );
});

test("category summaries work without prices (public catalog)", async () => {
  const { categorySummaries } = await import("../lib/service-categories");
  const cats = [{ id: "a", name: "МЭС ЗАСАЛ", description: "", icon: "", imageUrl: "", sortOrder: 0, active: true }];
  const sums = categorySummaries(cats, [{ category: "МЭС ЗАСАЛ" }, { category: "МЭС ЗАСАЛ" }]);
  assert.equal(sums[0].count, 2);
  assert.equal(sums[0].minPrice, null);
});

test("composeBookingNote puts the chosen reason first", async () => {
  const { composeBookingNote, isVisitReason } = await import("../lib/visit-reasons");
  assert.equal(composeBookingNote("Шүд өвдөж байна", "  Зүүн доод араа  "), "Үзүүлэх: Шүд өвдөж байна\nЗүүн доод араа");
  assert.equal(composeBookingNote("Цоорол, ломбо", ""), "Үзүүлэх: Цоорол, ломбо");
  assert.equal(composeBookingNote("", "зөвхөн тайлбар"), "зөвхөн тайлбар");
  assert.equal(isVisitReason("Бусад"), true);
  assert.equal(isVisitReason("Хуурамч"), false);
});
