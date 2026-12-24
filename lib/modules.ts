import type { Role } from "./domain";

/**
 * Single source of truth for ERP modules. The sidebar, `canVisitSection`, the
 * ERP page router and every API permission check read from this list.
 *
 * - `defaultRoles`: roles that get the module without any override.
 * - `sections`: ERP URL sections (/erp/<section>) the module unlocks.
 * - `erp` / `reception`: API resources (/api/erp/<r>, /api/reception/<r>)
 *   that require the module. Role checks inside handlers still apply, and
 *   doctor patient scope / own-appointment rules are never relaxed by modules.
 */
export type ModuleKey =
  | "dashboard"
  | "calendar"
  | "appointments"
  | "queue"
  | "patients"
  | "treatments"
  | "pos"
  | "notifications"
  | "schedules"
  | "services"
  | "doctors"
  | "finance"
  | "reports"
  | "inventory"
  | "documents"
  | "users"
  | "settings";

export type ModuleDef = {
  key: ModuleKey;
  label: string;
  description: string;
  defaultRoles: readonly Role[];
  sections: readonly string[];
  erp: readonly string[];
  reception: readonly string[];
  /** Always on for every staff member; cannot be switched off. */
  core?: boolean;
};

export const MODULES: readonly ModuleDef[] = [
  {
    key: "dashboard",
    label: "Хяналтын самбар",
    description: "Өдрийн тойм, үндсэн үзүүлэлтүүд.",
    defaultRoles: ["ADMIN", "DOCTOR", "RECEPTION"],
    sections: ["dashboard"],
    erp: ["dashboard", "admin-dashboard", "doctor-home", "nav-metrics", "options", "global-search", "intercom"],
    reception: ["dashboard", "home"],
    core: true,
  },
  {
    key: "calendar",
    label: "Хуанли",
    description: "Эмч нарын цагийн хуанли, ачаалал.",
    defaultRoles: ["ADMIN", "DOCTOR"],
    sections: ["calendar"],
    // Doctors see, confirm, finish, cancel and move their own appointments here;
    // the handlers keep every read and write scoped to that doctor.
    erp: ["roster", "availability", "appointments", "reschedule"],
    reception: [],
  },
  {
    key: "appointments",
    label: "Цаг захиалга",
    description: "Цаг товлох, баталгаажуулах, шилжүүлэх, цуцлах.",
    defaultRoles: ["ADMIN", "RECEPTION"],
    sections: ["appointments"],
    erp: ["appointments", "reschedule", "availability", "appointment-reminder"],
    reception: [],
  },
  {
    key: "queue",
    label: "Өдрийн дараалал",
    description: "Ирсэн өвчтөн, check-in, дараалал.",
    defaultRoles: ["ADMIN", "RECEPTION"],
    sections: ["queue", "visits"],
    erp: [],
    reception: ["queue", "check-in", "queue-status", "visits", "next-free-slot"],
  },
  {
    key: "patients",
    label: "Өвчтөний бүртгэл & карт",
    description: "Өвчтөн хайх, бүртгэх, карт, тэмдэглэл.",
    defaultRoles: ["ADMIN", "DOCTOR", "RECEPTION"],
    sections: ["patients"],
    erp: ["patients", "patient-notes", "transfers", "transfer-options"],
    reception: ["patient-archive"],
  },
  {
    key: "treatments",
    label: "Эмчилгээ",
    description: "Эмчилгээ бүртгэх, одонтограм.",
    defaultRoles: ["ADMIN", "DOCTOR"],
    sections: ["treatments"],
    erp: ["treatments"],
    reception: [],
  },
  {
    key: "pos",
    label: "POS & Касс",
    description: "Нэхэмжлэх, төлбөр, касс, авлага, гүйлгээ.",
    defaultRoles: ["ADMIN", "RECEPTION"],
    sections: ["payments", "transactions", "receivables"],
    erp: [],
    reception: [
      "invoices",
      "invoice",
      "invoice-create",
      "invoice-add-items",
      "invoice-remove-item",
      "invoice-finalize",
      "collect",
      "receipt",
      "receivables",
      "transactions",
      "transaction-methods",
      "unbilled",
      "unbilled-visits",
      "recent-services",
      "cash-sessions",
      "cash-open",
      "cash-close",
      "cash-withdraw",
      "refund-request",
      "reports",
    ],
  },
  {
    key: "notifications",
    label: "Мэдэгдэл",
    description: "Ресепшний мэдэгдлүүд.",
    defaultRoles: ["ADMIN", "RECEPTION"],
    sections: ["notifications"],
    erp: [],
    reception: ["notifications", "notifications-read"],
  },
  {
    key: "schedules",
    label: "Ажлын цаг & Чөлөө",
    description: "Долоо хоногийн ажлын цаг, чөлөөний хүсэлт (ресепшн зөвхөн харна).",
    defaultRoles: ["ADMIN", "DOCTOR", "RECEPTION"],
    sections: ["schedules", "leaves"],
    erp: [
      "schedules",
      "leaves",
      "schedule-week",
      "leave-review",
      "my-week",
      "nurse-shifts",
      "roster",
      "schedule-impact",
    ],
    reception: [],
  },
  {
    key: "services",
    label: "Үйлчилгээ & Тариф",
    description: "Үйлчилгээ, үнэ, хугацаа, тариф импорт.",
    defaultRoles: ["ADMIN"],
    sections: ["services"],
    erp: ["services", "services-admin", "services-bulk", "service-categories", "service-materials"],
    reception: [],
  },
  {
    key: "doctors",
    label: "Эмч нар",
    description: "Эмчийн профайл, нийтийн хуудсанд харагдах байдал.",
    defaultRoles: ["ADMIN"],
    sections: ["doctors"],
    erp: ["doctors", "doctor-detail", "doctors-order"],
    reception: [],
  },
  {
    key: "finance",
    label: "Санхүү",
    description: "Төлбөрийн бүртгэл, зардал, кассын аудит.",
    defaultRoles: ["ADMIN"],
    sections: ["finance", "expenses"],
    erp: ["payments", "expenses"],
    reception: [],
  },
  {
    key: "reports",
    label: "Тайлан & Аналитик",
    description: "Орлого, үйлчилгээ, эмчийн тайлан, экспорт.",
    defaultRoles: ["ADMIN"],
    sections: ["reports"],
    erp: ["reports"],
    reception: [],
  },
  {
    key: "inventory",
    label: "Бараа материал",
    description: "Нөөц, хөдөлгөөн, BOM.",
    defaultRoles: ["ADMIN"],
    sections: ["inventory"],
    erp: ["inventory", "movements"],
    reception: [],
  },
  {
    key: "documents",
    label: "Баримт бичиг",
    description: "Зөвшөөрлийн хуудас, баримт.",
    defaultRoles: ["ADMIN"],
    sections: ["documents"],
    erp: ["documents"],
    reception: [],
  },
  {
    key: "users",
    label: "Ажилтан",
    description: "Ажилтан нэмэх, засах, бүртгэл зөвшөөрөх.",
    defaultRoles: ["ADMIN"],
    sections: ["users"],
    erp: ["users", "user-approval", "user-modules", "user-password-reset"],
    reception: [],
  },
  {
    key: "settings",
    label: "Тохиргоо & Эрх",
    description: "Эмнэлгийн тохиргоо, Telegram, систем, аудит.",
    defaultRoles: ["ADMIN"],
    sections: ["settings", "audit"],
    erp: [
      "settings",
      "audit",
      "system-status",
      "telegram-settings",
      "telegram-test",
    ],
    reception: [],
  },
];

export const MODULE_KEYS = MODULES.map((m) => m.key);
const byKey = new Map(MODULES.map((m) => [m.key, m]));
export const moduleDef = (key: string) => byKey.get(key as ModuleKey);

/** Sections every signed-in staff member may open. */
const ALWAYS_SECTIONS = new Set(["profile"]);

export type ModuleOverride = { module: string; enabled: boolean };

export function roleDefaultModules(role: Role) {
  return new Set(
    MODULES.filter((m) => m.defaultRoles.includes(role)).map((m) => m.key),
  );
}

/** Effective modules = role defaults + per-user overrides (core always on). */
export function effectiveModules(
  role: Role,
  overrides: readonly ModuleOverride[] = [],
) {
  const result = roleDefaultModules(role);
  for (const o of overrides) {
    const def = moduleDef(o.module);
    if (!def || def.core) continue;
    if (o.enabled) result.add(def.key);
    else result.delete(def.key);
  }
  for (const m of MODULES) if (m.core) result.add(m.key);
  return result;
}

export function sectionModule(section: string): ModuleKey | null {
  return MODULES.find((m) => m.sections.includes(section))?.key ?? null;
}

export const ALL_SECTIONS = [
  ...ALWAYS_SECTIONS,
  ...MODULES.flatMap((m) => m.sections),
];

export function canVisitSectionWith(
  modules: ReadonlySet<string>,
  section: string,
) {
  if (ALWAYS_SECTIONS.has(section)) return true;
  const key = sectionModule(section);
  return Boolean(key && modules.has(key));
}

/**
 * Modules that unlock an API resource (any one is enough). An empty list
 * means the resource is not module-gated (role checks still apply).
 */
export function apiModules(
  scope: "erp" | "reception",
  resource: string,
): ModuleKey[] {
  return MODULES.filter((m) => m[scope].includes(resource)).map((m) => m.key);
}

export function canUseApi(
  modules: ReadonlySet<string>,
  scope: "erp" | "reception",
  resource: string,
) {
  const needed = apiModules(scope, resource);
  return needed.length === 0 || needed.some((key) => modules.has(key));
}
