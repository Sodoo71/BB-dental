"use client";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import Link from "next/link";
import { ClinicLogo } from "../components/clinic-branding";
import UserAvatar from "../components/user-avatar";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  CalendarDays,
  Users,
  Stethoscope,
  CreditCard,
  Package,
  Settings2,
  LogOut,
  Search,
  Menu,
  X,
  ChevronRight,
  Clock3,
  ArrowUpRight,
  Bell,
  BellRing,
  ListOrdered,
  Wallet,
  Activity,
  CalendarClock,
  ClipboardList,
  FileChartColumn,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { roleNames, type Role } from "@/lib/domain";
import { modeRole, type WorkspaceMode } from "@/lib/workspace-mode";
import {
  MODULES,
  canVisitSectionWith,
  roleDefaultModules,
  sectionModule,
} from "@/lib/modules";
import { playIntercomChime } from "@/lib/sound";
import type { IntercomSignal } from "../api/erp/intercom/route";
import { CommandPalette } from "../components/command-palette";
export type SessionUser = {
  id: string;
  name: string;
  phone: string;
  /**
   * Role the UI renders for. Equals the real role, except an ADMIN may switch
   * the workspace mode to «Эмч» or «Ресепшн». Permissions never depend on it.
   */
  role: Role;
  /** The real role from the session (server permissions use this). */
  actualRole?: Role;
  doctorId?: string;
  imageUrl?: string;
  /** Effective module keys: role defaults + per-user overrides. */
  modules: string[];
};
const MODE_KEY = "bb-workspace-mode";
const modeListeners = new Set<() => void>();
function readMode(): WorkspaceMode {
  const v = typeof window === "undefined" ? null : window.localStorage.getItem(MODE_KEY);
  return v === "doctor" || v === "reception" ? v : "admin";
}
function subscribeMode(cb: () => void) {
  modeListeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    modeListeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}
function setStoredMode(mode: WorkspaceMode) {
  window.localStorage.setItem(MODE_KEY, mode);
  modeListeners.forEach((cb) => cb());
}
type SidebarMetricKey =
  | "arrived"
  | "waiting"
  | "receivables"
  | "receivablesAmount"
  | "cashDiscrepancies"
  | "lowStock";
type NavigationItem = {
  id: string;
  label: string;
  hint?: string;
  icon: LucideIcon;
  metric?: SidebarMetricKey;
  badgeText?: string;
};
type NavigationGroup = {
  section: string;
  items: NavigationItem[];
};
type SidebarMetrics = Partial<Record<SidebarMetricKey, number>>;

const UserContext = createContext<SessionUser | null>(null);
export function useUser() {
  const user = useContext(UserContext);
  if (!user) throw new Error("No staff session");
  return user;
}

const DOCTOR_NAVIGATION: NavigationGroup[] = [
  {
    section: "КЛИНИК · ЭМЧИЙН АЖЛЫН УРСГАЛ",
    items: [
      {
        id: "dashboard",
        label: "Хяналтын самбар",
        hint: "Өдрийн үзлэг",
        icon: LayoutDashboard,
        metric: "arrived",
      },
      {
        id: "calendar",
        label: "Миний хуанли",
        hint: "7 хоног · сар",
        icon: CalendarDays,
      },
      {
        id: "patients",
        label: "Өвчтөний карт & Одонтограм",
        hint: "Карт · шүдний зураг",
        icon: Users,
      },
      {
        id: "treatments",
        label: "Эмчилгээ бүртгэх",
        hint: "Бэлэн эмчилгээний загвар",
        icon: Stethoscope,
        badgeText: "4",
      },
      {
        id: "schedules",
        label: "Ажлын цаг & Чөлөө",
        hint: "Хуваарь · хүсэлт",
        icon: Clock3,
      },
    ],
  },
];

const RECEPTION_NAVIGATION: NavigationGroup[] = [
  {
    section: "УГТАЛТ · ДАРААЛАЛ · ТӨЛБӨР",
    items: [
      {
        id: "dashboard",
        label: "Хяналтын самбар",
        hint: "Өдрийн хүлээн авалт",
        icon: LayoutDashboard,
      },
      {
        id: "appointments",
        label: "Цаг захиалга",
        hint: "Цаг товлох · баталгаажуулах",
        icon: CalendarClock,
      },
      {
        id: "queue",
        label: "Өдрийн дараалал",
        hint: "Ирсэн өвчтөн",
        icon: ListOrdered,
        metric: "waiting",
      },
      {
        id: "patients",
        label: "Өвчтөний бүртгэл",
        hint: "Шинэ карт · хайлт",
        icon: UserRound,
      },
      {
        id: "payments",
        label: "Нэгдсэн POS & Касс",
        hint: "Төлбөр · авлага · баримт",
        icon: CreditCard,
        metric: "receivables",
      },
    ],
  },
];

const ADMIN_NAVIGATION: NavigationGroup[] = [
  {
    section: "УДИРДЛАГА · САНХҮҮ · АУДИТ",
    items: [
      {
        id: "reports",
        label: "Тайлан & Аналитик",
        hint: "Орлого · үйлчилгээ · баг",
        icon: FileChartColumn,
      },
      {
        id: "calendar",
        label: "Эмч & Өрөөний хуанли",
        hint: "Ачаалал · цагийн хуваарь",
        icon: CalendarDays,
      },
      {
        id: "patients",
        label: "Нэгдсэн өвчтөний лавлах",
        hint: "Өвчтөний бүртгэл",
        icon: Users,
      },
      {
        id: "treatments",
        label: "Эмчилгээний хяналт",
        hint: "Үзлэг · эмчилгээний бүртгэл",
        icon: ClipboardList,
      },
      {
        id: "finance",
        label: "Санхүү & Кассын аудит",
        hint: "Ээлжийн зөрүү · төлбөр",
        icon: Wallet,
        metric: "cashDiscrepancies",
      },
      {
        id: "inventory",
        label: "Бараа материал & BOM",
        hint: "Нөөц · зарцуулалт",
        icon: Package,
        metric: "lowStock",
      },
      {
        id: "settings",
        label: "Тохиргоо & Эрх",
        hint: "Систем · ажилтны эрх",
        icon: Settings2,
      },
    ],
  },
];

export function getRoleNavigation(role: Role): NavigationGroup[] {
  if (role === "DOCTOR") return DOCTOR_NAVIGATION;
  if (role === "RECEPTION") return RECEPTION_NAVIGATION;
  return ADMIN_NAVIGATION;
}

/**
 * Sidebar = the mode's navigation filtered to enabled modules, plus a group
 * for modules this user has beyond their role defaults (per-user overrides).
 */
export function navigationFor(user: SessionUser): NavigationGroup[] {
  const enabled = new Set(user.modules);
  const groups = getRoleNavigation(user.role)
    .map((g) => ({
      ...g,
      items: g.items.filter((i) => {
        const key = sectionModule(i.id);
        return key ? enabled.has(key) : true;
      }),
    }))
    .filter((g) => g.items.length);
  const shown = new Set(groups.flatMap((g) => g.items.map((i) => sectionModule(i.id))));
  const defaults = roleDefaultModules(user.actualRole ?? user.role);
  const extra = MODULES.filter(
    (m) => enabled.has(m.key) && !defaults.has(m.key) && !shown.has(m.key),
  ).map((m) => ({
    id: m.sections[0],
    label: m.label,
    hint: m.description,
    icon: Package,
  }));
  return extra.length
    ? [...groups, { section: "НЭМЭЛТ МОДУЛЬ", items: extra }]
    : groups;
}

/** Section access comes from the user's effective modules (lib/modules.ts). */
export function canVisitSection(user: Pick<SessionUser, "modules">, section: string) {
  return canVisitSectionWith(new Set(user.modules), section);
}

const mobileQuery = "(max-width: 767px)";
function subscribeMobile(callback: () => void) {
  const media = window.matchMedia(mobileQuery);
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function recordsIn(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isRecord);
}

function finiteNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : undefined;
}

function formatSidebarCurrency(value: number): string {
  return `${new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(value)}₮`;
}

function localDate(): string {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

async function getPayload(url: string, signal: AbortSignal): Promise<unknown> {
  const response = await fetch(url, { cache: "no-store", signal });
  if (!response.ok) {
    throw new Error(`Sidebar-ийн мэдээлэл татахад HTTP ${response.status} алдаа гарлаа.`);
  }
  const payload: unknown = await response.json();
  return payload;
}

async function loadSidebarMetrics(
  role: Role,
  signal: AbortSignal,
): Promise<SidebarMetrics> {
  if (role === "DOCTOR") {
    const payload = await getPayload(
      `/api/erp/appointments?date=${localDate()}`,
      signal,
    );
    const items = isRecord(payload) ? recordsIn(payload.items) : [];
    return {
      arrived: items.filter((item) => item.status === "ARRIVED").length,
    };
  }

  if (role === "RECEPTION") {
    const [queuePayload, receivablesPayload] = await Promise.all([
      getPayload(`/api/reception/queue?date=${localDate()}`, signal),
      getPayload("/api/reception/receivables", signal),
    ]);
    const queueItems = isRecord(queuePayload)
      ? recordsIn(queuePayload.items)
      : [];
    const receivables = isRecord(receivablesPayload)
      ? finiteNumber(receivablesPayload.total)
      : undefined;
    const balance = isRecord(receivablesPayload)
      ? finiteNumber(receivablesPayload.balance)
      : undefined;
    return {
      waiting: queueItems.filter((item) =>
        ["WAITING", "CALLED"].includes(String(item.status)),
      ).length,
      ...(receivables === undefined ? {} : { receivables }),
      ...(balance === undefined ? {} : { receivablesAmount: balance }),
    };
  }

  const [reportPayload, inventoryPayload] = await Promise.all([
    getPayload("/api/erp/dashboard?period=day", signal),
    getPayload("/api/erp/inventory", signal),
  ]);
  const report = isRecord(reportPayload) ? reportPayload : {};
  const cashSessions = recordsIn(report.cashSessions);
  const inventoryItems = isRecord(inventoryPayload)
    ? recordsIn(inventoryPayload.items)
    : [];
  const cashDiscrepancies = cashSessions.filter((session) => {
    const discrepancy = finiteNumber(session.discrepancy);
    if (discrepancy !== undefined) return discrepancy !== 0;
    const actual = finiteNumber(session.actualCash);
    const expected = finiteNumber(session.expectedCash);
    return actual !== undefined && expected !== undefined && actual !== expected;
  }).length;
  const lowStock = inventoryItems.filter((item) => {
    const quantity = finiteNumber(item.quantity);
    const minimum = finiteNumber(item.minimum);
    return quantity !== undefined && minimum !== undefined && minimum > 0 && quantity <= minimum;
  }).length;
  return { cashDiscrepancies, lowStock };
}

export function ErpShell({
  user: sessionUser,
  children,
}: {
  user: SessionUser;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const active = pathname.split("/")[2] || "dashboard";
  const mode = useSyncExternalStore(subscribeMode, readMode, () => "admin" as WorkspaceMode);
  const isAdmin = sessionUser.role === "ADMIN";
  const uiRole = modeRole(sessionUser.role, mode, Boolean(sessionUser.doctorId));
  const user: SessionUser = { ...sessionUser, role: uiRole, actualRole: sessionUser.role };
  const doctorWorkspace = user.role === "DOCTOR";
  const roleNavigation = navigationFor(user);
  const activeTitle = roleNavigation
    .flatMap((g) => g.items)
    .find((i) => i.id === active)?.label;
  const [metrics, setMetrics] = useState<SidebarMetrics>({});
  const [metricsStatus, setMetricsStatus] = useState<
    "loading" | "ready" | "error"
  >("loading");
  const [logoutError, setLogoutError] = useState<string | null>(null);
  useEffect(() => {
    document.title = `${activeTitle || "Ажлын орчин"} · BB Dental`;
  }, [activeTitle]);

  // Smart Intercom Polling & Sound Chime
  const [intercomAlert, setIntercomAlert] = useState<IntercomSignal | null>(null);
  const [intercomOpen, setIntercomOpen] = useState(false);
  const lastSignalTimeRef = useRef(0);

  useEffect(() => {
    lastSignalTimeRef.current = Date.now();
    let aborted = false;

    async function checkIntercom() {
      try {
        const res = await fetch("/api/erp/intercom", { cache: "no-store" });
        if (!res.ok || aborted) return;
        const json = (await res.json()) as { signals: IntercomSignal[] };
        const fresh = (json.signals || []).filter(
          (s) => s.timestamp > lastSignalTimeRef.current,
        );

        if (fresh.length > 0) {
          const latest = fresh[0];
          lastSignalTimeRef.current = latest.timestamp;
          setIntercomAlert(latest);
          playIntercomChime(latest.type === "PATIENT_ARRIVED" ? "arrival" : "call");
          window.dispatchEvent(
            new CustomEvent("bb-intercom-event", { detail: latest }),
          );
        }
      } catch {
        // Silent background polling
      }
    }

    const timer = window.setInterval(checkIntercom, 8000);
    return () => {
      aborted = true;
      window.clearInterval(timer);
    };
  }, []);

  const [open, setOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  useEffect(() => {
    let activeController: AbortController | undefined;
    let disposed = false;
    const refreshMetrics = async () => {
      activeController?.abort();
      const controller = new AbortController();
      activeController = controller;
      try {
        const nextMetrics = await loadSidebarMetrics(user.role, controller.signal);
        if (disposed || controller.signal.aborted) return;
        setMetrics(nextMetrics);
        setMetricsStatus("ready");
      } catch (error) {
        if (disposed || controller.signal.aborted) return;
        console.error("Sidebar-ийн үзүүлэлт шинэчлэхэд алдаа гарлаа.", error);
        setMetricsStatus("error");
      }
    };
    void refreshMetrics();
    const timer = window.setInterval(() => void refreshMetrics(), 60_000);
    return () => {
      disposed = true;
      activeController?.abort();
      window.clearInterval(timer);
    };
  }, [user.role]);

  const handleLogout = async () => {
    setLogoutError(null);
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) {
        throw new Error(`Гарах хүсэлтэд HTTP ${response.status} алдаа гарлаа.`);
      }
      router.push("/login");
      router.refresh();
    } catch (error) {
      console.error("Системээс гарахад алдаа гарлаа.", error);
      setLogoutError("Гарахад алдаа гарлаа. Дахин оролдоно уу.");
    }
  };

  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onGlobalKey);
    return () => window.removeEventListener("keydown", onGlobalKey);
  }, []);
  const mobile = useSyncExternalStore(
    subscribeMobile,
    () => window.matchMedia(mobileQuery).matches,
    () => false,
  );
  const drawerOpen = mobile && open;
  const sidebarRef = useRef<HTMLElement>(null);
  const menuRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!drawerOpen) return;
    const sidebar = sidebarRef.current;
    const focusable = () =>
      Array.from(
        sidebar?.querySelectorAll<HTMLElement>(
          'a[href], button:not(:disabled), [tabindex="0"]',
        ) || [],
      );
    focusable()[0]?.focus();
    const theme = document.querySelector<HTMLElement>(".theme-switcher");
    const previousInert = theme?.inert;
    if (theme) theme.inert = true;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
      }
      if (event.key !== "Tab") return;
      const list = focusable();
      const first = list[0];
      const last = list.at(-1);
      if (
        event.shiftKey &&
        (document.activeElement === first ||
          !sidebar?.contains(document.activeElement))
      ) {
        event.preventDefault();
        last?.focus();
      }
      if (
        !event.shiftKey &&
        (document.activeElement === last ||
          !sidebar?.contains(document.activeElement))
      ) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    const opener = menuRef.current;
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
      if (theme) theme.inert = previousInert || false;
      // Return keyboard focus to the menu button that opened the drawer.
      opener?.focus({ preventScroll: true });
    };
  }, [drawerOpen]);
  return (
    <UserContext.Provider value={user}>
      <div
        className={`erp-shell role-${user.role.toLowerCase()}${doctorWorkspace ? " erp-shell-doctor" : ""}`}
      >
        <a href="#erp-main-content" className="skip-link" inert={drawerOpen}>
          Үндсэн агуулга руу очих
        </a>
        {drawerOpen && (
          <button
            className="sidebar-shade"
            tabIndex={-1}
            aria-label="Цэс хаах"
            onClick={() => setOpen(false)}
          />
        )}
        <aside
          ref={sidebarRef}
          className={`erp-sidebar w-72 shrink-0 ${drawerOpen ? "open" : ""}`}
          inert={mobile && !drawerOpen}
          role={drawerOpen ? "dialog" : undefined}
          aria-modal={drawerOpen || undefined}
          aria-label="Ажлын цэс"
        >
          {drawerOpen && (
            <button
              type="button"
              className="erp-secondary"
              aria-label="Цэс хаах"
              onClick={() => setOpen(false)}
            >
              <X size={20} />
              Цэс хаах
            </button>
          )}
          <Link href="/erp" className="erp-brand">
            <ClinicLogo alt="" width={42} height={42} />
            <span className="erp-brand-copy">
              BB Dental
              <small>ШҮДНИЙ ЭМНЭЛГИЙН ERP</small>
            </span>
          </Link>
          <div className="sidebar-workspace">
            <div className="sidebar-role-card">
              <span className="sidebar-role-icon"><Activity size={17} /></span>
              <span className="sidebar-role-copy">
                <span>Идэвхтэй эрх</span>
                <strong>{roleNames[user.role]}</strong>
              </span>
              <span className="sidebar-role-code">{user.role}</span>
            </div>
            {isAdmin && (
              <div className="sidebar-mode-switch" role="radiogroup" aria-label="Ажлын горим">
                {(
                  [
                    ["admin", "Админ"],
                    ["doctor", "Эмч"],
                    ["reception", "Ресепшн"],
                  ] as const
                ).map(([value, label]) => {
                  const disabled = value === "doctor" && !sessionUser.doctorId;
                  return (
                    <button
                      key={value}
                      type="button"
                      role="radio"
                      aria-checked={mode === value}
                      disabled={disabled}
                      title={
                        disabled
                          ? "Профайл дээрээ «Эмчээр бас ажилладаг»-ийг идэвхжүүлнэ үү."
                          : `${label} горим (зөвхөн харагдац; эрх өөрчлөгдөхгүй)`
                      }
                      className={mode === value ? "is-active" : ""}
                      onClick={() => {
                        setStoredMode(value);
                        router.push("/erp");
                      }}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            )}
            <button
              type="button"
              className="sidebar-search"
              aria-label="Хайлт нээх, Command K"
              onClick={() => setPaletteOpen(true)}
            >
              <Search size={17} />
              <span>Өвчтөн, цэс хайх</span>
              <kbd>⌘K</kbd>
            </button>
            <button
              type="button"
              className={`sidebar-intercom${intercomAlert ? " has-alert" : ""}`}
              aria-expanded={intercomOpen}
              aria-controls="sidebar-intercom-panel"
              onClick={() => setIntercomOpen((value) => !value)}
            >
              <span className="sidebar-intercom-icon">
                {intercomAlert ? <BellRing size={17} /> : <Activity size={17} />}
              </span>
              <span className="sidebar-intercom-copy">
                <strong>Smart Intercom</strong>
                <small>{intercomAlert ? "Шинэ дохио ирлээ" : "Шуурхай холбоо"}</small>
              </span>
              {intercomAlert && <span className="sidebar-intercom-indicator" />}
            </button>
            {intercomOpen && (
              <div className="sidebar-intercom-panel" id="sidebar-intercom-panel" role="status">
                <strong>{intercomAlert ? "Шинэ дохио" : "Холбооны төлөв"}</strong>
                <span>
                  {intercomAlert?.message || "Одоогоор шинэ дохио алга."}
                </span>
                {intercomAlert && (
                  <button
                    type="button"
                    onClick={() => {
                      setIntercomAlert(null);
                      setIntercomOpen(false);
                    }}
                  >
                    Ойлголоо
                  </button>
                )}
              </div>
            )}
          </div>
          <nav id="erp-navigation" aria-label="Ажлын цэс">
            {roleNavigation.map((group) => {
              const items = group.items;
              return (
                items.length > 0 && (
                  <div className="nav-group" key={group.section}>
                    <span className="nav-section">{group.section}</span>
                    {items.map((i) => (
                      <Link
                        key={i.id}
                        href={i.id === "dashboard" ? "/erp" : `/erp/${i.id}`}
                        aria-label={`${i.label}${i.hint ? ` · ${i.hint}` : ""}`}
                        aria-current={active === i.id ? "page" : undefined}
                        className={active === i.id ? "active" : ""}
                        onClick={() => setOpen(false)}
                      >
                        <i.icon size={19} />
                        <span className="nav-item-copy">
                          <span className="nav-label">{i.label}</span>
                          {i.id === "payments" &&
                          user.role === "RECEPTION" &&
                          metrics.receivablesAmount !== undefined ? (
                            <span className="nav-hint">
                              Төлөгдөөгүй авлага · {formatSidebarCurrency(metrics.receivablesAmount)}
                            </span>
                          ) : (
                            i.hint && <span className="nav-hint">{i.hint}</span>
                          )}
                        </span>
                        {i.badgeText && (
                          <span className="sidebar-badge badge-neutral tabular-nums">{i.badgeText}</span>
                        )}
                        {i.metric !== undefined && (metrics[i.metric] ?? 0) > 0 && (
                          <span className={`sidebar-badge badge-${i.metric} tabular-nums`}>
                            {metrics[i.metric]}
                          </span>
                        )}
                        {active === i.id && <span className="nav-active-dot" />}
                      </Link>
                    ))}
                  </div>
                )
              );
            })}
          </nav>
          <div className="sidebar-bottom">
            <div className="sidebar-status" aria-live="polite">
              <span className="sidebar-status-line">
                <span className={`sidebar-status-dot status-${metricsStatus}`} />
                <span>
                  {metricsStatus === "ready"
                    ? "Системийн холболт хэвийн"
                    : metricsStatus === "error"
                      ? "Мэдээлэл шинэчлэгдсэнгүй"
                      : "Систем шалгаж байна"}
                </span>
              </span>
              <span className="sidebar-shift">
                <Clock3 size={14} />
                {user.role === "DOCTOR"
                  ? "Эмчийн ажлын орчин"
                  : user.role === "RECEPTION"
                    ? "Ресепшний ээлж"
                    : "Удирдлагын ээлж"}
              </span>
            </div>
            <div className="sidebar-user-card">
              <Link href="/erp/profile" className="sidebar-user-link" aria-label="Миний профайл">
                <span className="user-avatar">
                  <UserAvatar imageUrl={user.imageUrl} name={user.name} />
                </span>
                <span className="sidebar-user-copy">
                  <strong>{user.name}</strong>
                  <small>{roleNames[user.role]}</small>
                </span>
              </Link>
              <button
                type="button"
                className="sidebar-logout"
                aria-label="Системээс гарах"
                title="Системээс гарах"
                onClick={handleLogout}
              >
                <LogOut size={17} />
              </button>
            </div>
            {logoutError && <span className="sidebar-logout-error" role="alert">{logoutError}</span>}
            <Link href="/" target="_blank" className="sidebar-site-link">
              Эмнэлгийн вебсайт <ArrowUpRight size={15} />
            </Link>
          </div>
        </aside>
        <div className="erp-main" inert={drawerOpen}>
          <header className="erp-topbar">
            <button
              className="erp-mobile-menu"
              ref={menuRef}
              aria-label={drawerOpen ? "Цэс хаах" : "Цэс нээх"}
              aria-expanded={drawerOpen}
              aria-controls="erp-navigation"
              onClick={() => setOpen(!open)}
            >
              {open ? <X /> : <Menu />}
              {doctorWorkspace && <span className="doctor-action-label">{drawerOpen ? "Цэс хаах" : "Цэс нээх"}</span>}
            </button>
            <div className="erp-breadcrumb">
              Ажлын орчин <ChevronRight size={14} />
              <span>
                {
                  roleNavigation
                    .flatMap((g) => g.items)
                    .find((i) => i.id === active)?.label
                }
              </span>
            </div>
            <div
              className="erp-global-search"
              role="button"
              tabIndex={0}
              onClick={() => setPaletteOpen(true)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setPaletteOpen(true);
                }
              }}
              style={{ cursor: "pointer" }}
            >
              <Search size={18} />
              <input
                aria-label="Өвчтөн хайх (Cmd+K)"
                placeholder="Өвчтөн хайх (Cmd+K)..."
                readOnly
                value=""
                onClick={() => setPaletteOpen(true)}
                style={{ cursor: "pointer" }}
              />
              <kbd>⌘K</kbd>
            </div>
            <div className="erp-user">
              {user.role !== "RECEPTION" ? (
                <Link
                  className={doctorWorkspace ? "doctor-profile-action profile-link" : "user-avatar profile-link"}
                  href="/erp/profile"
                  aria-label="Миний профайл засах"
                  title="Миний профайл"
                >
                  {doctorWorkspace ? (
                    <>
                      <span className="user-avatar"><UserAvatar imageUrl={user.imageUrl} name={user.name} /></span>
                      <span className="doctor-action-label">Профайл</span>
                    </>
                  ) : <UserAvatar imageUrl={user.imageUrl} name={user.name} />}
                </Link>
              ) : (
                <span className="user-avatar">{user.name.slice(0, 1)}</span>
              )}
              <span>
                <strong>{user.name}</strong>
                <small>{roleNames[user.role]}</small>
              </span>
              <button
                aria-label="Гарах"
                title="Гарах"
                onClick={handleLogout}
              >
                <LogOut size={18} />
                {doctorWorkspace && <span className="doctor-action-label">Гарах</span>}
              </button>
            </div>
          </header>
          {intercomAlert && (
            <div className={`erp-intercom-banner type-${intercomAlert.type.toLowerCase()}`} role="alert">
              <span className="intercom-badge">
                <Bell size={15} /> ДОХИО
              </span>
              <span className="intercom-msg">{intercomAlert.message}</span>
              <button
                type="button"
                className="intercom-close-btn"
                onClick={() => setIntercomAlert(null)}
                aria-label="Хаах"
              >
                <X size={15} />
              </button>
            </div>
          )}
          <main id="erp-main-content" className="erp-content" tabIndex={-1}>
            {children}
          </main>
        </div>
      </div>
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        role={user.role}
      />
    </UserContext.Provider>
  );
}
