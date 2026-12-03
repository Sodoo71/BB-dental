import { ApiError } from "./http";
import type { Role } from "./domain";
import {
  apiModules,
  effectiveModules,
  roleDefaultModules,
  type ModuleOverride,
} from "./modules";

export type ModuleAccess = {
  /** Effective modules: role defaults + overrides (core always on). */
  modules: string[];
  /** Modules granted by an override beyond the role defaults. */
  extraModules: string[];
};

export function moduleAccess(
  role: Role,
  overrides: readonly ModuleOverride[],
): ModuleAccess {
  const effective = effectiveModules(role, overrides);
  const defaults = roleDefaultModules(role);
  return {
    modules: [...effective],
    extraModules: [...effective].filter((m) => !defaults.has(m as never)),
  };
}

type Scope = "erp" | "reception";
type Subject = { role: Role } & ModuleAccess;

/**
 * Throws 403 when none of the modules that guard this API resource are
 * enabled for the user. Applies to every role, ADMIN included.
 */
export function requireApiModule(user: Subject, scope: Scope, resource: string) {
  const needed = apiModules(scope, resource);
  if (needed.length && !needed.some((m) => user.modules.includes(m)))
    throw new ApiError(403, "Энэ модуль таны эрхэд нээгдээгүй байна.");
}

/** True when an admin explicitly granted a module that covers the resource. */
export function grantedByOverride(user: Subject, scope: Scope, resource: string) {
  return apiModules(scope, resource).some((m) => user.extraModules.includes(m));
}

/**
 * Role check that an explicit module grant can satisfy. Role-default modules
 * never relax it (a doctor's own "schedules" module does not unlock the
 * clinic-wide weekly template).
 */
export function permitRoles(
  user: Subject,
  roles: readonly string[],
  scope: Scope,
  resource: string,
) {
  if (roles.includes(user.role) || grantedByOverride(user, scope, resource)) return;
  throw new ApiError(403, "Энэ үйлдлийг хийх эрхгүй.");
}
