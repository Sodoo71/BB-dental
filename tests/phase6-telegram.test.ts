import test from "node:test";
import assert from "node:assert/strict";
import { safeNextPath } from "../lib/safe-redirect";
import {
  appointmentWebUrl,
  bookingEventTitle,
  bookingKeyboard,
} from "../lib/booking-notify";

const ID = "22222222-2222-4222-8222-222222222222";

test("login `next` accepts only internal /erp paths", () => {
  assert.equal(safeNextPath(`/erp/calendar?appointment=${ID}`), `/erp/calendar?appointment=${ID}`);
  assert.equal(safeNextPath("/erp"), "/erp");
  for (const bad of [
    "https://evil.example/erp",
    "//evil.example/erp",
    "/\\evil.example",
    "javascript:alert(1)",
    "/login",
    "/erpx",
    "/erp/../admin",
    "",
    null,
    undefined,
    "/erp\nSet-Cookie:x",
  ])
    assert.equal(safeNextPath(bad as string), "/erp", String(bad));
});

test("web link opens the appointment in the ERP calendar", () => {
  assert.equal(
    appointmentWebUrl("https://clinic.example", ID),
    `https://clinic.example/erp/calendar?appointment=${ID}`,
  );
  assert.equal(appointmentWebUrl(undefined, ID), null);
  assert.equal(appointmentWebUrl("ftp://x", ID), null);
  assert.equal(appointmentWebUrl("not a url", ID), null);
});

test("new and changed bookings keep confirm/cancel next to the web button", () => {
  const url = appointmentWebUrl("https://clinic.example", ID);
  const keyboard = bookingKeyboard("created", ID, "abcd1234", url)!;
  assert.deepEqual(keyboard.inline_keyboard[0].map((b) => b.callback_data), [
    `appt:confirm:${ID}:abcd1234`,
    `appt:cancel:${ID}:abcd1234`,
  ]);
  assert.deepEqual(keyboard.inline_keyboard[1], [{ text: "🌐 Веб дээр нээх", url }]);
  assert.equal(bookingKeyboard("changed", ID, "t", url)!.inline_keyboard.length, 2);
});

test("cancelled bookings only link to the web; no APP_URL → no url button", () => {
  const cancelled = bookingKeyboard("cancelled", ID, "t", "https://c.example/x")!;
  assert.equal(cancelled.inline_keyboard.length, 1);
  assert.equal(cancelled.inline_keyboard[0][0].url, "https://c.example/x");
  assert.equal(bookingKeyboard("cancelled", ID, "t", null), undefined);
  const noUrl = bookingKeyboard("created", ID, "t", null)!;
  assert.equal(noUrl.inline_keyboard.length, 1);
});

test("each event has its own title", () => {
  assert.match(bookingEventTitle.created, /ШИНЭ/);
  assert.match(bookingEventTitle.changed, /ӨӨРЧЛӨГДЛӨӨ/);
  assert.match(bookingEventTitle.cancelled, /ЦУЦЛАГДЛАА/);
});

test("booking message names the general visit and complaint", async () => {
  const { bookingMessage } = await import("../lib/booking");
  const base = {
    date: "2026-12-10",
    startTime: "10:30",
    doctor: { name: "Эмч Б" },
    patient: { name: "Бат", phone: "99112233" },
    service: null,
    note: "Үзүүлэх: Шүд өвдөж байна\nАраа өвдөж байна",
  };
  const created = bookingMessage(base, "created");
  assert.match(created, /ШИНЭ ЦАГИЙН ЗАХИАЛГА/);
  assert.match(created, /Ерөнхий үзлэг/);
  assert.match(created, /📝 Үзүүлэх: Шүд өвдөж байна\nАраа өвдөж байна/);
  assert.match(created, /баталгаажуулах эсвэл цуцлах/);
  const cancelled = bookingMessage(base, "cancelled");
  assert.match(cancelled, /ЦУЦЛАГДЛАА/);
  assert.doesNotMatch(cancelled, /баталгаажуулах эсвэл цуцлах/);
});
