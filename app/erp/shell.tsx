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
  LogOut,
  Search,
  Menu,
  X,
  ChevronRight,
  Clock3,
  ArrowUpRight,
  Bell,
  BellRing,
  Activity,
  UserRound,
  ChevronDown,
  Plus,
} from "lucide-react";
import { roleNames, type Role } from "@/lib/domain";
import { modeRole, type WorkspaceMode } from "@/lib/workspace-mode";
import { navigationModel, navigationPills, type BadgeKey, type NavItem } from "@/lib/navigation";
import BottomTabBar, { navHref } from "./shared/bottom-tab-bar";
import BottomSheet from "./shared/bottom-sheet";
import { navIcons } from "./shared/nav-icons";
import { canVisitSectionWith } from "@/lib/modules";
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
const UserContext = createContext<SessionUser | null>(null);
export function useUser() {
  const user = useContext(UserContext);
  if (!user) throw new Error("No staff session");
  return user;
}

export function canVisitSection(user: Pick<SessionUser, "modules">, section: string) {
  return canVisitSectionWith(new Set(user.modules), section);
}

const mobileQuery = "(max-width: 767px)";
function subscribeMobile(callback: () => void) {
  const media = window.matchMedia(mobileQuery);
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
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
  const nav = navigationModel(user.role, new Set(user.modules), sessionUser.role);
  const pills = navigationPills(user.role, nav.groups);
  const navItems = [...nav.groups.flatMap((g) => g.items), ...nav.more];
  const activeTitle = navItems.find((i) => i.id === active)?.label ||
    (active === "profile" ? "Миний профайл" : undefined);
  const [metrics, setMetrics] = useState<Partial<Record<BadgeKey, number>>>({});
  const [sheet, setSheet] = useState<string | null>(null);
  const moreBadge = nav.more.reduce((n, i) => n + (i.badge ? metrics[i.badge] ?? 0 : 0), 0);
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
  // Navigation badges: one endpoint per workspace, refreshed every 60 s and
  // whenever the tab becomes visible again.
  useEffect(() => {
    let controller: AbortController | undefined;
    let disposed = false;
    const refreshMetrics = async () => {
      if (document.visibilityState === "hidden") return;
      controller?.abort();
      const current = new AbortController();
      controller = current;
      try {
        const response = await fetch(`/api/erp/nav-metrics?mode=${mode}`, {
          cache: "no-store",
          signal: current.signal,
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const payload = (await response.json()) as { metrics?: Partial<Record<BadgeKey, number>> };
        if (disposed || current.signal.aborted) return;
        setMetrics(payload.metrics ?? {});
        setMetricsStatus("ready");
      } catch {
        if (disposed || current.signal.aborted) return;
        setMetricsStatus("error");
      }
    };
    void refreshMetrics();
    const timer = window.setInterval(() => void refreshMetrics(), 60_000);
    document.addEventListener("visibilitychange", refreshMetrics);
    window.addEventListener("focus", refreshMetrics);
    return () => {
      disposed = true;
      controller?.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshMetrics);
      window.removeEventListener("focus", refreshMetrics);
    };
  }, [mode, user.role]);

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
  const modeSwitch = isAdmin && (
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
  );
  const brand = (
    <Link href="/erp" className="erp-brand">
      <ClinicLogo alt="" width={42} height={42} />
      <span className="erp-brand-copy">
        BB Dental
        <small>ШҮДНИЙ ЭМНЭЛЭГ</small>
      </span>
    </Link>
  );
  const dismissIntercom = () => {
    setIntercomAlert(null);
    setIntercomOpen(false);
  };
  return (
    <UserContext.Provider value={user}>
      <div
        className={`erp-shell role-${user.role.toLowerCase()} ${doctorWorkspace ? "erp-shell-doctor shell-side" : "shell-pill"}`}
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
          {doctorWorkspace && (
          <>
          {brand}
          <div className="sidebar-workspace">
            <div className="sidebar-role-card">
              <span className="sidebar-role-icon"><Activity size={17} /></span>
              <span className="sidebar-role-copy">
                <span>Идэвхтэй эрх</span>
                <strong>{roleNames[user.role]}</strong>
              </span>
              <span className="sidebar-role-code">{user.role}</span>
            </div>
            {modeSwitch}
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
                    onClick={dismissIntercom}
                  >
                    Ойлголоо
                  </button>
                )}
              </div>
            )}
          </div>
          </>
          )}
          <nav id="erp-navigation" aria-label="Ажлын цэс">
            {nav.groups.map((group) => (
              <div className="nav-group" key={group.title}>
                <span className="nav-section">{group.title}</span>
                {group.items.map((i) => {
                  const Icon = navIcons[i.icon];
                  const count = i.badge ? metrics[i.badge] ?? 0 : 0;
                  return (
                    <Link
                      key={i.id}
                      href={navHref(i.id)}
                      aria-label={count ? `${i.label} · ${count} анхаарах` : i.label}
                      title={i.label}
                      aria-current={active === i.id ? "page" : undefined}
                      className={active === i.id ? "active" : ""}
                      onClick={() => setOpen(false)}
                    >
                      <Icon size={19} />
                      <span className="nav-item-copy">
                        <span className="nav-label">{i.label}</span>
                      </span>
                      {count > 0 && (
                        <span className="sidebar-badge badge-attention tabular-nums">{count}</span>
                      )}
                      {active === i.id && <span className="nav-active-dot" />}
                    </Link>
                  );
                })}
              </div>
            ))}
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
            <button type="button" className="sidebar-logout" aria-label="Системээс гарах" title="Системээс гарах" onClick={handleLogout}>
              <LogOut size={18} aria-hidden="true" />
              <span className="nav-item-copy">Гарах</span>
            </button>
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
            {doctorWorkspace ? (
              <div className="erp-breadcrumb">
                Ажлын орчин <ChevronRight size={14} />
                <span>{activeTitle}</span>
              </div>
            ) : (
              <>
                {brand}
                <nav className="erp-pills" aria-label="Үндсэн хэсгүүд">
                  {pills.map((i) => {
                    const count = i.badge ? metrics[i.badge] ?? 0 : 0;
                    return (
                      <Link key={i.id} href={navHref(i.id)} aria-current={active === i.id ? "page" : undefined}>
                        {i.label}
                        {count > 0 && <span aria-label={`${count} анхаарах`}>{count}</span>}
                      </Link>
                    );
                  })}
                </nav>
              </>
            )}
            <div className="erp-tools">
              <button
                type="button"
                className="erp-global-search"
                aria-label="Өвчтөн, цэс хайх (Cmd+K)"
                title="Хайх (⌘K)"
                onClick={() => setPaletteOpen(true)}
              >
                <Search size={18} aria-hidden="true" />
                <span>Өвчтөн, цэс хайх…</span>
                <kbd>⌘K</kbd>
              </button>
              {doctorWorkspace ? (
                canVisitSection(user, "treatments") && (
                  <Link href="/erp/treatments?new=1" className="erp-tool-add" aria-label="Эмчилгээ бүртгэх" title="Эмчилгээ бүртгэх">
                    <Plus size={20} aria-hidden="true" />
                  </Link>
                )
              ) : (
                <div className="erp-tool-popover">
                  <button
                    type="button"
                    aria-label={intercomAlert ? "Дотоод холбоо: шинэ дохио" : "Дотоод холбоо"}
                    title="Дотоод холбоо"
                    aria-expanded={intercomOpen}
                    aria-controls="topbar-intercom-panel"
                    onClick={() => setIntercomOpen((value) => !value)}
                  >
                    <Bell size={18} aria-hidden="true" />
                    {intercomAlert && <span className="erp-tool-dot" />}
                  </button>
                  {intercomOpen && (
                    <div className="erp-popover-panel" id="topbar-intercom-panel" role="status">
                      <strong>{intercomAlert ? "Шинэ дохио" : "Дотоод холбоо"}</strong>
                      <p>{intercomAlert?.message || "Одоогоор шинэ дохио алга."}</p>
                      {intercomAlert && (
                        <button type="button" className="erp-secondary" onClick={dismissIntercom}>
                          Ойлголоо
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
              {!doctorWorkspace && (
                <Link href="/" target="_blank" aria-label="Эмнэлгийн вебсайт" title="Эмнэлгийн вебсайт">
                  <ArrowUpRight size={18} aria-hidden="true" />
                </Link>
              )}
            </div>
            <UserMenu user={user} modeSwitch={doctorWorkspace ? null : modeSwitch} logoutError={logoutError} onLogout={handleLogout} />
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
      <BottomTabBar
        tabs={nav.tabs}
        active={active}
        metrics={metrics}
        moreBadge={moreBadge}
        onSheet={setSheet}
        onMore={() => setSheet("more")}
      />
      {nav.tabs.map((tab) =>
        tab.kind === "sheet" ? (
          <BottomSheet key={tab.id} open={sheet === tab.id} title={tab.label} onClose={() => setSheet(null)}>
            <SheetLinks items={tab.items} active={active} metrics={metrics} onNavigate={() => setSheet(null)} />
          </BottomSheet>
        ) : null,
      )}
      <BottomSheet open={sheet === "more"} title="Бусад" onClose={() => setSheet(null)}>
        {isAdmin && (
          <>
            <p className="sheet-section-title">Ажлын горим</p>
            <div className="sheet-segmented" role="radiogroup" aria-label="Ажлын горим">
              {(
                [
                  ["admin", "Админ"],
                  ["doctor", "Эмч"],
                  ["reception", "Ресепшн"],
                ] as const
              )
                .filter(([value]) => value !== "doctor" || sessionUser.doctorId)
                .map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={mode === value}
                    onClick={() => {
                      setStoredMode(value);
                      setSheet(null);
                      router.push("/erp");
                    }}
                  >
                    {label}
                  </button>
                ))}
            </div>
          </>
        )}
        {nav.more.length > 0 && (
          <>
            <p className="sheet-section-title">Цэс</p>
            <SheetLinks items={nav.more} active={active} metrics={metrics} onNavigate={() => setSheet(null)} />
          </>
        )}
        <p className="sheet-section-title">Миний</p>
        <ul className="sheet-menu">
          <li>
            <Link href="/erp/profile" onClick={() => setSheet(null)} aria-current={active === "profile" ? "page" : undefined}>
              <UserRound size={20} aria-hidden="true" /> Миний профайл
            </Link>
          </li>
          <li>
            <button type="button" onClick={() => { setSheet(null); setPaletteOpen(true); }}>
              <Search size={20} aria-hidden="true" /> Өвчтөн хайх
            </button>
          </li>
        </ul>
        <p className="sheet-section-title">Өнгөний горим</p>
        <ThemeChoice />
        <ul className="sheet-menu sheet-menu-end">
          <li>
            <Link href="/" target="_blank" onClick={() => setSheet(null)}>
              <ArrowUpRight size={20} aria-hidden="true" /> Эмнэлгийн вебсайт
            </Link>
          </li>
          <li>
            <button type="button" onClick={handleLogout}>
              <LogOut size={20} aria-hidden="true" /> Системээс гарах
            </button>
          </li>
        </ul>
        {logoutError && <p role="alert" className="erp-alert">{logoutError}</p>}
      </BottomSheet>
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        role={user.role}
      />
    </UserContext.Provider>
  );
}

/** Profile link with a menu for the workspace mode, theme and logout. */
function UserMenu({
  user,
  modeSwitch,
  logoutError,
  onLogout,
}: {
  user: SessionUser;
  modeSwitch: React.ReactNode;
  logoutError: string | null;
  onLogout: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      toggleRef.current?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <div className="erp-user" ref={ref}>
      <Link href="/erp/profile" className="profile-link" aria-label="Миний профайл засах" title="Миний профайл">
        <span className="user-avatar">
          <UserAvatar imageUrl={user.imageUrl} name={user.name} />
        </span>
        <span className="erp-user-copy">
          <strong>{user.name}</strong>
          <small>{roleNames[user.role]}</small>
        </span>
      </Link>
      <button
        ref={toggleRef}
        type="button"
        className="erp-user-toggle"
        aria-label="Хэрэглэгчийн цэс"
        aria-expanded={open}
        aria-controls="erp-user-menu"
        onClick={() => setOpen((v) => !v)}
      >
        <ChevronDown size={18} aria-hidden="true" />
      </button>
      {open && (
        <div className="erp-popover-panel" id="erp-user-menu">
          {modeSwitch && (
            <>
              <strong>Ажлын горим</strong>
              {modeSwitch}
            </>
          )}
          <strong>Өнгөний горим</strong>
          <ThemeChoice />
          <button type="button" className="erp-secondary" onClick={onLogout}>
            <LogOut size={16} aria-hidden="true" /> Гарах
          </button>
          {logoutError && <p role="alert">{logoutError}</p>}
        </div>
      )}
    </div>
  );
}

function SheetLinks({
  items,
  active,
  metrics,
  onNavigate,
}: {
  items: NavItem[];
  active: string;
  metrics: Partial<Record<BadgeKey, number>>;
  onNavigate: () => void;
}) {
  return (
    <ul className="sheet-menu">
      {items.map((i) => {
        const Icon = navIcons[i.icon];
        const count = i.badge ? metrics[i.badge] ?? 0 : 0;
        return (
          <li key={i.id}>
            <Link href={navHref(i.id)} onClick={onNavigate} aria-current={active === i.id ? "page" : undefined}>
              <Icon size={20} aria-hidden="true" />
              {i.label}
              {count > 0 && <span className="sheet-badge">{count}</span>}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Theme picker for the «Бусад» sheet (same storage as the floating toggle). */
function ThemeChoice() {
  const subscribe = (cb: () => void) => {
    window.addEventListener("bb-theme", cb);
    window.addEventListener("storage", cb);
    return () => {
      window.removeEventListener("bb-theme", cb);
      window.removeEventListener("storage", cb);
    };
  };
  const theme = useSyncExternalStore(
    subscribe,
    () => {
      try {
        return localStorage.getItem("bb-theme") || "system";
      } catch {
        return "system";
      }
    },
    () => "system",
  );
  return (
    <div className="sheet-segmented" role="radiogroup" aria-label="Өнгөний горим">
      {(
        [
          ["light", "Гэрэлтэй"],
          ["dark", "Бараан"],
          ["system", "Төхөөрөмж"],
        ] as const
      ).map(([value, label]) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={theme === value}
          onClick={() => {
            try {
              if (value === "system") localStorage.removeItem("bb-theme");
              else localStorage.setItem("bb-theme", value);
            } catch {}
            window.dispatchEvent(new Event("bb-theme"));
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
