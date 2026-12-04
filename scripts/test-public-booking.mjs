// Browser regression checks for the one-screen general booking. All APIs are
// mocked with isolated fixtures (100 services, 2 doctors).
// Start the local app, then run: UI_BASE_URL=http://localhost:3101 node scripts/test-public-booking.mjs
import { chromium, expect } from "@playwright/test";
import { mkdir } from "node:fs/promises";

const base = process.env.UI_BASE_URL || "http://localhost:3101";
const output = process.env.UI_QA_OUTPUT || "/private/tmp/bb-booking-qa";
await mkdir(output, { recursive: true });
const date = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Ulaanbaatar",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
}).format(new Date());
const doctors = [
  { id: "doctor-a", name: "Эмч А", specialty: "Ерөнхий эмчилгээ" },
  { id: "doctor-b", name: "Эмч Б", specialty: "Гажиг засал" },
];
const services = Array.from({ length: 100 }, (_, i) => ({
  id: `service-${i + 1}`,
  name: `Үйлчилгээ ${String(i + 1).padStart(3, "0")} · Шүдний үзлэг, оношилгоо`,
  category: i % 2 ? "Гажиг засал" : "Ерөнхий эмчилгээ",
  description: "Мэргэжлийн эмчийн үзлэг, зөвлөгөө, дэлгэрэнгүй оношилгоо.",
  imageUrl: "",
  price: 35000 + i * 1000,
  doctorIds: [],
}));
const browser = await chromium.launch({ headless: true });
try {
  for (const width of [360, 768, 1280]) {
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      colorScheme: "light",
    });
    page.setDefaultTimeout(10000);
    const errors = [];
    const calls = [];
    let booking;
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/api/**", async (route) => {
      const url = new URL(route.request().url());
      calls.push(url.pathname);
      let json = {};
      if (url.pathname.endsWith("/catalog"))
        json = {
          services,
          doctors,
          clinic: { generalAppointmentMinutes: "30", phone: "9596-3531" },
        };
      if (url.pathname.endsWith("/clinic")) json = { clinic: {} };
      if (url.pathname.endsWith("/calendar")) json = { dates: [date] };
      if (url.pathname.endsWith("/earliest"))
        json = {
          items: [{ date, startTime: "15:00", doctorId: "doctor-a", doctorName: "Эмч А" }],
        };
      if (url.pathname.endsWith("/availability"))
        json = { slots: ["10:00", "14:00", "15:00"] };
      if (url.pathname.endsWith("/booking")) {
        booking = route.request().postDataJSON();
        json = { id: "booking", date, startTime: booking.startTime, doctorName: "Эмч Б" };
      }
      await route.fulfill({ status: 200, json });
    });

    // Service list is information only; its links go to general booking.
    await page.goto(base);
    await expect(page.locator(".header-book")).toHaveAttribute("href", "/booking");

    // Doctor preselected from the URL, no service step.
    await page.goto(`${base}/booking?doctor=doctor-b`);
    await expect(page.getByRole("heading", { name: "Цаг захиалах" })).toBeVisible();
    await expect(page.locator(".gb-doctor.is-selected")).toContainText("Эмч Б");
    await expect(page.getByText("30 минут", { exact: false }).first()).toBeVisible();
    await page.locator(".gb-slots-grid .time-slot-btn", { hasText: "14:00" }).click();
    await page.getByLabel(/Нэр/).fill("Бат");
    await page.getByLabel(/Утасны дугаар/).fill("99112244");
    await page.getByLabel(/Гомдол/).fill("Шүд эмзэглэнэ");
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    expect(overflow).toBe(false);
    await page.screenshot({ path: `${output}/booking-${width}.png`, fullPage: true });
    await page.getByRole("button", { name: "Цаг баталгаажуулах" }).click();
    await expect(
      page.getByRole("heading", { name: "Таны цаг амжилттай бүртгэгдлээ" }),
    ).toBeVisible();
    expect(booking).toMatchObject({
      name: "Бат",
      phone: "99112244",
      doctorId: "doctor-b",
      startTime: "14:00",
      note: "Шүд эмзэглэнэ",
    });
    expect(booking).not.toHaveProperty("serviceId");

    // "Аль ч эмч" sends no doctorId; the server assigns one.
    await page.goto(`${base}/booking?date=${date}&time=15:00`);
    await expect(page.locator(".gb-doctor.is-selected")).toContainText("Аль ч эмч");
    await expect(page.locator(".time-slot-btn.is-selected")).toHaveText("15:00");
    await page.getByLabel(/Нэр/).fill("Болд");
    await page.getByLabel(/Утасны дугаар/).fill("88112233");
    await page.getByRole("button", { name: "Цаг баталгаажуулах" }).click();
    await expect(page.getByText("Эмч Б")).toBeVisible();
    expect(booking).not.toHaveProperty("doctorId");

    // No phone-number lookup endpoints are ever called.
    expect(calls.some((p) => /lookup|returning-contact/.test(p))).toBe(false);
    expect(errors).toEqual([]);
    console.log(
      `PASS ${width}px: one-screen general booking, doctor deep link, any-doctor, complaint field, no service step, no overflow or browser errors.`,
    );
    await page.close();
  }
} finally {
  await browser.close();
}
