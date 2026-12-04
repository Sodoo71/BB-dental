"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight, Inbox } from "lucide-react";
import "./mobile-kit.css";

/** Horizontally scrolling KPI cards on phones; a grid on desktop. */
export function KpiScroller({ children, label }: { children: ReactNode; label: string }) {
  return (
    <section className="kpi-scroller" aria-label={label}>
      {children}
    </section>
  );
}

export function KpiCard({
  label,
  value,
  hint,
  href,
  tone,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  href?: string;
  tone?: "warn" | "ok";
}) {
  const body = (
    <>
      <span>{label}</span>
      <strong className={tone ? `kpi-tone-${tone}` : undefined}>{value}</strong>
      {hint && <small>{hint}</small>}
    </>
  );
  return href ? (
    <Link href={href} className="kpi-card">
      {body}
    </Link>
  ) : (
    <div className="kpi-card">{body}</div>
  );
}

export function EmptyState({
  title,
  text,
  action,
}: {
  title: string;
  text?: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state" role="status">
      <Inbox size={28} aria-hidden="true" />
      <strong>{title}</strong>
      {text && <p>{text}</p>}
      {action}
    </div>
  );
}

/** Primary actions pinned above the tab bar on phones (thumb zone). */
export function StickyActionBar({ children }: { children: ReactNode }) {
  return <div className="sticky-action-bar">{children}</div>;
}

/** Section with a heading and an optional «Бүгдийг харах» link. */
export function DashSection({
  title,
  href,
  count,
  children,
}: {
  title: string;
  href?: string;
  count?: number;
  children: ReactNode;
}) {
  return (
    <section className="dash-section" aria-label={title}>
      <header>
        <h3>
          {title}
          {count !== undefined && <span className="dash-section-count">{count}</span>}
        </h3>
        {href && (
          <Link href={href} className="dash-section-link">
            Бүгдийг харах
          </Link>
        )}
      </header>
      {children}
    </section>
  );
}

/** Two-by-two big quick actions. */
export function QuickActions({ children }: { children: ReactNode }) {
  return (
    <nav className="quick-actions" aria-label="Хурдан үйлдэл">
      {children}
    </nav>
  );
}

export function ChipRow<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div className="chip-row" role="group" aria-label={label}>
      {options.map(([key, text]) => (
        <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)}>
          {text}
        </button>
      ))}
    </div>
  );
}

const WEEKDAYS = ["Ня", "Да", "Мя", "Лх", "Пү", "Ба", "Бя"];
export const addDays = (date: string, n: number) =>
  new Date(Date.parse(`${date}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/**
 * Horizontal day strip (today highlighted) with previous/next arrows.
 * `disabled(date)` greys out days (e.g. no free slots).
 */
export function DayStrip({
  value,
  onChange,
  start,
  count = 14,
  today,
  disabled,
  label = "Өдөр сонгох",
}: {
  value: string;
  onChange: (date: string) => void;
  start: string;
  count?: number;
  today: string;
  disabled?: (date: string) => boolean;
  label?: string;
}) {
  const days = Array.from({ length: count }, (_, i) => addDays(start, i));
  return (
    <div className="day-strip">
      <button
        type="button"
        className="day-strip-arrow"
        aria-label="Өмнөх өдөр"
        onClick={() => onChange(addDays(value, -1))}
      >
        <ChevronLeft size={18} />
      </button>
      <div className="day-strip-scroll" role="group" aria-label={label}>
        {days.map((date) => {
          const d = new Date(`${date}T12:00:00Z`);
          return (
            <button
              key={date}
              type="button"
              aria-pressed={value === date}
              aria-label={`${date}${date === today ? " (өнөөдөр)" : ""}`}
              className={date === today ? "is-today" : ""}
              disabled={disabled?.(date)}
              ref={(el) => {
                if (el && value === date) el.scrollIntoView({ block: "nearest", inline: "center" });
              }}
              onClick={() => onChange(date)}
            >
              <small>{date === today ? "Өнөөдөр" : WEEKDAYS[d.getUTCDay()]}</small>
              <strong>{d.getUTCDate()}</strong>
            </button>
          );
        })}
      </div>
      <button
        type="button"
        className="day-strip-arrow"
        aria-label="Дараах өдөр"
        onClick={() => onChange(addDays(value, 1))}
      >
        <ChevronRight size={18} />
      </button>
    </div>
  );
}

/** Time chips grouped Өглөө / Өдөр / Орой. */
export function groupSlots(slots: readonly string[]) {
  return [
    ["Өглөө", slots.filter((s) => s < "12:00")],
    ["Өдөр", slots.filter((s) => s >= "12:00" && s < "17:00")],
    ["Орой", slots.filter((s) => s >= "17:00")],
  ] as const;
}

export function TimeSlotChips({
  slots,
  value,
  onChange,
}: {
  slots: readonly string[];
  value: string;
  onChange: (slot: string) => void;
}) {
  return (
    <div className="time-slot-groups">
      {groupSlots(slots).map(([label, list]) =>
        list.length ? (
          <div className="time-slot-group" key={label}>
            <span>{label}</span>
            <div className="time-slot-chips" role="radiogroup" aria-label={`${label} цагууд`}>
              {list.map((slot) => (
                <button
                  key={slot}
                  type="button"
                  role="radio"
                  aria-checked={value === slot}
                  onClick={() => onChange(slot)}
                >
                  {slot}
                </button>
              ))}
            </div>
          </div>
        ) : null,
      )}
    </div>
  );
}

/** `tel:` link for a Mongolian phone number. */
export function telHref(phone?: string | null) {
  const digits = String(phone || "").replace(/\D/g, "").replace(/^976/, "");
  return digits ? `tel:+976${digits}` : undefined;
}

/** Simple card list; each card gets a status accent. */
export function CardList({ children, label }: { children: ReactNode; label: string }) {
  return (
    <ul className="card-list" aria-label={label}>
      {children}
    </ul>
  );
}
