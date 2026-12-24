"use client";

import type { ReactNode } from "react";

/** Header, tabs and date block shared by the clinical card and the reception profile. */
export function PatientHead({
  name,
  meta,
  note,
  actions,
}: {
  name: string;
  meta: (string | undefined)[];
  note?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="pcard-head">
      <span className="pcard-avatar" aria-hidden="true">
        {name.split(/[\s.]+/).filter(Boolean).slice(0, 2).map((s) => s[0]).join("")}
      </span>
      <div className="pcard-identity">
        <h3>{name}</h3>
        <p>{meta.filter(Boolean).join(" · ")}</p>
        {note && <div className="pcard-notebar">{note}</div>}
      </div>
      {actions && <div className="pcard-actions">{actions}</div>}
    </div>
  );
}

export function PatientTabs<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: readonly (readonly [T, string, number?])[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <nav className="pcard-tabs" aria-label="Өвчтөний мэдээллийн хэсгүүд">
      {tabs.map(([key, label, count]) => (
        <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)}>
          {label}
          {count ? <span>{count}</span> : null}
        </button>
      ))}
    </nav>
  );
}

export function DateBlock({ date }: { date: string }) {
  const [year, month, day] = date.split("-");
  if (!day) return <span className="pcard-date">—</span>;
  return (
    <time className="pcard-date" dateTime={date}>
      <span>{Number(month)}-р сар</span>
      <strong>{day}</strong>
      <span>{year}</span>
    </time>
  );
}
