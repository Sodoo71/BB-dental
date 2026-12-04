import type { Role } from "./domain";

/** Who is approved automatically when they register. */
export const REGISTRATION_POLICIES = ["none", "doctors", "all"] as const;
export type RegistrationPolicy = (typeof REGISTRATION_POLICIES)[number];

export const registrationPolicyNames: Record<RegistrationPolicy, string> = {
  none: "Үгүй — бүх бүртгэлийг админ зөвшөөрнө",
  doctors: "Зөвхөн эмч автоматаар зөвшөөрөгдөнө",
  all: "Бүх role автоматаар зөвшөөрөгдөнө",
};

export function parseRegistrationPolicy(value?: string | null): RegistrationPolicy {
  return (REGISTRATION_POLICIES as readonly string[]).includes(value || "")
    ? (value as RegistrationPolicy)
    : "none";
}

/**
 * The very first account is always an approved ADMIN. Otherwise new accounts
 * are PENDING unless the policy approves their requested role.
 */
export function registrationOutcome(
  policy: RegistrationPolicy,
  requestedRole: Role,
  isFirstAccount: boolean,
) {
  if (isFirstAccount) return { role: "ADMIN" as Role, approved: true };
  const approved =
    policy === "all" || (policy === "doctors" && requestedRole === "DOCTOR");
  return { role: requestedRole, approved };
}
