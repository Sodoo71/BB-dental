"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CalendarPlus, Phone, Zap } from "lucide-react";
import { statusNames, today } from "@/lib/domain";
import { serviceLabel } from "@/lib/booking-rules";
import { workIntervals } from "@/lib/work-schedule";
import { api, Feedback, LoadingSkeleton, useResource, type Entity } from "../ui";
import { useUser } from "../shell";
import BottomSheet from "./bottom-sheet";
import CalendarFrame, { monthDays, rangeFor, type CalendarMode } from "./calendar-frame";
import { AppointmentForm } from "./appointment-form";
import { ReceptionAppointmentForm, WalkInQuickSlot } from "../roles/reception/appointment-forms";
import { ChipRow, EmptyState, addDays, telHref } from "./mobile-kit";

type Appointment = Entity & {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
  status: string;
  doctorId: string;
  patientId: string;
  serviceId?: string | null;
  note?: string;
  patient: { id: string; name: string; phone: string };
  doctor: { id: string; name: string };
  service?: { name: string } | null;
};
type RosterDoctor = { id: string; name: string; schedules: Entity[]; leaves: Entity[] };

const SLOT = 30;
const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const toTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const uuid = (v: string | null) => (v && /^[0-9a-f-]{36}$/i.test(v) ? v : "");
const ACTIVE = ["PENDING", "CONFIRMED", "ARRIVED", "COMPLETED"];

function intervalsFor(doctor: RosterDoctor | undefined, date: string) {
  if (!doctor) return [];
  const weekly = doctor.schedules.find((s) => s.weekday === new Date(`${date}T12:00:00Z`).getUTCDay());
  return workIntervals(
    weekly ? { startTime: String(weekly.startTime), endTime: String(weekly.endTime) } : null,
    doctor.leaves
      .filter((l) => l.date === date)
      .map((l) => ({ startTime: String(l.startTime), endTime: String(l.endTime), kind: l.kind, status: l.status })),
  );
}

/**
 * Цагийн захиалгын хуанли — who booked when. Doctor: own bookings only
 * (server-filtered). Reception/Admin: every doctor, create on free slots,
 * move (drag on desktop, «Шилжүүлэх» on phones), confirm, arrive, cancel,
 * delete (PENDING only). The server re-checks overlaps on every change.
 */
export default function BookingCalendar() {
  const user = useUser();
  const params = useSearchParams();
  const staff = user.role === "ADMIN" || user.role === "RECEPTION";
  const [mode, setMode] = useState<CalendarMode>("day");
  const [date, setDate] = useState(() => (/^\d{4}-\d{2}-\d{2}$/.test(params.get("date") || "") ? params.get("date")! : today()));
  const [doctorFilter, setDoctorFilter] = useState(() => uuid(params.get("doctor")) || "all");
  const [status, setStatus] = useState("all");
  const [version, setVersion] = useState(0);
  const [selected, setSelected] = useState<Appointment | null>(null);
  const [sheet, setSheet] = useState<
    | { kind: "detail" }
    | { kind: "create"; initial: Record<string, unknown> }
    | { kind: "move" }
    | { kind: "cancel" }
    | { kind: "note" }
    | { kind: "walkin" }
    | null
  >(() => {
    const n = params.get("new");
    if (n === "walkin") return { kind: "walkin" };
    if (n === "appointment" || n === "1") return { kind: "create", initial: {} };
    if (n === "repeat")
      return {
        kind: "create",
        initial: { patientId: uuid(params.get("patient")) || undefined, doctorId: uuid(params.get("doctor")) || undefined, repeatOfId: uuid(params.get("repeat")) || undefined },
      };
    return null;
  });
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [dragId, setDragId] = useState("");

  const range = rangeFor(mode === "list" ? "day" : mode, date);
  const doctorQuery = user.role === "DOCTOR" ? "&doctorId=me" : "";
  const appointments = useResource<{ items: Appointment[] }>(
    `/api/erp/appointments?view=calendar&from=${range.from}&to=${range.to}${doctorQuery}`,
    version,
  );
  const roster = useResource<{ doctors: RosterDoctor[] }>(`/api/erp/roster?from=${range.from}&to=${range.to}`, version);
  const options = useResource<{ services: Entity[]; doctors: Entity[] }>(staff || user.role === "DOCTOR" ? "/api/erp/options" : null);

  // Deep links: ?appointment=<id> (Telegram «Веб дээр нээх») and ?reschedule=<id>.
  const focusId = uuid(params.get("appointment")) || uuid(params.get("reschedule"));
  const focus = useResource<Appointment>(focusId ? `/api/erp/appointments/${focusId}` : null);
  const [focused, setFocused] = useState("");
  if (focus.data && focused !== focus.data.id) {
    setFocused(focus.data.id);
    setDate(focus.data.date);
    setSelected(focus.data);
    setSheet({ kind: params.get("reschedule") ? "move" : "detail" });
  }

  const items = useMemo(() => appointments.data?.items ?? [], [appointments.data]);
  const rosterDoctors = useMemo(() => roster.data?.doctors ?? [], [roster.data]);
  const allDoctors = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of rosterDoctors) map.set(d.id, d.name);
    for (const a of items) map.set(a.doctor.id, a.doctor.name);
    return [...map.entries()].map(([id, name]) => ({ id, name }));
  }, [rosterDoctors, items]);
  const shownDoctors =
    user.role === "DOCTOR"
      ? allDoctors.filter((d) => d.id === user.doctorId)
      : allDoctors.filter((d) => doctorFilter === "all" || d.id === doctorFilter);
  const visible = items.filter(
    (a) =>
      (user.role === "DOCTOR" || doctorFilter === "all" || a.doctorId === doctorFilter) &&
      (mode !== "list" || status === "all" || a.status === status),
  );

  useEffect(() => {
    const refresh = () => setVersion((v) => v + 1);
    window.addEventListener("bb-roster-update", refresh);
    return () => window.removeEventListener("bb-roster-update", refresh);
  }, []);

  function openDetail(a: Appointment) {
    setSelected(a);
    setError("");
    setSheet({ kind: "detail" });
  }
  function done() {
    setSheet(null);
    setSelected(null);
    setText("");
    setVersion((v) => v + 1);
  }
  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await action();
      done();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function moveTo(a: Appointment, doctorId: string, day: string, startTime: string) {
    setError("");
    try {
      await api(`/api/erp/reschedule/${a.id}`, "POST", { doctorId, serviceId: a.serviceId ?? null, date: day, startTime });
      setVersion((v) => v + 1);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  const createAt = (doctorId: string, day: string, startTime: string) =>
    setSheet({ kind: "create", initial: { doctorId, date: day, startTime } });

  // ---------- Day grid ----------
  function dayGrid() {
    const columns = shownDoctors.map((d) => ({ ...d, work: intervalsFor(rosterDoctors.find((r) => r.id === d.id), date) }));
    const dayItems = visible.filter((a) => a.date === date);
    const starts = [...columns.flatMap((c) => c.work.map((w) => toMin(w.startTime))), ...dayItems.map((a) => toMin(a.startTime))];
    const ends = [...columns.flatMap((c) => c.work.map((w) => toMin(w.endTime))), ...dayItems.map((a) => toMin(a.endTime))];
    const gridStart = Math.floor((starts.length ? Math.min(...starts) : 9 * 60) / SLOT) * SLOT;
    const gridEnd = Math.ceil((ends.length ? Math.max(...ends) : 18 * 60) / SLOT) * SLOT;
    const rows = Array.from({ length: Math.max(1, (gridEnd - gridStart) / SLOT) }, (_, i) => gridStart + i * SLOT);
    if (!columns.length) return <EmptyState title="Эмч алга" />;
    return (
      <div className="bk-day" style={{ ["--bk-cols" as string]: columns.length }}>
        <div className="bk-day-head">
          <span />
          {columns.map((c) => (
            <strong key={c.id}>{c.name}</strong>
          ))}
        </div>
        <div className="bk-day-body">
          <div className="bk-times" aria-hidden="true">
            {rows.map((m) => (
              <span key={m}>{toTime(m)}</span>
            ))}
          </div>
          {columns.map((c) => (
            <div className="bk-col" key={c.id} aria-label={`${c.name} · ${date}`}>
              {rows.map((m) => {
                const t = toTime(m);
                const working = c.work.some((w) => toMin(w.startTime) <= m && m + SLOT <= toMin(w.endTime));
                const busySlot = dayItems.some((a) => a.doctorId === c.id && ACTIVE.includes(a.status) && toMin(a.startTime) < m + SLOT && toMin(a.endTime) > m);
                const free = working && !busySlot && (date > today() || (date === today() && t > new Date().toTimeString().slice(0, 5)));
                return staff && free ? (
                  <button
                    key={m}
                    type="button"
                    className="bk-cell is-free"
                    aria-label={`${c.name} ${t} — шинэ цаг`}
                    onClick={() => createAt(c.id, date, t)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const a = items.find((x) => x.id === dragId);
                      setDragId("");
                      if (a) void moveTo(a, c.id, date, t);
                    }}
                  >
                    +
                  </button>
                ) : (
                  <span key={m} className={`bk-cell ${working ? "" : "is-off"}`} />
                );
              })}
              {dayItems
                .filter((a) => a.doctorId === c.id)
                .map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    draggable={staff && ["PENDING", "CONFIRMED"].includes(a.status)}
                    onDragStart={() => setDragId(a.id)}
                    className={`bk-event status-accent-${a.status.toLowerCase()}`}
                    style={{
                      top: `calc(${(toMin(a.startTime) - gridStart) / SLOT} * var(--bk-row))`,
                      height: `calc(${Math.max(1, (toMin(a.endTime) - toMin(a.startTime)) / SLOT)} * var(--bk-row) - 2px)`,
                    }}
                    onClick={() => openDetail(a)}
                  >
                    <strong>
                      {a.startTime} {a.patient.name}
                    </strong>
                    <small>
                      {serviceLabel(a.service)} · {statusNames[a.status]}
                    </small>
                  </button>
                ))}
            </div>
          ))}
        </div>
      </div>
    );
  }

  function agenda(list: Appointment[]) {
    if (!list.length) return <EmptyState title="Цаг алга" text={staff ? "Сул цаг дээр дарж шинэ цаг үүсгэнэ." : undefined} />;
    return (
      <ul className="card-list" aria-label="Цагийн жагсаалт">
        {list
          .slice()
          .sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`))
          .map((a) => (
            <li key={a.id} className={`status-accent-${a.status.toLowerCase()}`}>
              <button type="button" className="bk-agenda-item" onClick={() => openDetail(a)}>
                <span className="card-row">
                  <span className="card-title">
                    {a.date !== date ? `${a.date.slice(5)} ` : ""}
                    {a.startTime} · {a.patient.name}
                  </span>
                  <span className="tag-chip">{statusNames[a.status]}</span>
                </span>
                <span className="card-meta">
                  {serviceLabel(a.service)}
                  {user.role !== "DOCTOR" ? ` · ${a.doctor.name}` : ""}
                </span>
              </button>
            </li>
          ))}
      </ul>
    );
  }

  const loading = (appointments.loading && !appointments.data) || (roster.loading && !roster.data);
  const loadError = appointments.error || roster.error;
  const sel = selected;
  const canAct = sel && (user.role !== "DOCTOR" || sel.doctorId === user.doctorId);

  return (
    <CalendarFrame
      title="Цагийн захиалгын хуанли"
      mode={mode}
      modes={["day", "week", "month", "list"]}
      onMode={setMode}
      date={date}
      onDate={setDate}
      doctors={user.role === "DOCTOR" ? undefined : allDoctors}
      doctor={doctorFilter}
      onDoctor={setDoctorFilter}
      legend={[
        { className: "bk-legend-pending", label: "Хүлээгдэж буй" },
        { className: "bk-legend-confirmed", label: "Баталгаажсан" },
        { className: "bk-legend-arrived", label: "Ирсэн" },
        { className: "bk-legend-completed", label: "Дууссан" },
        { className: "bk-legend-cancelled", label: "Цуцалсан / ирээгүй" },
        { className: "bk-legend-off", label: "Ажлын бус цаг" },
      ]}
      actions={
        staff && (
          <>
            <button type="button" className="erp-primary" onClick={() => setSheet({ kind: "create", initial: { date } })}>
              <CalendarPlus size={16} aria-hidden="true" /> Цаг товлох
            </button>
            {user.role === "RECEPTION" && (
              <button type="button" className="erp-secondary" onClick={() => setSheet({ kind: "walkin" })}>
                <Zap size={16} aria-hidden="true" /> Шуурхай цаг
              </button>
            )}
          </>
        )
      }
    >
      {error && !sheet && <Feedback>{error}</Feedback>}
      {loadError && <Feedback retry={() => { appointments.retry(); roster.retry(); }}>{loadError}</Feedback>}
      {loading ? (
        <LoadingSkeleton />
      ) : mode === "day" ? (
        <>
          <div className="bk-desktop-only">
            {dayGrid()}
          </div>
          <div className="bk-mobile-only">
            {shownDoctors.length === 1 ? dayGrid() : agenda(visible.filter((a) => a.date === date))}
          </div>
        </>
      ) : mode === "list" ? (
        <>
          <ChipRow
            label="Төлөвөөр шүүх"
            value={status}
            onChange={setStatus}
            options={[["all", "Бүгд"], ...["PENDING", "CONFIRMED", "ARRIVED", "COMPLETED", "CANCELLED", "NO_SHOW"].map((s) => [s, statusNames[s]] as [string, string])]}
          />
          {agenda(visible.filter((a) => a.date === date))}
        </>
      ) : mode === "week" ? (
        <div className="bk-week">
          {Array.from({ length: 7 }, (_, i) => addDays(range.from, i)).map((d) => {
            const list = visible.filter((a) => a.date === d).sort((a, b) => a.startTime.localeCompare(b.startTime));
            return (
              <section key={d} className={`bk-week-day ${d === today() ? "is-today" : ""}`} aria-label={d}>
                <button type="button" className="bk-week-title" onClick={() => { setDate(d); setMode("day"); }}>
                  <strong>{d.slice(5)}</strong>
                  <span>{list.length}</span>
                </button>
                {list.map((a) => (
                  <button key={a.id} type="button" className={`bk-chip status-accent-${a.status.toLowerCase()}`} onClick={() => openDetail(a)}>
                    {a.startTime} {a.patient.name}
                  </button>
                ))}
              </section>
            );
          })}
        </div>
      ) : (
        <div className="bk-month">
          {["Да", "Мя", "Лх", "Пү", "Ба", "Бя", "Ня"].map((w) => (
            <span key={w} className="bk-month-wd">{w}</span>
          ))}
          {Array.from({ length: (new Date(`${date.slice(0, 7)}-01T12:00:00Z`).getUTCDay() + 6) % 7 }, (_, i) => (
            <span key={`gap-${i}`} />
          ))}
          {monthDays(date).map((d) => {
            const count = visible.filter((a) => a.date === d && ACTIVE.includes(a.status)).length;
            const pending = visible.filter((a) => a.date === d && a.status === "PENDING").length;
            return (
              <button key={d} type="button" className={`bk-month-day ${d === today() ? "is-today" : ""}`} onClick={() => { setDate(d); setMode("day"); }} aria-label={`${d}: ${count} цаг`}>
                <strong>{Number(d.slice(8))}</strong>
                {count > 0 && <span>{count}</span>}
                {pending > 0 && <i aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      )}

      <BottomSheet open={sheet?.kind === "detail" && Boolean(sel)} title="Захиалга" onClose={() => setSheet(null)}>
        {sel && (
          <div className="bk-detail">
            <h3>{sel.patient.name}</h3>
            <p className="card-meta">
              {sel.date} · {sel.startTime}–{sel.endTime} · {sel.doctor.name}
            </p>
            <p>
              {serviceLabel(sel.service)} · <span className="tag-chip">{statusNames[sel.status]}</span>
            </p>
            {sel.note && <p>Тэмдэглэл / гомдол: {sel.note}</p>}
            {error && <Feedback>{error}</Feedback>}
            <div className="bk-actions">
              {canAct && sel.status === "PENDING" && (
                <button type="button" className="erp-primary" disabled={busy} onClick={() => run(() => api(`/api/erp/appointments/${sel.id}`, "PATCH", { status: "CONFIRMED" }))}>
                  Баталгаажуулах
                </button>
              )}
              {staff && ["PENDING", "CONFIRMED"].includes(sel.status) && sel.date === today() && (
                <button
                  type="button"
                  className="erp-primary"
                  disabled={busy}
                  onClick={() => run(() => api("/api/reception/check-in", "POST", { appointmentId: sel.id, patientId: sel.patientId, doctorId: sel.doctorId }))}
                >
                  Ирсэн
                </button>
              )}
              {canAct && ["PENDING", "CONFIRMED"].includes(sel.status) && (
                <>
                  <button type="button" className="erp-secondary" onClick={() => setSheet({ kind: "move" })}>
                    Шилжүүлэх
                  </button>
                  <button type="button" className="erp-secondary" onClick={() => { setText(""); setSheet({ kind: "cancel" }); }}>
                    Цуцлах
                  </button>
                </>
              )}
              {canAct && (
                <button type="button" className="erp-secondary" onClick={() => { setText(sel.note || ""); setSheet({ kind: "note" }); }}>
                  Тэмдэглэл
                </button>
              )}
              <Link className="erp-secondary" href={`/erp/patients?patient=${sel.patientId}`}>
                Карт нээх
              </Link>
              {telHref(sel.patient.phone) && (
                <a className="erp-secondary" href={telHref(sel.patient.phone)}>
                  <Phone size={16} aria-hidden="true" /> {sel.patient.phone}
                </a>
              )}
              {staff && ["ARRIVED", "COMPLETED"].includes(sel.status) && (
                <Link className="erp-secondary" href={`/erp/payments?patient=${sel.patientId}&visit=${sel.id}`}>
                  POS
                </Link>
              )}
              <Link className="erp-secondary" href={`/erp/schedules?date=${sel.date}&doctor=${sel.doctorId}`}>
                Эмчийн ажлын цаг
              </Link>
              {staff && sel.status === "PENDING" && (
                <button type="button" className="erp-secondary danger-link" disabled={busy} onClick={() => run(() => api(`/api/erp/appointments/${sel.id}`, "DELETE"))}>
                  Устгах
                </button>
              )}
            </div>
          </div>
        )}
      </BottomSheet>

      <BottomSheet open={sheet?.kind === "cancel" && Boolean(sel)} title="Цаг цуцлах" onClose={() => setSheet({ kind: "detail" })}
        footer={
          <>
            <button type="button" className="erp-secondary" onClick={() => setSheet({ kind: "detail" })}>Болих</button>
            <button type="button" className="erp-primary" disabled={busy || text.trim().length < 3} onClick={() => sel && run(() => api(`/api/erp/appointments/${sel.id}`, "PATCH", { status: "CANCELLED", note: text.trim() }))}>
              Цуцлах
            </button>
          </>
        }
      >
        {error && <Feedback>{error}</Feedback>}
        <label className="form-field">
          Шалтгаан
          <textarea rows={3} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} />
        </label>
      </BottomSheet>

      <BottomSheet open={sheet?.kind === "note" && Boolean(sel)} title="Тэмдэглэл" onClose={() => setSheet({ kind: "detail" })}
        footer={
          <>
            <button type="button" className="erp-secondary" onClick={() => setSheet({ kind: "detail" })}>Болих</button>
            <button type="button" className="erp-primary" disabled={busy} onClick={() => sel && run(() => api(`/api/erp/appointments/${sel.id}`, "PATCH", { status: sel.status, note: text.slice(0, 2000) }))}>
              Хадгалах
            </button>
          </>
        }
      >
        {error && <Feedback>{error}</Feedback>}
        <label className="form-field">
          Тэмдэглэл
          <textarea rows={4} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} />
        </label>
      </BottomSheet>

      <BottomSheet open={sheet?.kind === "move" && Boolean(sel)} title="Цаг шилжүүлэх" size="full" onClose={() => setSheet(sel ? { kind: "detail" } : null)}>
        {sel && options.data && (
          <AppointmentForm
            options={{ services: options.data.services, doctors: options.data.doctors }}
            rescheduleId={sel.id}
            initial={{ id: sel.id, patientId: sel.patientId, name: sel.patient.name, phone: sel.patient.phone, doctorId: sel.doctorId, serviceId: sel.serviceId, date: sel.date }}
            onCancel={() => setSheet({ kind: "detail" })}
            onSaved={done}
          />
        )}
      </BottomSheet>

      <BottomSheet open={sheet?.kind === "create"} title="Шинэ цаг" size="full" onClose={() => setSheet(null)}>
        {sheet?.kind === "create" && options.data &&
          (user.role === "RECEPTION" ? (
            <ReceptionAppointmentForm options={{ services: options.data.services, doctors: options.data.doctors }} initial={sheet.initial} onCancel={() => setSheet(null)} onSaved={done} />
          ) : (
            <AppointmentForm options={{ services: options.data.services, doctors: options.data.doctors }} initial={sheet.initial} onCancel={() => setSheet(null)} onSaved={done} />
          ))}
      </BottomSheet>

      <BottomSheet open={sheet?.kind === "walkin"} title="Шуурхай цаг" size="full" onClose={() => setSheet(null)}>
        {sheet?.kind === "walkin" && <WalkInQuickSlot doctors={options.data?.doctors ?? []} onSaved={done} />}
      </BottomSheet>
    </CalendarFrame>
  );
}
