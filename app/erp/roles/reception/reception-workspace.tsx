"use client";
import "./reception.css";
import { serviceLabel } from "@/lib/booking-rules";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Plus,
  RefreshCw,
  CalendarDays,
  Users,
  CreditCard,
  CheckCircle,
} from "lucide-react";
import {
  api,
  Badge,
  Empty,
  EntityForm,
  Feedback,
  LoadingSkeleton,
  Modal,
  Pagination,
  useResource,
  type Entity,
} from "../../ui";
import { CalendarView } from "../../shared/calendar-view";
import ReceptionPOS from "./reception-pos";
import { Receipt } from "./receipt";
import { AppointmentForm } from "../../shared/appointment-form";
import RowMenu from "../../shared/row-menu";
import type { PaymentOption } from "../admin/payment-method-settings";
import { patientFields } from "../../shared/patient-fields";
import {
  clinicTimestamp,
  methodNames,
  money,
  statusNames,
  today,
} from "@/lib/domain";
import {
  queueActionNames,
  queueNames,
  queueTransitions,
} from "@/lib/reception-domain";
import { WalkInForm } from "./appointment-forms";
import { CashPanel } from "./cash-panel";
import { DashboardOperations } from "./dashboard-operations";
import { InvoiceDetail } from "./invoices";
import { Notifications } from "./notifications";
import { PatientProfile } from "./patient-profile";
import {
  labels,
  descriptions,
  amountField,
  reasonField,
  Table,
  shiftDay,
  shiftCalendar,
  WaitingTime,
} from "./reception-common";
import { ReceptionReport } from "./reception-report";
import {
  type Invoice,
  type Transaction,
  type Queue,
  type Session,
  type Report,
  type Options,
} from "./reception-types";
export default function ReceptionWorkspace({ module }: { module: string }) {
  const params = useSearchParams();
  const router = useRouter();
  const [version, setVersion] = useState(0);
  const [search, setSearch] = useState(params.get("q") || "");
  const [date, setDate] = useState(today());
  const [to, setTo] = useState(today());
  const [doctorId, setDoctorId] = useState("");
  const [status, setStatus] = useState("");
  const [method, setMethod] = useState("");
  const [overdue, setOverdue] = useState(false);
  const [mode, setMode] = useState("day");
  const [sort, setSort] = useState("time");
  const [page, setPage] = useState(1);
  // Deep links from the reception dashboard:
  // ?new=appointment | ?new=walkin | ?new=repeat&patient=…&doctor=…&repeat=…
  const [modal, setModal] = useState<{
    kind: string;
    item?: Entity;
    initial?: Record<string, unknown>;
  } | null>(() => {
    const kind = params.get("new");
    const uuid = (v: string | null) =>
      v && /^[0-9a-f-]{36}$/i.test(v) ? v : undefined;
    if (kind === "walkin") return { kind: "walk-in" };
    if (kind === "appointment") return { kind: "appointment", initial: {} };
    if (kind === "repeat")
      return {
        kind: "appointment",
        initial: {
          patientId: uuid(params.get("patient")),
          doctorId: uuid(params.get("doctor")),
          repeatOfId: uuid(params.get("repeat")),
        },
      };
    return null;
  });
  // ?reschedule=<appointmentId> opens the move sheet once the booking loads.
  const rescheduleTarget = params.get("reschedule");
  const rescheduleItem = useResource<Entity>(
    rescheduleTarget && /^[0-9a-f-]{36}$/i.test(rescheduleTarget)
      ? `/api/erp/appointments/${rescheduleTarget}`
      : null,
  );
  const [rescheduleOpened, setRescheduleOpened] = useState(false);
  if (rescheduleItem.data && !rescheduleOpened) {
    setRescheduleOpened(true);
    setModal({
      kind: "reschedule",
      item: rescheduleItem.data,
      initial: rescheduleItem.data,
    });
  }
  const [patientId, setPatientId] = useState<string | null>(null);
  const [receiptId, setReceiptId] = useState<string | null>(null);
  const [invoiceId, setInvoiceId] = useState<string | null>(null);
  const [posTab, setPosTab] = useState<
    "checkout" | "history" | "receivables" | "shift"
  >("checkout");
  const [posInvoice, setPosInvoice] = useState("");
  /** Every «pay» action lands on the same checkout. */
  const payInvoice = (id: string) => {
    setInvoiceId(null);
    setPatientId(null);
    if (module !== "payments")
      return router.push(`/erp/payments?invoice=${encodeURIComponent(id)}`);
    setPosInvoice(id);
    setPosTab("checkout");
  };
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!["dashboard", "visits", "queue", "notifications"].includes(module))
      return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") setVersion((v) => v + 1);
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [module]);
  const refresh = () => setVersion((v) => v + 1);
  const saved = () => {
    setModal(null);
    setSuccess("Амжилттай хадгаллаа.");
    refresh();
  };
  const options = useResource<Options>("/api/erp/options");
  const paymentOptions = useResource<{ items: PaymentOption[] }>(
    module === "transactions" || (module === "payments" && posTab === "history")
      ? "/api/reception/transaction-methods"
      : null,
  );
  const query = new URLSearchParams({
    date: module === "visits" ? today() : date,
    from: date,
    to: ["reports", "transactions"].includes(module) ? to : date,
    q: search,
    page: String(page),
    status,
    ...(method ? { paymentMethodId: method } : {}),
    ...(overdue ? { overdue: "true" } : {}),
  });
  const resource =
    module === "payments"
      ? "invoices"
      : module === "visits" || module === "appointments"
        ? "dashboard"
        : module;
  if (module === "visits") {
    query.set("from", today());
    query.set("to", today());
  }
  if (module === "appointments") {
    let from = date,
      end = date;
    if (mode === "week") {
      const weekday = new Date(`${date}T12:00Z`).getUTCDay();
      from = shiftDay(date, -((weekday + 6) % 7));
      end = shiftDay(from, 6);
    }
    if (mode === "month") {
      from = date.slice(0, 7) + "-01";
      end =
        date.slice(0, 7) +
        "-" +
        new Date(
          Number(date.slice(0, 4)),
          Number(date.slice(5, 7)),
          0,
        ).getDate();
    }
    query.set("from", from);
    query.set("to", end);
  }
  const data = useResource<Report>(
    ["dashboard", "visits", "appointments", "reports"].includes(module)
      ? `/api/reception/${resource}?${query}`
      : null,
    version,
  );
  const patients = useResource<{ items: Entity[]; total: number }>(
    module === "patients" ? `/api/erp/patients?${query}` : null,
    version,
  );
  const queue = useResource<{ items: Queue[] }>(
    ["queue", "dashboard"].includes(module)
      ? `/api/reception/queue?${query}`
      : null,
    version,
  );
  const invoices = useResource<{
    items: Invoice[];
    total: number;
    balance: number;
    patientBalances: Record<string, number>;
  }>(
    module === "receivables" ||
      (module === "payments" && posTab === "receivables")
      ? `/api/reception/receivables?${query}`
      : null,
    version,
  );
  const transactions = useResource<{ items: Transaction[]; total: number }>(
    module === "transactions" || (module === "payments" && posTab === "history")
      ? `/api/reception/transactions?${query}`
      : null,
    version,
  );
  const sessions = useResource<{ items: Session[] }>(
    module === "payments" ? "/api/reception/cash-sessions" : null,
    version,
  );
  const requestError =
    data.error ||
    patients.error ||
    queue.error ||
    invoices.error ||
    transactions.error ||
    sessions.error;
  const loading =
    data.loading ||
    patients.loading ||
    queue.loading ||
    invoices.loading ||
    transactions.loading;
  const activeSession = sessions.data?.items.find((s) => !s.closedAt);
  async function act(action: string, payload: unknown) {
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await api(`/api/reception/${action}`, "POST", payload);
      refresh();
      setSuccess("Амжилттай хадгаллаа.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  /** Arrival: joins the queue and signals the doctor. */
  async function arrive(a: Entity) {
    setBusy(true);
    setError("");
    try {
      await api("/api/reception/check-in", "POST", {
        appointmentId: a.id,
        patientId: a.patientId,
        doctorId: a.doctorId,
      });
      setSuccess(`${a.patient?.name} дараалалд орлоо.`);
      refresh();
      // The queue is already saved; a missed signal must not undo it.
      await api("/api/erp/intercom", "POST", {
        type: "PATIENT_ARRIVED",
        doctorId: a.doctorId,
        patientId: a.patientId,
      }).catch(() => {});
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function confirmAppointment(id: string) {
    void data.mutate(
      (prev) =>
        prev && {
          ...prev,
          appointments: (prev.appointments || []).map((item) =>
            item.id === id ? { ...item, status: "CONFIRMED" } : item,
          ),
        },
      false,
    );
    try {
      await api(`/api/erp/appointments/${id}`, "PATCH", {
        status: "CONFIRMED",
      });
      refresh();
    } catch (e) {
      void data.mutate();
      setError((e as Error).message);
    }
  }
  const appointments = (data.data?.appointments || [])
    .filter(
      (a) =>
        (!doctorId || a.doctorId === doctorId) &&
        (!status || a.status === status) &&
        (!search ||
          `${a.patient?.name} ${a.patient?.phone} ${a.patientId} ${serviceLabel(a.service)}`
            .toLowerCase()
            .includes(search.toLowerCase())),
    )
    .sort((a, b) =>
      sort === "name"
        ? (a.patient?.name || "").localeCompare(b.patient?.name || "")
        : `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`),
    );
  const changeSearch = (value: string) => {
    setSearch(value);
    setPage(1);
  };
  const appointmentTable = (
    <>
      <Table
        headers={[
          "Өвчтөн / Утас",
          "Огноо / Цаг",
          "Эмч / Үйлчилгээ",
          "Захиалга",
          "Төлбөр",
          "Үйлдэл",
        ]}
      >
        {appointments.slice((page - 1) * 50, page * 50).map((a) => (
          <tr key={a.id}>
            <td>
              <button
                className="reception-link"
                onClick={() => setPatientId(a.patientId!)}
              >
                {a.patient?.name}
              </button>
              <small>{a.patient?.phone}</small>
            </td>
            <td>
              {a.date}
              <small>
                {a.startTime}–{a.endTime}
              </small>
            </td>
            <td>
              {a.doctor?.name}
              <small>{serviceLabel(a.service)}</small>
            </td>
            <td>
              <Badge value={a.status || ""} />
            </td>
            <td>
              {a.paymentStatus === "PAID"
                ? "Төлсөн"
                : a.paymentStatus === "DUE"
                  ? "Үлдэгдэлтэй"
                  : "Нэхэмжлээгүй"}
            </td>
            <td>
              <div className="reception-actions">
                {a.date === today() &&
                  ["PENDING", "CONFIRMED", "ARRIVED"].includes(
                    a.status || "",
                  ) &&
                  !a.queueEntry && (
                    <button
                      type="button"
                      className="erp-primary"
                      disabled={busy}
                      onClick={() => arrive(a)}
                    >
                      Ирсэн
                    </button>
                  )}
                {["ARRIVED", "COMPLETED"].includes(a.status || "") &&
                  a.paymentStatus !== "PAID" &&
                  (a.queueEntry ||
                    a.date !== today() ||
                    a.status === "COMPLETED") && (
                    <Link
                      className="erp-secondary"
                      href={`/erp/payments?patient=${a.patientId}&visit=${a.id}`}
                    >
                      Төлбөр авах
                    </Link>
                  )}
                <RowMenu label={a.patient?.name || ""}>
                  {a.status === "PENDING" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => confirmAppointment(a.id)}
                    >
                      Баталгаажуулах
                    </button>
                  )}
                  {["PENDING", "CONFIRMED"].includes(a.status || "") && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setModal({ kind: "reschedule", item: a, initial: a })
                        }
                      >
                        Цаг шилжүүлэх
                      </button>
                      <button
                        type="button"
                        onClick={() => setModal({ kind: "cancel", item: a })}
                      >
                        Цуцлах
                      </button>
                      {a.status === "PENDING" && (
                        <button
                          type="button"
                          className="danger-link"
                          onClick={() =>
                            setModal({ kind: "delete-appointment", item: a })
                          }
                        >
                          Устгах
                        </button>
                      )}
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setModal({
                        kind: "appointment",
                        initial: {
                          patientId: a.patientId,
                          doctorId: a.doctorId,
                          serviceId: a.serviceId,
                          repeatOfId: a.id,
                        },
                      })
                    }
                  >
                    Давтан цаг өгөх
                  </button>
                </RowMenu>
              </div>
            </td>
          </tr>
        ))}
      </Table>
      {!appointments.length && <Empty />}
      <Pagination
        page={page}
        count={appointments.slice((page - 1) * 50, page * 50).length}
        total={appointments.length}
        onPage={setPage}
      />
    </>
  );
  return (
    <div className={`reception-workspace reception-${module}`}>
      <header className="reception-heading">
        <div>
          <span className="reception-eyebrow">
            РЕСЕПШНИЙ АЖЛЫН ОРЧИН · {today()}
          </span>
          <h1>{labels[module]}</h1>
          <p>{descriptions[module]}</p>
        </div>
        <button
          className="erp-secondary"
          aria-label="Мэдээлэл шинэчлэх"
          disabled={busy}
          onClick={refresh}
        >
          <RefreshCw size={17} /> Шинэчлэх
        </button>
      </header>
      {(error || requestError) && (
        <Feedback retry={refresh}>{error || requestError}</Feedback>
      )}
      {success && (
        <p className="reception-success" role="status">
          {success}
        </p>
      )}
      {["dashboard", "visits"].includes(module) && (
        <div className="reception-quick-actions">
          {[
            { kind: "patient", label: "+ Шинэ өвчтөн бүртгэх", icon: Users },
            {
              kind: "appointment",
              label: "+ Цаг захиалах",
              icon: CalendarDays,
            },
            {
              kind: "walk-in",
              label: "Цаггүй өвчтөн / Ирсэн",
              icon: CheckCircle,
            },
          ].map((a) => (
            <button
              key={a.kind}
              className="erp-secondary"
              onClick={() => setModal({ kind: a.kind })}
            >
              <a.icon size={18} />
              {a.label}
            </button>
          ))}
          <Link className="erp-secondary" href="/erp/patients">
            Өвчтөн хайх
          </Link>
          <Link className="erp-primary" href="/erp/payments">
            <CreditCard size={18} /> Төлбөр авах
          </Link>
        </div>
      )}
      {module === "dashboard" && data.data && (
        <div className="reception-stats">
          {[
            ["Өнөөдрийн захиалга", "appointments"],
            ["Ирсэн өвчтөн", "checkedIn"],
            ["Хүлээж буй өвчтөн", "waiting"],
            ["Эмчлүүлж буй өвчтөн", "inProgress"],
            ["Дууссан үзлэг", "completed"],
            ["Өнөөдрийн цуглуулсан төлбөр", "collected"],
            ["Төлөгдөөгүй төлбөр", "outstanding"],
          ].map(([label, key]) => (
            <article key={key}>
              <span>{label}</span>
              <strong>
                {["collected", "outstanding"].includes(key)
                  ? money(data.data!.statistics?.[key] ?? 0)
                  : (data.data!.statistics?.[key] ?? 0)}
              </strong>
            </article>
          ))}
        </div>
      )}
      {module === "dashboard" && data.data && (
        <DashboardOperations
          report={data.data}
          queue={queue.data?.items || []}
          version={version}
          onPatient={setPatientId}
        />
      )}
      {!["notifications", "payments"].includes(module) && (
        <div className="reception-filters">
          {!["queue", "reports"].includes(module) && (
            <label>
              Хайх
              <input
                type="search"
                placeholder="Нэр, утас, ID…"
                value={search}
                onChange={(e) => changeSearch(e.target.value)}
              />
            </label>
          )}
          {!["patients", "payments", "receivables"].includes(module) && (
            <label>
              {["reports", "transactions"].includes(module)
                ? "Эхлэх огноо"
                : "Огноо"}
              <input
                type="date"
                value={module === "visits" ? today() : date}
                disabled={["visits", "dashboard"].includes(module)}
                onChange={(e) => {
                  setDate(e.target.value);
                  setPage(1);
                }}
              />
            </label>
          )}
          {["reports", "transactions"].includes(module) && (
            <label>
              Дуусах огноо
              <input
                type="date"
                value={to}
                min={date}
                onChange={(e) => {
                  setTo(e.target.value);
                  setPage(1);
                }}
              />
            </label>
          )}
          {["dashboard", "visits", "appointments", "queue"].includes(
            module,
          ) && (
            <label>
              Эмч
              <select
                value={doctorId}
                onChange={(e) => {
                  setDoctorId(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">Бүх эмч</option>
                {options.data?.doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {["dashboard", "visits", "appointments"].includes(module) && (
            <>
              <label>
                Захиалгын төлөв
                <select
                  value={status}
                  onChange={(e) => {
                    setStatus(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">Бүгд</option>
                  {Object.entries(statusNames).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Эрэмбэ
                <select value={sort} onChange={(e) => setSort(e.target.value)}>
                  <option value="time">Цагаар</option>
                  <option value="name">Нэрээр</option>
                </select>
              </label>
            </>
          )}
          {module === "appointments" && (
            <label>
              Харагдац
              <select
                value={mode}
                onChange={(e) => {
                  setMode(e.target.value);
                  setPage(1);
                }}
              >
                <option value="day">Өдөр</option>
                <option value="week">Долоо хоног</option>
                <option value="month">Сар</option>
              </select>
            </label>
          )}
          {module === "transactions" && (
            <>
              <label>
                Төлбөрийн хэлбэр
                <select
                  value={method}
                  onChange={(e) => {
                    setMethod(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">Бүгд</option>
                  {paymentOptions.data?.items.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Төлөв
                <select
                  value={status}
                  onChange={(e) => {
                    setStatus(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">Бүгд</option>
                  <option value="RECORDED">Бүртгэгдсэн</option>
                  <option value="VOIDED">Хүчингүй</option>
                </select>
              </label>
            </>
          )}
          {module === "receivables" && (
            <label className="reception-check">
              <input
                type="checkbox"
                checked={overdue}
                onChange={(e) => {
                  setOverdue(e.target.checked);
                  setPage(1);
                }}
              />
              Хугацаа хэтэрсэн
            </label>
          )}
          {["patients", "appointments", "payments"].includes(module) && (
            <button
              className="erp-primary"
              disabled={!options.data}
              onClick={() =>
                setModal({
                  kind:
                    module === "patients"
                      ? "patient"
                      : module === "payments"
                        ? "invoice"
                        : "appointment",
                })
              }
            >
              <Plus size={17} />
              {module === "patients"
                ? "Өвчтөн бүртгэх"
                : module === "payments"
                  ? "Нэхэмжлэх"
                  : "Цаг захиалах"}
            </button>
          )}
        </div>
      )}
      {options.error && (
        <Feedback retry={options.retry}>{options.error}</Feedback>
      )}
      {loading ? (
        <LoadingSkeleton />
      ) : (
        <>
          {["dashboard", "visits", "appointments"].includes(module) && (
            <section className="reception-panel">
              {module === "appointments" && (
                <>
                  <div className="reception-actions">
                    <button
                      className="erp-secondary"
                      onClick={() => setDate(shiftCalendar(date, mode, -1))}
                    >
                      Өмнөх
                    </button>
                    <button
                      className="erp-secondary"
                      onClick={() => setDate(today())}
                    >
                      Өнөөдөр
                    </button>
                    <button
                      className="erp-secondary"
                      onClick={() => setDate(shiftCalendar(date, mode, 1))}
                    >
                      Дараах
                    </button>
                  </div>
                  <CalendarView
                    reception
                    items={appointments}
                    date={date}
                    mode={mode}
                    onPatient={setPatientId}
                  />
                </>
              )}
              {appointmentTable}
            </section>
          )}
          {module === "patients" && (
            <section className="reception-panel">
              <Table headers={["Өвчтөн", "Төрсөн огноо", "Харшил", "Үйлдэл"]}>
                {patients.data?.items.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <button
                        className="reception-link"
                        onClick={() => setPatientId(p.id)}
                      >
                        {p.name}
                      </button>
                      <small>{p.phone}</small>
                    </td>
                    <td>{p.birthDate || "—"}</td>
                    <td>{p.allergies || "—"}</td>
                    <td>
                      <div className="reception-actions">
                        <button
                          className="erp-secondary"
                          onClick={() => setModal({ kind: "patient", item: p })}
                        >
                          Засах
                        </button>
                        <button
                          className="erp-secondary"
                          onClick={() => setModal({ kind: "archive", item: p })}
                        >
                          Архивлах
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </Table>
              {!patients.data?.items.length && <Empty />}
              <Pagination
                page={page}
                count={patients.data?.items.length || 0}
                total={patients.data?.total}
                onPage={setPage}
              />
            </section>
          )}
          {module === "queue" && (
            <section className="reception-panel">
              <div className="reception-actions">
                <button
                  className="erp-primary"
                  onClick={() => setModal({ kind: "walk-in" })}
                >
                  <Plus size={16} /> Цаггүй өвчтөн
                </button>
              </div>
              <Table
                headers={[
                  "Өвчтөн",
                  "Эмч / Үйлчилгээ",
                  "Ирсэн цаг",
                  "Хүлээлт",
                  "Дарааллын төлөв",
                  "Үйлдэл",
                ]}
              >
                {queue.data?.items
                  .filter((e) => !doctorId || e.doctorId === doctorId)
                  .map((e) => (
                    <tr key={e.id}>
                      <td>
                        <button
                          className="reception-link"
                          onClick={() => setPatientId(e.patientId!)}
                        >
                          {e.number}. {e.patient?.name}
                        </button>
                      </td>
                      <td>
                        {e.doctor?.name}
                        <small>
                          {e.appointment
                            ? `${e.appointment.startTime} · ${serviceLabel(e.appointment.service)}`
                            : "Цаггүй үзлэг"}
                        </small>
                      </td>
                      <td>{clinicTimestamp(e.arrivedAt).slice(11, 16)}</td>
                      <td>
                        {["WAITING", "CALLED"].includes(e.status) ? (
                          <WaitingTime arrivedAt={e.arrivedAt} />
                        ) : (
                          "—"
                        )}
                      </td>
                      <td>
                        <span
                          className={`reception-status status-${e.status.toLowerCase()}`}
                        >
                          {queueNames[e.status]}
                        </span>
                      </td>
                      <td>
                        <div className="reception-actions">
                          {queueTransitions[e.status]?.map((s) => (
                            <button
                              className={
                                s === "CANCELLED" || s === "WAITING"
                                  ? "erp-secondary"
                                  : "erp-primary"
                              }
                              key={s}
                              disabled={busy || date !== today()}
                              onClick={() =>
                                s === "CANCELLED"
                                  ? setModal({ kind: "queue-cancel", item: e })
                                  : act("queue-status", { id: e.id, status: s })
                              }
                            >
                              {queueActionNames[s]}
                            </button>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))}
              </Table>
              {!queue.data?.items.length && <Empty />}
            </section>
          )}
          {module === "payments" && (
            <div className="unified-pos-wrapper" inert={busy}>
              <div className="pos-nav-tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={posTab === "checkout"}
                  className={`pos-tab-item ${posTab === "checkout" ? "is-active" : ""}`}
                  onClick={() => setPosTab("checkout")}
                >
                  Төлбөр авах
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={posTab === "history"}
                  className={`pos-tab-item ${posTab === "history" ? "is-active" : ""}`}
                  onClick={() => setPosTab("history")}
                >
                  Түүх, баримт
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={posTab === "receivables"}
                  className={`pos-tab-item ${posTab === "receivables" ? "is-active" : ""}`}
                  onClick={() => setPosTab("receivables")}
                >
                  Авлага
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={posTab === "shift"}
                  className={`pos-tab-item ${posTab === "shift" ? "is-active" : ""}`}
                  onClick={() => setPosTab("shift")}
                >
                  Кассын ээлж
                </button>
              </div>

              {posTab === "checkout" && options.data && (
                <ReceptionPOS
                  key={posInvoice}
                  version={version}
                  options={options.data}
                  invoiceId={posInvoice}
                  onSaved={refresh}
                  onBusyChange={setBusy}
                />
              )}

              {posTab === "history" && (
                <section className="reception-panel">
                  <div className="pos-panel-top">
                    <h3>Төлбөрийн түүх & Баримт</h3>
                  </div>
                  <Table
                    headers={[
                      "Гүйлгээ / Нэхэмжлэх",
                      "Өвчтөн",
                      "Хэлбэр",
                      "Дүн",
                      "Огноо, цаг",
                      "Ажилтан",
                      "Үйлдэл",
                    ]}
                  >
                    {transactions.data?.items.map((t) => (
                      <tr key={t.id}>
                        <td>
                          <span title={t.id}>{t.id.slice(0, 16)}…</span>
                          <small>
                            Нэхэмжлэх: {t.invoice?.number || t.invoiceId || "—"}
                          </small>
                        </td>
                        <td>
                          <button
                            className="reception-link"
                            onClick={() =>
                              t.patientId && setPatientId(t.patientId)
                            }
                          >
                            {t.patient?.name || "—"}
                          </button>
                          <small>{t.patient?.phone || "—"}</small>
                        </td>
                        <td>
                          <Badge value={t.method || "CASH"} />
                        </td>
                        <td>
                          <strong>{money(t.amount || 0)}</strong>
                        </td>
                        <td>
                          {t.createdAt ? clinicTimestamp(t.createdAt) : "—"}
                        </td>
                        <td>{t.receptionist}</td>
                        <td>
                          <button
                            className="erp-secondary"
                            onClick={() => setReceiptId(t.id)}
                          >
                            Баримт харах
                          </button>
                        </td>
                      </tr>
                    ))}
                  </Table>
                  {!transactions.data?.items.length && (
                    <Empty text="Төлбөрийн гүйлгээ олдсонгүй." />
                  )}
                  <Pagination
                    page={page}
                    count={transactions.data?.items.length || 0}
                    total={transactions.data?.total}
                    onPage={setPage}
                  />
                </section>
              )}

              {posTab === "receivables" && (
                <section className="reception-panel">
                  <div className="pos-panel-top">
                    <h3>Төлөгдөөгүй авлага</h3>
                    <p>
                      Нийт төлөгдөөгүй дүн:{" "}
                      <strong className="text-red">
                        {money(invoices.data?.balance || 0)}
                      </strong>
                    </p>
                  </div>
                  <Table
                    headers={[
                      "Нэхэмжлэх / Өвчтөн",
                      "Нийт",
                      "Төлсөн",
                      "Үлдэгдэл",
                      "Хугацаа / Сүүлийн төлөлт",
                      "Үйлдэл",
                    ]}
                  >
                    {invoices.data?.items.map((i) => (
                      <tr key={i.id}>
                        <td>
                          <span title={i.number}>{i.number.slice(0, 24)}…</span>
                          <small>
                            <button
                              className="reception-link"
                              onClick={() => setPatientId(i.patientId)}
                            >
                              {i.patient.name}
                            </button>{" "}
                            · {i.patient.phone}
                          </small>
                        </td>
                        <td>
                          {i.status === "DRAFT" ? "Ноорог" : money(i.total)}
                        </td>
                        <td>{money(i.paid)}</td>
                        <td>
                          <strong className="text-red">
                            {money(i.balance)}
                          </strong>
                          {i.credit > 0 && (
                            <small>Өмнөх илүү төлөлт: {money(i.credit)}</small>
                          )}
                        </td>
                        <td>
                          {i.dueDate}
                          <small>{i.lastPaymentDate || "—"}</small>
                        </td>
                        <td>
                          <button
                            className="erp-secondary"
                            onClick={() => payInvoice(i.id)}
                          >
                            Төлбөр авах
                          </button>
                        </td>
                      </tr>
                    ))}
                  </Table>
                  {!invoices.data?.items.length && (
                    <Empty text="Төлөгдөөгүй авлага байхгүй байна." />
                  )}
                  <Pagination
                    page={page}
                    count={invoices.data?.items.length || 0}
                    total={invoices.data?.total}
                    onPage={setPage}
                  />
                </section>
              )}

              {posTab === "shift" && (
                <div className="pos-shift-container">
                  {sessions.loading ? (
                    <LoadingSkeleton />
                  ) : activeSession ? (
                    <div className="reception-active-cash-box">
                      <div className="cash-active-badge">
                        <span className="reception-status">Касс нээлттэй</span>
                        <span>
                          Одоогийн бэлэн мөнгө:{" "}
                          <strong>{money(activeSession.expected)}</strong>
                        </span>
                      </div>
                      <CashPanel
                        sessions={sessions.data?.items || []}
                        onAction={(kind) => setModal({ kind })}
                      />
                    </div>
                  ) : (
                    <CashPanel
                      sessions={sessions.data?.items || []}
                      onAction={(kind) => setModal({ kind })}
                    />
                  )}
                </div>
              )}
            </div>
          )}
          {module === "receivables" && (
            <section className="reception-panel">
              {module === "receivables" && (
                <p>
                  Нийт авлага:{" "}
                  <strong>{money(invoices.data?.balance || 0)}</strong>
                </p>
              )}
              <Table
                headers={[
                  "Нэхэмжлэх / Өвчтөн",
                  "Нийт",
                  "Төлсөн",
                  "Үлдэгдэл",
                  "Хугацаа / Сүүлийн төлөлт",
                  "Үйлдэл",
                ]}
              >
                {invoices.data?.items.map((i) => (
                  <tr key={i.id}>
                    <td>
                      <span title={i.number}>{i.number.slice(0, 24)}…</span>
                      <small>
                        <button
                          className="reception-link"
                          onClick={() => setPatientId(i.patientId)}
                        >
                          {i.patient.name}
                        </button>{" "}
                        · {i.patient.phone}
                      </small>
                      {module === "receivables" && (
                        <small>
                          Өвчтөний нийт:{" "}
                          {money(invoices.data!.patientBalances[i.patientId])}
                        </small>
                      )}
                    </td>
                    <td>{i.status === "DRAFT" ? "Ноорог" : money(i.total)}</td>
                    <td>{money(i.paid)}</td>
                    <td>
                      {money(i.balance)}
                      {i.credit > 0 && (
                        <small>Өмнөх илүү төлөлт: {money(i.credit)}</small>
                      )}
                    </td>
                    <td>
                      {i.dueDate}
                      <small>{i.lastPaymentDate || "—"}</small>
                    </td>
                    <td>
                      <button
                        className="erp-secondary"
                        onClick={() => payInvoice(i.id)}
                      >
                        Төлбөр авах
                      </button>
                    </td>
                  </tr>
                ))}
              </Table>
              {!invoices.data?.items.length && <Empty />}
              <Pagination
                page={page}
                count={invoices.data?.items.length || 0}
                total={invoices.data?.total}
                onPage={setPage}
              />
            </section>
          )}
          {module === "transactions" && (
            <section className="reception-panel">
              <Table
                headers={[
                  "Гүйлгээ / Нэхэмжлэх",
                  "Өвчтөн",
                  "Хэлбэр",
                  "Дүн",
                  "Огноо / Ресепшн",
                  "Төлөв",
                  "Үйлдэл",
                ]}
              >
                {transactions.data?.items.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <small title={p.id}>{p.id.slice(0, 8)}</small>
                      <small>
                        {p.invoice?.number.slice(0, 24) || "Өмнөх бүртгэл"}
                      </small>
                    </td>
                    <td>{p.patient?.name}</td>
                    <td>
                      {p.methodName || methodNames[p.method || ""]}
                      <small>{p.reference}</small>
                    </td>
                    <td>{money(p.amount || 0)}</td>
                    <td>
                      {clinicTimestamp(p.createdAt!)}
                      <small>{p.receptionist}</small>
                    </td>
                    <td>
                      {p.voidedAt ? "Хүчингүй" : "Бүртгэгдсэн"}
                      {p.refundRequests?.map((r) => (
                        <small key={r.id}>
                          Буцаалтын хүсэлт: {money(r.amount)} · {r.status}
                        </small>
                      ))}
                    </td>
                    <td>
                      <div className="reception-actions">
                        {p.invoiceId && (
                          <button
                            className="erp-secondary"
                            onClick={() => setReceiptId(p.id)}
                          >
                            Баримт
                          </button>
                        )}
                        {!p.voidedAt && (
                          <button
                            className="erp-secondary"
                            onClick={() =>
                              setModal({ kind: "refund", item: p })
                            }
                          >
                            Буцаалт хүсэх
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </Table>
              {!transactions.data?.items.length && <Empty />}
              <Pagination
                page={page}
                count={transactions.data?.items.length || 0}
                total={transactions.data?.total}
                onPage={setPage}
              />
            </section>
          )}
          {module === "reports" && data.data && (
            <ReceptionReport data={data.data} from={date} to={to} />
          )}
          {module === "notifications" && (
            <Notifications version={version} onRead={refresh} />
          )}
        </>
      )}
      {patientId && (
        <Modal title="Өвчтөний карт" onClose={() => setPatientId(null)}>
          <PatientProfile
            id={patientId}
            version={version}
            onInvoice={(id) => {
              setPatientId(null);
              setInvoiceId(id);
            }}
          />
        </Modal>
      )}
      {receiptId && (
        <Modal title="Төлбөрийн баримт" onClose={() => setReceiptId(null)}>
          <Receipt id={receiptId} />
        </Modal>
      )}
      {invoiceId && (
        <Modal title="Нэхэмжлэх / Төлбөр" onClose={() => setInvoiceId(null)}>
          <InvoiceDetail id={invoiceId} version={version} onPay={payInvoice} />
        </Modal>
      )}
      {modal && (
        <Modal
          title={
            {
              patient: modal.item ? "Өвчтөн засах" : "Өвчтөн бүртгэх",
              appointment: "Цаг захиалах",
              reschedule: "Цаг шилжүүлэх",
              cancel: "Захиалга цуцлах",
              "walk-in": "Цаггүй өвчтөн бүртгэх",
              "delete-appointment": "Цаг устгах",
              archive: "Өвчтөн архивлах",
              refund: "Буцаалтын хүсэлт",
              "cash-open": "Кассын ээлж нээх",
              "cash-close": "Кассын ээлж хаах",
              "cash-withdraw": "Бэлэн мөнгө гаргах",
              "queue-cancel": "Дараалал цуцлах",
            }[modal.kind] || "Бүртгэл"
          }
          onClose={() => setModal(null)}
        >
          {modal.kind === "patient" && (
            <EntityForm
              fields={patientFields(false)}
              initial={modal.item}
              onCancel={() => setModal(null)}
              submitLabel={modal.item ? "Өөрчлөлт хадгалах" : "Өвчтөн бүртгэх"}
              onSubmit={async (values) => {
                await api(
                  `/api/erp/patients${modal.item ? "/" + modal.item.id : ""}`,
                  modal.item ? "PATCH" : "POST",
                  values,
                );
                saved();
              }}
            />
          )}
          {["appointment", "reschedule"].includes(modal.kind) &&
            options.data && (
              <AppointmentForm
                options={options.data}
                rescheduleId={
                  modal.kind === "reschedule" ? modal.item?.id : undefined
                }
                initial={modal.initial}
                onCancel={() => setModal(null)}
                onSaved={saved}
              />
            )}
          {modal.kind === "walk-in" && (
            <WalkInForm
              doctors={options.data?.doctors ?? []}
              onCancel={() => setModal(null)}
              onSaved={saved}
            />
          )}
          {modal.kind === "delete-appointment" && (
            <>
              <p>
                {modal.item?.patient?.name} · {modal.item?.date}{" "}
                {modal.item?.startTime} — баталгаажаагүй цагийг бүрмөсөн устгах
                уу? Баталгаажсан цагийг «Цуцлах»-аар хаана.
              </p>
              <EntityForm
                fields={[]}
                destructive
                onCancel={() => setModal(null)}
                submitLabel="Устгах"
                onSubmit={async () => {
                  await api(
                    `/api/erp/appointments/${modal.item!.id}`,
                    "DELETE",
                  );
                  saved();
                }}
              />
            </>
          )}
          {["cancel", "archive", "queue-cancel"].includes(modal.kind) && (
            <>
              <p>
                {modal.item?.name || modal.item?.patient?.name} · Энэ үйлдлийг
                баталгаажуулна уу.
              </p>
              <EntityForm
                fields={modal.kind === "cancel" ? [reasonField] : []}
                destructive
                onCancel={() => setModal(null)}
                submitLabel="Баталгаажуулах"
                onSubmit={async (v) => {
                  if (modal.kind === "cancel") {
                    const targetId = modal.item!.id;
                    void data.mutate((prev) => {
                      if (!prev) return prev;
                      return {
                        ...prev,
                        appointments: (prev.appointments || []).map((item) =>
                          item.id === targetId
                            ? { ...item, status: "CANCELLED" }
                            : item,
                        ),
                      };
                    }, false);
                    await api(`/api/erp/appointments/${targetId}`, "PATCH", {
                      status: "CANCELLED",
                      note: v.reason,
                    });
                  } else
                    await api(
                      `/api/reception/${modal.kind === "archive" ? "patient-archive" : "queue-status"}`,
                      "POST",
                      { id: modal.item!.id, status: "CANCELLED" },
                    );
                  saved();
                }}
              />
            </>
          )}
          {modal.kind === "refund" && (
            <>
              <p>
                Энэ нь зөвхөн буцаалтын хүсэлт. Мөнгө буцаах, гүйлгээг хүчингүй
                болгох эрх ресепшнд байхгүй.
              </p>
              <EntityForm
                fields={[
                  {
                    ...amountField("amount", "Буцаах хүсэлтийн дүн"),
                    max: modal.item?.amount,
                  },
                  reasonField,
                ]}
                onCancel={() => setModal(null)}
                onSubmit={async (v) => {
                  await api("/api/reception/refund-request", "POST", {
                    ...v,
                    paymentId: modal.item!.id,
                  });
                  saved();
                }}
              />
            </>
          )}
          {modal.kind === "cash-open" && (
            <EntityForm
              fields={[amountField("openingCash", "Эхлэх бэлэн үлдэгдэл")]}
              onCancel={() => setModal(null)}
              onSubmit={async (v) => {
                await api("/api/reception/cash-open", "POST", v);
                saved();
              }}
            />
          )}
          {modal.kind === "cash-withdraw" && (
            <EntityForm
              fields={[amountField("amount", "Гаргах дүн"), reasonField]}
              onCancel={() => setModal(null)}
              onSubmit={async (v) => {
                await api("/api/reception/cash-withdraw", "POST", v);
                saved();
              }}
            />
          )}
          {modal.kind === "cash-close" && (
            <>
              <p>
                Тооцоолсон бэлэн үлдэгдэл:{" "}
                <strong>{money(activeSession?.expected || 0)}</strong>
              </p>
              <EntityForm
                fields={[
                  amountField("actualCash", "Тоолсон бэлэн мөнгө"),
                  {
                    key: "explanation",
                    label: "Зөрүүний тайлбар",
                    type: "textarea",
                    hint: "Зөрүү гарвал тайлбар заавал оруулна.",
                  },
                ]}
                onCancel={() => setModal(null)}
                onSubmit={async (v) => {
                  await api("/api/reception/cash-close", "POST", v);
                  saved();
                }}
              />
            </>
          )}
        </Modal>
      )}
    </div>
  );
}
