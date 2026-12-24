import type { Role } from "./domain";
import { MODULES, canVisitSectionWith, roleDefaultModules } from "./modules";

/**
 * Role navigation, read by the shell for the mobile tab bar, the «Бусад»
 * sheet and the desktop sidebar. Every item points to an ERP section; an
 * item is shown only when the user's effective modules open that section
 * (lib/modules.ts), and a group with nothing left is hidden.
 */
export type BadgeKey =
  | "pendingAppointments"
  | "waitingQueue"
  | "unbilledVisits"
  | "overdueReceivables"
  | "unreadNotifications"
  | "pendingLeaves"
  | "teamPending"
  | "lowStock"
  | "unconfiguredServices";

export type IconKey =
  | "dashboard"
  | "calendar"
  | "queue"
  | "pos"
  | "patients"
  | "visits"
  | "transactions"
  | "receivables"
  | "notifications"
  | "schedule"
  | "treatments"
  | "profile"
  | "reports"
  | "finance"
  | "payments"
  | "expenses"
  | "inventory"
  | "team"
  | "doctors"
  | "services"
  | "settings"
  | "documents"
  | "audit"
  | "module";

export type NavItem = {
  id: string; // ERP section
  label: string;
  icon: IconKey;
  badge?: BadgeKey;
};
/** A tab either opens a section or a sheet with several items. */
export type NavTab =
  | (NavItem & { kind: "link" })
  | { kind: "sheet"; id: string; label: string; icon: IconKey; badge?: BadgeKey; items: NavItem[] };
export type NavGroup = { title: string; items: NavItem[] };
export type NavigationModel = { tabs: NavTab[]; more: NavItem[]; groups: NavGroup[] };

const I = (id: string, label: string, icon: IconKey, badge?: BadgeKey): NavItem => ({
  id,
  label,
  icon,
  ...(badge ? { badge } : {}),
});

const RECEPTION = {
  tabs: [
    I("dashboard", "Самбар", "dashboard"),
    I("appointments", "Цаг", "calendar", "pendingAppointments"),
    I("queue", "Дараалал", "queue", "waitingQueue"),
    I("payments", "POS", "pos", "unbilledVisits"),
  ],
  more: [
    I("patients", "Өвчтөний бүртгэл", "patients"),
    I("visits", "Үзлэгүүд", "visits"),
    I("transactions", "Гүйлгээ", "transactions"),
    I("receivables", "Авлага", "receivables", "overdueReceivables"),
    I("notifications", "Мэдэгдэл", "notifications", "unreadNotifications"),
    I("schedules", "Ажлын хуваарь", "schedule"),
  ],
};

const DOCTOR = {
  tabs: [
    I("dashboard", "Самбар", "dashboard"),
    I("calendar", "Цаг", "calendar", "pendingAppointments"),
    I("patients", "Өвчтөн", "patients"),
    I("schedules", "Ажлын цаг", "schedule", "pendingLeaves"),
  ],
  more: [I("treatments", "Эмчилгээ бүртгэх", "treatments"), I("profile", "Профайл", "profile")],
};

/** Doctor sections about the doctor, not the patients. */
const DOCTOR_OWN = new Set(["schedules", "profile"]);

/** Sections pinned as pills in the top bar (admin and reception workspaces). */
const PILLS: Record<"ADMIN" | "RECEPTION", [string, string][]> = {
  ADMIN: [
    ["dashboard", "Самбар"],
    ["calendar", "Хуанли"],
    ["patients", "Өвчтөн"],
    ["finance", "Санхүү"],
    ["users", "Ажилтан"],
    ["reports", "Тайлан"],
  ],
  RECEPTION: [
    ["dashboard", "Самбар"],
    ["appointments", "Цаг"],
    ["queue", "Дараалал"],
    ["payments", "POS"],
    ["patients", "Өвчтөн"],
    ["receivables", "Авлага"],
  ],
};

export function navigationPills(uiRole: Role, groups: NavGroup[]): NavItem[] {
  if (uiRole === "DOCTOR") return [];
  const items = groups.flatMap((g) => g.items);
  return PILLS[uiRole].flatMap(([id, label]) => {
    const item = items.find((i) => i.id === id);
    return item ? [{ ...item, label }] : [];
  });
}

const ADMIN_GROUPS: NavGroup[] = [
  { title: "Хяналт", items: [I("dashboard", "Хяналтын самбар", "dashboard"), I("reports", "Тайлан & Аналитик", "reports")] },
  {
    title: "Үйл ажиллагаа",
    items: [
      I("calendar", "Цагийн хуанли", "calendar", "pendingAppointments"),
      I("patients", "Өвчтөний лавлах", "patients"),
      I("treatments", "Эмчилгээний хяналт", "treatments"),
    ],
  },
  {
    title: "Санхүү",
    items: [
      I("finance", "Санхүү & Кассын аудит", "finance"),
      I("payments", "Төлбөр", "payments"),
      I("expenses", "Зардал", "expenses"),
    ],
  },
  { title: "Нөөц", items: [I("inventory", "Бараа материал", "inventory", "lowStock")] },
  {
    title: "Баг",
    items: [
      I("users", "Ажилтан & эрх", "team", "teamPending"),
      I("doctors", "Эмч нар", "doctors"),
      I("schedules", "Ажлын цагийн хуанли", "schedule", "pendingLeaves"),
    ],
  },
  {
    title: "Вэб & систем",
    items: [
      I("services", "Үйлчилгээ", "services", "unconfiguredServices"),
      I("settings", "Тохиргоо", "settings"),
      I("documents", "Баримт бичиг", "documents"),
      I("audit", "Audit log", "audit"),
    ],
  },
];

const allowed = (modules: ReadonlySet<string>) => (item: NavItem) =>
  canVisitSectionWith(modules, item.id);

/** Items for modules granted beyond the role defaults (per-user overrides). */
function extraItems(role: Role, modules: ReadonlySet<string>, shown: Set<string>) {
  const defaults = roleDefaultModules(role);
  return MODULES.filter(
    (m) => modules.has(m.key) && !defaults.has(m.key) && !m.sections.some((s) => shown.has(s)),
  ).map((m) => I(m.sections[0], m.label, "module"));
}

/**
 * @param uiRole role the UI renders for (admin workspace mode)
 * @param actualRole the session role (decides which modules are "extra")
 */
export function navigationModel(
  uiRole: Role,
  modules: ReadonlySet<string>,
  actualRole: Role = uiRole,
): NavigationModel {
  const ok = allowed(modules);
  if (uiRole === "ADMIN") {
    const groups = ADMIN_GROUPS.map((g) => ({ ...g, items: g.items.filter(ok) })).filter((g) => g.items.length);
    const shown = new Set(groups.flatMap((g) => g.items.map((i) => i.id)));
    const extra = extraItems(actualRole, modules, shown);
    const allGroups = extra.length ? [...groups, { title: "Нэмэлт модуль", items: extra }] : groups;
    const flat = allGroups.flatMap((g) => g.items);
    const find = (id: string) => flat.find((i) => i.id === id);
    const team = (allGroups.find((g) => g.title === "Баг")?.items ?? []);
    const tabs: NavTab[] = [];
    for (const id of ["dashboard", "calendar", "finance"]) {
      const item = find(id);
      if (item) tabs.push({ ...item, kind: "link", label: id === "dashboard" ? "Самбар" : id === "calendar" ? "Цаг" : "Санхүү" });
    }
    if (team.length)
      tabs.push({ kind: "sheet", id: "team", label: "Баг", icon: "team", badge: "teamPending", items: team });
    const inTabs = new Set([...tabs.flatMap((t) => (t.kind === "sheet" ? t.items.map((i) => i.id) : [t.id]))]);
    return { tabs, more: flat.filter((i) => !inTabs.has(i.id)), groups: allGroups };
  }
  const def = uiRole === "DOCTOR" ? DOCTOR : RECEPTION;
  const base = [...def.tabs, ...def.more].filter(ok);
  const shown = new Set(base.map((i) => i.id));
  const extra = extraItems(actualRole, modules, shown);
  // Tabs: the role's four, backfilled from «Бусад» if one is not available.
  const tabItems = def.tabs.filter(ok);
  const rest = [...def.more.filter(ok), ...extra];
  while (tabItems.length < 4 && rest.length) tabItems.push(rest.shift()!);
  const groups: NavGroup[] = [
    ...(uiRole === "DOCTOR"
      ? [
          { title: "Клиник", items: base.filter((i) => !DOCTOR_OWN.has(i.id)) },
          { title: "Миний", items: base.filter((i) => DOCTOR_OWN.has(i.id)) },
        ]
      : [{ title: "Угталт · Дараалал · Төлбөр", items: base }]),
    ...(extra.length ? [{ title: "Нэмэлт модуль", items: extra }] : []),
  ].filter((g) => g.items.length);
  return { tabs: tabItems.map((i) => ({ ...i, kind: "link" as const })), more: rest, groups };
}

/** Badge total for a tab (a sheet tab sums its items, without double counting). */
export function tabBadge(tab: NavTab, metrics: Partial<Record<BadgeKey, number>>) {
  if (tab.kind === "link") return tab.badge ? metrics[tab.badge] ?? 0 : 0;
  if (tab.badge) return metrics[tab.badge] ?? 0;
  return tab.items.reduce((s, i) => s + (i.badge ? metrics[i.badge] ?? 0 : 0), 0);
}
