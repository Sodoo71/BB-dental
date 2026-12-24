"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { money } from "@/lib/domain";
import { chartScale, shortMoney } from "@/lib/dashboard-math";

/** Stat tile with an icon badge; `featured` paints it in the accent colour. */
export function StatTile({
  label,
  value,
  hint,
  icon: Icon,
  href,
  featured,
  warn,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon: LucideIcon;
  href?: string;
  featured?: boolean;
  warn?: boolean;
}) {
  const className = `kpi-card stat-tile${featured ? " is-featured" : ""}`;
  const body = (
    <>
      <span>{label}</span>
      <Icon size={17} aria-hidden="true" />
      <strong className={warn ? "kpi-tone-warn" : undefined}>{value}</strong>
      {hint && <small>{hint}</small>}
    </>
  );
  return href ? (
    <Link href={href} className={className}>
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}

export function Trend({ value }: { value: number | null }) {
  if (value === null) return <span className="trend">Харьцуулах өгөгдөлгүй</span>;
  return (
    <span className="trend">
      <b className={value >= 0 ? "is-up" : "is-down"}>
        {value >= 0 ? "↑" : "↓"} {Math.abs(value)}%
      </b>{" "}
      өмнөх үеэс
    </span>
  );
}

/** Done / total bar. */
export function ProgressCard({ title, done, total, unit }: { title: string; done: number; total: number; unit: string }) {
  const percent = total ? Math.round((done / total) * 100) : 0;
  return (
    <section className="fx-card" aria-label={title}>
      <h3>{title}</h3>
      <div className="fx-progress" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label={title}>
        <span style={{ width: `${percent}%` }} />
      </div>
      <p className="fx-progress-text">
        <span>
          <strong>{done}</strong> {unit}
        </span>
        <span>Нийт {total}</span>
      </p>
    </section>
  );
}

/** Daily revenue bars; the latest day is solid, hovering a day shows its amount. */
export function RevenueBars({ series }: { series: { date: string; amount: number }[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const { max, ticks } = chartScale(Math.max(0, ...series.map((r) => r.amount)));
  const last = series.length - 1;
  const point = series[hover ?? last];
  return (
    <div className="fx-chart">
      <p className="fx-chart-head" aria-hidden="true">
        <span>{hover === null ? "Өнөөдөр" : point?.date}</span>
        <strong>{money(point?.amount ?? 0)}</strong>
      </p>
      <div
        className="fx-chart-plot"
        role="img"
        aria-label={`Өдрийн орлого, ${series.length} хоног. Дэлгэрэнгүйг хүснэгтээр харна уу.`}
        onPointerLeave={() => setHover(null)}
      >
        {ticks.map((t) => (
          <span key={t} className="fx-chart-tick" style={{ bottom: `${(t / max) * 100}%` }}>
            <i>{shortMoney(t)}</i>
          </span>
        ))}
        <div className="fx-chart-bars">
          {series.map((r, i) => (
            <span key={r.date} className={i === last ? "is-last" : ""} onPointerEnter={() => setHover(i)}>
              <i style={{ height: `${(r.amount / max) * 100}%` }} />
            </span>
          ))}
        </div>
      </div>
      <p className="fx-chart-axis" aria-hidden="true">
        {[0, Math.floor(last / 2), last].map((i) => (
          <span key={i}>{series[i]?.date.slice(5).replace("-", "/")}</span>
        ))}
      </p>
    </div>
  );
}
