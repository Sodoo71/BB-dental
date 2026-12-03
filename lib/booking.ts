import {
  bookingContactFields,
  bookingContactSchema,
  validateGuardian,
} from "./patient-demographics";
import { createHash } from "node:crypto";
import { telegramConfig, telegramCall, type TelegramConfig } from "./telegram";
import { db } from "./db";
import { Prisma } from "@/app/generated/prisma/client";
import { ApiError } from "./http";
import { clock, minutes, today, nowTime } from "./domain";
import { z } from "zod";
import { dateSchema, timeSchema } from "./domain";
import { workIntervals } from "./work-schedule";
import { availableTimes } from "./available-times";
import {
  appointmentWebUrl,
  bookingEventTitle,
  bookingKeyboard,
  type BookingEvent,
} from "./booking-notify";
import {
  appointmentDuration,
  parseGeneralMinutes,
  rankDoctorsForAutoAssign,
  serviceAllowsDoctor,
  serviceLabel,
} from "./booking-rules";
export const bookingSchema = z.object({
  patientId: z.string().uuid().optional(),
  ...bookingContactFields,
  doctorId: z.string().uuid(),
  // Optional: without a service the appointment is a general visit whose
  // length comes from the generalAppointmentMinutes setting.
  serviceId: z.string().uuid().optional().nullable(),
  date: dateSchema,
  startTime: timeSchema,
  note: z.string().max(2000).default(""),
  repeatOfId: z.string().uuid().optional(),
});
export const staffBookingSchema = bookingSchema.extend({
  force: z.boolean().default(false),
});
/**
 * Public booking is always a general appointment: no service is chosen.
 * `doctorId` may be omitted ("Аль ч эмч") and the server assigns one.
 * `note` is the optional free-text complaint («Гомдол / тайлбар»).
 */
export const publicBookingSchema = bookingSchema
  .omit({ patientId: true, repeatOfId: true, serviceId: true, doctorId: true })
  .extend({ doctorId: z.string().uuid().optional() })
  .superRefine(validateGuardian);
export type PublicBooking = z.infer<typeof publicBookingSchema>;

export async function generalAppointmentMinutes(
  client: Prisma.TransactionClient = db,
) {
  const setting = await client.setting.findUnique({
    where: { key: "generalAppointmentMinutes" },
  });
  return parseGeneralMinutes(setting?.value);
}
export async function doctorLock(
  tx: Prisma.TransactionClient,
  doctorId: string,
) {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${doctorId}))::text AS locked`;
}
export async function availability(
  doctorId: string,
  serviceId: string | null | undefined,
  date: string,
  client: Prisma.TransactionClient = db,
  excludeId?: string,
  requestedTime?: string,
  allowScheduleOverride = false,
) {
  // A transaction owns one pg connection; issue its statements sequentially.
  const doctor = await client.doctor.findUnique({ where: { id: doctorId } });
  const service = serviceId
    ? await client.service.findUnique({ where: { id: serviceId } })
    : null;
  const generalMinutes = service ? 0 : await generalAppointmentMinutes(client);
  const schedule = await client.schedule.findUnique({
    where: {
      doctorId_weekday: {
        doctorId,
        weekday: new Date(`${date}T12:00:00Z`).getUTCDay(),
      },
    },
  });
  const leaves = await client.leave.findMany({ where: { doctorId, date } });
  const appointments = await client.appointment.findMany({
    where: {
      doctorId,
      date,
      status: { notIn: ["CANCELLED", "NO_SHOW"] },
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
    select: { startTime: true, endTime: true },
  });
  if (
    !doctor?.active ||
    (serviceId && !service?.active) ||
    date < today() ||
    !serviceAllowsDoctor(service, doctorId)
  )
    return [];
  return availableTimes(
    date,
    appointmentDuration(service, generalMinutes),
    // Explicit, server-authorized staff bookings may override working/leave
    // intervals. Active doctor/service, future time, duration and conflicts
    // remain validated by the same slot engine under the doctor lock.
    allowScheduleOverride
      ? [{ startTime: "00:00", endTime: "23:59" }]
      : workIntervals(schedule, leaves),
    appointments,
    { date: today(), time: nowTime() },
    requestedTime,
  );
}

type BookingInput = Omit<z.infer<typeof bookingSchema>, "doctorId"> & {
  doctorId?: string;
};

/**
 * Creates a booking. With no `doctorId` ("Аль ч эмч") the server tries the
 * active doctors in fair order and books the first one that is still free at
 * that time, re-checking under each doctor's lock.
 */
export async function createBooking(
  data: BookingInput,
  actorId?: string,
  options: { allowScheduleOverride?: boolean } = {},
) {
  if (data.doctorId)
    return createBookingForDoctor({ ...data, doctorId: data.doctorId }, actorId, options);
  const doctors = await db.doctor.findMany({
    where: { active: true },
    select: { id: true, name: true, sortOrder: true },
  });
  const counts = await db.appointment.groupBy({
    by: ["doctorId"],
    where: { date: data.date, status: { notIn: ["CANCELLED", "NO_SHOW"] } },
    _count: { _all: true },
  });
  const ranked = rankDoctorsForAutoAssign(
    doctors,
    Object.fromEntries(counts.map((c) => [c.doctorId, c._count._all])),
  );
  for (const doctor of ranked) {
    try {
      return await createBookingForDoctor(
        { ...data, doctorId: doctor.id },
        actorId,
        options,
      );
    } catch (error) {
      // 409 = this doctor is not free at that time; try the next one.
      if (error instanceof ApiError && error.status === 409 && error.slotTaken)
        continue;
      throw error;
    }
  }
  throw new ApiError(409, "Сонгосон цагт сул эмч олдсонгүй. Өөр цаг сонгоно уу.");
}

async function createBookingForDoctor(
  data: z.infer<typeof bookingSchema>,
  actorId?: string,
  options: { allowScheduleOverride?: boolean } = {},
) {
  const contact = bookingContactSchema.parse(data);
  const result = await db.$transaction(async (tx) => {
    await doctorLock(tx, data.doctorId);
    const slots = await availability(
      data.doctorId,
      data.serviceId,
      data.date,
      tx,
      undefined,
      actorId ? data.startTime : undefined,
      Boolean(actorId && options.allowScheduleOverride),
    );
    // Every booking is checked again while holding the doctor lock.
    const service = data.serviceId
      ? await tx.service.findUniqueOrThrow({ where: { id: data.serviceId } })
      : null;
    const duration = appointmentDuration(
      service,
      service ? 0 : await generalAppointmentMinutes(tx),
    );
    if (!slots.includes(data.startTime))
      throw ApiError.slotTaken();
    let patient;
    if (data.patientId) {
      patient = await tx.patient.findUnique({ where: { id: data.patientId } });
      if (!patient?.active) throw new ApiError(404, "Өвчтөн олдсонгүй.");
    } else {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`patient:${contact.phone}`}))::text AS locked`;
      const existing = await tx.patient.findUnique({
        where: { phone: data.phone },
      });
      const normalizedName = (name: string) =>
        name.trim().replace(/\s+/g, " ").toLocaleLowerCase();
      if (
        !actorId &&
        existing &&
        (normalizedName(existing.name) !== normalizedName(contact.name) ||
          (existing.birthDate &&
            contact.birthDate &&
            existing.birthDate !== contact.birthDate))
      )
        throw new ApiError(
          409,
          "Нэр, төрсөн огноо бүртгэлтэй мэдээлэлтэй зөрж байна. Өөр өвчтөний дугаараар бүртгүүлэхгүйгээр эмнэлэгтэй холбогдоно уу.",
        );
      patient = await tx.patient.upsert({
        where: { phone: data.phone },
        create: contact,
        update: {},
      });
    }
    if (!patient.active)
      throw new ApiError(400, "Өвчтөний бүртгэл идэвхгүй байна.");
    if (data.repeatOfId) {
      const previous = await tx.appointment.findUnique({
        where: { id: data.repeatOfId },
      });
      if (!previous || previous.patientId !== patient.id)
        throw new ApiError(400, "Давтан захиалгын өвчтөн зөрж байна.");
    }
    const details = bookingContactSchema.parse({
      ...contact,
      birthDate: contact.birthDate || patient.birthDate,
      gender: contact.gender || patient.gender,
      guardianName: contact.guardianName || patient.guardianName,
      guardianPhone: contact.guardianPhone || patient.guardianPhone,
    });
    const doctor = await tx.doctor.findUniqueOrThrow({
      where: { id: data.doctorId },
    });
    const appointment = await tx.appointment.create({
      data: {
        patientId: patient.id,
        doctorId: data.doctorId,
        serviceId: service?.id ?? null,
        date: data.date,
        startTime: data.startTime,
        endTime: clock(minutes(data.startTime) + duration),
        note: data.note,
        contactName: contact.name,
        birthDate: details.birthDate,
        gender: details.gender,
        guardianName: details.guardianName,
        guardianPhone: details.guardianPhone,
        repeatOfId: data.repeatOfId,
        createdById: actorId,
        status: actorId ? "CONFIRMED" : "PENDING",
      },
    });
    if (actorId && options.allowScheduleOverride) {
      await tx.auditLog.create({
        data: {
          actorId,
          action: "APPOINTMENT_SCHEDULE_OVERRIDE",
          entity: "appointments",
          entityId: appointment.id,
        },
      });
    }
    return { ...appointment, doctor, service, patient };
  });
  await notifyBooking(result);
  return result;
}
export async function notifyDoctor(
  chatId: string,
  text: string,
  send: typeof fetch = fetch,
  event: "booking" | "transfer" | "recovery" | "test" = "booking",
  override?: TelegramConfig,
  replyMarkup?: Record<string, unknown>,
) {
  let config: TelegramConfig;
  try {
    config = override || (await telegramConfig());
  } catch {
    return { ok: false, code: "FAILED" } as const;
  }
  if (!config.token || !chatId)
    return { ok: false, code: "NOT_CONFIGURED" } as const;
  if (event !== "test" && !config[event])
    return { ok: false, code: "DISABLED" } as const;
  try {
    await telegramCall(
      "sendMessage",
      {
        chat_id: chatId,
        text,
        ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
      },
      config,
      send,
    );
    return { ok: true, code: "SENT" } as const;
  } catch {
    console.error("Telegram notification unavailable");
    return { ok: false, code: "FAILED" } as const;
  }
}

export function bookingMessage(
  a: {
  date: string;
  startTime: string;
  doctor: { name: string };
  patient: { name: string; phone: string };
  service?: { name: string } | null;
  contactName?: string;
  note?: string;
},
  event: BookingEvent = "created",
) {
  const day = new Intl.DateTimeFormat("mn-MN", {
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "long",
    timeZone: "Asia/Ulaanbaatar",
  }).format(new Date(`${a.date}T12:00:00+08:00`));
  return `${bookingEventTitle[event]}\n👨‍⚕️ Эмч: ${a.doctor.name}\n👤 Үйлчлүүлэгч: ${a.contactName || a.patient.name}\n📞 Утас: ${a.patient.phone}\n🩺 Үйлчилгээ: ${serviceLabel(a.service)}${a.note ? `\n📝 Гомдол: ${a.note.slice(0, 300)}` : ""}\n📅 Өдөр: ${day}\n⏰ Цаг: ${a.startTime}${event === "cancelled" ? "" : "\nДоорх товчоор шууд баталгаажуулах эсвэл цуцлах боломжтой:"}`;
}
export function bookingActionTag(a: {
  date: string;
  startTime: string;
  doctorId: string;
  serviceId: string | null;
}) {
  return createHash("sha256")
    .update([a.date, a.startTime, a.doctorId, a.serviceId ?? "general"].join("|"))
    .digest("hex")
    .slice(0, 8);
}
/**
 * Notifies the appointment's doctor (incl. an admin who also works as a
 * doctor) about a new, changed or cancelled booking.
 */
export async function notifyBooking(
  a: Parameters<typeof bookingMessage>[0] & {
    id: string;
    doctorId: string;
    serviceId: string | null;
    doctor: { name: string; telegramChatId: string };
  },
  event: BookingEvent = "created",
) {
  return notifyDoctor(
    a.doctor.telegramChatId,
    bookingMessage(a, event),
    undefined,
    "booking",
    undefined,
    bookingKeyboard(
      event,
      a.id,
      bookingActionTag(a),
      appointmentWebUrl(process.env.APP_URL, a.id),
    ),
  );
}

/** Loads an appointment and notifies its doctor; never throws. */
export async function notifyAppointment(id: string, event: BookingEvent) {
  try {
    const appointment = await db.appointment.findUnique({
      where: { id },
      include: { doctor: true, service: true, patient: true },
    });
    if (appointment) await notifyBooking(appointment, event);
  } catch {
    console.error("Telegram appointment notification failed");
  }
}
