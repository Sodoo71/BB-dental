"use client";
import { useMessage } from "../ui";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowDownToLine, ArrowUpRight, CalendarDays, BellRing, Check, CreditCard, Download, FileText, Pencil, Plus, RefreshCw, Search, Stethoscope, Trash2 } from "lucide-react";
import { useUser } from "../shell";
import { Feedback, LoadingSkeleton, Pagination, useResource } from "../ui";
import RoleHome from "./role-home";
import RosterCalendar from "./roster-calendar";
import { doctorStatusTransitions } from "@/lib/appointment-rules";
import ScheduleForm from "./schedule-form";
import DoctorDetail from "../roles/admin/doctor-detail";
import ServicesManager from "../roles/admin/services-manager";
import InventoryManager from "../roles/admin/inventory-manager";
import ServiceForm from "../roles/admin/service-form";
import { api, Empty, EntityForm, Modal, type Entity } from "../ui";
import { statusNames, today, dateSchema } from "@/lib/domain";
import { AppointmentFocus } from "./appointment-focus";
import { AppointmentForm } from "./appointment-form";
import { CalendarView } from "./calendar-view";
import { DashboardView } from "./dashboard-view";
import { ReportsView } from "./reports-view";
import { PatientCard } from "./patient-card";
import { greeting } from "@/lib/greeting";
import { TreatmentFormModal } from "./treatment-form";
import { titles, roleTitles, weekdayNames, fieldsFor, type Options, type Dashboard } from "./workspace-config";
import { columns, cells } from "./workspace-table";
export function StandardWorkspace({ module }: { module: string }) {
  const query = useSearchParams();
  const target =
    module === "calendar" ? query.get("date") : module === "patients" ? query.get("patient") : null;
  return (
    <WorkspaceData key={`${module}:${query.get("q") || ""}:${target || ""}`} module={module} />
  );
}

export function WorkspaceData({ module }: { module: string }) {
  const user = useUser();
  const urlParams = useSearchParams();
  const [search, setSearch] = useState(urlParams.get("q") || "");
  const [period, setPeriod] = useState(
    module === "dashboard" ? "month" : "all",
  );
  const [year, setYear] = useState(today().slice(0, 4));
  const [month, setMonth] = useState(today().slice(5, 7));
  const [page, setPage] = useState(1);
  const [calendarDate, setCalendarDate] = useState(
    () => dateSchema.safeParse(urlParams.get("date")).data ?? today(),
  );
  const [calendarMode, setCalendarMode] = useState("day");
  const [calendarDisplay, setCalendarDisplay] = useState<"calendar" | "list">("calendar");
  const [status, setStatus] = useState("");
  const [reportService, setReportService] = useState("");
  const [items, setItems] = useState<Entity[]>([]);
  const [total, setTotal] = useState<number | undefined>();
  const [data, setData] = useState<Dashboard | null>(null);
  const [options, setOptions] = useState<Options>({
    services: [],
    doctors: [],
  });
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [optionsError, setOptionsError] = useState("");
  const [optionsLoading, setOptionsLoading] = useState(true);
  const request = useRef<AbortController | null>(null);
  const hasContent = useRef(false);
  useEffect(() => {
    hasContent.current = items.length > 0 || data !== null;
  }, [items.length, data]);
  const [loading, setLoading] = useState(true);
  const [validating, setValidating] = useState(false);
  const [version, setVersion] = useState(0);
  const [toast, setToast] = useMessage();
  const [pendingRowId, setPendingRowId] = useState<string | null>(null);
  const [reminderSendingId, setReminderSendingId] = useState<string | null>(
    null,
  );
  // Deep links from dashboards: /erp/treatments?new=1&patient=…&appointment=…
  // and /erp/appointments|calendar?new=1 open the matching form directly.
  const [form, setForm] = useState<{
    resource: string;
    item?: Entity;
    initial?: Record<string, unknown>;
  } | null>(() => {
    if (urlParams.get("new") !== "1") return null;
    const uuid = (v: string | null) => (v && /^[0-9a-f-]{36}$/i.test(v) ? v : undefined);
    if (module === "treatments")
      return {
        resource: "treatments",
        initial: {
          patientId: uuid(urlParams.get("patient")),
          appointmentId: uuid(urlParams.get("appointment")),
          doctorId: user.doctorId,
        },
      };
    if (module === "appointments" || module === "calendar")
      return {
        resource: "appointments",
        initial: {
          ...(uuid(urlParams.get("patient")) ? { patientId: uuid(urlParams.get("patient")) } : {}),
          ...(uuid(urlParams.get("doctor")) ? { doctorId: uuid(urlParams.get("doctor")) } : {}),
          ...(dateSchema.safeParse(urlParams.get("date")).success ? { date: urlParams.get("date") } : {}),
          ...(urlParams.get("time") ? { startTime: urlParams.get("time") } : {}),
        },
      };
    return null;
  });
  const [confirmation, setConfirmation] = useState<{
    item: Entity;
    kind: "delete" | "void";
  } | null>(null);
  const [patientId, setPatientId] = useState<string | null>(() => {
    const id = urlParams.get("patient");
    return module === "patients" && id && /^[0-9a-f-]{36}$/i.test(id) ? id : null;
  });
  const {
    data: patient,
    error: patientError,
    retry: retryPatient,
  } = useResource<Entity>(patientId ? `/api/erp/patients/${patientId}` : null);
  const [document, setDocument] = useState<Entity | null>(null);
  const [doctorDetailId, setDoctorDetailId] = useState<string | null>(null);
  useEffect(() => {
    if (!["schedules", "leaves", "calendar"].includes(module)) return;
    const refresh = () => setVersion((v) => v + 1);
    window.addEventListener("bb-roster-update", refresh);
    return () => window.removeEventListener("bb-roster-update", refresh);
  }, [module]);
  useEffect(() => {
    const controller = new AbortController();
    api<Options>("/api/erp/options", "GET", undefined, controller.signal)
      .then((value) => {
        setOptions(value);
        setOptionsError("");
      })
      .catch((e) => {
        if (!controller.signal.aborted) setOptionsError(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setOptionsLoading(false);
      });
    return () => controller.abort();
  }, [version]);
  const params = useMemo(() => {
    const q = new URLSearchParams({
      q: search,
      page: String(page),
      period,
      year,
      month,
    });
    if (status) q.set("status", status);
    // Doctor mode (incl. an admin who also works as a doctor): own data only.
    if (user.role === "DOCTOR" && ["calendar", "appointments", "dashboard"].includes(module))
      q.set("doctorId", "me");
    if (module === "reports" && reportService)
      q.set("serviceId", reportService);
    if (module === "calendar") {
      q.set("view", "calendar");
      q.set("period", "all");
      const selected = new Date(`${calendarDate}T12:00:00Z`);
      let from = calendarDate,
        to = calendarDate;
      if (calendarMode === "week") {
        selected.setUTCDate(
          selected.getUTCDate() - ((selected.getUTCDay() + 6) % 7),
        );
        from = selected.toISOString().slice(0, 10);
        selected.setUTCDate(selected.getUTCDate() + 6);
        to = selected.toISOString().slice(0, 10);
      } else if (calendarMode === "month") {
        from = `${calendarDate.slice(0, 7)}-01`;
        to = `${calendarDate.slice(0, 7)}-${new Date(Number(calendarDate.slice(0, 4)), Number(calendarDate.slice(5, 7)), 0).getDate()}`;
      }
      q.set("from", from);
      q.set("to", to);
    }
    return q;
  }, [
    user.role,
    search,
    page,
    period,
    year,
    month,
    module,
    calendarDate,
    calendarMode,
    status,
    reportService,
  ]);
  const [prevModule, setPrevModule] = useState(module);
  if (prevModule !== module) {
    setPrevModule(module);
    setItems([]);
    setData(null);
    setLoading(true);
  }
  const load = useCallback(async () => {
    // The admin dashboard and inventory load their own data.
    if ((module === "dashboard" && user.role === "ADMIN") || module === "inventory") {
      setLoading(false);
      return;
    }
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    // Read through a ref: depending on `data` re-created `load` after every
    // response and refetched forever (reports/finance/dashboard).
    setLoading(!hasContent.current);
    setValidating(true);
    setError("");
    try {
      const apiEndpoint =
        module === "calendar"
          ? "appointments"
          : module === "finance"
            ? "reports"
            : module;
      const response = await api<
        { items?: Entity[]; total?: number } & Dashboard
      >(
        `/api/erp/${apiEndpoint}?${params}`,
        "GET",
        undefined,
        controller.signal,
      );
      if (controller.signal.aborted) return;
      if (module === "dashboard" || module === "reports" || module === "finance")
        setData(response);
      else {
        setItems(response.items || []);
        setTotal(response.total);
      }
    } catch (e) {
      if (!controller.signal.aborted)
        setError(e instanceof Error ? e.message : "Алдаа гарлаа.");
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
        setValidating(false);
      }
    }
  }, [module, params, user.role]);
  useEffect(() => {
    const timer = setTimeout(() => {
      void load();
    }, 200);
    return () => {
      clearTimeout(timer);
      request.current?.abort();
    };
  }, [load, version]);
  // The admin service manager has its own toolbar (search, Excel, add).
  const servicesAdmin = module === "services" && user.role === "ADMIN";
  // Inventory, like admin services, renders its own toolbar and dialogs.
  const selfManaged = servicesAdmin || module === "inventory";
  // The admin dashboard has its own period chips and data; no list toolbar.
  const adminDash = module === "dashboard" && user.role === "ADMIN";
  const canCreate =
    user.role === "ADMIN"
      ? !["dashboard", "reports", "settings", "audit"].includes(module)
      : user.role === "RECEPTION"
        ? [
            "appointments",
            "calendar",
            "patients",
            "payments",
            "documents",
          ].includes(module)
        : ["leaves", "treatments", "documents"].includes(module);
  const canEdit =
    user.role === "ADMIN"
      ? [
          "patients",
          "services",
          "doctors",
          "users",
          "inventory",
          "expenses",
          "treatments",
          "schedules",
          "leaves",
        ].includes(module)
      : user.role === "RECEPTION"
        ? module === "patients"
        : ["leaves"].includes(module);
  const canDelete =
    user.role === "ADMIN"
      ? [
          "patients",
          "services",
          "doctors",
          "inventory",
          "expenses",
          "treatments",
          "documents",
          "schedules",
          "leaves",
        ].includes(module)
      : user.role === "DOCTOR" && module === "leaves";
  const saved = () => {
    setForm(null);
    setVersion((v) => v + 1);
    setToast("Амжилттай хадгаллаа.");
  };
  function remove(item: Entity) {
    setConfirmation({ item, kind: "delete" });
  }
  async function changeStatus(item: Entity, value: string) {
    if (pendingRowId) return;
    setPendingRowId(item.id);
    setActionError("");
    const prevItems = items;
    setItems((prev) =>
      prev.map((i) => (i.id === item.id ? { ...i, status: value } : i)),
    );
    try {
      await api(`/api/erp/appointments/${item.id}`, "PATCH", { status: value });
      setVersion((v) => v + 1);
    } catch (e) {
      setItems(prevItems);
      setActionError((e as Error).message);
    } finally {
      setPendingRowId(null);
    }
  }
  async function reviewLeave(item: Entity, status: "APPROVED" | "REJECTED") {
    if (pendingRowId) return;
    setPendingRowId(item.id);
    setActionError("");
    try {
      await api(`/api/erp/leave-review/${item.id}`, "POST", { status });
      setToast(
        status === "APPROVED" ? "Хүсэлт батлагдлаа." : "Хүсэлтэд татгалзлаа.",
      );
    } catch (e) {
      setActionError((e as Error).message);
    } finally {
      setPendingRowId(null);
    }
  }
  function showPatient(id: string) {
    setPatientId(id);
  }
  const create = () =>
    setForm({
      resource: module === "calendar" ? "appointments" : module,
      initial:
        module === "payments"
          ? { idempotencyKey: crypto.randomUUID() }
          : undefined,
    });
  const exports = (
    <>
      <a className="erp-secondary" href={`/api/export/excel?${params}`}>
        <ArrowDownToLine size={16} />
        Excel
      </a>
      <a className="erp-primary" href={`/api/export/pdf?${params}`}>
        <FileText size={16} />
        PDF татах
      </a>
    </>
  );
  const title = roleTitles[user.role]?.[module] ?? titles[module];
  if (module === "schedules")
    return (
      <>
        <div className="workspace-heading">
          <div>
            <p className="erp-kicker">BB DENTAL · АЖЛЫН ОРЧИН</p>
            <h1>{title.title}</h1>
            <p>{title.subtitle}</p>
          </div>
        </div>
        <RosterCalendar />
      </>
    );
  const removalLabel = [
    "services",
    "doctors",
    "patients",
    "inventory",
  ].includes(module)
    ? "Идэвхгүй болгох"
    : "Устгах";
  return (
    <>
      <div className="workspace-heading">
        <div>
          <p className="erp-kicker">
            BB DENTAL ·{" "}
            {module === "dashboard" ? "ЕРӨНХИЙ ТОЙМ" : "АЖЛЫН ОРЧИН"}
          </p>
          <h1>{adminDash ? greeting(user.name) : title.title}</h1>
          <p>
            {adminDash
              ? `${today().slice(0, 4)} оны ${Number(today().slice(5, 7))}-р сарын ${Number(today().slice(8))}, ${weekdayNames[new Date(`${today()}T12:00Z`).getUTCDay()]}`
              : title.subtitle}
          </p>
        </div>
        <div className="workspace-heading-actions">
          {!selfManaged && !adminDash && (
            <button
              className="erp-icon-button"
              aria-label="Шинэчлэх"
              onClick={() => setVersion((v) => v + 1)}
            >
              <RefreshCw size={18} />
            </button>
          )}
          {module === "reports"
            ? exports
            : canCreate && !selfManaged && (
                <button
                  className="erp-primary"
                  disabled={optionsLoading || !!optionsError}
                  onClick={create}
                >
                  <Plus size={18} />
                  {["appointments", "calendar"].includes(module)
                    ? "Цаг товлох"
                    : "Шинээр нэмэх"}
                </button>
              )}
        </div>
      </div>
      {module === "dashboard" && <RoleHome />}
      {module === "calendar" && /^[0-9a-f-]{36}$/i.test(urlParams.get("appointment") || "") && (
        <AppointmentFocus
          id={urlParams.get("appointment")!}
          onDate={(date) => setCalendarDate(date)}
        />
      )}
      {(module === "schedules" || module === "calendar") && <RosterCalendar />}
      {module === "dashboard" && !adminDash && (
        <div className="greeting-strip">
          <span>
            Сайн байна уу, <strong>{user.name}</strong>{" "}
            <span className="greeting-dot">✦</span>
            <small>
              {`${today().slice(0, 4)} оны ${Number(today().slice(5, 7))}-р сарын ${Number(today().slice(8))} · ${weekdayNames[new Date(`${today()}T12:00Z`).getUTCDay()]}`}
            </small>
          </span>
          <Link href="/erp/calendar">
            Өнөөдрийн хуваарь <ArrowUpRight size={17} />
          </Link>
        </div>
      )}
      {!selfManaged && !adminDash && (
      <div className="workspace-toolbar">
        {[
          "appointments",
          "calendar",
          "patients",
          "services",
          "treatments",
          "payments",
          "inventory",
        ].includes(module) && (
          <div className="workspace-search">
            <Search size={17} />
            <input
              aria-label="Бүртгэл хайх"
              placeholder="Нэр, утас, үйлчилгээ хайх…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
        )}
        {module === "reports" && (
          <label className="report-service-filter">
            Үйлчилгээ
            <select
              aria-label="Тайлангийн үйлчилгээ"
              value={reportService}
              onChange={(e) => setReportService(e.target.value)}
            >
              <option value="">Бүх үйлчилгээ</option>
              {options.services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {module === "calendar" ? (
          <div className="period-filters">
            <div className="calendar-view-toggle" role="group" aria-label="Харагдац солих" style={{ display: "inline-flex", gap: "4px" }}>
              <button
                type="button"
                className={`erp-secondary ${calendarDisplay === "calendar" ? "active" : ""}`}
                style={calendarDisplay === "calendar" ? { background: "#0d9488", color: "#ffffff", borderColor: "#0d9488" } : undefined}
                onClick={() => setCalendarDisplay("calendar")}
              >
                📅 Хуанли
              </button>
              <button
                type="button"
                className={`erp-secondary ${calendarDisplay === "list" ? "active" : ""}`}
                style={calendarDisplay === "list" ? { background: "#0d9488", color: "#ffffff", borderColor: "#0d9488" } : undefined}
                onClick={() => setCalendarDisplay("list")}
              >
                📋 Жагсаалт
              </button>
            </div>
            <input
              type="date"
              aria-label="Календарын өдөр"
              value={calendarDate}
              onChange={(e) => {
                setCalendarDate(e.target.value);
                setPage(1);
              }}
            />
            {calendarDisplay === "calendar" && (
              <select
                aria-label="Календарын харагдац"
                value={calendarMode}
                onChange={(e) => {
                  setCalendarMode(e.target.value);
                  setPage(1);
                }}
              >
                <option value="day">Өдрөөр</option>
                <option value="week">Долоо хоногоор</option>
                <option value="month">Сараар</option>
              </select>
            )}
          </div>
        ) : (
          ![
            "services",
            "doctors",
            "patients",
            "schedules",
            "leaves",
            "users",
            "inventory",
            "settings",
            "audit",
            "documents",
          ].includes(module) && (
            <div className="period-filters">
              <select
                aria-label="Хугацаа"
                value={period}
                onChange={(e) => {
                  setPeriod(e.target.value);
                  setPage(1);
                }}
              >
                <option value="all">Бүх хугацаа</option>
                <option value="month">Сараар</option>
                <option value="year">Жилээр</option>
                <option value="day">Өнөөдөр</option>
              </select>
              {["month", "year"].includes(period) && (
                <input
                  type="number"
                  aria-label="Жил"
                  value={year}
                  min={2000}
                  max={2100}
                  onChange={(e) => setYear(e.target.value)}
                />
              )}{" "}
              {period === "month" && (
                <select
                  aria-label="Сар"
                  value={month}
                  onChange={(e) => setMonth(e.target.value)}
                >
                  {Array.from({ length: 12 }, (_, i) => (
                    <option value={String(i + 1).padStart(2, "0")} key={i}>
                      {i + 1}-р сар
                    </option>
                  ))}
                </select>
              )}
            </div>
          )
        )}
        {["appointments", "calendar"].includes(module) && (
          <select
            className="status-filter"
            aria-label="Захиалгын төлөв"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Бүх төлөв</option>
            {Object.entries(statusNames).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        )}
      </div>
      )}
      {optionsError && (
        <Feedback retry={() => setVersion((v) => v + 1)}>
          Сонголтын мэдээлэл: {optionsError}
        </Feedback>
      )}
      {actionError && (
        <Feedback>
          {actionError}
          <button type="button" onClick={() => setActionError("")}>
            Хаах
          </button>
        </Feedback>
      )}
      {toast && (
        <div className="erp-toast" role="status">
          <Check size={17} />
          {toast}
        </div>
      )}
      {error && (
        <div className="erp-alert" role="alert">
          {error}
          <button onClick={() => setVersion((v) => v + 1)}>
            Дахин оролдох
          </button>
        </div>
      )}
      {validating && <div className="erp-revalidating-line" aria-hidden="true" />}
      {loading && !data && !items.length ? (
        <LoadingSkeleton />
      ) : !error &&
        ((module === "dashboard" && user.role !== "ADMIN") ||
          module === "reports" ||
          module === "finance") &&
        data ? (
        module === "reports" && user.role === "ADMIN" ? (
          <ReportsView
            data={data}
            serviceName={options.services.find((s) => s.id === reportService)?.name}
          />
        ) : (
        <DashboardView
          data={data}
          admin={user.role === "ADMIN"}
          reports={module === "reports" || module === "finance"}
        />
        )
      ) : !error && module === "calendar" && calendarDisplay === "calendar" ? (
        <CalendarView
          items={items}
          date={calendarDate}
          mode={calendarMode}
          onPatient={showPatient}
          onBookSlot={(date, time) =>
            setForm({
              resource: "appointments",
              initial: { date, startTime: time },
            })
          }
        />
      ) : module === "dashboard" && user.role === "ADMIN" ? null : module === "inventory" ? (
        <InventoryManager
          version={version}
          canManage={user.role === "ADMIN"}
          onChanged={setToast}
        />
      ) : module === "services" && user.role === "ADMIN" ? (
        <ServicesManager
          version={version}
          onEdit={(item) => setForm({ resource: "services", item })}
          onCreate={() => setForm({ resource: "services" })}
        />
      ) : (
        !error && (
          <div className="erp-panel data-panel">
            <div className="data-panel-header">
              <h2>{title.title}</h2>
              <span>
                {total !== undefined
                  ? `${total} бүртгэл`
                  : `${items.length} бүртгэл энэ хуудсанд`}
              </span>
            </div>
            {items.length === 0 ? (
              <Empty />
            ) : (
              <div
                className="erp-table-wrap"
                role="region"
                aria-label="Бүртгэлийн хүснэгт · хажуу тийш гүйлгэх"
                tabIndex={0}
              >
                <table className="erp-table">
                  <thead>
                    <tr>
                      {columns(module).map((c) => (
                        <th scope="col" key={c}>
                          {c}
                        </th>
                      ))}
                      <th scope="col" className="actions-heading">
                        Үйлдэл
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item) => (
                      <tr key={item.id || item.key}>
                        {cells(module, item, showPatient).map((cell, i) => (
                          <td key={i} data-label={columns(module)[i]}>
                            {cell}
                          </td>
                        ))}
                        <td data-label="Үйлдэл">
                          <div
                            className="row-actions"
                            role="group"
                            aria-label={`${item.name || item.patient?.name || item.id} · үйлдлүүд`}
                            aria-busy={pendingRowId === item.id || undefined}
                          >
                            {(module === "appointments" ||
                              (module === "calendar" && user.role === "DOCTOR")) && (
                              <>
                                <select
                                  disabled={!!pendingRowId}
                                  aria-busy={
                                    pendingRowId === item.id || undefined
                                  }
                                  aria-label={`Төлөв өөрчлөх · ${item.name || item.patient?.name || item.title || item.id}`}
                                  value={item.status}
                                  onChange={(e) =>
                                    changeStatus(item, e.target.value)
                                  }
                                >
                                  {Object.entries(statusNames)
                                    .filter(
                                      ([value]) =>
                                        user.role !== "DOCTOR" ||
                                        value === item.status ||
                                        doctorStatusTransitions[String(item.status)]?.includes(value),
                                    )
                                    .map(([value, label]) => (
                                      <option value={value} key={value}>
                                        {label}
                                      </option>
                                    ))}
                                </select>
                                {user.role !== "DOCTOR" && (
                                  <button
                                    title="Давтан цаг"
                                    aria-label={`Давтан цаг · ${item.name || item.patient?.name || item.title || item.id}`}
                                    onClick={() =>
                                      setForm({
                                        resource: "appointments",
                                        initial: {
                                          patientId: item.patientId,
                                          name: item.patient?.name,
                                          phone: item.patient?.phone,
                                          doctorId: item.doctorId,
                                          serviceId: item.serviceId,
                                          repeatOfId: item.id,
                                        },
                                      })
                                    }
                                  >
                                    <CalendarDays size={17} />
                                  </button>
                                )}
                              </>
                            )}
                            {module === "calendar" && user.role === "DOCTOR" && (
                              <>
                                <button
                                  title="Цаг шилжүүлэх"
                                  aria-label={`Цаг шилжүүлэх · ${item.patient?.name || item.id}`}
                                  disabled={["COMPLETED", "CANCELLED", "NO_SHOW"].includes(String(item.status))}
                                  onClick={() =>
                                    setForm({
                                      resource: "reschedule",
                                      initial: {
                                        id: item.id,
                                        patientId: item.patientId,
                                        name: item.patient?.name,
                                        phone: item.patient?.phone,
                                        doctorId: item.doctorId,
                                        serviceId: item.serviceId,
                                        date: item.date,
                                      },
                                    })
                                  }
                                >
                                  <Pencil size={16} />
                                </button>
                                <button
                                  title="Тэмдэглэл"
                                  aria-label={`Тэмдэглэл нэмэх · ${item.patient?.name || item.id}`}
                                  onClick={() => setForm({ resource: "appointment-note", item })}
                                >
                                  <FileText size={16} />
                                </button>
                              </>
                            )}
                            {module === "appointments" &&
                              user.role !== "DOCTOR" && (
                                <>
                                  <button
                                    title="Цаг шилжүүлэх"
                                    aria-label={`Цаг шилжүүлэх · ${item.name || item.patient?.name || item.title || item.id}`}
                                    onClick={() =>
                                      setForm({
                                        resource: "reschedule",
                                        initial: {
                                          id: item.id,
                                          patientId: item.patientId,
                                          name: item.patient?.name,
                                          phone: item.patient?.phone,
                                          doctorId: item.doctorId,
                                          serviceId: item.serviceId,
                                          date: item.date,
                                        },
                                      })
                                    }
                                  >
                                    <Pencil size={16} />
                                  </button>
                                  <button
                                    title="Төлбөр бүртгэх"
                                    aria-label={`Төлбөр бүртгэх · ${item.name || item.patient?.name || item.title || item.id}`}
                                    onClick={() =>
                                      setForm({
                                        resource: "payments",
                                        initial: {
                                          patientId: item.patientId,
                                          appointmentId: item.id,
                                          amount: item.service?.price,
                                          idempotencyKey: crypto.randomUUID(),
                                        },
                                      })
                                    }
                                  >
                                    <CreditCard size={17} />
                                  </button>
                                </>
                              )}
                            {module === "appointments" &&
                              user.role !== "RECEPTION" && (
                                <button
                                  title="Эмчилгээ бүртгэх"
                                  aria-label={`Эмчилгээ бүртгэх · ${item.name || item.patient?.name || item.title || item.id}`}
                                  onClick={() =>
                                    setForm({
                                      resource: "treatments",
                                      initial: {
                                        patientId: item.patientId,
                                        doctorId: item.doctorId,
                                        serviceId: item.serviceId,
                                        appointmentId: item.id,
                                        amount: item.service?.price,
                                      },
                                    })
                                  }
                                >
                                  <Stethoscope size={17} />
                                </button>
                              )}
                            {module === "patients" && (
                              <>
                                <button
                                  title="Карт харах"
                                  aria-label={`Карт харах · ${item.name || item.patient?.name || item.title || item.id}`}
                                  onClick={() => showPatient(item.id)}
                                >
                                  <FileText size={17} />
                                </button>
                                {user.role !== "DOCTOR" && (
                                  <button
                                    title="Цаг товлох"
                                    aria-label={`Цаг товлох · ${item.name || item.patient?.name || item.title || item.id}`}
                                    onClick={() =>
                                      setForm({
                                        resource: "appointments",
                                        initial: {
                                          patientId: item.id,
                                          name: item.name,
                                          phone: item.phone,
                                        },
                                      })
                                    }
                                  >
                                    <CalendarDays size={17} />
                                  </button>
                                )}
                              </>
                            )}
                            {module === "documents" && (
                              <>
                                <button
                                  title="Баримт харах"
                                  aria-label={`Баримт харах · ${item.name || item.patient?.name || item.title || item.id}`}
                                  onClick={() => setDocument(item)}
                                >
                                  <FileText size={17} />
                                </button>
                                <a
                                  title="PDF татах"
                                  href={`/api/export/document?id=${item.id}`}
                                >
                                  <Download size={17} />
                                </a>
                              </>
                            )}
                            {module === "inventory" &&
                              user.role === "ADMIN" && (
                                <button
                                  title="Барааны хөдөлгөөн"
                                  aria-label={`Барааны хөдөлгөөн · ${item.name || item.patient?.name || item.title || item.id}`}
                                  onClick={() =>
                                    setForm({
                                      resource: "movements",
                                      initial: { itemId: item.id },
                                    })
                                  }
                                >
                                  <Plus size={17} />
                                </button>
                              )}
                            {module === "payments" &&
                              user.role === "ADMIN" &&
                              !item.voidedAt && (
                                <button
                                  title="Төлбөр хүчингүй болгох"
                                  aria-label={`Төлбөр хүчингүй болгох · ${item.patient?.name || item.id}`}
                                  onClick={() =>
                                    setConfirmation({ item, kind: "void" })
                                  }
                                >
                                  <Trash2 size={17} />
                                </button>
                              )}
                            {module === "doctors" &&
                              user.role !== "RECEPTION" && (
                                <button
                                  title="Telegram турших"
                                  aria-label={`Telegram турших · ${item.name || item.patient?.name || item.title || item.id}`}
                                  onClick={async () => {
                                    try {
                                      await api(
                                        `/api/erp/telegram-test/${item.id}`,
                                        "POST",
                                        {},
                                      );
                                      setToast("Telegram мэдэгдэл илгээгдлээ.");
                                    } catch (e) {
                                      setActionError((e as Error).message);
                                    }
                                  }}
                                >
                                  <ArrowUpRight size={17} />
                                </button>
                              )}
                            {module === "appointments" &&
                              user.role !== "RECEPTION" &&
                              item.date! >= today() &&
                              ["PENDING", "CONFIRMED", "ARRIVED"].includes(
                                item.status || "",
                              ) && (
                                <button
                                  title="Эмчид Telegram сануулга илгээх"
                                  aria-label={`Эмчид Telegram сануулга илгээх · ${item.name || item.patient?.name || item.title || item.id}`}
                                  disabled={reminderSendingId !== null}
                                  onClick={async () => {
                                    setReminderSendingId(item.id);
                                    try {
                                      await api(
                                        `/api/erp/appointment-reminder/${item.id}`,
                                        "POST",
                                        {},
                                      );
                                      setToast("Эмчид сануулга илгээгдлээ.");
                                    } catch (e) {
                                      setActionError((e as Error).message);
                                    } finally {
                                      setReminderSendingId(null);
                                    }
                                  }}
                                >
                                  <BellRing size={16} />
                                </button>
                              )}
                            {module === "doctors" && user.role === "ADMIN" && (
                              <button
                                title="Эмчийн дэлгэрэнгүй"
                                aria-label={`Эмчийн дэлгэрэнгүй · ${item.name || item.patient?.name || item.title || item.id}`}
                                onClick={() => setDoctorDetailId(item.id)}
                              >
                                <ArrowUpRight size={16} />
                              </button>
                            )}
                            {canEdit &&
                              !(
                                module === "leaves" &&
                                user.role === "DOCTOR" &&
                                item.status === "APPROVED"
                              ) && (
                                <button
                                  title="Засах"
                                  aria-label={`Засах · ${item.name || item.patient?.name || item.title || item.id}`}
                                  onClick={() =>
                                    setForm({ resource: module, item })
                                  }
                                >
                                  <Pencil size={16} />
                                </button>
                              )}
                            {module === "leaves" &&
                              user.role === "ADMIN" &&
                              item.status === "PENDING" && (
                                <>
                                  <button
                                    className="erp-secondary"
                                    disabled={!!pendingRowId}
                                    aria-busy={
                                      pendingRowId === item.id || undefined
                                    }
                                    onClick={() =>
                                      reviewLeave(item, "APPROVED")
                                    }
                                  >
                                    Батлах
                                  </button>
                                  <button
                                    className="erp-secondary"
                                    disabled={!!pendingRowId}
                                    aria-busy={
                                      pendingRowId === item.id || undefined
                                    }
                                    onClick={() =>
                                      reviewLeave(item, "REJECTED")
                                    }
                                  >
                                    Татгалзах
                                  </button>
                                </>
                              )}
                            {canDelete &&
                              !(
                                module === "leaves" &&
                                user.role === "DOCTOR" &&
                                item.status === "APPROVED"
                              ) && (
                                <button
                                  className="danger-action"
                                  title="Устгах / идэвхгүй болгох"
                                  aria-label={`Устгах / идэвхгүй болгох · ${item.name || item.patient?.name || item.title || item.id}`}
                                  onClick={() => remove(item)}
                                >
                                  <Trash2 size={16} />
                                </button>
                              )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <Pagination
              page={page}
              count={items.length}
              total={total}
              onPage={setPage}
              busy={loading}
            />
          </div>
        )
      )}
      {confirmation && (
        <Modal
          title={
            confirmation.kind === "void"
              ? "Төлбөр хүчингүй болгох"
              : removalLabel
          }
          onClose={() => setConfirmation(null)}
        >
          <p>
            {confirmation.item.name ||
              confirmation.item.patient?.name ||
              confirmation.item.title ||
              "Бүртгэл"}{" "}
            · {confirmation.kind === "void" ? "Хүчингүй болгох" : removalLabel}{" "}
            үйлдлийг баталгаажуулна уу.
          </p>
          <EntityForm
            destructive
            fields={
              confirmation.kind === "void"
                ? [
                    {
                      key: "reason",
                      label: "Хүчингүй болгох шалтгаан",
                      required: true,
                      minLength: 3,
                      maxLength: 500,
                    },
                  ]
                : []
            }
            onCancel={() => setConfirmation(null)}
            submitLabel={
              confirmation.kind === "void" ? "Хүчингүй болгох" : removalLabel
            }
            onSubmit={async (values) => {
              const targetId = confirmation.item.id;
              const prevItems = items;
              if (confirmation.kind === "delete") {
                setItems((prev) => prev.filter((i) => i.id !== targetId));
              }
              try {
                if (confirmation.kind === "void")
                  await api(
                    `/api/erp/payments/${confirmation.item.id}`,
                    "PATCH",
                    { reason: values.reason },
                  );
                else
                  await api(
                    `/api/erp/${module}/${confirmation.item.id}`,
                    "DELETE",
                  );
                setConfirmation(null);
                setVersion((v) => v + 1);
                setToast("Шинэчлэгдлээ.");
              } catch (e) {
                if (confirmation.kind === "delete") setItems(prevItems);
                setActionError((e as Error).message);
              }
            }}
          />
        </Modal>
      )}
      {doctorDetailId && (
        <Modal
          title="Эмчийн дэлгэрэнгүй"
          onClose={() => setDoctorDetailId(null)}
        >
          <DoctorDetail id={doctorDetailId} />
        </Modal>
      )}
      {form && (
        <Modal
          title={
            form.resource === "schedules"
              ? form.item
                ? "Ажлын хуваарь засах"
                : "Ажлын хуваарь нэмэх"
              : form.resource === "services"
                ? form.item
                  ? "Үйлчилгээ засах"
                  : "Үйлчилгээ нэмэх"
              : form.item
                ? form.resource === "patients"
                  ? "Өвчтөний мэдээлэл засах"
                  : "Мэдээлэл засах"
                : form.resource === "appointments"
                  ? "Үзлэгийн цаг товлох"
                  : form.resource === "patients"
                    ? "Өвчтөн бүртгэх"
                    : form.resource === "movements"
                      ? "Барааны хөдөлгөөн"
                      : {
                          treatments: "Эмчилгээ бүртгэх",
                          payments: "Төлбөр бүртгэх",
                          expenses: "Зардал нэмэх",
                          documents: "Баримт үүсгэх",
                          doctors: "Эмч нэмэх",
                        }[form.resource] || "Шинэ бүртгэл"
          }
          onClose={() => setForm(null)}
        >
          {["appointments", "reschedule"].includes(form.resource) ? (
            <AppointmentForm
              options={options}
              rescheduleId={
                form.resource === "reschedule"
                  ? String(form.initial?.id)
                  : undefined
              }
              initial={form.initial}
              onCancel={() => setForm(null)}
              onSaved={saved}
            />
          ) : form.resource === "appointment-note" && form.item ? (
            <EntityForm
              fields={[{ key: "note", label: "Тэмдэглэл", type: "textarea" }]}
              initial={{ note: form.item.note || "" }}
              onCancel={() => setForm(null)}
              submitLabel="Тэмдэглэл хадгалах"
              onSubmit={async (values) => {
                await api(`/api/erp/appointments/${form.item!.id}`, "PATCH", {
                  status: form.item!.status,
                  note: String(values.note || "").slice(0, 2000),
                });
                saved();
              }}
            />
          ) : form.resource === "treatments" ? (
            <TreatmentFormModal
              options={options}
              doctorId={user.doctorId}
              initial={form.initial}
              item={form.item}
              onCancel={() => setForm(null)}
              onSaved={saved}
            />
          ) : form.resource === "services" ? (
            <ServiceForm
              item={form.item}
              doctors={options.doctors}
              categories={[...new Set(options.services.map((sv) => String(sv.category || "")).filter(Boolean))]}
              onCancel={() => setForm(null)}
              onSaved={saved}
            />
          ) : form.resource === "schedules" ? (
            <ScheduleForm
              doctors={options.doctors}
              initial={form.item}
              onCancel={() => setForm(null)}
              onSaved={saved}
            />
          ) : (
            <EntityForm
              fields={fieldsFor(form.resource, options, user.doctorId)}
              initial={
                (form.item || form.initial) as
                  Record<string, unknown> | undefined
              }
              onCancel={() => setForm(null)}
              submitLabel={
                form.resource === "patients"
                  ? form.item
                    ? "Өөрчлөлт хадгалах"
                    : "Өвчтөн бүртгэх"
                  : undefined
              }
              onSubmit={async (values) => {
                const payload = { ...form.initial, ...values };
                if (form.resource === "payments")
                  payload.idempotencyKey ||= crypto.randomUUID();
                if (form.resource === "movements")
                  payload.itemId = form.initial?.itemId;
                if (form.resource === "treatments" && payload.tooth === "")
                  payload.tooth = null;
                await api(
                  `/api/erp/${form.resource}${form.item ? `/${form.item.id}` : ""}`,
                  form.item ? "PATCH" : "POST",
                  payload,
                );
                saved();
              }}
            />
          )}
        </Modal>
      )}
      {patientId && (
        <Modal
          title="Өвчтөний мэдээллийн карт"
          onClose={() => setPatientId(null)}
        >
          {patientError ? (
            <Feedback retry={retryPatient}>{patientError}</Feedback>
          ) : !patient ? (
            <LoadingSkeleton />
          ) : (
            <PatientCard
              key={patient.id}
              patient={patient}
              onRepeat={(a) => {
                setPatientId(null);
                setForm({
                  resource: "appointments",
                  initial: {
                    patientId: patient.id,
                    name: patient.name,
                    phone: patient.phone,
                    doctorId: a.doctorId,
                    serviceId: a.serviceId,
                    repeatOfId: a.id,
                  },
                });
              }}
              onTreatment={(tooth) => {
                setPatientId(null);
                setForm({
                  resource: "treatments",
                  initial: {
                    patientId: patient.id,
                    tooth,
                    doctorId: user.doctorId,
                  },
                });
              }}
            />
          )}
        </Modal>
      )}
      {document && (
        <Modal
          title={document.title || "Баримт"}
          onClose={() => setDocument(null)}
        >
          <div className="document-preview">
            <span>{document.patient?.name}</span>
            <p>{document.content}</p>
            <small>Зөвшөөрөл өгсөн нэр: {document.consentName || "—"}</small>
            <a
              className="erp-primary"
              href={`/api/export/document?id=${document.id}`}
            >
              <Download size={17} />
              PDF хэвлэх
            </a>
          </div>
        </Modal>
      )}
    </>
  );
}
