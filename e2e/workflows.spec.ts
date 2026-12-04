// Role workflows end to end (runs with the same webServer/DB as erp.spec.ts).
import {
  test,
  expect,
  request as playwrightRequest,
  type APIRequestContext,
} from "@playwright/test";
import { PrismaClient } from "../app/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { hash } from "bcryptjs";
import { today } from "../lib/domain";

test.describe.configure({ mode: "serial" });
const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.ERP_TEST_DATABASE_URL! }),
});
const origin = "http://localhost:3100";
const password = "ERP-qa-password-2026";
const base = String(Date.now()).slice(-5);
const phones = {
  admin: `88${base}1`,
  doctor: `88${base}2`,
  other: `88${base}3`,
  reception: `88${base}4`,
  patient: `88${base}5`,
  applicant: `88${base}6`,
};
const day = new Date(Date.parse(today()) + 3 * 86400000).toISOString().slice(0, 10);
let admin: APIRequestContext, doctor: APIRequestContext, other: APIRequestContext, reception: APIRequestContext;
let doctorId = "";
let patientId = "";

const post = (ctx: APIRequestContext, url: string, data: unknown) =>
  ctx.post(url, { data, headers: { Origin: origin } });
const patch = (ctx: APIRequestContext, url: string, data: unknown) =>
  ctx.patch(url, { data, headers: { Origin: origin } });
async function login(phone: string) {
  const ctx = await playwrightRequest.newContext({ baseURL: origin });
  const response = await post(ctx, "/api/auth/login", { phone, password });
  expect(response.status(), await response.text()).toBe(200);
  return ctx;
}

test.beforeAll(async () => {
  const passwordHash = await hash(password, 12);
  for (const [key, role] of [
    ["admin", "ADMIN"],
    ["doctor", "DOCTOR"],
    ["other", "DOCTOR"],
    ["reception", "RECEPTION"],
  ] as const) {
    const user = await db.user.create({
      data: { name: `WF ${key}`, phone: phones[key], role, passwordHash },
    });
    if (role === "DOCTOR") {
      const created = await db.doctor.create({
        data: {
          userId: user.id,
          name: `WF ${key}`,
          specialty: "Шүдний эмч",
          schedules: {
            create: Array.from({ length: 7 }, (_, weekday) => ({
              weekday,
              startTime: "09:00",
              endTime: "18:00",
            })),
          },
        },
      });
      if (key === "doctor") doctorId = created.id;
    }
  }
  patientId = (
    await db.patient.create({ data: { name: "WF өвчтөн", phone: phones.patient } })
  ).id;
  [admin, doctor, other, reception] = await Promise.all([
    login(phones.admin),
    login(phones.doctor),
    login(phones.other),
    login(phones.reception),
  ]);
});

test.afterAll(async () => {
  await Promise.all([admin, doctor, other, reception].map((c) => c?.dispose()));
  await db.$disconnect();
});

for (const [role, phone, home] of [
  ["ADMIN", () => phones.admin, "Цагийн тоо"],
  ["DOCTOR", () => phones.doctor, "Өнөөдрийн өвчтөнүүд"],
  ["RECEPTION", () => phones.reception, "Өнөөдрийн цагууд"],
] as const) {
  test(`${role} signs in through the login page`, async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Утасны дугаар", { exact: true }).fill(phone());
    await page.getByLabel("Нууц үг", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Нэвтрэх", exact: true }).click();
    await expect(page).toHaveURL(/\/erp$/);
    await expect(page.getByText(home).first()).toBeVisible();
  });
}

test("signed-out deep link returns to the appointment after login", async ({ page }) => {
  const appointment = await db.appointment.create({
    data: {
      patientId,
      doctorId,
      date: day,
      startTime: "16:00",
      endTime: "16:30",
    },
  });
  await page.goto(`/erp/calendar?appointment=${appointment.id}`);
  await expect(page).toHaveURL(/\/login\?next=/);
  await page.getByLabel("Утасны дугаар", { exact: true }).fill(phones.doctor);
  await page.getByLabel("Нууц үг", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Нэвтрэх", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`appointment=${appointment.id}`));
  // The booking calendar opens that day with the appointment sheet.
  await expect(page.getByRole("dialog", { name: "Захиалга" })).toContainText("WF өвчтөн");
  // Another doctor cannot open it.
  expect((await other.get(`/api/erp/appointments/${appointment.id}`)).status()).toBe(404);
});

test("reception books, repeats and gives a walk-in the nearest free slot", async () => {
  const slots = await (
    await reception.get(`/api/erp/availability?doctorId=${doctorId}&date=${day}`)
  ).json();
  const first = await post(reception, "/api/erp/appointments", {
    patientId,
    name: "WF өвчтөн",
    phone: phones.patient,
    doctorId,
    date: day,
    startTime: slots.slots[0],
  });
  expect(first.status(), await first.text()).toBe(201);
  const firstId = (await first.json()).id;
  const again = await (
    await reception.get(`/api/erp/availability?doctorId=${doctorId}&date=${day}`)
  ).json();
  const repeat = await post(reception, "/api/erp/appointments", {
    patientId,
    name: "WF өвчтөн",
    phone: phones.patient,
    doctorId,
    date: day,
    startTime: again.slots[0],
    repeatOfId: firstId,
  });
  expect(repeat.status(), await repeat.text()).toBe(201);

  const suggestion = await (await reception.get("/api/reception/next-free-slot")).json();
  expect(suggestion.slot).toBeTruthy();
  const walkIn = await post(reception, "/api/erp/appointments", {
    patientId,
    name: "WF өвчтөн",
    phone: phones.patient,
    doctorId: suggestion.slot.doctorId,
    date: suggestion.slot.date,
    startTime: suggestion.slot.startTime,
    note: "Цаггүй ирсэн",
  });
  expect(walkIn.status(), await walkIn.text()).toBe(201);

  // Only an untouched PENDING booking may be deleted; staff bookings are CONFIRMED.
  const del = await reception.delete(`/api/erp/appointments/${firstId}`, {
    headers: { Origin: origin },
  });
  expect(del.status()).toBe(409);
});

test("doctor confirms and annotates only their own appointment", async () => {
  const appointment = await db.appointment.create({
    data: { patientId, doctorId, date: day, startTime: "17:00", endTime: "17:30", status: "PENDING" },
  });
  expect(
    (await patch(other, `/api/erp/appointments/${appointment.id}`, { status: "CONFIRMED" })).status(),
  ).toBe(403);
  const confirmed = await patch(doctor, `/api/erp/appointments/${appointment.id}`, {
    status: "CONFIRMED",
    note: "Рентген авна",
  });
  expect(confirmed.status(), await confirmed.text()).toBe(200);
  const saved = await db.appointment.findUniqueOrThrow({ where: { id: appointment.id } });
  expect(saved.status).toBe("CONFIRMED");
  expect(saved.note).toBe("Рентген авна");
  // Cancelled appointments cannot be reopened by the doctor.
  await patch(doctor, `/api/erp/appointments/${appointment.id}`, { status: "CANCELLED" });
  expect(
    (await patch(doctor, `/api/erp/appointments/${appointment.id}`, { status: "CONFIRMED" })).status(),
  ).toBe(409);
});

test("new registrations wait for admin approval; one click approves", async ({ page }) => {
  await db.setting.upsert({
    where: { key: "autoApproveRegistrations" },
    create: { key: "autoApproveRegistrations", value: "none" },
    update: { value: "none" },
  });
  const anon = await playwrightRequest.newContext({ baseURL: origin });
  const registered = await post(anon, "/api/auth/register", {
    name: "WF шинэ ресепшн",
    phone: phones.applicant,
    telegramChatId: "",
    password,
    passwordConfirmation: password,
    requestedRole: "RECEPTION",
  });
  expect(registered.status(), await registered.text()).toBe(201);
  expect((await post(anon, "/api/auth/login", { phone: phones.applicant, password })).status()).toBe(403);

  await page.goto("/login");
  await page.getByLabel("Утасны дугаар", { exact: true }).fill(phones.admin);
  await page.getByLabel("Нууц үг", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Нэвтрэх", exact: true }).click();
  await expect(page).toHaveURL(/\/erp$/);
  await page.getByRole("button", { name: "WF шинэ ресепшн — зөвшөөрөх" }).click();
  await expect(page.getByRole("button", { name: "WF шинэ ресепшн — зөвшөөрөх" })).toHaveCount(0);
  expect((await post(anon, "/api/auth/login", { phone: phones.applicant, password })).status()).toBe(200);
  await anon.dispose();
});

test("module overrides are enforced on the server and protect admins", async () => {
  const receptionUser = await db.user.findUniqueOrThrow({ where: { phone: phones.reception } });
  const adminUser = await db.user.findUniqueOrThrow({ where: { phone: phones.admin } });
  expect((await reception.get("/api/reception/invoices")).status()).toBe(200);
  expect((await reception.get("/api/erp/inventory")).status()).toBe(403);

  // Switch POS off, grant inventory.
  expect(
    (await post(admin, `/api/erp/user-modules/${receptionUser.id}`, { module: "pos", enabled: false })).status(),
  ).toBe(200);
  expect(
    (await post(admin, `/api/erp/user-modules/${receptionUser.id}`, { module: "inventory", enabled: true })).status(),
  ).toBe(200);
  expect((await reception.get("/api/reception/invoices")).status()).toBe(403);
  expect((await reception.get("/api/erp/inventory")).status()).toBe(200);
  expect(
    await db.auditLog.count({ where: { entityId: receptionUser.id, action: { startsWith: "MODULE_" } } }),
  ).toBeGreaterThanOrEqual(2);

  // Reception cannot manage permissions even with extra modules.
  expect(
    (await post(reception, `/api/erp/user-modules/${receptionUser.id}`, { module: "settings", enabled: true })).status(),
  ).toBe(403);
  // An admin cannot remove «Тохиргоо & Эрх» from themselves.
  expect(
    (await post(admin, `/api/erp/user-modules/${adminUser.id}`, { module: "settings", enabled: false })).status(),
  ).toBe(400);

  // Reset back to defaults.
  expect((await post(admin, `/api/erp/user-modules/${receptionUser.id}`, { reset: true })).status()).toBe(200);
  expect((await reception.get("/api/reception/invoices")).status()).toBe(200);
  expect((await reception.get("/api/erp/inventory")).status()).toBe(403);
});

test("admin covers the front desk: reception APIs accept ADMIN", async () => {
  expect((await admin.get("/api/reception/queue")).status()).toBe(200);
  expect((await admin.get("/api/reception/invoices")).status()).toBe(200);
  expect((await doctor.get("/api/reception/invoices")).status()).toBe(403);
});
