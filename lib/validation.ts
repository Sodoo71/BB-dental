import { isCloudinaryImage } from "./cloudinary";
import { validDuration } from "./tariff-import";
import { z } from "zod";
import {
  dateSchema,
  timeSchema,
  moneySchema,
  phoneSchema,
  validTeeth,
  roles,
} from "./domain";
const text = z.string().trim().min(1).max(200);
const note = z.string().max(10000).default("");
export const serviceSchema = z.object({
  sortOrder: z.coerce.number().int().min(0).max(100000).default(0),
  doctorIds: z.array(z.string().uuid()).max(200).default([]),
  name: text,
  category: text,
  description: note,
  imageUrl: z
    .union([
      z.url().refine((value) => value.startsWith("https://")),
      z.literal(""),
    ])
    .default(""),
  price: moneySchema,
  duration: z.coerce
    .number()
    .int()
    .refine(validDuration, "Хугацаа 5–480 минут, 5-д хуваагддаг байна."),
  active: z.boolean().default(true),
});
export const serviceCategorySchema = z.object({
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(300).default(""),
  icon: z.string().trim().max(8).default(""),
  imageUrl: z
    .string()
    .refine((v) => !v || isCloudinaryImage(v), "Зургийг Cloudinary upload-аар оруулна уу.")
    .default(""),
  sortOrder: z.coerce.number().int().min(0).max(10000).default(0),
  active: z.boolean().default(true),
});
export const serviceMaterialsSchema = z.object({
  serviceId: z.string().uuid(),
  materials: z
    .array(z.object({ itemId: z.string().uuid(), quantity: z.coerce.number().int().min(1).max(1000) }))
    .max(50),
});
export const serviceBulkSchema = z.object({
  items: z
    .array(
      z
        .object({
          id: z.string().uuid(),
          duration: z.coerce
            .number()
            .int()
            .refine(validDuration, "Хугацаа 5–480 минут, 5-д хуваагддаг байна.")
            .optional(),
          active: z.boolean().optional(),
        })
        .refine((i) => i.duration !== undefined || i.active !== undefined, "Өөрчлөлт алга."),
    )
    .min(1)
    .max(500),
});
export const patientSchema = z.object({
  name: text,
  phone: phoneSchema,
  birthDate: z.union([dateSchema, z.literal("")]).default(""),
  gender: z.enum(["", "MALE", "FEMALE", "OTHER"]).default(""),
  guardianName: z.string().trim().max(100).default(""),
  guardianPhone: z.union([phoneSchema, z.literal("")]).default(""),
  address: note,
  allergies: note,
  medicalHistory: note,
});
export const doctorSchema = z.object({
  sortOrder: z.coerce.number().int().min(0).max(100000).default(0),
  name: text,
  specialty: text,
  bio: note,
  imageUrl: z
    .union([z.url().refine((v) => v.startsWith("https://")), z.literal("")])
    .default(""),
  telegramChatId: z
    .string()
    .regex(/^-?\d*$/)
    .default(""),
  active: z.boolean().default(true),
  userId: z.string().uuid().nullable().optional(),
});
export const passwordSchema = z
  .string()
  .min(8, "Нууц үг хамгийн багадаа 8 тэмдэгт байна.")
  .max(72)
  .refine(
    (value) => new TextEncoder().encode(value).length <= 72,
    "Нууц үг 72 байтаас хэтрэхгүй байна.",
  );
export const emailSchema = z
  .email("Имэйл хаяг буруу байна.")
  .max(254)
  .transform((value) => value.trim().toLowerCase());
export const telegramSchema = z
  .string()
  .trim()
  .regex(/^-?[1-9]\d{0,18}$/, "Telegram ID нь тоон Chat ID байна.")
  .or(z.literal(""))
  .default("");
export const userSchema = z.object({
  name: text,
  phone: phoneSchema,
  email: emailSchema
    .or(z.literal(""))
    .transform((v) => v || null)
    .optional(),
  telegramChatId: telegramSchema,
  role: z.enum(roles),
  password: passwordSchema,
  active: z.boolean().default(true),
  /** ADMIN only: also works as a doctor (bookable, schedule, Telegram). */
  alsoDoctor: z.boolean().optional(),
});
export const registrationSchema = z
  .object({
    name: text,
    email: emailSchema
      .or(z.literal(""))
      .transform((value) => value || null)
      .optional(),
    phone: phoneSchema,
    telegramChatId: telegramSchema,
    password: passwordSchema,
    passwordConfirmation: z.string(),
    requestedRole: z.enum(["DOCTOR", "RECEPTION"]).default("DOCTOR"),
  })
  .refine(
    (data) => data.password === data.passwordConfirmation,
    "Давтан нууц үг таарахгүй байна.",
  );
export const resetPasswordSchema = z
  .object({
    token: z.string().regex(/^[a-f0-9]{64}$/),
    password: passwordSchema,
    passwordConfirmation: z.string(),
  })
  .refine(
    (data) => data.password === data.passwordConfirmation,
    "Давтан нууц үг таарахгүй байна.",
  );
export const patientNoteSchema = z.object({
  patientId: z.string().uuid(),
  content: z.string().trim().min(1).max(10000),
});
export const transferSchema = z
  .object({
    patientId: z.string().uuid(),
    sourceDoctorId: z.string().uuid(),
    targetDoctorId: z.string().uuid(),
    reason: z.string().trim().min(2).max(2000),
  })
  .refine(
    (data) => data.sourceDoctorId !== data.targetDoctorId,
    "Өөр эмч сонгоно уу.",
  );
export const scheduleSchema = z
  .object({
    doctorId: z.string().uuid(),
    weekday: z.coerce.number().int().min(0).max(6),
    startTime: timeSchema,
    endTime: timeSchema,
  })
  .refine(
    (v) => v.startTime < v.endTime,
    "Эхлэх цаг дуусах цагаас өмнө байна.",
  );
export const leaveSchema = z
  .object({
    doctorId: z.string().uuid(),
    date: dateSchema,
    startTime: timeSchema.default("00:00"),
    endTime: timeSchema.default("23:59"),
    reason: text,
    kind: z
      .enum(["DAY_OFF", "BLOCKED_RANGE", "SCHEDULE_OVERRIDE"])
      .default("BLOCKED_RANGE"),
  })
  .refine((v) => v.startTime < v.endTime, "Цагийн хязгаар буруу байна.");
export const treatmentSchema = z.object({
  patientId: z.string().uuid(),
  doctorId: z.string().uuid(),
  serviceId: z.string().uuid(),
  appointmentId: z.string().uuid().optional(),
  date: dateSchema,
  tooth: z.coerce
    .number()
    .int()
    .refine((v) => validTeeth.includes(v), "FDI шүдний дугаар буруу.")
    .nullable()
    .optional(),
  diagnosis: text,
  procedure: note,
  note,
  amount: moneySchema,
});
export const paymentSchema = z.object({
  patientId: z.string().uuid(),
  appointmentId: z.string().uuid().optional(),
  amount: moneySchema.refine((v) => v > 0, "Төлбөрийн дүн 0-ээс их байна."),
  method: z.enum(["CASH", "CARD", "TRANSFER", "QPAY"]),
  note,
  date: dateSchema,
  idempotencyKey: z.string().uuid(),
});
export const expenseSchema = z.object({
  title: text,
  category: text,
  amount: moneySchema.refine((v) => v > 0),
  date: dateSchema,
  note,
});
export const inventorySchema = z.object({
  name: text,
  sku: text,
  unit: text,
  minimum: z.coerce.number().int().min(0).max(1000000),
  supplier: z.string().max(200).default(""),
});
/** Create only: opening stock, recorded as the item's first movement. */
export const inventoryCreateSchema = inventorySchema.extend({
  quantity: z.coerce.number().int().min(0).max(1000000).default(0),
});
export const movementSchema = z.object({
  itemId: z.string().uuid(),
  quantity: z.coerce
    .number()
    .int()
    .min(-1000000)
    .max(1000000)
    .refine((v) => v !== 0),
  reason: text,
});
export const documentSchema = z.object({
  patientId: z.string().uuid(),
  title: text,
  type: z.enum(["CONSENT", "NOTE", "REFERRAL"]),
  content: z.string().min(1).max(30000),
  consentName: z.string().max(200).default(""),
});
