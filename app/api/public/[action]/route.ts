import { publicSettingKeys } from "@/lib/clinic-settings";
import {
  calendarAvailability,
  earliestAvailability,
} from "@/lib/availability-suggestions";
import { connection } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import {
  publicBookingSchema,
  createBooking,
  availability,
} from "@/lib/booking";
import { rateLimit } from "@/lib/auth";
import { dateSchema, today } from "@/lib/domain";
import { categoriesFromServices } from "@/lib/service-categories";
import { captureServerError } from "@/lib/monitoring";
import {
  ApiError,
  body,
  ensureDatabase,
  json,
  safe,
  sameOrigin,
} from "@/lib/http";
type Ctx = { params: Promise<{ action: string }> };

function publicDoctors() {
  return db.doctor.findMany({
    where: { active: true },
    select: { id: true, name: true, specialty: true, imageUrl: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
}

async function readPublicClinicSettings() {
  const settings = await db.setting.findMany({
    where: { key: { in: [...publicSettingKeys] } },
    select: { key: true, value: true },
  });
  return Object.fromEntries(settings.map(({ key, value }) => [key, value]));
}

export async function GET(req: Request, ctx: Ctx) {
  return safe(async () => {
    await connection();
    ensureDatabase();
    const { action } = await ctx.params;
    const q = new URL(req.url).searchParams;
    // Public booking is always a general appointment (no service): the
    // length is the admin's generalAppointmentMinutes setting.
    if (action === "calendar") {
      const data = z
        .object({
          doctorId: z.string().uuid().optional(),
          from: dateSchema,
          days: z.coerce.number().int().min(1).max(31),
        })
        .parse(Object.fromEntries(q));
      const items = await calendarAvailability(
        null,
        data.doctorId,
        data.from,
        data.days,
      );
      return json({ dates: [...new Set(items.map((item) => item.date))] });
    }
    if (action === "earliest") {
      const data = z
        .object({
          doctorId: z.string().uuid().optional(),
          from: dateSchema.optional(),
        })
        .parse(Object.fromEntries(q));
      return json({
        items: await earliestAvailability(null, data.doctorId, data.from),
      });
    }
    if (action === "clinic")
      return json({ clinic: await readPublicClinicSettings() });
    if (action === "catalog") {
      // Doctors and clinic settings never depend on the service tables, so a
      // missing migration there cannot take down booking (doctor step).
      const [clinic, doctors] = await Promise.all([
        readPublicClinicSettings(),
        db.doctor.findMany({
          where: { active: true },
          orderBy: [{ sortOrder: "asc" }, { name: "asc" }, { id: "asc" }],
          select: { id: true, name: true, specialty: true, bio: true, imageUrl: true },
        }),
      ]);
      const serviceOrder = [
        { sortOrder: "asc" as const },
        { category: "asc" as const },
        { name: "asc" as const },
        { id: "asc" as const },
      ];
      const baseSelect = {
        id: true,
        name: true,
        imageUrl: true,
        category: true,
        description: true,
        // No price: the public site shows services without prices.
      };
      try {
        const [services, categories] = await Promise.all([
          db.service.findMany({
            where: { active: true },
            select: { ...baseSelect, categoryId: true },
            orderBy: serviceOrder,
          }),
          db.serviceCategory.findMany({
            where: { active: true },
            orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
            select: { id: true, name: true, description: true, icon: true, imageUrl: true, sortOrder: true, active: true },
          }),
        ]);
        return json({ clinic, services, categories, doctors });
      } catch (error) {
        // ServiceCategory / Service.categoryId not migrated yet: fall back to
        // the Service.category text so the home page still works.
        captureServerError(error, { route: "public/catalog", fallback: "categories-from-services" });
        const services = await db.service
          .findMany({ where: { active: true }, select: baseSelect, orderBy: serviceOrder })
          .catch(() => []);
        return json({ clinic, services, categories: categoriesFromServices(services), doctors });
      }
    }
    if (action === "suggestions") {
      const date = dateSchema.parse(q.get("date") || today());
      const doctors = await publicDoctors();
      const suggestions = await Promise.all(
        doctors.map(async (doctor) => ({
          doctor,
          slots: await availability(doctor.id, null, date),
        })),
      );
      return json({ suggestions: suggestions.filter((s) => s.slots.length) });
    }
    if (action === "availability") {
      const data = z
        .object({ doctorId: z.string().uuid().optional(), date: dateSchema })
        .parse(Object.fromEntries(q));
      if (data.doctorId)
        return json({ slots: await availability(data.doctorId, null, data.date) });
      // "Аль ч эмч": any time at which at least one doctor is free.
      const doctors = await publicDoctors();
      const all = await Promise.all(
        doctors.map((doctor) => availability(doctor.id, null, data.date)),
      );
      return json({ slots: [...new Set(all.flat())].sort() });
    }
    throw new ApiError(404, "Олдсонгүй.");
  });
}
export async function POST(req: Request, ctx: Ctx) {
  return safe(async () => {
    sameOrigin(req);
    ensureDatabase();
    const { action } = await ctx.params;
    if (action === "booking") {
      const data = publicBookingSchema.parse(await body(req));
      await rateLimit(`booking:${data.phone}`, 6, 3600);
      const created = await createBooking(data);
      return json(
        {
          id: created.id,
          date: created.date,
          startTime: created.startTime,
          doctorName: created.doctor.name,
        },
        201,
      );
    }
    throw new ApiError(404, "Олдсонгүй.");
  });
}
