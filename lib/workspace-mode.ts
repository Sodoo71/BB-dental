import type { Role } from "./domain";

export type WorkspaceMode = "admin" | "doctor" | "reception";

/**
 * UI role for an admin's chosen workspace mode. Only changes what the UI
 * renders; server permissions always use the session's real role.
 */
export function modeRole(role: Role, mode: WorkspaceMode, hasDoctor: boolean): Role {
  if (role !== "ADMIN") return role;
  if (mode === "doctor" && hasDoctor) return "DOCTOR";
  if (mode === "reception") return "RECEPTION";
  return "ADMIN";
}
