"use client";

import { useRef, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { today } from "@/lib/domain";
import { ChipRow, DayStrip, addDays } from "./mobile-kit";
import "./calendar.css";

export type CalendarMode = "day" | "week" | "month" | "list";

export const weekStart = (date: string) => {
  const d = new Date(`${date}T12:00:00Z`);
  return addDays(date, -((d.getUTCDay() + 6) % 7));
};
export const monthDays = (date: string) => {
  const y = Number(date.slice(0, 4));
  const m = Number(date.slice(5, 7));
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: count }, (_, i) => `${date.slice(0, 7)}-${String(i + 1).padStart(2, "0")}`);
};
/** Inclusive date range shown by a calendar mode. */
export function rangeFor(mode: CalendarMode, date: string) {
  if (mode === "week") return { from: weekStart(date), to: addDays(weekStart(date), 6) };
  if (mode === "month") {
    const days = monthDays(date);
    return { from: days[0], to: days[days.length - 1] };
  }
  return { from: date, to: date };
}
function shift(mode: CalendarMode, date: string, direction: number) {
  if (mode === "week") return addDays(date, 7 * direction);
  if (mode === "month") {
    const d = new Date(`${date.slice(0, 7)}-01T12:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() + direction);
    return d.toISOString().slice(0, 10);
  }
  return addDays(date, direction);
}

/**
 * Shared calendar frame for the work-schedule and booking calendars:
 * Өдөр / 7 хоног / Сар (and optional list) switch, day strip with «Өнөөдөр»
 * on phones, previous/next, doctor filter chips and a collapsible legend.
 * Swiping left/right on the body changes the day; the arrows do the same.
 */
export default function CalendarFrame({
  title,
  mode,
  modes = ["day", "week", "month"],
  onMode,
  date,
  onDate,
  doctors,
  doctor,
  onDoctor,
  legend,
  actions,
  children,
}: {
  title: string;
  mode: CalendarMode;
  modes?: CalendarMode[];
  onMode: (mode: CalendarMode) => void;
  date: string;
  onDate: (date: string) => void;
  doctors?: { id: string; name: string }[];
  doctor?: string;
  onDoctor?: (id: string) => void;
  legend?: { className: string; label: string }[];
  actions?: ReactNode;
  children: ReactNode;
}) {
  const names: Record<CalendarMode, string> = { day: "Өдөр", week: "7 хоног", month: "Сар", list: "Жагсаалт" };
  const label =
    mode === "month"
      ? date.slice(0, 7)
      : mode === "week"
        ? `${weekStart(date)} – ${addDays(weekStart(date), 6)}`
        : date;
  const touchX = useRef<number | null>(null);
  return (
    <section className="cal-frame" aria-label={title}>
      <header className="cal-frame-head">
        <h1>{title}</h1>
        {actions && <div className="btn-row">{actions}</div>}
      </header>
      <div className="cal-frame-toolbar">
        <ChipRow<CalendarMode>
          label="Харагдац"
          value={mode}
          onChange={onMode}
          options={modes.map((m) => [m, names[m]] as const)}
        />
        <div className="cal-frame-nav">
          <button type="button" className="day-strip-arrow" aria-label="Өмнөх" onClick={() => onDate(shift(mode, date, -1))}>
            <ChevronLeft size={18} />
          </button>
          <strong aria-live="polite">{label}</strong>
          <button type="button" className="day-strip-arrow" aria-label="Дараах" onClick={() => onDate(shift(mode, date, 1))}>
            <ChevronRight size={18} />
          </button>
          <button type="button" className="erp-secondary cal-today" onClick={() => onDate(today())}>
            Өнөөдөр
          </button>
          <input
            type="date"
            aria-label="Огноо сонгох"
            value={date}
            onChange={(e) => e.target.value && onDate(e.target.value)}
          />
        </div>
      </div>
      {(mode === "day" || mode === "list") && (
        <div className="cal-frame-strip">
          <DayStrip value={date} onChange={onDate} start={addDays(date, -3)} count={14} today={today()} />
        </div>
      )}
      {doctors && doctors.length > 1 && onDoctor && (
        <ChipRow
          label="Эмчээр шүүх"
          value={doctor ?? "all"}
          onChange={onDoctor}
          options={[["all", "Бүх эмч"], ...doctors.map((d) => [d.id, d.name] as [string, string])]}
        />
      )}
      {legend && legend.length > 0 && (
        <details className="cal-legend">
          <summary>Тайлбар</summary>
          <ul>
            {legend.map((l) => (
              <li key={l.label}>
                <i className={l.className} aria-hidden="true" /> {l.label}
              </li>
            ))}
          </ul>
        </details>
      )}
      <div
        className="cal-frame-body"
        onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          if (touchX.current === null || mode === "month") return;
          const dx = e.changedTouches[0].clientX - touchX.current;
          touchX.current = null;
          if (Math.abs(dx) > 80) onDate(shift(mode, date, dx < 0 ? 1 : -1));
        }}
      >
        {children}
      </div>
    </section>
  );
}
