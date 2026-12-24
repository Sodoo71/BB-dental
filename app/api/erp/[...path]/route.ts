import { autoConsumeTreatmentBOM, getServiceMaterials, materialCounts, replaceServiceMaterials } from "@/lib/bom";
import { bomProblems } from "@/lib/bom-plan";
import { schedulePolicy, scheduleLockDays } from "@/lib/schedule-policy";
import { appointmentDuration, serviceLabel } from "@/lib/booking-rules";
import { syncDoctorLink } from "@/lib/staff-roles";
import { MODULES, effectiveModules } from "@/lib/modules";
import {
  moduleMatrix,
  moduleOverrideSchema,
  overrideChangeError,
} from "@/lib/module-overrides";
import {
  grantedByOverride,
  permitRoles,
  requireApiModule,
} from "@/lib/permissions";
import {
  canDeleteAppointment,
  doctorStatusTransitions,
  receptionStatusTransitions,
} from "@/lib/appointment-rules";
import {
  saveLeave,
  removeLeave,
  saveWeek,
  reviewLeave,
  weekSchema,
  submitWeekAsRequests,
} from "@/lib/schedule-actions";
import { createHash, randomBytes } from "node:crypto";
import {
  telegramConfig,
  telegramStatus,
  telegramCall,
  telegramIdentity,
  rememberBot,
  sealToken,
  webhookUrl,
  webhookSecret,
} from "@/lib/telegram";
import {
  editableSettingKeys,
  settingValue,
  clinicBatchSchema,
} from "@/lib/clinic-settings";
import { isCloudinaryImage } from "@/lib/cloudinary";
import { adminTelegramPasswordReset } from "@/lib/accounts";
import { z } from "zod";
import { hash } from "bcryptjs";
import { db } from "@/lib/db";
import { Prisma } from "@/app/generated/prisma/client";
import {
  audit,
  patientAccess,
  patientScope,
  clinicalScope,
  rateLimit,
  requireUser,
  type Actor,
} from "@/lib/auth";
import { ApiError, body, json, safe, sameOrigin } from "@/lib/http";
import {
  dateSchema,
  timeSchema,
  periodRange,
  today,
  nowTime,
  clock,
  minutes,
} from "@/lib/domain";
import {
  staffBookingSchema,
  createBooking,
  doctorLock,
  availability,
  notifyDoctor,
  notifyBooking,
  notifyAppointment,
  generalAppointmentMinutes,
} from "@/lib/booking";
import * as v from "@/lib/validation";
import { reportData } from "@/lib/reports";
import { adminDashboard } from "@/lib/admin-dashboard";
import { allowedNavMode, navMetrics } from "@/lib/nav-metrics";
import { doctorHome } from "@/lib/role-dashboards";
import { affectedAppointments } from "@/lib/schedule-impact";
import { categoryIdFor } from "@/lib/service-category-sync";
import { groupServiceBulkItems } from "@/lib/service-bulk";
import { invoiceBalance } from "@/lib/invoice-math";

type Ctx = { params: Promise<{ path: string[] }> };
const staff = ["ADMIN", "RECEPTION"] as const;
/**
 * Role check for a resource. An admin's explicit module grant (per-user
 * override beyond the role defaults) also satisfies it; see lib/permissions.
 */
function permit(user: Actor, resource: string, roles: readonly string[]) {
  permitRoles(user, roles, "erp", resource);
}
function ownDoctor(user: Actor, id: string) {
  if (user.role === "DOCTOR" && user.doctor?.id !== id)
    throw new ApiError(403, "Зөвхөн өөрийн хуваарийг өөрчилнө.");
}
/**
 * Doctor filter for list views. A DOCTOR always sees only their own data.
 * Others may ask for `doctorId=me` (an admin who also works as a doctor, in
 * doctor mode) or a specific doctor id.
 */
function doctorFilter(user: Actor, q: URLSearchParams) {
  if (user.role === "DOCTOR") return user.doctor?.id || "none";
  const requested = q.get("doctorId");
  if (requested === "me") return user.doctor?.id || "none";
  return requested && /^[0-9a-f-]{36}$/i.test(requested) ? requested : undefined;
}
const patientWhere = patientScope;
const userSelect = {
  id: true,
  name: true,
  phone: true,
  email: true,
  telegramChatId: true,
  approvalStatus: true,
  approvedAt: true,
  role: true,
  active: true,
  doctor: { select: { id: true, name: true, active: true } },
  createdAt: true,
} as const;
export async function GET(req: Request, ctx: Ctx) {
  return safe(async () => {
    const user = await requireUser();
    const [resource, id] = (await ctx.params).path;
    requireApiModule(user, "erp", resource);
    // Reception reads the work-schedule calendar (roster/schedules/leaves) but
    // never writes it; write handlers keep their ADMIN/doctor checks.
    if (user.role === "RECEPTION" && !["options", "availability", "appointments", "patients", "roster", "schedules", "leaves", "nav-metrics", "dashboard", "schedule-policy"].includes(resource) && !grantedByOverride(user, "erp", resource))
      throw new ApiError(403, "Ресепшний ажлын хэсгийг ашиглана уу.");
    const q = new URL(req.url).searchParams;
    const search = (q.get("q") || "").slice(0, 100);
    const page = Math.max(1, Math.min(10000, Number(q.get("page")) || 1));
    const skip = (page - 1) * 50;
    let date = periodRange(
      q.get("period") || "all",
      q.get("year"),
      q.get("month"),
    );
    if (q.get("from") && q.get("to")) {
      const from = dateSchema.parse(q.get("from")),
        to = dateSchema.parse(q.get("to"));
      if (from > to || Date.parse(to) - Date.parse(from) > 31 * 86400000)
        throw new ApiError(
          400,
          "Календарын хугацаа 31 өдрөөс хэтэрч болохгүй.",
        );
      date = { gte: from, lte: to };
    }
    if (resource === "doctor-detail") {
      permit(user, resource, ["ADMIN"]);
      const doctorId = z.string().uuid().parse(id);
      const page = z.coerce
        .number()
        .int()
        .min(1)
        .max(100000)
        .parse(q.get("page") || 1);
      const doctor = await db.doctor.findUniqueOrThrow({
        where: { id: doctorId },
        select: {
          id: true,
          name: true,
          specialty: true,
          bio: true,
          imageUrl: true,
          active: true,
          schedules: { orderBy: { weekday: "asc" } },
          leaves: {
            where: { date: { gte: today() } },
            orderBy: { date: "asc" },
            take: 100,
          },
        },
      });
      const [total, completed, patients, appointments] = await Promise.all([
        db.appointment.count({ where: { doctorId } }),
        db.appointment.count({ where: { doctorId, status: "COMPLETED" } }),
        db.patient.count({ where: { appointments: { some: { doctorId } } } }),
        db.appointment.findMany({
          where: { doctorId },
          select: {
            id: true,
            date: true,
            startTime: true,
            status: true,
            patient: { select: { name: true } },
            service: { select: { name: true } },
          },
          orderBy: [{ date: "desc" }, { startTime: "desc" }, { id: "asc" }],
          skip: (page - 1) * 50,
          take: 50,
        }),
      ]);
      return json({
        doctor,
        stats: { total, completed, patients },
        appointments,
      });
    }
    if (resource === "system-status") {
      permit(user, resource, ["ADMIN"]);
      await rateLimit(`system-status:${user.id}`, 30, 3600);
      const start = performance.now();
      await db.$queryRaw`SELECT 1`;
      const latencyMs = Math.round(performance.now() - start);
      const [users, doctors, patients, appointments, services] =
        await Promise.all([
          db.user.count(),
          db.doctor.count(),
          db.patient.count(),
          db.appointment.count(),
          db.service.count(),
        ]);
      return json({
        status: "HEALTHY",
        latencyMs,
        dbProvider: "PostgreSQL",
        timestamp: new Date().toISOString(),
        counts: { users, doctors, patients, appointments, services },
      });
    }
    if (resource === "availability") {
      const data = z
        .object({
          doctorId: z.string().uuid(),
          // Empty/omitted = general appointment (generalAppointmentMinutes).
          serviceId: z.string().uuid().optional().or(z.literal("").transform(() => undefined)),
          date: dateSchema,
          excludeId: z.string().uuid().optional(),
        })
        .parse(Object.fromEntries(q));
      ownDoctor(user, data.doctorId);
      if (data.excludeId) {
        const existing = await db.appointment.findUnique({
          where: { id: data.excludeId },
        });
        if (!existing) throw new ApiError(404, "Захиалга олдсонгүй.");
        ownDoctor(user, existing.doctorId);
      }
      return json({
        slots: await availability(
          data.doctorId,
          data.serviceId,
          data.date,
          db,
          data.excludeId,
        ),
      });
    }
    if (resource === "roster") {
      const from = dateSchema.parse(q.get("from") || today()),
        to = dateSchema.parse(q.get("to") || from);
      if (from > to || Date.parse(to) - Date.parse(from) > 31 * 86400000)
        throw new ApiError(400, "31 хоногийн хугацаа сонгоно уу.");
      const setting = await db.setting.findUnique({
        where: { key: "scheduleLockDays" },
      });
      // Work-schedule calendar: a doctor sees and edits only their own row.
      const doctors = await db.doctor.findMany({
        where: {
          active: true,
          ...(user.role === "DOCTOR" ? { id: user.doctor?.id || "none" } : {}),
        },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        select: {
          id: true,
          name: true,
          specialty: true,
          schedules: true,
          leaves: {
            where: {
              date: { gte: from, lte: to },
              ...(user.role === "DOCTOR"
                ? {
                    OR: [
                      { status: "APPROVED" },
                      { doctorId: user.doctor?.id || "none" },
                    ],
                  }
                : {}),
            },
          },
          appointments: {
            where: {
              date: { gte: from, lte: to },
              status: { notIn: ["CANCELLED", "NO_SHOW"] },
              ...(user.role === "DOCTOR"
                ? { doctorId: user.doctor?.id || "none" }
                : {}),
            },
            select: {
              id: true,
              date: true,
              startTime: true,
              endTime: true,
              status: true,
            },
          },
        },
      });
      return json({
        policy: schedulePolicy(scheduleLockDays(setting?.value), today()),
        doctors: doctors.map((doctor) => ({
          ...doctor,
          leaves: doctor.leaves.map((leave) =>
            user.role === "DOCTOR" && doctor.id !== user.doctor?.id
              ? {
                  ...leave,
                  reason: "",
                  reviewedById: null,
                  reviewedAt: null,
                  replacesId: null,
                }
              : leave,
          ),
        })),
        nurses: await db.nurseShift.findMany({
          where: { date: { gte: from, lte: to } },
          orderBy: [{ date: "asc" }, { startTime: "asc" }],
        }),
      });
    }
    if (resource === "transfer-options") {
      permit(user, resource, ["ADMIN", "DOCTOR"]);
      return json({
        items: await db.doctor.findMany({
          where: {
            active: true,
            user: { active: true, approvalStatus: "APPROVED", role: "DOCTOR" },
          },
          select: { id: true, name: true, specialty: true },
          orderBy: { name: "asc" },
        }),
      });
    }
    if (resource === "options")
      return json({
        services: await db.service.findMany({
          where: { active: true },
          orderBy: { name: "asc" },
        }),
        doctors: await db.doctor.findMany({
          where: {
            active: true,
            ...(user.role === "DOCTOR"
              ? { id: user.doctor?.id || "none" }
              : {}),
          },
          select: { id: true, name: true, specialty: true },
        }),
      });
    if (resource === "schedule-impact") {
      // Bookings a planned working-hours change or leave would affect, shown
      // before the change is submitted. Doctors may only check themselves.
      const data = z
        .object({
          doctorId: z.string().uuid(),
          date: dateSchema,
          kind: z.enum(["hours", "block", "dayoff"]),
          startTime: timeSchema.optional(),
          endTime: timeSchema.optional(),
        })
        .parse(Object.fromEntries(q));
      ownDoctor(user, data.doctorId);
      if (data.kind !== "dayoff" && (!data.startTime || !data.endTime))
        throw new ApiError(400, "Эхлэх, дуусах цаг шаардлагатай.");
      const bookings = await db.appointment.findMany({
        where: { doctorId: data.doctorId, date: data.date },
        select: { id: true, startTime: true, endTime: true, status: true, patient: { select: { name: true } } },
        orderBy: { startTime: "asc" },
      });
      const change =
        data.kind === "dayoff"
          ? ({ kind: "dayoff" } as const)
          : ({ kind: data.kind, startTime: data.startTime!, endTime: data.endTime! } as const);
      return json({ items: affectedAppointments(bookings, change) });
    }
    if (resource === "doctor-home") {
      // Doctor dashboard: own appointments and patients only, no money.
      if (!user.doctor) throw new ApiError(403, "Эмчийн профайл холбогдоогүй байна.");
      return json(await doctorHome(user));
    }
    if (resource === "nav-metrics") {
      // Navigation badges for the user's workspace (admins may request the
      // doctor/reception view they are covering).
      const mode = allowedNavMode(user.role, q.get("mode"), Boolean(user.doctor));
      return json({ mode, metrics: await navMetrics(user, mode) });
    }
    if (resource === "admin-dashboard") {
      permit(user, resource, ["ADMIN"]);
      const preset = z.enum(["today", "7d", "month", "custom"]).catch("month").parse(q.get("period"));
      return json(await adminDashboard(undefined, { preset, from: q.get("from"), to: q.get("to") }));
    }
    if (resource === "dashboard") {
      if (user.role === "ADMIN" && q.get("view") !== "doctor-home")
        return json(await reportData(q));
      if (
        (user.role === "DOCTOR" || user.doctor) &&
        q.get("view") === "doctor-home"
      ) {
        const doctorId = user.doctor?.id || "none";
        const day = today();
        const [visits, upcoming] = await Promise.all([
          db.appointment.findMany({
            where: { doctorId, date: day, status: { notIn: ["CANCELLED", "NO_SHOW"] } },
            select: { patientId: true },
          }),
          db.appointment.findMany({
            where: {
              doctorId,
              status: { in: ["PENDING", "CONFIRMED"] },
              OR: [{ date: { gt: day } }, { date: day, startTime: { gte: nowTime() } }],
            },
            select: {
              id: true, date: true, startTime: true,
              patient: { select: { name: true } },
              service: { select: { name: true } },
            },
            orderBy: [{ date: "asc" }, { startTime: "asc" }, { id: "asc" }],
            take: 3,
          }),
        ]);
        const patients = [...new Set(visits.map((visit) => visit.patientId))];
        const returning = patients.length ? await db.appointment.groupBy({
          by: ["patientId"],
          where: { doctorId, patientId: { in: patients }, date: { lt: day }, status: "COMPLETED" },
        }) : [];
        return json({
          appointmentCount: visits.length,
          newPatients: patients.length - returning.length,
          returningPatients: returning.length,
          upcoming,
        });
      }
      const appointments = await db.appointment.findMany({
        where: {
          date,
          ...(user.role === "DOCTOR"
            ? { doctorId: user.doctor?.id || "none" }
            : {}),
        },
        select: { id: true, status: true, date: true, patientId: true },
      });
      return json({
        appointmentCount: appointments.length,
        patientCount: new Set(appointments.map((a) => a.patientId)).size,
        statuses: Object.fromEntries(
          [
            "PENDING",
            "CONFIRMED",
            "ARRIVED",
            "COMPLETED",
            "CANCELLED",
            "NO_SHOW",
          ].map((s) => [s, appointments.filter((a) => a.status === s).length]),
        ),
      });
    }
    if (resource === "reports") {
      permit(user, resource, ["ADMIN"]);
      return json(await reportData(q));
    }
    if (resource === "appointments" && id) {
      // Single appointment (Telegram «Веб дээр нээх» link). Doctors see only
      // their own appointments.
      const appointment = await db.appointment.findUnique({
        where: { id },
        include: {
          patient: { select: { id: true, name: true, phone: true } },
          doctor: { select: { id: true, name: true } },
          service: { select: { id: true, name: true } },
        },
      });
      if (!appointment || (user.role === "DOCTOR" && appointment.doctorId !== user.doctor?.id))
        throw new ApiError(404, "Захиалга олдсонгүй.");
      return json(appointment);
    }
    if (resource === "appointments") {
      const scopedDoctor = doctorFilter(user, q);
      const where: Prisma.AppointmentWhereInput = {
        date,
        ...(scopedDoctor ? { doctorId: scopedDoctor } : {}),
        ...(q.get("status")
          ? {
              status: z
                .enum([
                  "PENDING",
                  "CONFIRMED",
                  "ARRIVED",
                  "COMPLETED",
                  "CANCELLED",
                  "NO_SHOW",
                ])
                .parse(q.get("status")),
            }
          : {}),
        ...(q.get("date") ? { date: dateSchema.parse(q.get("date")) } : {}),
        ...(search
          ? {
              OR: [
                {
                  patient: { name: { contains: search, mode: "insensitive" } },
                },
                { patient: { phone: { contains: search } } },
                {
                  service: { name: { contains: search, mode: "insensitive" } },
                },
              ],
            }
          : {}),
      };
      return json({
        items: await db.appointment.findMany({
          where,
          include: {
            patient: { select: { id: true, name: true, phone: true } },
            doctor: { select: { id: true, name: true } },
            service: true,
          },
          orderBy: [{ date: "desc" }, { startTime: "asc" }],
          take: q.get("view") === "calendar" && q.get("from") ? undefined : 50,
          skip: q.get("view") === "calendar" ? undefined : skip,
        }),
        total: await db.appointment.count({ where }),
      });
    }
    if (resource === "patients" && user.role === "RECEPTION") {
      const select = { id: true, name: true, phone: true, birthDate: true, gender: true, guardianName: true, guardianPhone: true, address: true, allergies: true, active: true,
        ...(id ? { appointments: { include: { doctor: { select: { name: true } }, service: { select: { name: true } } }, orderBy: { date: "desc" as const } }, payments: { orderBy: { createdAt: "desc" as const } },
          // Treatment summary only (no diagnosis/clinical notes); doctors' internal notes are never sent to reception.
          treatments: { select: { id: true, date: true, service: { select: { name: true } }, doctor: { select: { name: true } } }, orderBy: { date: "desc" as const }, take: 20 } } : {}) };
      if (id) return json(await db.patient.findUniqueOrThrow({ where: { id }, select }));
      const where: Prisma.PatientWhereInput = { active: true, ...(search ? { OR: [{ name: { contains: search, mode: "insensitive" } }, { phone: { contains: search } }, { id: { contains: search } }] } : {}) };
      return json({ items: await db.patient.findMany({ where, select, take: 50, skip, orderBy: { name: "asc" } }), total: await db.patient.count({ where }) });
    }
    if (resource === "patients") {
      if (id) {
        const scope = await clinicalScope(user, id);
        return json(
          await db.patient.findUnique({
            where: { id },
            include: {
              notes: {
                include: { author: { select: { name: true, role: true } } },
                orderBy: { createdAt: "desc" },
              },
              transfers: {
                include: {
                  sourceDoctor: { select: { name: true } },
                  targetDoctor: { select: { name: true } },
                },
                orderBy: { createdAt: "desc" },
              },
              appointments: {
                where: scope,
                include: { doctor: { select: { name: true } }, service: true },
                orderBy: [{ date: "desc" }, { startTime: "desc" }],
              },
              treatments: {
                where: scope,
                include: {
                  doctor: { select: { name: true } },
                  service: { select: { name: true } },
                },
                orderBy: { date: "desc" },
              },
              ...(user.role !== "DOCTOR"
                ? { payments: { orderBy: { date: "desc" } } }
                : {}),
            },
          }).then(async (patient) => {
            if (!patient || user.role !== "DOCTOR") return patient;
            // Doctors see the outstanding balance (read-only), not payments.
            const invoices = await db.invoice.findMany({
              where: { patientId: id, status: "FINALIZED" },
              select: { total: true, payments: { where: { voidedAt: null }, select: { amount: true } } },
            });
            return {
              ...patient,
              balance: invoices.reduce(
                (s, i) => s + invoiceBalance(i.total, i.payments.reduce((t, p) => t + p.amount, 0)),
                0,
              ),
            };
          }),
        );
      }
      const where: Prisma.PatientWhereInput = {
        active: true,
        ...patientWhere(user),
        ...(search
          ? {
              AND: [
                {
                  OR: [
                    { name: { contains: search, mode: "insensitive" } },
                    { phone: { contains: search } },
                  ],
                },
              ],
            }
          : {}),
      };
      return json({
        items: await db.patient.findMany({
          where,
          orderBy: { name: "asc" },
          take: 50,
          skip,
        }),
        total: await db.patient.count({ where }),
      });
    }
    if (resource === "service-categories") {
      permit(user, resource, ["ADMIN"]);
      return json({
        items: await db.serviceCategory.findMany({
          orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
          include: { _count: { select: { services: true } } },
        }),
      });
    }
    if (resource === "services-admin") {
      // Full service list for the admin manager (incl. hidden services).
      permit(user, resource, ["ADMIN"]);
      const items = await db.service.findMany({
        orderBy: [{ sortOrder: "asc" }, { category: "asc" }, { name: "asc" }],
        take: 1000,
      });
      const bom = await materialCounts();
      return json({
        items: items.map((s) => ({ ...s, materialCount: bom.get(s.id) ?? 0 })),
        unconfigured: items.filter((s) => !s.durationConfigured).length,
      });
    }
    if (resource === "service-materials") {
      // BOM editor: the service's materials plus every active inventory item.
      permit(user, resource, ["ADMIN"]);
      const serviceId = q.get("serviceId");
      const [items, materials] = await Promise.all([
        db.inventoryItem.findMany({
          where: { active: true },
          select: { id: true, name: true, unit: true, quantity: true, sku: true },
          orderBy: { name: "asc" },
        }),
        serviceId ? getServiceMaterials(z.string().uuid().parse(serviceId)) : Promise.resolve([]),
      ]);
      return json({ items, materials });
    }
    if (resource === "services") {
      const where: Prisma.ServiceWhereInput = {
        ...(search
          ? {
              OR: [
                { name: { contains: search, mode: "insensitive" } },
                { category: { contains: search, mode: "insensitive" } },
              ],
            }
          : {}),
      };
      return json({
        items: await db.service.findMany({
          where,
          orderBy: [{ category: "asc" }, { name: "asc" }],
          take: 50,
          skip,
        }),
        total: await db.service.count({ where }),
      });
    }
    if (resource === "doctors")
      return json({
        items: await db.doctor.findMany({
          where:
            user.role === "DOCTOR" ? { id: user.doctor?.id || "none" } : {},
          include: { user: { select: { id: true, name: true, phone: true } } },
          orderBy: { name: "asc" },
        }),
      });
    if (resource === "schedules")
      return json({
        items: await db.schedule.findMany({
          where:
            user.role === "DOCTOR"
              ? { doctorId: user.doctor?.id || "none" }
              : {},
          include: { doctor: { select: { name: true } } },
          orderBy: [{ doctorId: "asc" }, { weekday: "asc" }],
        }),
      });
    if (resource === "leaves")
      return json({
        items: await db.leave.findMany({
          where:
            user.role === "DOCTOR"
              ? { doctorId: user.doctor?.id || "none" }
              : {},
          include: { doctor: { select: { name: true } } },
          orderBy: { date: "desc" },
          take: 200,
        }),
      });
    if (resource === "treatments" && user.role === "RECEPTION") throw new ApiError(403, "Эмнэлзүйн мэдээлэлд хандах эрхгүй.");
    if (resource === "treatments")
      return json({
        items: await db.treatment.findMany({
          where: {
            date,
            ...(user.role === "DOCTOR"
              ? { doctorId: user.doctor?.id || "none" }
              : {}),
            ...(search
              ? {
                  OR: [
                    {
                      patient: {
                        name: { contains: search, mode: "insensitive" },
                      },
                    },
                    {
                      service: {
                        name: { contains: search, mode: "insensitive" },
                      },
                    },
                  ],
                }
              : {}),
          },
          include: {
            patient: { select: { id: true, name: true, phone: true } },
            doctor: { select: { name: true } },
            service: { select: { name: true } },
          },
          orderBy: { date: "desc" },
          take: 50,
          skip,
        }),
      });
    if (resource === "payments") {
      permit(user, resource, staff);
      const where: Prisma.PaymentWhereInput = {
        date,
        ...(search
          ? {
              patient: {
                OR: [
                  { name: { contains: search, mode: "insensitive" } },
                  { phone: { contains: search } },
                ],
              },
            }
          : {}),
      };
      return json({
        items: await db.payment.findMany({
          where,
          include: {
            patient: { select: { name: true, phone: true } },
            appointment: { include: { service: { select: { name: true } } } },
          },
          orderBy: [{ date: "desc" }, { createdAt: "desc" }],
          take: 50,
          skip,
        }),
        total: await db.payment.count({ where }),
      });
    }
    if (resource === "expenses") {
      permit(user, resource, ["ADMIN"]);
      return json({
        items: await db.expense.findMany({
          where: { date },
          orderBy: { date: "desc" },
          take: 50,
          skip,
        }),
      });
    }
    if (resource === "inventory") {
      permit(user, resource, ["ADMIN", "RECEPTION"]);
      // low=1: at or below minimum stock (column-to-column comparison).
      const low = { quantity: { lte: db.inventoryItem.fields.minimum } };
      const where = {
        active: true,
        ...(q.get("low") === "1" ? low : {}),
        ...(search
          ? {
              OR: [
                { name: { contains: search, mode: "insensitive" as const } },
                { sku: { contains: search, mode: "insensitive" as const } },
                { supplier: { contains: search, mode: "insensitive" as const } },
              ],
            }
          : {}),
      };
      const [items, total, all, lowCount, outCount] = await Promise.all([
        db.inventoryItem.findMany({
          where,
          include: {
            movements: { orderBy: { createdAt: "desc" }, take: 10 },
            usedIn: {
              where: { service: { active: true } },
              select: { quantity: true, service: { select: { id: true, name: true } } },
            },
          },
          orderBy: { name: "asc" },
          take: 50,
          skip,
        }),
        db.inventoryItem.count({ where }),
        db.inventoryItem.count({ where: { active: true } }),
        db.inventoryItem.count({ where: { active: true, ...low } }),
        db.inventoryItem.count({ where: { active: true, quantity: 0 } }),
      ]);
      return json({ items, total, summary: { all, low: lowCount, out: outCount } });
    }
    if (resource === "documents")
      return json({
        items: await db.document.findMany({
          where: {
            ...(user.role === "DOCTOR" ? { patient: patientWhere(user) } : {}),
            ...(q.get("patientId") ? { patientId: q.get("patientId")! } : {}),
          },
          include: { patient: { select: { id: true, name: true } } },
          orderBy: { createdAt: "desc" },
          take: 50,
          skip,
        }),
      });
    if (resource === "user-modules") {
      // Managing permissions is reserved to real admins (no override).
      if (user.role !== "ADMIN") throw new ApiError(403, "Энэ үйлдлийг хийх эрхгүй.");
      if (!id) throw new ApiError(400, "Ажилтан сонгоно уу.");
      const target = await db.user.findUniqueOrThrow({
        where: { id },
        select: {
          id: true,
          role: true,
          moduleOverrides: { select: { module: true, enabled: true } },
        },
      });
      return json({
        userId: target.id,
        role: target.role,
        items: moduleMatrix(target.role, target.moduleOverrides),
      });
    }
    if (resource === "users") {
      permit(user, resource, ["ADMIN"]);
      return json({
        items: await db.user.findMany({
          select: userSelect,
          orderBy: { createdAt: "desc" },
        }),
      });
    }
    if (resource === "telegram-settings") {
      permit(user, resource, ["ADMIN"]);
      return json(await telegramStatus());
    }
    if (resource === "settings") {
      permit(user, resource, ["ADMIN"]);
      return json({
        items: await db.setting.findMany({
          where: { key: { in: [...editableSettingKeys] } },
        }),
      });
    }
    if (resource === "audit") {
      permit(user, resource, ["ADMIN"]);
      return json({
        items: await db.auditLog.findMany({
          orderBy: { createdAt: "desc" },
          take: 50,
          skip,
        }),
      });
    }
    throw new ApiError(404, "Модуль олдсонгүй.");
  });
}
export async function POST(req: Request, ctx: Ctx) {
  return safe(async () => {
    sameOrigin(req);
    const user = await requireUser();
    const [resource, id] = (await ctx.params).path;
    requireApiModule(user, "erp", resource);
    if (user.role === "RECEPTION" && !["appointments", "reschedule", "patients"].includes(resource) && !grantedByOverride(user, "erp", resource))
      throw new ApiError(403, "Энэ үйлдлийг хийх эрхгүй.");
    if (
      user.role === "DOCTOR" &&
      resource === "reschedule" &&
      !id
    )
      throw new ApiError(400, "Захиалгын ID шаардлагатай.");
    const input = await body(req);
    if (resource === "service-materials") {
      // Replace one service's BOM (which items, how many per treatment).
      permit(user, resource, ["ADMIN"]);
      const data = v.serviceMaterialsSchema.parse(input);
      const problems = bomProblems(data.materials);
      if (problems.length) throw new ApiError(400, problems[0]);
      const ids = data.materials.map((m) => m.itemId);
      const [service, found] = await Promise.all([
        db.service.findUnique({ where: { id: data.serviceId }, select: { id: true } }),
        db.inventoryItem.count({ where: { id: { in: ids }, active: true } }),
      ]);
      if (!service) throw new ApiError(404, "Үйлчилгээ олдсонгүй.");
      if (found !== ids.length) throw new ApiError(400, "Бараа материал олдсонгүй эсвэл идэвхгүй байна.");
      await replaceServiceMaterials(data.serviceId, data.materials);
      await audit(user, "SERVICE_BOM_UPDATE", "services", data.serviceId);
      return json({ count: data.materials.length });
    }
    if (resource === "services-bulk") {
      // Inline / bulk edits from the admin service manager.
      permit(user, resource, ["ADMIN"]);
      const { items } = v.serviceBulkSchema.parse(input);
      // One UPDATE … WHERE id IN (…) per distinct change instead of one per
      // service: saving 79 rows used to exceed the 5 s transaction limit on a
      // remote database (HTTP 500).
      const groups = groupServiceBulkItems(items);
      const results = await db.$transaction(
        groups.map((g) =>
          db.service.updateMany({
            where: { id: { in: g.ids } },
            data: {
              ...(g.duration !== undefined ? { duration: g.duration, durationConfigured: true } : {}),
              ...(g.active !== undefined ? { active: g.active } : {}),
            },
          }),
        ),
      );
      const updated = results.reduce((n, r) => n + r.count, 0);
      await audit(user, "SERVICES_BULK_UPDATE", "services", `${updated} items`);
      return json({ updated });
    }
    if (resource === "service-categories") {
      // Create (no id) or update (id) a public category. Renaming keeps the
      // linked services' category text in step.
      permit(user, resource, ["ADMIN"]);
      const data = v.serviceCategorySchema.parse(input);
      const saved = await db.$transaction(async (tx) => {
        if (!id) return tx.serviceCategory.create({ data });
        const previous = await tx.serviceCategory.findUniqueOrThrow({ where: { id } });
        const updated = await tx.serviceCategory.update({ where: { id }, data });
        if (previous.name !== updated.name)
          await tx.service.updateMany({ where: { categoryId: id }, data: { category: updated.name } });
        return updated;
      });
      await audit(user, id ? "UPDATE" : "CREATE", "service-categories", saved.id);
      return json(saved, id ? 200 : 201);
    }
    if (resource === "doctors-order") {
      // Public display order of doctors (home page and booking).
      permit(user, resource, ["ADMIN"]);
      const { ids } = z.object({ ids: z.array(z.string().uuid()).min(1).max(200) }).parse(input);
      await db.$transaction(
        ids.map((doctorId, index) =>
          db.doctor.update({ where: { id: doctorId }, data: { sortOrder: index } }),
        ),
      );
      await audit(user, "DOCTORS_REORDERED", "doctors", `${ids.length} items`);
      return json({ ok: true });
    }
    if (resource === "user-modules") {
      if (user.role !== "ADMIN") throw new ApiError(403, "Энэ үйлдлийг хийх эрхгүй.");
      if (!id) throw new ApiError(400, "Ажилтан сонгоно уу.");
      const reset = z.object({ reset: z.literal(true) }).safeParse(input).success;
      const changes = reset
        ? MODULES.filter((m) => !m.core).map((m) => ({ module: m.key, enabled: null }))
        : [moduleOverrideSchema.parse(input)];
      const items = await db.$transaction(async (tx) => {
        // Same lock as other staff/role changes.
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('bb-users'))::text AS locked`;
        const target = await tx.user.findUniqueOrThrow({
          where: { id },
          select: { id: true, role: true, active: true, approvalStatus: true },
        });
        const admins = await tx.user.findMany({
          where: { role: "ADMIN", active: true, approvalStatus: "APPROVED", id: { not: id } },
          select: { moduleOverrides: { select: { module: true, enabled: true } } },
        });
        const targetActiveAdmin =
          target.role === "ADMIN" && target.active && target.approvalStatus === "APPROVED";
        for (const change of changes) {
          const error = overrideChangeError({
            actorId: user.id,
            targetId: target.id,
            targetRole: target.role,
            module: change.module,
            enabled: change.enabled,
            targetIsLastActiveAdmin: targetActiveAdmin && admins.length === 0,
            otherActiveAdminsWithModule: admins.filter((a) =>
              effectiveModules("ADMIN", a.moduleOverrides).has(change.module as never),
            ).length,
          });
          if (error) throw new ApiError(400, error);
          if (change.enabled === null)
            await tx.userModuleOverride.deleteMany({
              where: { userId: id, module: change.module },
            });
          else
            await tx.userModuleOverride.upsert({
              where: { userId_module: { userId: id, module: change.module } },
              create: { userId: id, module: change.module, enabled: change.enabled, updatedById: user.id },
              update: { enabled: change.enabled, updatedById: user.id },
            });
          await tx.auditLog.create({
            data: {
              actorId: user.id,
              action:
                change.enabled === null
                  ? `MODULE_RESET:${change.module}`
                  : `MODULE_${change.enabled ? "ENABLE" : "DISABLE"}:${change.module}`,
              entity: "users",
              entityId: id,
            },
          });
        }
        return moduleMatrix(
          target.role,
          await tx.userModuleOverride.findMany({
            where: { userId: id },
            select: { module: true, enabled: true },
          }),
        );
      });
      return json({ userId: id, items });
    }
    if (resource === "my-week") {
      // A doctor (or an admin who also works as a doctor) submits their own
      // weekly hours as dated requests that follow scheduleLockDays.
      if (!user.doctor) throw new ApiError(403, "Эмчийн профайл холбогдоогүй байна.");
      const data = z
        .object({
          days: weekSchema.shape.days,
          weeks: z.coerce.number().int().min(1).max(8).default(4),
        })
        .parse(input);
      const result = await submitWeekAsRequests(
        data.days,
        { ...user, doctor: user.doctor },
        data.weeks,
      );
      await audit(user, "WEEK_HOURS_SUBMITTED", "leaves", user.doctor.id);
      return json(result);
    }
    if (resource === "schedule-week") {
      permit(user, resource, ["ADMIN"]);
      const data = weekSchema.parse(input);
      ownDoctor(user, data.doctorId);
      return json(await saveWeek(data, user.id));
    }
    if (resource === "leave-review") {
      permit(user, resource, ["ADMIN"]);
      const data = z
        .object({ status: z.enum(["APPROVED", "REJECTED"]) })
        .parse(input);
      if (!id) throw new ApiError(400, "Хүсэлт сонгоно уу.");
      return json(await reviewLeave(id, data.status, user.id));
    }
    let result: { id: string };
    if (resource === "appointment-reminder") {
      permit(user, resource, ["ADMIN", "DOCTOR"]);
      const appointmentId = z.string().uuid().parse(id);
      const appointment = await db.appointment.findUnique({
        where: { id: appointmentId },
        include: {
          patient: { select: { name: true, phone: true } },
          doctor: { select: { name: true, telegramChatId: true } },
          service: { select: { name: true } },
        },
      });
      if (
        !appointment ||
        (user.role === "DOCTOR" && appointment.doctorId !== user.doctor?.id)
      )
        throw new ApiError(404, "Захиалга олдсонгүй.");
      if (
        appointment.date < today() ||
        !["PENDING", "CONFIRMED", "ARRIVED"].includes(appointment.status)
      )
        throw new ApiError(
          409,
          "Зөвхөн хүлээгдэж буй үзлэгт сануулга илгээнэ.",
        );
      await rateLimit(`reminder:${appointment.id}`, 1, 60);
      await rateLimit(`reminder:actor:${user.id}`, 30, 3600);
      const sent = await notifyDoctor(
        appointment.doctor.telegramChatId,
        `🦷 ҮЗЛЭГИЙН САНУУЛГА\nЭмч: ${appointment.doctor.name}\nӨвчтөн: ${appointment.patient.name}\nУтас: ${appointment.patient.phone}\nҮйлчилгээ: ${serviceLabel(appointment.service)}\nӨдөр: ${appointment.date}\nЦаг: ${appointment.startTime}`,
        undefined,
        "booking",
      );
      if (!sent.ok)
        throw new ApiError(
          503,
          "Сануулга хүрсэнгүй. Telegram тохиргоо, Chat ID болон мэдэгдэл идэвхтэй эсэхийг шалгана уу.",
        );
      await audit(
        user,
        "APPOINTMENT_REMINDER_SENT",
        "appointments",
        appointment.id,
      );
      return json({ ok: true });
    }
    if (resource === "nurse-shifts") {
      permit(user, resource, ["ADMIN"]);
      const data = z
        .object({
          name: z.string().trim().min(2).max(100),
          date: dateSchema,
          startTime: timeSchema,
          endTime: timeSchema,
        })
        .parse(input);
      if (data.startTime >= data.endTime)
        throw new ApiError(400, "Дуусах цаг эхлэх цагаас хойш байна.");
      const shift = await db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`nurse:${data.date}:${data.name.toLocaleLowerCase()}`}))::text AS locked`;
        const overlap = await tx.nurseShift.count({
          where: {
            name: { equals: data.name, mode: "insensitive" },
            date: data.date,
            startTime: { lt: data.endTime },
            endTime: { gt: data.startTime },
          },
        });
        if (overlap)
          throw new ApiError(409, "Энэ сувилагчийн ээлж давхцаж байна.");
        return tx.nurseShift.create({ data });
      });
      await audit(user, "CREATE", "nurse-shifts", shift.id);
      return json(shift, 201);
    }
    if (resource === "telegram-settings") {
      permit(user, resource, ["ADMIN"]);
      const action = z
        .enum([
          "save",
          "test",
          "clear-token",
          "webhook-status",
          "webhook-install",
          "webhook-remove",
        ])
        .parse(input.action);
      if (action === "save") {
        const data = z
          .object({
            token: z.string().max(200).optional(),
            booking: z.boolean(),
            transfer: z.boolean(),
            recovery: z.boolean(),
          })
          .parse(input);
        const writes = [
          { key: "telegramBookingEnabled", value: String(data.booking) },
          { key: "telegramTransferEnabled", value: String(data.transfer) },
          { key: "telegramRecoveryEnabled", value: String(data.recovery) },
        ];
        if (data.token?.trim()) {
          const token = data.token.trim();
          if (!/^\d+:[A-Za-z0-9_-]{20,}$/.test(token))
            throw new ApiError(400, "Bot token-ийн хэлбэр буруу байна.");
          const sealed = sealToken(token);
          const bot = await telegramIdentity({
            token,
            booking: true,
            transfer: true,
            recovery: true,
            source: "database",
          });
          writes.push(
            { key: "telegramBotTokenEncrypted", value: sealed },
            { key: "telegramBotUsername", value: bot.username },
            { key: "telegramBotName", value: bot.name },
          );
        }
        await db.$transaction(
          writes.map((item) =>
            db.setting.upsert({
              where: { key: item.key },
              create: item,
              update: { value: item.value },
            }),
          ),
        );
      } else if (action === "clear-token")
        await db.setting.deleteMany({
          where: {
            key: {
              in: [
                "telegramBotTokenEncrypted",
                "telegramBotName",
                "telegramBotUsername",
              ],
            },
          },
        });
      else if (action === "test") {
        const bot = await telegramIdentity();
        await rememberBot(bot);
      } else if (action === "webhook-install")
        await telegramCall("setWebhook", {
          url: webhookUrl(),
          secret_token: await webhookSecret(),
          allowed_updates: ["message", "callback_query"],
          drop_pending_updates: false,
        });
      else if (action === "webhook-remove")
        await telegramCall("deleteWebhook", { drop_pending_updates: false });
      if (action.startsWith("webhook-")) {
        const info = await telegramCall("getWebhookInfo");
        await audit(user, action, "telegram", "settings");
        return json({
          url: info.url || "",
          pending: Number(info.pending_update_count || 0),
          lastError: String(info.last_error_message || ""),
        });
      }
      await audit(user, action, "telegram", "settings");
      return json(await telegramStatus());
    }
    if (resource === "telegram-link") {
      const targetId = id || user.id;
      if (user.role !== "ADMIN" && targetId !== user.id)
        throw new ApiError(403, "Өөр ажилтны Telegram холбоос үүсгэх эрхгүй.");
      const target = await db.user.findFirst({
        where: { id: targetId, active: true, approvalStatus: "APPROVED" },
      });
      if (!target) throw new ApiError(404, "Идэвхтэй ажилтан олдсонгүй.");
      await rateLimit(`telegram-link:${targetId}`, 10, 3600);
      const bot = await telegramIdentity();
      await rememberBot(bot);
      const token = randomBytes(24).toString("hex"),
        key = `telegramLink:${createHash("sha256").update(token).digest("hex")}`;
      await db.setting.create({
        data: {
          key,
          value: JSON.stringify({
            userId: targetId,
            expiresAt: Date.now() + 15 * 60000,
          }),
        },
      });
      await audit(user, "TELEGRAM_LINK_CREATED", "users", targetId);
      return json({
        url: `https://t.me/${bot.username}?start=${token}`,
        expiresIn: 900,
      });
    }
    if (resource === "telegram-user-test") {
      const targetId = id || user.id;
      if (user.role !== "ADMIN" && targetId !== user.id)
        throw new ApiError(403, "Өөр ажилтанд туршилт илгээх эрхгүй.");
      const target = await db.user.findUniqueOrThrow({
        where: { id: targetId },
      });
      const config = await telegramConfig();
      const sent = await notifyDoctor(
        target.telegramChatId,
        "BB Dental Clinic · Telegram холболтын туршилт амжилттай.",
        undefined,
        "test",
        config,
      );
      if (!sent.ok)
        throw new ApiError(
          503,
          "Мэдэгдэл хүрсэнгүй. Chat ID болон bot дээр /start дарсан эсэхээ шалгана уу.",
        );
      return json({ ok: true });
    }
    if (resource === "user-password-reset") {
      permit(user, resource, ["ADMIN"]);
      if (!id) throw new ApiError(400, "Ажилтан сонгоно уу.");
      await rateLimit(`admin-reset:actor:${user.id}`, 30, 3600);
      await rateLimit(`admin-reset:user:${id}`, 4, 3600);
      await adminTelegramPasswordReset(id, user.id);
      return json({
        ok: true,
        message: "Сэргээх холбоос ажилтны бүртгэлтэй Telegram руу илгээгдлээ.",
      });
    }
    if (resource === "telegram-test") {
      permit(user, resource, ["ADMIN", "DOCTOR"]);
      if (!id) throw new ApiError(400, "Эмч сонгоно уу.");
      ownDoctor(user, id);
      const doctor = await db.doctor.findUniqueOrThrow({ where: { id } });
      const sent = await notifyDoctor(
        doctor.telegramChatId,
        "BB Dental Clinic · Туршилтын мэдэгдэл. Эмчийн Telegram холболт ажиллаж байна.",
        undefined,
        "test",
      );
      if (!sent.ok)
        throw new ApiError(
          503,
          sent.code === "NOT_CONFIGURED"
            ? "Bot token эсвэл эмчийн Telegram Chat ID тохируулаагүй байна."
            : "Мэдэгдэл хүрсэнгүй. Bot дээр /start дарсан эсэх, Chat ID-гаа шалгана уу.",
        );
      result = doctor;
    } else if (resource === "user-approval") {
      permit(user, resource, ["ADMIN"]);
      if (!id) throw new ApiError(400, "Ажилтан сонгоно уу.");
      const data = z
        .object({
          status: z.enum(["APPROVED", "REJECTED"]),
          role: z.enum(["ADMIN", "DOCTOR", "RECEPTION"]),
        })
        .parse(input);
      result = await db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('bb-users'))::text AS locked`;
        const pending = await tx.user.findUniqueOrThrow({
          where: { id },
          include: { doctor: true },
        });
        if (pending.approvalStatus !== "PENDING")
          throw new ApiError(409, "Энэ бүртгэлийг өмнө нь хянасан байна.");
        const approved = data.status === "APPROVED";
        if (pending.doctor && data.role !== "DOCTOR")
          await tx.doctor.delete({ where: { id: pending.doctor.id } });
        if (data.role === "DOCTOR")
          await tx.doctor.upsert({
            where: { userId: id },
            create: {
              userId: id,
              name: pending.name,
              specialty: "Шүдний эмч",
              telegramChatId: pending.telegramChatId,
              active: approved,
            },
            update: {
              active: approved,
              telegramChatId: pending.telegramChatId,
            },
          });
        const updated = await tx.user.update({
          where: { id },
          data: {
            role: data.role,
            active: approved,
            approvalStatus: data.status,
            approvedById: user.id,
            approvedAt: new Date(),
          },
        });
        await tx.session.deleteMany({ where: { userId: id } });
        return updated;
      });
    } else if (resource === "patient-notes") {
      const data = v.patientNoteSchema.parse(input);
      await patientAccess(user, data.patientId);
      result = await db.patientNote.create({
        data: { ...data, authorId: user.id },
      });
    } else if (resource === "transfers") {
      permit(user, resource, ["ADMIN", "DOCTOR"]);
      const data = v.transferSchema.parse(input);
      await patientAccess(user, data.patientId);
      ownDoctor(user, data.sourceDoctorId);
      const transfer = await db.$transaction(async (tx) => {
        for (const doctorId of [
          data.sourceDoctorId,
          data.targetDoctorId,
        ].sort())
          await doctorLock(tx, doctorId);
        const target = await tx.doctor.findFirst({
          where: {
            id: data.targetDoctorId,
            active: true,
            user: { active: true, approvalStatus: "APPROVED", role: "DOCTOR" },
          },
        });
        if (!target)
          throw new ApiError(400, "Идэвхтэй, зөвшөөрөгдсөн эмч сонгоно уу.");
        const previous = await tx.patientTransfer.findFirst({
          where: {
            patientId: data.patientId,
            sourceDoctorId: data.sourceDoctorId,
            targetDoctorId: data.targetDoctorId,
          },
          orderBy: { createdAt: "desc" },
        });
        if (previous && Date.now() - previous.createdAt.getTime() < 10000)
          throw new ApiError(409, "Шилжүүлэг сая бүртгэгдсэн байна.");
        return tx.patientTransfer.create({
          data: { ...data, createdById: user.id },
          include: { targetDoctor: true },
        });
      });
      await notifyDoctor(
        transfer.targetDoctor.telegramChatId,
        "Танд өвчтөн шилжүүллээ. BB Dental ERP-ийн өвчтөний картаас дэлгэрэнгүй харна уу.",
        undefined,
        "transfer",
      );
      result = transfer;
    } else if (resource === "reschedule") {
      permit(user, resource, ["ADMIN", "RECEPTION", "DOCTOR"]);
      if (!id) throw new ApiError(400, "Захиалгын ID шаардлагатай.");
      const data = z
        .object({
          doctorId: z.string().uuid(),
          serviceId: z.string().uuid().nullable().optional(),
          date: dateSchema,
          startTime: timeSchema,
          force: z.boolean().default(false),
        })
        .parse(input);
      const { force, ...details } = data;
      const previous = await db.appointment.findUniqueOrThrow({
        where: { id },
      });
      const moved = await db.$transaction(async (tx) => {
        for (const doctor of [
          ...new Set([previous.doctorId, data.doctorId]),
        ].sort())
          await doctorLock(tx, doctor);
        const current = await tx.appointment.findUniqueOrThrow({
          where: { id },
        });
        if (current.doctorId !== previous.doctorId)
          throw new ApiError(
            409,
            "Захиалга өөрчлөгдсөн байна. Дахин ачаална уу.",
          );
        // A doctor may only move their own appointment, and only to themselves.
        if (
          user.role === "DOCTOR" &&
          (current.doctorId !== user.doctor?.id || data.doctorId !== user.doctor?.id)
        )
          throw new ApiError(403, "Зөвхөн өөрийн цагийг шилжүүлнэ.");
        if (user.role === "RECEPTION" && await tx.queueEntry.findUnique({ where: { appointmentId: id } }))
          throw new ApiError(409, "Ирсэн өвчтөний цагийг шилжүүлэхгүй. Давтан цаг үүсгэнэ үү.");
        if (["COMPLETED", "CANCELLED", "NO_SHOW"].includes(current.status))
          throw new ApiError(
            400,
            "Дууссан эсвэл цуцлагдсан захиалгыг шилжүүлэхгүй. Давтан цаг үүсгэнэ үү.",
          );
        if (
          !(
            await availability(data.doctorId, data.serviceId, data.date, tx, id, data.startTime, force)
          ).includes(data.startTime)
        )
          throw new ApiError(
            409,
            "Сонгосон цаг боломжгүй эсвэл давхардсан байна.",
          );
        const service = data.serviceId
          ? await tx.service.findUniqueOrThrow({ where: { id: data.serviceId } })
          : null;
        const duration = appointmentDuration(
          service,
          service ? 0 : await generalAppointmentMinutes(tx),
        );
        const appointment = await tx.appointment.update({
          where: { id },
          data: {
            ...details,
            serviceId: service?.id ?? null,
            endTime: clock(minutes(data.startTime) + duration),
            status: "CONFIRMED",
          },
          include: { doctor: true, service: true, patient: true },
        });
        if (force) await tx.auditLog.create({ data: { actorId: user.id, action: "APPOINTMENT_SCHEDULE_OVERRIDE", entity: "appointments", entityId: id } });
        return appointment;
      });
      // Same doctor → "changed"; moved to another doctor → the old doctor
      // gets a cancellation and the new doctor a new booking.
      if (previous.doctorId === moved.doctorId) await notifyBooking(moved, "changed");
      else {
        const oldDoctor = await db.doctor.findUnique({ where: { id: previous.doctorId } });
        if (oldDoctor)
          await notifyBooking(
            { ...moved, ...previous, doctor: oldDoctor, patient: moved.patient, service: moved.service },
            "cancelled",
          );
        await notifyBooking(moved, "created");
      }
      result = moved;
    } else if (resource === "appointments") {
      permit(user, resource, staff);
      const data = staffBookingSchema.parse(input);
      result = await createBooking(data, user.id, { allowScheduleOverride: data.force });
    } else if (resource === "patients") {
      permit(user, resource, staff);
      result = await db.patient.create({ data: user.role === "RECEPTION" ? v.patientSchema.omit({ medicalHistory: true, allergies: true }).parse(input) : v.patientSchema.parse(input) });
    } else if (resource === "services") {
      permit(user, resource, ["ADMIN"]);
      const data = v.serviceSchema.parse(input);
      if (
        (await db.doctor.count({ where: { id: { in: data.doctorIds } } })) !==
        new Set(data.doctorIds).size
      )
        throw new ApiError(400, "Үйлчилгээний эмч олдсонгүй.");
      result = await db.$transaction(async (tx) =>
        tx.service.create({
          data: { ...data, durationConfigured: true, categoryId: await categoryIdFor(tx, data.category) },
        }),
      );
    } else if (resource === "doctors") {
      permit(user, resource, ["ADMIN"]);
      const data = v.doctorSchema.parse(input);
      if (data.userId) {
        const linked = await db.user.findFirst({
          where: { id: data.userId, role: "DOCTOR", active: true },
        });
        if (!linked)
          throw new ApiError(400, "Идэвхтэй эмчийн данс сонгоно уу.");
      }
      result = await db.doctor.create({ data });
    } else if (resource === "users") {
      permit(user, resource, ["ADMIN"]);
      const { password, alsoDoctor, ...data } = v.userSchema.parse(input);
      result = await db.$transaction(async (tx) => {
        const u = await tx.user.create({
          data: {
            ...data,
            approvalStatus: "APPROVED",
            approvedById: user.id,
            approvedAt: new Date(),
            passwordHash: await hash(password, 12),
          },
        });
        await syncDoctorLink(tx, { ...u, alsoDoctor });
        return u;
      });
    } else if (resource === "schedules") {
      permit(user, resource, ["ADMIN"]);
      const data = v.scheduleSchema.parse(input);
      ownDoctor(user, data.doctorId);
      result = await db.$transaction(async (tx) => {
        await doctorLock(tx, data.doctorId);
        const existing = await tx.appointment.findMany({
          where: {
            doctorId: data.doctorId,
            date: { gte: today() },
            status: { notIn: ["CANCELLED", "NO_SHOW", "COMPLETED"] },
          },
        });
        if (
          existing.some(
            (a) =>
              new Date(`${a.date}T12:00Z`).getUTCDay() === data.weekday &&
              (a.startTime < data.startTime || a.endTime > data.endTime),
          )
        )
          throw new ApiError(
            409,
            "Шинэ хуваарь өмнөх захиалгатай зөрчилдөж байна.",
          );
        return tx.schedule.upsert({
          where: {
            doctorId_weekday: {
              doctorId: data.doctorId,
              weekday: data.weekday,
            },
          },
          create: data,
          update: data,
        });
      });
    } else if (resource === "leaves") {
      permit(user, resource, ["ADMIN", "DOCTOR"]);
      result = await saveLeave(input, user);
    } else if (resource === "treatments") {
      permit(user, resource, ["ADMIN", "DOCTOR"]);
      const data = v.treatmentSchema.parse(input);
      ownDoctor(user, data.doctorId);
      await patientAccess(user, data.patientId);
      if (data.appointmentId) {
        const a = await db.appointment.findUnique({
          where: { id: data.appointmentId },
        });
        if (
          !a ||
          a.patientId !== data.patientId ||
          a.doctorId !== data.doctorId
        )
          throw new ApiError(400, "Захиалга, өвчтөн, эмч зөрж байна.");
        // The service may differ: general bookings have none, and the doctor
        // records what was actually performed.
      }
      result = await db.treatment.create({ data });
      void autoConsumeTreatmentBOM(result.id, data.serviceId, user.id);
    } else if (resource === "payments") {
      if (user.role === "RECEPTION") throw new ApiError(403, "Касс / POS хэсгээр нэхэмжлэхийн төлбөр бүртгэнэ үү.");
      permit(user, resource, staff);
      const data = v.paymentSchema.parse(input);
      if (data.appointmentId) {
        const a = await db.appointment.findUnique({
          where: { id: data.appointmentId },
        });
        if (!a || a.patientId !== data.patientId)
          throw new ApiError(400, "Захиалгын өвчтөн зөрж байна.");
      }
      result = await db.payment.create({
        data: { ...data, createdById: user.id },
      });
    } else if (resource === "expenses") {
      permit(user, resource, ["ADMIN"]);
      result = await db.expense.create({
        data: { ...v.expenseSchema.parse(input), createdById: user.id },
      });
    } else if (resource === "inventory") {
      permit(user, resource, ["ADMIN"]);
      const { quantity, ...data } = v.inventoryCreateSchema.parse(input);
      result = await db.$transaction(async (tx) => {
        // A deleted item keeps its SKU (history references it): re-adding the
        // same code brings that item back instead of failing as a duplicate.
        const existing = await tx.inventoryItem.findUnique({ where: { sku: data.sku } });
        if (existing?.active)
          throw new ApiError(409, `"${data.sku}" кодтой бараа бүртгэлтэй байна.`);
        const item = existing
          ? await tx.inventoryItem.update({ where: { id: existing.id }, data: { ...data, active: true } })
          : await tx.inventoryItem.create({ data });
        const delta = quantity - item.quantity;
        if (delta) {
          await tx.inventoryItem.update({ where: { id: item.id }, data: { quantity } });
          await tx.stockMovement.create({
            data: { itemId: item.id, quantity: delta, reason: "Эхний үлдэгдэл", createdById: user.id },
          });
        }
        return { id: item.id, restored: Boolean(existing) };
      });
    } else if (resource === "movements") {
      permit(user, resource, ["ADMIN"]);
      const data = v.movementSchema.parse(input);
      result = await db.$transaction(async (tx) => {
        const updated = await tx.inventoryItem.updateMany({
          where: {
            id: data.itemId,
            active: true,
            quantity: { gte: Math.max(0, -data.quantity) },
          },
          data: { quantity: { increment: data.quantity } },
        });
        if (!updated.count)
          throw new ApiError(
            409,
            "Үлдэгдэл хүрэлцэхгүй эсвэл бараа олдсонгүй.",
          );
        return tx.stockMovement.create({
          data: { ...data, createdById: user.id },
        });
      });
    } else if (resource === "documents") {
      const data = v.documentSchema.parse(input);
      await patientAccess(user, data.patientId);
      result = await db.document.create({
        data: {
          ...data,
          createdById: user.id,
          consentAt: data.consentName ? new Date() : null,
        },
      });
    } else throw new ApiError(404, "Модуль олдсонгүй.");
    await audit(user, "CREATE", resource, result.id);
    return json(
      { id: result.id, ...("restored" in result && result.restored ? { restored: true } : {}) },
      201,
    );
  });
}
export async function PATCH(req: Request, ctx: Ctx) {
  return safe(async () => {
    sameOrigin(req);
    const user = await requireUser();
    const [resource, id] = (await ctx.params).path;
    requireApiModule(user, "erp", resource);
    if (user.role === "RECEPTION" && !["appointments", "patients"].includes(resource) && !grantedByOverride(user, "erp", resource))
      throw new ApiError(403, "Энэ үйлдлийг хийх эрхгүй.");
    if (!id) throw new ApiError(400, "ID шаардлагатай.");
    const input = await body(req);
    if (resource === "services") {
      permit(user, resource, ["ADMIN"]);
      const data = v.serviceSchema.parse(input);
      if (
        (await db.doctor.count({ where: { id: { in: data.doctorIds } } })) !==
        new Set(data.doctorIds).size
      )
        throw new ApiError(400, "Үйлчилгээний эмч олдсонгүй.");
      // Saving the admin form confirms the entered duration.
      await db.$transaction(async (tx) =>
        tx.service.update({
          where: { id },
          data: { ...data, durationConfigured: true, categoryId: await categoryIdFor(tx, data.category) },
        }),
      );
    } else if (resource === "doctors") {
      permit(user, resource, ["ADMIN"]);
      const data = v.doctorSchema.omit({ userId: true }).parse(input);
      await db.$transaction(async (tx) => {
        const current = await tx.doctor.findUniqueOrThrow({
          where: { id },
          include: { user: true },
        });
        if (
          data.active &&
          current.user &&
          (!current.user.active ||
            current.user.approvalStatus !== "APPROVED" ||
            !["DOCTOR", "ADMIN"].includes(current.user.role))
        )
          throw new ApiError(
            400,
            "Эхлээд эмчийн дансыг зөвшөөрч идэвхжүүлнэ үү.",
          );
        const doctor = await tx.doctor.update({ where: { id }, data });
        if (doctor.userId)
          await tx.user.update({
            where: { id: doctor.userId },
            data: { telegramChatId: data.telegramChatId },
          });
      });
    } else if (resource === "patients") {
      permit(user, resource, staff);
      await db.patient.update({
        where: { id },
        data: user.role === "RECEPTION" ? v.patientSchema.omit({ medicalHistory: true, allergies: true }).parse(input) : v.patientSchema.parse(input),
      });
    } else if (resource === "inventory") {
      permit(user, resource, ["ADMIN"]);
      const data = v.inventorySchema.parse(input);
      const clash = await db.inventoryItem.findFirst({
        where: { sku: data.sku, id: { not: id } },
        select: { active: true },
      });
      if (clash)
        throw new ApiError(
          409,
          clash.active
            ? `"${data.sku}" кодтой өөр бараа бүртгэлтэй байна.`
            : `"${data.sku}" код устгагдсан бараанд хадгалагдсан тул өөр код сонгоно уу.`,
        );
      await db.inventoryItem.update({ where: { id }, data });
    } else if (resource === "users") {
      permit(user, resource, ["ADMIN"]);
      const data = v.userSchema
        .omit({ password: true })
        .extend({ password: v.passwordSchema.optional() })
        .parse(input);
      await db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('bb-users'))::text AS locked`;
        const previous = await tx.user.findUniqueOrThrow({
          where: { id },
          include: { doctor: true },
        });
        if (
          previous.role === "ADMIN" &&
          previous.active &&
          previous.approvalStatus === "APPROVED" &&
          (!data.active || data.role !== "ADMIN")
        ) {
          const others = await tx.user.count({
            where: {
              id: { not: id },
              role: "ADMIN",
              active: true,
              approvalStatus: "APPROVED",
            },
          });
          if (!others)
            throw new ApiError(
              400,
              "Сүүлийн идэвхтэй админы эрхийг хаах боломжгүй.",
            );
        }
        if (previous.approvalStatus !== "APPROVED" && data.active)
          throw new ApiError(400, "Эхлээд бүртгэлийг хянаж зөвшөөрнө үү.");
        const { password, alsoDoctor, ...rest } = data;
        const updated = await tx.user.update({
          where: { id },
          data: {
            ...rest,
            ...(password ? { passwordHash: await hash(password, 12) } : {}),
          },
        });
        // DOCTOR, or ADMIN who also works as a doctor, keeps an active Doctor
        // record; otherwise it is deactivated (never deleted).
        await syncDoctorLink(tx, {
          ...updated,
          alsoDoctor: alsoDoctor ?? (previous.role === "ADMIN" && Boolean(previous.doctor?.active)),
        });
        // Role, status or password changes take effect immediately.
        await tx.session.deleteMany({ where: { userId: id } });
      });
    } else if (resource === "schedules") {
      permit(user, resource, ["ADMIN"]);
      const data = v.scheduleSchema.parse(input);
      ownDoctor(user, data.doctorId);
      await db.$transaction(async (tx) => {
        const previous = await tx.schedule.findUniqueOrThrow({ where: { id } });
        if (previous.doctorId !== data.doctorId)
          throw new ApiError(400, "Хуваарийн эмчийг солих боломжгүй.");
        await doctorLock(tx, data.doctorId);
        const booked = await tx.appointment.findMany({
          where: {
            doctorId: data.doctorId,
            date: { gte: today() },
            status: { notIn: ["CANCELLED", "NO_SHOW", "COMPLETED"] },
          },
        });
        if (
          booked.some((a) => {
            const weekday = new Date(`${a.date}T12:00Z`).getUTCDay();
            return (
              (weekday === previous.weekday && weekday !== data.weekday) ||
              (weekday === data.weekday &&
                (a.startTime < data.startTime || a.endTime > data.endTime))
            );
          })
        )
          throw new ApiError(
            409,
            "Хуваарийн өөрчлөлт өмнөх захиалгатай зөрчилдөж байна.",
          );
        await tx.schedule.update({ where: { id }, data });
      });
    } else if (resource === "leaves") {
      permit(user, resource, ["ADMIN", "DOCTOR"]);
      await saveLeave(input, user, id);
    } else if (resource === "appointments") {
      const data = z
        .object({
          status: z.enum([
            "PENDING",
            "CONFIRMED",
            "ARRIVED",
            "COMPLETED",
            "CANCELLED",
            "NO_SHOW",
          ]),
          note: z.string().max(2000).optional(),
        })
        .parse(input);
      await db.$transaction(async (tx) => {
        const current = await tx.appointment.findUniqueOrThrow({
          where: { id },
          select: { doctorId: true },
        });
        await doctorLock(tx, current.doctorId);
        const a = await tx.appointment.findUniqueOrThrow({ where: { id } });
        if (user.role === "RECEPTION" && data.status !== a.status) {
          if (!receptionStatusTransitions[a.status].includes(data.status)) throw new ApiError(409, "Захиалгын төлөв шилжих боломжгүй. Ирэлтийг check-in хэсгээр бүртгэнэ үү.");
        }
        if (user.role === "DOCTOR" && a.doctorId !== user.doctor?.id)
          throw new ApiError(403, "Өөр эмчийн захиалгыг өөрчлөх эрхгүй.");
        if (
          user.role === "DOCTOR" &&
          data.status !== a.status &&
          !doctorStatusTransitions[a.status].includes(data.status)
        )
          throw new ApiError(409, "Захиалгын төлөв шилжих боломжгүй.");
        if (
          ["CANCELLED", "NO_SHOW"].includes(a.status) &&
          !["CANCELLED", "NO_SHOW"].includes(data.status)
        ) {
          if (
            !(
              await availability(a.doctorId, a.serviceId, a.date, tx, id)
            ).includes(a.startTime)
          )
            throw new ApiError(409, "Цаг давхцсан эсвэл өнгөрсөн байна.");
        }
        await tx.appointment.update({ where: { id }, data });
        // Leave the waiting queue together with the visit.
        if (data.status !== a.status && ["COMPLETED", "CANCELLED", "NO_SHOW"].includes(data.status))
          await tx.queueEntry.updateMany({
            where: { appointmentId: id, status: { in: ["WAITING", "CALLED", "IN_PROGRESS"] } },
            data:
              data.status === "COMPLETED"
                ? { status: "COMPLETED", completedAt: new Date() }
                : { status: "CANCELLED" },
          });
        return a;
      }).then(async (before) => {
        // Tell the doctor when someone else cancels their appointment.
        if (
          data.status === "CANCELLED" &&
          before.status !== "CANCELLED" &&
          !(user.role === "DOCTOR" && before.doctorId === user.doctor?.id)
        )
          await notifyAppointment(id, "cancelled");
      });
    } else if (resource === "payments") {
      permit(user, resource, ["ADMIN"]);
      const { reason } = z
        .object({ reason: z.string().trim().min(3).max(500) })
        .parse(input);
      await db.payment.update({
        where: { id },
        data: { voidedAt: new Date(), voidReason: reason },
      });
    } else if (resource === "settings") {
      permit(user, resource, ["ADMIN"]);
      if (id === "clinic") {
        const data = clinicBatchSchema.parse(input);
        const writes = Object.entries(data)
          .filter(
            (entry): entry is [string, string] => typeof entry[1] === "string",
          )
          .map(([key, value]) => ({ key, value: settingValue(key, value) }));
        await db.$transaction(
          writes.map((item) =>
            db.setting.upsert({
              where: { key: item.key },
              create: item,
              update: { value: item.value },
            }),
          ),
        );
      } else {
        if (!(editableSettingKeys as readonly string[]).includes(id))
          throw new ApiError(400, "Тохиргооны түлхүүр буруу.");
        const data = z.object({ value: z.string().max(5000) }).parse(input);
        if (id === "logoUrl" && data.value && !isCloudinaryImage(data.value))
          throw new ApiError(400, "Логог Cloudinary upload-аар оруулна уу.");
        const value = settingValue(id, data.value);
        await db.setting.upsert({
          where: { key: id },
          create: { key: id, value },
          update: { value },
        });
      }
    } else if (resource === "treatments") {
      permit(user, resource, ["ADMIN"]);
      await db.treatment.update({
        where: { id },
        data: v.treatmentSchema.parse(input),
      });
    } else if (resource === "expenses") {
      permit(user, resource, ["ADMIN"]);
      await db.expense.update({
        where: { id },
        data: v.expenseSchema.parse(input),
      });
    } else throw new ApiError(404, "Модуль олдсонгүй.");
    await audit(user, user.role === "RECEPTION" && resource === "appointments" ? `APPOINTMENT_${String(input.status)}` : "UPDATE", resource, id);
    return json({ ok: true });
  });
}
export async function DELETE(req: Request, ctx: Ctx) {
  return safe(async () => {
    sameOrigin(req);
    const user = await requireUser();
    const [resource, id] = (await ctx.params).path;
    requireApiModule(user, "erp", resource);
    if (resource === "appointments") {
      // Only PENDING (unconfirmed) bookings may be deleted; others are
      // cancelled so the history stays intact.
      permit(user, resource, ["ADMIN", "RECEPTION"]);
      if (!id) throw new ApiError(400, "ID шаардлагатай.");
      const snapshot = await db.appointment.findUnique({
        where: { id },
        include: { doctor: true, service: true, patient: true },
      });
      await db.$transaction(async (tx) => {
        const current = await tx.appointment.findUniqueOrThrow({
          where: { id },
          include: {
            _count: {
              select: { payments: true, invoices: true, treatments: true, repeats: true },
            },
            queueEntry: { select: { id: true } },
          },
        });
        await doctorLock(tx, current.doctorId);
        if (!canDeleteAppointment(current.status, current._count, Boolean(current.queueEntry)))
          throw new ApiError(
            409,
            "Зөвхөн баталгаажаагүй (хүлээгдэж буй) цагийг устгана. Бусдыг цуцална уу.",
          );
        await tx.appointment.delete({ where: { id } });
      });
      if (snapshot) await notifyBooking(snapshot, "cancelled").catch(() => undefined);
      await audit(user, "DELETE", "appointments", id);
      return json({ ok: true });
    }
    if (user.role === "RECEPTION" && !grantedByOverride(user, "erp", resource)) throw new ApiError(403, "Ресепшн бүртгэлийг устгах эрхгүй.");
    if (resource === "nurse-shifts") {
      permit(user, resource, ["ADMIN"]);
      await db.nurseShift.delete({ where: { id } });
      await audit(user, "DELETE", "nurse-shifts", id);
      return json({ ok: true });
    }
    if (!id) throw new ApiError(400, "ID шаардлагатай.");
    if (resource === "leaves") {
      permit(user, resource, ["ADMIN", "DOCTOR"]);
      const result = await removeLeave(id, user);
      await audit(user, "DELETE_REQUEST", "leaves", id);
      return json(result);
    }
    if (resource === "schedules" || resource === "leaves") {
      permit(user, resource, ["ADMIN", "DOCTOR"]);
      await db.$transaction(async (tx) => {
        const item =
          resource === "schedules"
            ? await tx.schedule.findUniqueOrThrow({ where: { id } })
            : await tx.leave.findUniqueOrThrow({ where: { id } });
        ownDoctor(user, item.doctorId);
        await doctorLock(tx, item.doctorId);
        if (resource === "schedules") {
          permit(user, resource, ["ADMIN"]);
          const weekday = (item as { weekday: number }).weekday;
          const appts = await tx.appointment.findMany({
            where: {
              doctorId: item.doctorId,
              date: { gte: today() },
              status: { notIn: ["CANCELLED", "NO_SHOW", "COMPLETED"] },
            },
          });
          if (
            appts.some(
              (a) => new Date(`${a.date}T12:00Z`).getUTCDay() === weekday,
            )
          )
            throw new ApiError(
              409,
              "Идэвхтэй захиалгатай хуваарийг устгах боломжгүй.",
            );
          await tx.schedule.delete({ where: { id } });
        }
      });
    } else {
      permit(user, resource, ["ADMIN"]);
      if (resource === "services")
        await db.service.update({ where: { id }, data: { active: false } });
      else if (resource === "doctors")
        await db.doctor.update({ where: { id }, data: { active: false } });
      else if (resource === "patients")
        await db.patient.update({ where: { id }, data: { active: false } });
      else if (resource === "inventory")
        await db.inventoryItem.update({
          where: { id },
          data: { active: false },
        });
      else if (resource === "documents")
        await db.document.delete({ where: { id } });
      else if (resource === "expenses")
        await db.expense.delete({ where: { id } });
      else if (resource === "treatments")
        await db.treatment.delete({ where: { id } });
      else
        throw new ApiError(
          400,
          "Энэ бүртгэлийг устгахгүй. Төлөвөөр удирдана уу.",
        );
    }
    await audit(user, "DELETE", resource, id);
    return json({ ok: true });
  });
}
