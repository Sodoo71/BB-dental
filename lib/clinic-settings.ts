import { z } from "zod";
import { ApiError } from "./http";
import { isCloudinaryImage } from "./cloudinary";
import { validDuration } from "./tariff-import";
import { REGISTRATION_POLICIES } from "./registration-policy";
import { parseFeaturedServiceIds } from "./featured-services";
export const publicSettingKeys = [
  "clinicName",
  "phone",
  "email",
  "address",
  "hours",
  "logoUrl",
  "footerDescription",
  "footerHoursTitle",
  "footerContactTitle",
  "footerBookingTitle",
  "footerBookingLabel",
  "copyrightText",
  "facebookUrl",
  "instagramUrl",
  "generalAppointmentMinutes",
  // Home page CMS
  "heroTitle",
  "heroSubtitle",
  "heroImageUrl",
  "featuredServiceIds",
  "doctorDashboardImageUrl",
  // «Яагаад бид»: up to 4 short points, one per line (hidden when empty).
  "whyUs",
] as const;
export const editableSettingKeys = [
  ...publicSettingKeys,
  "reportTitle",
  "autoApproveRegistrations",
  "scheduleLockDays",
] as const;
export function settingValue(key: string, value: string) {
  let result = z.string().max(5000).parse(value).trim();
  if (
    key === "autoApproveRegistrations" &&
    !(REGISTRATION_POLICIES as readonly string[]).includes(result)
  )
    throw new ApiError(400, "Бүртгэлийн бодлого: none, doctors эсвэл all.");
  if (key === "scheduleLockDays" && !/^(?:[0-9]|[1-8][0-9]|90)$/.test(result))
    throw new ApiError(400, "Хуваарь хамгаалах хугацаа 0–90 хоног байна.");
  if (key === "generalAppointmentMinutes" && !validDuration(Number(result)))
    throw new ApiError(
      400,
      "Ерөнхий цагийн хугацаа 5–480 минут, 5-д хуваагддаг байна.",
    );
  if (key === "email" && result)
    result = z.email("Имэйл буруу байна.").parse(result);
  if (["facebookUrl", "instagramUrl"].includes(key) && result)
    result = z
      .url()
      .refine((v) => v.startsWith("https://"), "HTTPS холбоос оруулна уу.")
      .parse(result);
  if (key === "logoUrl" && result && !isCloudinaryImage(result))
    throw new ApiError(400, "Логог Cloudinary upload-аар оруулна уу.");
  if (
    ["heroImageUrl", "doctorDashboardImageUrl"].includes(key) &&
    result &&
    !isCloudinaryImage(result)
  )
    throw new ApiError(400, "Нүүр зургийг Cloudinary upload-аар оруулна уу.");
  if (key === "whyUs") {
    const lines = result.split("\n").map((l) => l.trim()).filter(Boolean);
    if (lines.length > 4 || lines.some((l) => l.length > 120))
      throw new ApiError(400, "«Яагаад бид»: 4 хүртэл мөр, мөр бүр 120 тэмдэгтээс ихгүй.");
    result = lines.join("\n");
  }
  if (key === "heroTitle" && result.length > 160)
    throw new ApiError(400, "Гарчиг 160 тэмдэгтээс ихгүй.");
  if (key === "heroSubtitle" && result.length > 600)
    throw new ApiError(400, "Тайлбар 600 тэмдэгтээс ихгүй.");
  if (key === "featuredServiceIds") {
    try {
      result = JSON.stringify(parseFeaturedServiceIds(result, true));
    } catch (error) {
      throw new ApiError(400, (error as Error).message);
    }
  }
  return result;
}
export const clinicBatchSchema = z
  .object(
    Object.fromEntries(
      editableSettingKeys.map((key) => [key, z.string().max(5000).optional()]),
    ),
  )
  .strict();

