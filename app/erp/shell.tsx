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
  FileText,
  ChartNoAxesCombined,
  UserRoundCog,
  Settings2,
  LogOut,
  Search,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  X,
  ChevronRight,
  Clock3,
  ClipboardList,
  ShieldCheck,
  ArrowUpRight,
  BadgeDollarSign,
  Bell,
  ListOrdered,
  ClipboardCheck,
  Receipt,
  Wallet,
} from "lucide-react";
import { roleNames, type Role } from "@/lib/domain";
import { playIntercomChime } from "@/lib/sound";
import type { IntercomSignal } from "../api/erp/intercom/route";
import { CommandPalette } from "../components/command-palette";
export type SessionUser = {
  id: string;
  name: string;
  phone: string;
  role: Role;
  doctorId?: string;
  imageUrl?: string;
};
const UserContext = createContext<SessionUser | null>(null);
export function useUser() {
  const user = useContext(UserContext);
  if (!user) throw new Error("No staff session");
  return user;
}

// ================= RBAC 3-ROLE NAVIGATION =================
// DOCTOR (5 items)
const DOCTOR_NAVIGATION = [
  {
    section: "ЭМЧИЙН ХЭСЭГ",
    items: [
      { id: "dashboard", label: "Хяналтын самбар", icon: LayoutDashboard },
      { id: "calendar", label: "Миний хуваарь", icon: CalendarDays },
      { id: "patients", label: "Өвчтөний карт", icon: Users },
      { id: "treatments", label: "Эмчилгээ", icon: Stethoscope },
      { id: "schedules", label: "Ажлын хуваарь & Чөлөө", icon: Clock3 },
    ],
  },
];

// RECEPTION (5 items)
const RECEPTION_NAVIGATION = [
  {
    section: "РЕСЕПШНИЙ ХЭСЭГ",
    items: [
      { id: "dashboard", label: "Нүүр хуудас", icon: LayoutDashboard },
      { id: "appointments", label: "Цаг захиалга", icon: Clock3 },
      { id: "queue", label: "Хүлээж буй дараалал", icon: ListOrdered },
      { id: "patients", label: "Өвчтөн бүртгэл", icon: Users },
      { id: "payments", label: "Касс & Төлбөр (Unified POS)", icon: CreditCard },
    ],
  },
];

// ADMIN (7 items)
const ADMIN_NAVIGATION = [
  {
    section: "АДМИНЫ ХЭСЭГ",
    items: [
      { id: "dashboard", label: "Хяналтын самбар & Тайлан", icon: LayoutDashboard },
      { id: "calendar", label: "Цаг товлол", icon: CalendarDays },
      { id: "patients", label: "Өвчтөний нэгдсэн карт", icon: Users },
      { id: "treatments", label: "Эмчилгээний хяналт", icon: Stethoscope },
      { id: "finance", label: "Санхүү & Кассын хяналт", icon: Wallet },
      { id: "inventory", label: "Бараа материал", icon: Package },
      { id: "settings", label: "Системийн тохиргоо", icon: Settings2 },
    ],
  },
];

export function getRoleNavigation(role: Role) {
  if (role === "DOCTOR") return DOCTOR_NAVIGATION;
  if (role === "RECEPTION") return RECEPTION_NAVIGATION;
  return ADMIN_NAVIGATION;
}

export function canVisitSection(role: Role, section: string) {
  if (section === "profile") return true;
  if (role === "DOCTOR") {
    return [
      "dashboard",
      "calendar",
      "patients",
      "treatments",
      "schedules",
      "leaves",
    ].includes(section);
  }
  if (role === "RECEPTION") {
    return [
      "dashboard",
      "appointments",
      "queue",
      "patients",
      "payments",
      "visits",
      "transactions",
      "receivables",
      "notifications",
    ].includes(section);
  }
  if (role === "ADMIN") {
    return [
      "dashboard",
      "calendar",
      "patients",
      "treatments",
      "finance",
      "inventory",
      "settings",
      "reports",
      "expenses",
      "users",
      "services",
      "doctors",
      "audit",
      "schedules",
      "leaves",
      "payments",
      "appointments",
      "queue",
    ].includes(section);
  }
  return false;
}

const mobileQuery = "(max-width: 900px)";
function subscribeMobile(callback: () => void) {
  const media = window.matchMedia(mobileQuery);
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}
export function ErpShell({
  user,
  children,
}: {
  user: SessionUser;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const active = pathname.split("/")[2] || "dashboard";
  const doctorWorkspace = user.role === "DOCTOR";
  const searchPatients = user.role !== "ADMIN";
  const roleNavigation = getRoleNavigation(user.role);
  const activeTitle = roleNavigation
    .flatMap((g) => g.items)
    .find((i) => i.id === active)?.label;
  useEffect(() => {
    document.title = `${activeTitle || "Ажлын орчин"} · BB Dental`;
  }, [activeTitle]);

  // Smart Intercom Polling & Sound Chime
  const [intercomAlert, setIntercomAlert] = useState<IntercomSignal | null>(null);
  const lastSignalTimeRef = useRef(Date.now());

  useEffect(() => {
    let timer: number;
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

    timer = window.setInterval(checkIntercom, 8000);
    return () => {
      aborted = true;
      window.clearInterval(timer);
    };
  }, []);

  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [search, setSearch] = useState("");
  const [paletteOpen, setPaletteOpen] = useState(false);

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
    const previous = document.activeElement as HTMLElement | null;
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
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
      if (theme) theme.inert = previousInert || false;
      if (previous?.isConnected) previous.focus();
    };
  }, [drawerOpen]);
  return (
    <UserContext.Provider value={user}>
      <div className={`erp-shell${doctorWorkspace ? " erp-shell-doctor" : ""}${collapsed ? " sidebar-collapsed" : ""}`}>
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
          className={`erp-sidebar ${drawerOpen ? "open" : ""}`}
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
            <ClinicLogo alt="" width={39} height={39} />
            <span>
              BB Dental<small>CLINIC WORKSPACE</small>
            </span>
          </Link>
          <nav id="erp-navigation" aria-label="Ажлын цэс">
            {roleNavigation.map((group) => {
              const items = group.items;
              return (
                items.length > 0 && (
                  <div className="nav-group" key={group.section}>
                    <p>{group.section}</p>
                    {items.map((i) => (
                      <Link
                        key={i.id}
                        href={i.id === "dashboard" ? "/erp" : `/erp/${i.id}`}
                        aria-label={i.label}
                        title={collapsed ? i.label : undefined}
                        aria-current={active === i.id ? "page" : undefined}
                        className={active === i.id ? "active" : ""}
                        onClick={() => setOpen(false)}
                      >
                        <i.icon size={19} />
                        <span className="nav-label">{i.label}</span>
                        {active === i.id && <span className="nav-active-dot" />}
                      </Link>
                    ))}
                  </div>
                )
              );
            })}
          </nav>
          <div className="sidebar-bottom">
            <div className="sidebar-user">
              <span className="user-avatar">
                <UserAvatar imageUrl={user.imageUrl} name={user.name} />
              </span>
              <span>
                <strong>{user.name}</strong>
                <small>{roleNames[user.role]}</small>
              </span>
            </div>
            <Link href="/" target="_blank">
              Эмнэлгийн вебсайт <ArrowUpRight size={16} />
            </Link>
          </div>
        </aside>
        <div className="erp-main" inert={drawerOpen}>
          <header className="erp-topbar">
            <button
              className="erp-collapse-menu"
              type="button"
              aria-label={collapsed ? "Цэс дэлгэх" : "Цэс хураах"}
              aria-expanded={!collapsed}
              aria-controls="erp-navigation"
              onClick={() => setCollapsed((value) => !value)}
            >
              {collapsed ? (
                <PanelLeftOpen size={19} />
              ) : (
                <PanelLeftClose size={19} />
              )}
              {doctorWorkspace && <span className="doctor-action-label">{collapsed ? "Цэс дэлгэх" : "Цэс хураах"}</span>}
            </button>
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
                onClick={async () => {
                  await fetch("/api/auth/logout", { method: "POST" });
                  router.push("/login");
                  router.refresh();
                }}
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
