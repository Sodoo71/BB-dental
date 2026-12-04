"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CalendarDays, Plus } from "lucide-react";
import { today } from "@/lib/domain";
import { leaveKindNames, leaveStatusNames, workIntervals } from "@/lib/work-schedule";
import { schedulePolicy } from "@/lib/schedule-policy";
import { api, Feedback, LoadingSkeleton, useResource, type Entity } from "../ui";
import { useUser } from "../shell";
import BottomSheet from "./bottom-sheet";
import CalendarFrame, { rangeFor, type CalendarMode } from "./calendar-frame";
import { EmptyState, addDays } from "./mobile-kit";
import ImpactWarning from "./schedule-impact";
import RosterCalendar from "./roster-calendar";
import WeekScheduleEditor from "./week-schedule-editor";
import WorkDayForm from "./work-day-form";

type RosterDoctor = Entity & { id: string; name: string; schedules: Entity[]; leaves: Entity[]; appointments: Entity[] };
type Roster = { doctors: RosterDoctor[]; nurses: Entity[]; policy?: ReturnType<typeof schedulePolicy> };

const DAY_START = 7 * 60;
const DAY_END = 21 * 60;
const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const pct = (t: string) => `${((Math.min(Math.max(toMin(t), DAY_START), DAY_END) - DAY_START) / (DAY_END - DAY_START)) * 100}%`;

function dayIntervals(doctor: RosterDoctor, date: string) {
  const weekly = doctor.schedules.find((s) => s.weekday === new Date(`${date}T12:00:00Z`).getUTCDay());
  return workIntervals(
    weekly ? { startTime: String(weekly.startTime), endTime: String(weekly.endTime) } : null,
    doctor.leaves
      .filter((l) => l.date === date)
      .map((l) => ({ startTime: String(l.startTime), endTime: String(l.endTime), kind: l.kind, status: l.status })),
  );
}
const dayLeaves = (doctor: RosterDoctor, date: string) =>
  doctor.leaves.filter((l) => l.date === date && l.kind !== "SCHEDULE_OVERRIDE");
const dayOverrides = (doctor: RosterDoctor, date: string) =>
  doctor.leaves.filter((l) => l.date === date && l.kind === "SCHEDULE_OVERRIDE");

/**
 * Ажлын цагийн хуанли — when each doctor works (no bookings here).
 * Doctor: own row, edits via requests (scheduleLockDays). Admin: everyone,
 * edits and approves. Reception: read only.
 */
export default function WorkCalendar() {
  const user = useUser();
  const params = useSearchParams();
  const [mode, setMode] = useState<CalendarMode>("day");
  // Linked from the booking calendar: ?date=…&doctor=…
  const [date, setDate] = useState(() =>
    /^\d{4}-\d{2}-\d{2}$/.test(params.get("date") || "") ? params.get("date")! : today(),
  );
  const [doctorFilter, setDoctorFilter] = useState(() =>
    /^[0-9a-f-]{36}$/i.test(params.get("doctor") || "") ? params.get("doctor")! : "all",
  );
  const [version, setVersion] = useState(0);
  const [selected, setSelected] = useState<{ doctor: RosterDoctor; date: string } | null>(null);
  const [sheet, setSheet] = useState<"day" | "hours" | "leave" | "week" | null>(null);
  const [error, setError] = useState("");
  const range = rangeFor(mode, date);
  const { data, loading, error: loadError, retry } = useResource<Roster>(
    `/api/erp/roster?from=${range.from}&to=${range.to}`,
    version,
  );
  useEffect(() => {
    const refresh = () => setVersion((v) => v + 1);
    window.addEventListener("bb-roster-update", refresh);
    return () => window.removeEventListener("bb-roster-update", refresh);
  }, []);
  const doctors = data?.doctors ?? [];
  const shown = doctors.filter((d) => doctorFilter === "all" || d.id === doctorFilter);
  const policy = data?.policy ?? schedulePolicy(7, today());
  const isAdmin = user.role === "ADMIN";
  const canEdit = (doctor: RosterDoctor, day: string) =>
    isAdmin ? day >= today() : user.role === "DOCTOR" && doctor.id === user.doctorId && day >= policy.editableFrom;
  const days = mode === "week" ? Array.from({ length: 7 }, (_, i) => addDays(range.from, i)) : [date];

  function open(doctor: RosterDoctor, day: string) {
    setSelected({ doctor, date: day });
    setSheet("day");
  }
  function saved() {
    setSheet(null);
    setSelected(null);
    window.dispatchEvent(new Event("bb-roster-update"));
  }
  async function review(id: string, status: "APPROVED" | "REJECTED") {
    setError("");
    try {
      await api(`/api/erp/leave-review/${id}`, "POST", { status });
      saved();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <CalendarFrame
      title="Ажлын цагийн хуанли"
      mode={mode}
      onMode={setMode}
      date={date}
      onDate={setDate}
      doctors={user.role === "DOCTOR" ? undefined : doctors.map((d) => ({ id: d.id, name: d.name }))}
      doctor={doctorFilter}
      onDoctor={setDoctorFilter}
      legend={[
        { className: "wk-legend-work", label: "Ажлын цаг" },
        { className: "wk-legend-pending", label: "Хүлээгдэж буй чөлөө / өөрчлөлт" },
        { className: "wk-legend-leave", label: "Зөвшөөрсөн чөлөө" },
        { className: "wk-legend-off", label: "Амралт / ажлын бус" },
      ]}
      actions={
        user.role !== "RECEPTION" &&
        (isAdmin || user.doctorId) && (
          <button type="button" className="erp-secondary" onClick={() => setSheet("week")}>
            <CalendarDays size={16} aria-hidden="true" />
            {user.role === "DOCTOR" ? "Долоо хоногийн цаг" : "Долоо хоног засах"}
          </button>
        )
      }
    >
      {(error || loadError) && <Feedback retry={retry}>{error || loadError}</Feedback>}
      {user.role === "DOCTOR" && (
        <p className="cal-note">
          {policy.editableFrom}-ээс хойших өдрийг засаж, чөлөө хүснэ. Админ баталгаажуулсны дараа хүчинтэй.
        </p>
      )}
      {mode === "month" ? (
        <RosterCalendar embedded />
      ) : loading && !data ? (
        <LoadingSkeleton />
      ) : shown.length === 0 ? (
        <EmptyState title="Эмч алга" />
      ) : mode === "day" ? (
        <ul className="wk-day-list" aria-label={`${date} ажлын цаг`}>
          {shown.map((doctor) => {
            const work = dayIntervals(doctor, date);
            const leaves = dayLeaves(doctor, date);
            const pending = doctor.leaves.filter((l) => l.date === date && l.status === "PENDING");
            return (
              <li key={doctor.id}>
                <button type="button" className="wk-day-row" onClick={() => open(doctor, date)}>
                  <span className="wk-day-name">
                    <strong>{doctor.name}</strong>
                    <small>
                      {work.length ? work.map((i) => `${i.startTime}–${i.endTime}`).join(" · ") : "Ажиллахгүй"}
                      {pending.length ? " · хүсэлт хүлээгдэж байна" : ""}
                    </small>
                  </span>
                  <span className="wk-bar" aria-hidden="true">
                    {work.map((i) => (
                      <span key={i.startTime} className="wk-seg wk-seg-work" style={{ left: pct(i.startTime), right: `calc(100% - ${pct(i.endTime)})` }} />
                    ))}
                    {leaves.map((l) => (
                      <span
                        key={String(l.id)}
                        className={`wk-seg ${l.status === "PENDING" ? "wk-seg-pending" : "wk-seg-leave"}`}
                        style={{ left: pct(String(l.startTime)), right: `calc(100% - ${pct(String(l.endTime))})` }}
                      />
                    ))}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="wk-week" role="table" aria-label="7 хоногийн ажлын цаг">
          <div className="wk-week-row wk-week-head" role="row">
            <span role="columnheader">Эмч</span>
            {days.map((d) => (
              <span role="columnheader" key={d} className={d === today() ? "is-today" : ""}>
                {d.slice(5)}
              </span>
            ))}
          </div>
          {shown.map((doctor) => (
            <div className="wk-week-row" role="row" key={doctor.id}>
              <span role="rowheader" className="wk-week-doctor">{doctor.name}</span>
              {days.map((d) => {
                const work = dayIntervals(doctor, d);
                const pending = doctor.leaves.some((l) => l.date === d && l.status === "PENDING");
                const leave = dayLeaves(doctor, d).some((l) => l.status === "APPROVED");
                return (
                  <button
                    type="button"
                    role="cell"
                    key={d}
                    data-label={d.slice(5)}
                    className={`wk-cell ${pending ? "is-pending" : leave && !work.length ? "is-leave" : work.length ? "is-work" : "is-off"}`}
                    onClick={() => open(doctor, d)}
                  >
                    {work.length ? work.map((i) => `${i.startTime}–${i.endTime}`).join(" ") : leave ? "Чөлөө" : "—"}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      )}

      <BottomSheet
        open={sheet === "day" && Boolean(selected)}
        title={selected ? `${selected.doctor.name} · ${selected.date}` : ""}
        onClose={() => setSheet(null)}
      >
        {selected && (
          <div className="wk-sheet">
            <p>
              <strong>Ажлын цаг: </strong>
              {dayIntervals(selected.doctor, selected.date).map((i) => `${i.startTime}–${i.endTime}`).join(" · ") || "Ажиллахгүй"}
            </p>
            {[...dayOverrides(selected.doctor, selected.date), ...dayLeaves(selected.doctor, selected.date)].map((l) => (
              <div key={String(l.id)} className={`wk-leave-item ${l.status === "PENDING" ? "is-pending" : ""}`}>
                <span>
                  {leaveKindNames[String(l.kind)] || l.kind} · {l.startTime}–{l.endTime}
                  <small> · {leaveStatusNames[String(l.status)] || l.status}</small>
                </span>
                {isAdmin && l.status === "PENDING" && (
                  <span className="btn-row">
                    <button type="button" className="erp-primary" onClick={() => review(String(l.id), "APPROVED")}>
                      Зөвшөөрөх
                    </button>
                    <button type="button" className="erp-secondary" onClick={() => review(String(l.id), "REJECTED")}>
                      Татгалзах
                    </button>
                  </span>
                )}
              </div>
            ))}
            {canEdit(selected.doctor, selected.date) ? (
              <div className="btn-row">
                <button type="button" className="erp-primary" onClick={() => setSheet("hours")}>
                  Энэ өдрийн цаг өөрчлөх
                </button>
                <button type="button" className="erp-secondary" onClick={() => setSheet("leave")}>
                  <Plus size={16} aria-hidden="true" /> Чөлөө хүсэх
                </button>
              </div>
            ) : (
              user.role !== "RECEPTION" && (
                <p className="cal-note">Энэ өдрийг засах хугацаа хамгаалагдсан эсвэл өнгөрсөн.</p>
              )
            )}
            <Link className="erp-secondary" href={`/erp/${user.role === "RECEPTION" ? "appointments" : "calendar"}?date=${selected.date}&doctor=${selected.doctor.id}`}>
              Энэ өдрийн захиалга харах
            </Link>
          </div>
        )}
      </BottomSheet>
      <BottomSheet open={sheet === "hours" && Boolean(selected)} title="Ажлын цаг өөрчлөх" size="full" onClose={() => setSheet("day")}>
        {selected && (
          <WorkDayForm
            doctors={[selected.doctor]}
            date={selected.date}
            initial={dayOverrides(selected.doctor, selected.date)[0]}
            onCancel={() => setSheet("day")}
            onSaved={saved}
          />
        )}
      </BottomSheet>
      <BottomSheet open={sheet === "leave" && Boolean(selected)} title="Чөлөө хүсэх" size="full" onClose={() => setSheet("day")}>
        {selected && <LeaveForm doctorId={selected.doctor.id} date={selected.date} onSaved={saved} onCancel={() => setSheet("day")} />}
      </BottomSheet>
      <BottomSheet open={sheet === "week"} title="Долоо хоногийн ажлын цаг" size="full" onClose={() => setSheet(null)}>
        <WeekScheduleEditor doctors={doctors} onCancel={() => setSheet(null)} onSaved={saved} />
      </BottomSheet>
    </CalendarFrame>
  );
}

function LeaveForm({
  doctorId,
  date,
  onSaved,
  onCancel,
}: {
  doctorId: string;
  date: string;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const [kind, setKind] = useState<"DAY_OFF" | "BLOCKED_RANGE">("DAY_OFF");
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("13:00");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <form
      className="wk-form"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        try {
          await api("/api/erp/leaves", "POST", {
            doctorId,
            date,
            kind,
            ...(kind === "BLOCKED_RANGE" ? { startTime, endTime } : {}),
            reason: reason.trim() || (kind === "DAY_OFF" ? "Чөлөө" : "Цаг хаах"),
          });
          onSaved();
        } catch (err) {
          setError((err as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <fieldset className="sheet-segmented" role="radiogroup" aria-label="Чөлөөний төрөл">
        <button type="button" role="radio" aria-checked={kind === "DAY_OFF"} onClick={() => setKind("DAY_OFF")}>
          Бүтэн өдөр
        </button>
        <button type="button" role="radio" aria-checked={kind === "BLOCKED_RANGE"} onClick={() => setKind("BLOCKED_RANGE")}>
          Цагийн хэсэг
        </button>
      </fieldset>
      {kind === "BLOCKED_RANGE" && (
        <div className="wk-times">
          <label>
            Эхлэх
            <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} required />
          </label>
          <label>
            Дуусах
            <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} required />
          </label>
        </div>
      )}
      <label>
        Шалтгаан
        <textarea rows={3} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
      </label>
      <ImpactWarning
        doctorId={doctorId}
        date={date}
        kind={kind === "DAY_OFF" ? "dayoff" : "block"}
        startTime={startTime}
        endTime={endTime}
      />
      {error && <Feedback>{error}</Feedback>}
      <div className="sticky-action-bar">
        <button type="button" className="erp-secondary" onClick={onCancel}>
          Болих
        </button>
        <button className="erp-primary" disabled={busy || (kind === "BLOCKED_RANGE" && startTime >= endTime)}>
          {busy ? "Илгээж байна…" : "Хүсэлт илгээх"}
        </button>
      </div>
    </form>
  );
}
