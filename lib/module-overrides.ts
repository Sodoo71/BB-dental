import { z } from "zod";
import type { Role } from "./domain";
import { MODULES, moduleDef, roleDefaultModules } from "./modules";

export const moduleOverrideSchema = z.object({
  module: z.string().min(1).max(64),
  /** true/false = override; null = back to the role default. */
  enabled: z.boolean().nullable(),
});

/**
 * Safety rules for changing a user's module access. Returns an error message
 * or null when the change is allowed.
 * - Core modules cannot be changed.
 * - An admin cannot remove «Тохиргоо & Эрх» from themselves.
 * - The last active admin cannot lose any module.
 * - «Тохиргоо & Эрх» / «Ажилтан» must stay with at least one active admin.
 */
export function overrideChangeError(change: {
  actorId: string;
  targetId: string;
  targetRole: Role;
  module: string;
  enabled: boolean | null;
  targetIsLastActiveAdmin: boolean;
  otherActiveAdminsWithModule: number;
}) {
  const def = moduleDef(change.module);
  if (!def) return "Модуль олдсонгүй.";
  if (def.core) return "Үндсэн модулийг өөрчлөх боломжгүй.";
  const resultEnabled =
    change.enabled ?? roleDefaultModules(change.targetRole).has(def.key);
  if (resultEnabled) return null;
  if (def.key === "settings" && change.actorId === change.targetId)
    return "Өөрөөсөө «Тохиргоо & Эрх» модулийг хасах боломжгүй.";
  if (change.targetRole === "ADMIN" && change.targetIsLastActiveAdmin)
    return "Системийн сүүлийн идэвхтэй админы эрхийг хасах боломжгүй.";
  if (
    change.targetRole === "ADMIN" &&
    ["settings", "users"].includes(def.key) &&
    change.otherActiveAdminsWithModule === 0
  )
    return `«${def.label}» модуль ядаж нэг идэвхтэй админд үлдэх ёстой.`;
  return null;
}

/** Per-module view for the admin UI: default, override, effective. */
export function moduleMatrix(
  role: Role,
  overrides: readonly { module: string; enabled: boolean }[],
) {
  const defaults = roleDefaultModules(role);
  return MODULES.map((m) => {
    const override = overrides.find((o) => o.module === m.key);
    const isDefault = defaults.has(m.key);
    return {
      key: m.key,
      label: m.label,
      description: m.description,
      core: Boolean(m.core),
      isDefault,
      override: override ? override.enabled : null,
      enabled: m.core ? true : (override?.enabled ?? isDefault),
    };
  });
}
