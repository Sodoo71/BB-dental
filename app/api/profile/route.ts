import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ApiError, body, json, safe, sameOrigin } from "@/lib/http";
import { phoneSchema } from "@/lib/domain";
import { emailSchema, telegramSchema } from "@/lib/validation";
import { isCloudinaryImage } from "@/lib/cloudinary";
import { syncDoctorLink } from "@/lib/staff-roles";
const select = {
  id: true,
  name: true,
  phone: true,
  email: true,
  telegramChatId: true,
  role: true,
  doctor: {
    select: {
      id: true,
      name: true,
      specialty: true,
      bio: true,
      imageUrl: true,
      active: true,
    },
  },
} as const;
const schema = z
  .object({
    name: z.string().trim().min(2).max(100),
    phone: phoneSchema,
    email: z.union([emailSchema, z.literal("")]),
    telegramChatId: z.union([telegramSchema, z.literal("")]),
    specialty: z.string().trim().min(2).max(200).optional(),
    bio: z.string().max(10000).optional(),
    imageUrl: z
      .string()
      .refine(
        (v) => !v || isCloudinaryImage(v),
        "Зургаа Cloudinary upload-аар оруулна уу.",
      )
      .optional(),
    /** ADMIN only: «Эмчээр бас ажилладаг». */
    alsoDoctor: z.boolean().optional(),
  })
  .strict();
export async function GET() {
  return safe(async () => {
    const actor = await requireUser(["ADMIN", "DOCTOR"]);
    return json(
      await db.user.findUniqueOrThrow({ where: { id: actor.id }, select }),
    );
  });
}
export async function PATCH(req: Request) {
  return safe(async () => {
    sameOrigin(req);
    const actor = await requireUser(["ADMIN", "DOCTOR"]);
    const data = schema.parse(await body(req));
    const { specialty, bio, imageUrl, alsoDoctor, ...contact } = data;
    if (alsoDoctor !== undefined && actor.role !== "ADMIN")
      throw new ApiError(403, "Зөвхөн админ өөрийгөө эмчээр тохируулна.");
    const willBeDoctor =
      actor.role === "DOCTOR" ||
      (actor.role === "ADMIN" && (alsoDoctor ?? Boolean(actor.doctor)));
    if (!willBeDoctor && [specialty, bio, imageUrl].some((v) => v !== undefined))
      throw new ApiError(403, "Эмчийн профайл өөрчлөх эрхгүй.");
    await db.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id: actor.id },
        data: { ...contact, email: contact.email || null },
      });
      if (actor.role === "ADMIN" && alsoDoctor !== undefined)
        await syncDoctorLink(tx, { ...updated, alsoDoctor });
      const doctor = willBeDoctor
        ? await tx.doctor.findUnique({ where: { userId: actor.id } })
        : null;
      if (willBeDoctor) {
        if (!doctor) throw new ApiError(404, "Эмчийн профайл олдсонгүй.");
        await tx.doctor.update({
          where: { id: doctor.id },
          data: {
            name: contact.name,
            telegramChatId: contact.telegramChatId,
            ...(specialty !== undefined ? { specialty } : {}),
            ...(bio !== undefined ? { bio } : {}),
            ...(imageUrl !== undefined ? { imageUrl } : {}),
          },
        });
      }
      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: "UPDATE_OWN_PROFILE",
          entity: "users",
          entityId: actor.id,
        },
      });
    });
    return json(
      await db.user.findUniqueOrThrow({ where: { id: actor.id }, select }),
    );
  });
}
