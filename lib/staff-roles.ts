import type { Prisma } from "@/app/generated/prisma/client";
import type { Role } from "./domain";

/** A DOCTOR always works as a doctor; an ADMIN may also work as one. */
export function worksAsDoctor(role: Role, alsoDoctor?: boolean) {
  return role === "DOCTOR" || (role === "ADMIN" && Boolean(alsoDoctor));
}

/**
 * Keeps the user's Doctor record in line with their role. Doctor records are
 * never deleted (history, appointments and treatments point to them); a user
 * who stops working as a doctor has the record deactivated instead.
 */
export async function syncDoctorLink(
  tx: Prisma.TransactionClient,
  user: {
    id: string;
    name: string;
    telegramChatId: string;
    role: Role;
    active: boolean;
    alsoDoctor?: boolean;
  },
) {
  const existing = await tx.doctor.findUnique({ where: { userId: user.id } });
  if (worksAsDoctor(user.role, user.alsoDoctor)) {
    return tx.doctor.upsert({
      where: { userId: user.id },
      create: {
        userId: user.id,
        name: user.name,
        specialty: "Шүдний эмч",
        telegramChatId: user.telegramChatId,
        active: user.active,
      },
      update: { telegramChatId: user.telegramChatId, active: user.active },
    });
  }
  if (existing)
    return tx.doctor.update({
      where: { id: existing.id },
      data: { active: false, telegramChatId: user.telegramChatId },
    });
  return null;
}
