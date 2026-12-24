"use client";
import { useEffect, useRef, useState } from "react";
import {
  CalendarDays,
  CreditCard,
  ShieldCheck,
  Stethoscope,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { Empty } from "../ui";
import { clinicTimestamp, methodNames, money, statusNames } from "@/lib/domain";
import { type Dashboard } from "./workspace-config";
import "./reports.css";

// Fixed entity → color-slot mapping (never by rank), see reports.css.
const STATUS_ORDER = ["PENDING", "CONFIRMED", "ARRIVED", "COMPLETED", "CANCELLED", "NO_SHOW"];
const METHOD_ORDER = ["CASH", "CARD", "TRANSFER", "QPAY"];
const MONTHS = ["1-р сар", "2-р сар", "3-р сар", "4-р сар", "5-р сар", "6-р сар", "7-р сар", "8-р сар", "9-р сар", "10-р сар", "11-р сар", "12-р сар"];

const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);
const monthLabel = (key: string) => {
  const [y, m] = key.split("-");
  return m ? `${y} · ${MONTHS[Number(m) - 1]}` : key;
};
/** Axis-friendly amount: 1.2 сая, 850 мян. */
const compact = (n: number) => {
  const a = Math.abs(n);
  if (a >= 1_000_000) return `${+(n / 1_000_000).toFixed(a >= 10_000_000 ? 0 : 1)} сая`;
  if (a >= 1_000) return `${Math.round(n / 1_000)} мян`;
  return String(n);
};
/** Clean axis: step is 1/2/5 × 10^k, top is the first step multiple ≥ max. */
const niceTicks = (v: number) => {
  if (v <= 0) return [0, 1];
  const raw = v / 4;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = ([1, 2, 5, 10].find((s) => s * p >= raw) || 10) * p;
  const n = Math.max(1, Math.ceil(v / step));
  return Array.from({ length: n + 1 }, (_, i) => i * step);
};

export function ReportsView({ data, serviceName }: { data: Dashboard; serviceName?: string }) {
  const revenue = data.revenue || 0;
  const expense = data.expense || 0;
  const net = data.net ?? revenue - expense;
  const completed = data.statuses.COMPLETED || 0;
  const margin = pct(net, revenue);

  return (
    <div className="rpt">
      {serviceName && (
        <p className="rpt-scope">
          Шүүлтүүр: <strong>{serviceName}</strong> — нийтлэг зардлыг энэ үйлчилгээнд оруулаагүй.
        </p>
      )}
      <div className="rpt-kpis">
        <Kpi
          icon={Wallet}
          tone="income"
          label="Нийт орлого"
          value={money(revenue)}
          hint={data.patientCount ? `Нэг үйлчлүүлэгчид дунджаар ${money(Math.round(revenue / data.patientCount))}` : "Хадгалсан төлбөрийн нийлбэр"}
        />
        <Kpi
          icon={TrendingDown}
          tone="expense"
          label="Нийт зардал"
          value={money(expense)}
          hint={revenue ? `Орлогын ${pct(expense, revenue)}%` : "Бүртгэсэн зардлын нийлбэр"}
        />
        <Kpi
          icon={TrendingUp}
          tone="net"
          label="Цэвэр ашиг"
          value={money(net)}
          hint={revenue ? `Ашгийн маржин ${margin}%` : "Орлого − зардал"}
          negative={net < 0}
        />
        <Kpi
          icon={CalendarDays}
          tone="neutral"
          label="Захиалга"
          value={String(data.appointmentCount)}
          hint={`${completed} дууссан (${pct(completed, data.appointmentCount)}%) · ${data.patientCount} үйлчлүүлэгч`}
        />
      </div>

      <div className="rpt-grid">
        <MonthlyPanel monthly={data.monthly || []} />
        <StatusPanel statuses={data.statuses} total={data.appointmentCount} />
        <DoctorPanel doctors={data.byDoctor || []} />
        <MethodPanel methods={data.methods || {}} />
        <ServicePanel services={data.byService || []} />
        {!!data.cashSessions?.length && <CashPanel sessions={data.cashSessions} />}
      </div>
      <p className="rpt-note">
        Стандарт тайлан: бодитоор бүртгэсэн төлбөр, зардал дээр тулгуурласан. Банкны баталгаажуулсан баримт биш.
      </p>
    </div>
  );
}

function Kpi({
  icon: Icon,
  tone,
  label,
  value,
  hint,
  negative,
}: {
  icon: typeof Wallet;
  tone: "income" | "expense" | "net" | "neutral";
  label: string;
  value: string;
  hint: string;
  negative?: boolean;
}) {
  return (
    <div className={`rpt-kpi is-${tone}${negative ? " is-negative" : ""}`}>
      <div className="rpt-kpi-top">
        <span>{label}</span>
        <span className="rpt-kpi-icon">
          <Icon size={18} />
        </span>
      </div>
      <strong>{value}</strong>
      <small>{hint}</small>
    </div>
  );
}

function Panel({
  title,
  subtitle,
  className = "",
  action,
  children,
}: {
  title: string;
  subtitle: string;
  className?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className={`rpt-panel ${className}`}>
      <header className="rpt-panel-head">
        <div>
          <h2>{title}</h2>
          <p>{subtitle}</p>
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

function MonthlyPanel({ monthly }: { monthly: NonNullable<Dashboard["monthly"]> }) {
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 720, h: 300 });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) =>
      setSize({ w: Math.round(e.contentRect.width), h: Math.round(e.contentRect.height) }),
    );
    ro.observe(el);
    return () => ro.disconnect();
  }, [table, monthly.length]);
  const ticks = niceTicks(Math.max(0, ...monthly.flatMap((m) => [m.income, m.expense])));
  const top = ticks[ticks.length - 1];
  // Drawn at the container's real width so text stays 11px on phones.
  // The chart box flexes to fill the panel; the SVG is drawn at its exact size.
  const W = Math.max(280, size.w), H = Math.max(200, size.h), L = 58, R = 4, T = 12, B = 32;
  const plotW = W - L - R, plotH = H - T - B;
  const slot = plotW / Math.max(1, monthly.length);
  const bar = Math.min(28, slot / 3.2);
  const y = (v: number) => T + plotH - (v / top) * plotH;
  const active = hover === null ? null : monthly[hover];

  return (
    <Panel
      title="Орлого ба зардал"
      subtitle="Сар бүрийн бодит бүртгэл"
      className="rpt-monthly"
      action={
        <div className="rpt-seg" role="group" aria-label="Харагдац">
          <button type="button" aria-pressed={!table} onClick={() => setTable(false)}>График</button>
          <button type="button" aria-pressed={table} onClick={() => setTable(true)}>Хүснэгт</button>
        </div>
      }
    >
      <div className="rpt-legend">
        <span><i className="sw sw-income" />Орлого</span>
        <span><i className="sw sw-expense" />Зардал</span>
      </div>
      {!monthly.length ? (
        <Empty text="Орлого, зардал бүртгэгдэхэд график харагдана." />
      ) : table ? (
        <div className="rpt-table-wrap">
          <table className="rpt-table">
            <thead>
              <tr><th>Сар</th><th className="num">Орлого</th><th className="num">Зардал</th><th className="num">Цэвэр</th></tr>
            </thead>
            <tbody>
              {monthly.map((m) => (
                <tr key={m.label}>
                  <td>{monthLabel(m.label)}</td>
                  <td className="num">{money(m.income)}</td>
                  <td className="num">{money(m.expense)}</td>
                  <td className={`num ${m.income - m.expense < 0 ? "neg" : ""}`}>{money(m.income - m.expense)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="rpt-chart" ref={box} onMouseLeave={() => setHover(null)}>
          <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label="Сар бүрийн орлого, зардлын график">
            {ticks.map((t) => (
              <g key={t} className="rpt-grid-line">
                <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} />
                <text x={L - 10} y={y(t) + 4} textAnchor="end">{compact(t)}</text>
              </g>
            ))}
            {monthly.map((m, i) => {
              const cx = L + slot * i + slot / 2;
              const hi = Math.max(0, plotH - (y(m.income) - T));
              const he = Math.max(0, plotH - (y(m.expense) - T));
              return (
                <g key={m.label} className={hover !== null && hover !== i ? "is-dim" : ""}>
                  {hover === i && <rect className="rpt-hover-band" x={cx - slot / 2 + 4} y={T} width={slot - 8} height={plotH} rx={8} />}
                  <path className="bar-income" d={roundedTop(cx - bar - 1, y(m.income), bar, hi)} />
                  <path className="bar-expense" d={roundedTop(cx + 1, y(m.expense), bar, he)} />
                  <text className="rpt-axis-label" x={cx} y={H - 10} textAnchor="middle">
                    {MONTHS[Number(m.label.slice(5)) - 1] || m.label}
                  </text>
                  <rect
                    x={cx - slot / 2}
                    y={0}
                    width={slot}
                    height={H}
                    fill="transparent"
                    onMouseEnter={() => setHover(i)}
                    onFocus={() => setHover(i)}
                    tabIndex={0}
                    aria-label={`${monthLabel(m.label)}: орлого ${money(m.income)}, зардал ${money(m.expense)}`}
                  />
                </g>
              );
            })}
            <line className="rpt-baseline" x1={L} x2={W - R} y1={T + plotH} y2={T + plotH} />
          </svg>
          {active && hover !== null && (
            <div
              className="rpt-tooltip"
              style={{ left: Math.min(W - 100, Math.max(100, L + slot * hover + slot / 2)) }}
            >
              <strong>{monthLabel(active.label)}</strong>
              <span><i className="sw sw-income" />Орлого <b>{money(active.income)}</b></span>
              <span><i className="sw sw-expense" />Зардал <b>{money(active.expense)}</b></span>
              <span className="rpt-tooltip-net">Цэвэр <b>{money(active.income - active.expense)}</b></span>
            </div>
          )}
        </div>
      )}
    </Panel>
  );
}

/** Bar path with 4px rounded top, square at the baseline. */
function roundedTop(x: number, y: number, w: number, h: number) {
  if (h <= 0) return "";
  const r = Math.min(4, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

function StatusPanel({ statuses, total }: { statuses: Record<string, number>; total: number }) {
  const C = 2 * Math.PI * 52;
  const gap = total ? 3 : 0;
  const rows = STATUS_ORDER.map((s, i) => ({ s, i, n: statuses[s] || 0 }));
  const starts = rows.map((_, k) => rows.slice(0, k).reduce((a, r) => a + r.n, 0));
  return (
    <Panel title="Захиалгын төлөв" subtitle="Сонгосон хугацааны бүх захиалга" className="rpt-status">
      <div className="rpt-donut">
        <svg viewBox="0 0 128 128" role="img" aria-label="Захиалгын төлөвийн харьцаа">
          <circle cx="64" cy="64" r="52" className="rpt-donut-track" />
          {rows.map(({ s, i, n }, k) => {
            if (!n || !total) return null;
            const len = (n / total) * C;
            return (
              <circle
                key={s}
                cx="64"
                cy="64"
                r="52"
                className={`rpt-donut-seg c${i + 1}`}
                strokeDasharray={`${Math.max(0.5, len - gap)} ${C}`}
                strokeDashoffset={-(starts[k] / total) * C}
              >
                <title>{`${statusNames[s]}: ${n}`}</title>
              </circle>
            );
          })}
        </svg>
        <div className="rpt-donut-center">
          <strong>{total}</strong>
          <small>захиалга</small>
        </div>
      </div>
      <ul className="rpt-list">
        {rows.map(({ s, i, n }) => (
          <li key={s}>
            <i className={`sw c${i + 1}`} />
            <span>{statusNames[s] || s}</span>
            <b>{n}</b>
            <em>{pct(n, total)}%</em>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function DoctorPanel({ doctors }: { doctors: NonNullable<Dashboard["byDoctor"]> }) {
  const sorted = [...doctors].sort((a, b) => b.count - a.count);
  const max = Math.max(1, ...sorted.map((d) => d.count));
  const sum = sorted.reduce((s, d) => s + d.count, 0);
  return (
    <Panel
      title="Эмчийн ачаалал"
      subtitle="Цуцлагдсан, ирээгүйг хассан захиалга"
      className="rpt-doctors"
      action={<span className="rpt-head-icon"><Stethoscope size={18} /></span>}
    >
      {sorted.length ? (
        <ul className="rpt-bars">
          {sorted.map((d) => (
            <li key={d.name}>
              <div className="rpt-bar-label">
                <span className="rpt-avatar">{d.name.replace(/^.*?\.\s*/, "").slice(0, 1) || d.name.slice(0, 1)}</span>
                <span className="rpt-bar-name">{d.name}</span>
                <b>{d.count}</b>
                <em>{pct(d.count, sum)}%</em>
              </div>
              <div className="rpt-bar-track">
                <div className="rpt-bar-fill" style={{ width: `${(d.count / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <Empty text="Эмчийн захиалга бүртгэлгүй." />
      )}
    </Panel>
  );
}

function MethodPanel({ methods }: { methods: Record<string, number> }) {
  const rows = METHOD_ORDER.map((m, i) => ({ m, i, v: methods[m] || 0 }));
  const sum = rows.reduce((s, r) => s + r.v, 0);
  return (
    <Panel
      title="Төлбөрийн хэлбэр"
      subtitle="Дотоод кассын бүртгэлээр"
      className="rpt-methods"
      action={<span className="rpt-head-icon"><CreditCard size={18} /></span>}
    >
      {sum ? (
        <>
          <div className="rpt-stack" role="img" aria-label="Төлбөрийн хэлбэрийн харьцаа">
            {rows.filter((r) => r.v).map((r) => (
              <span
                key={r.m}
                className={`m${r.i + 1}`}
                style={{ flexGrow: r.v }}
                title={`${methodNames[r.m]}: ${money(r.v)}`}
              />
            ))}
          </div>
          <ul className="rpt-list">
            {rows.map((r) => (
              <li key={r.m}>
                <i className={`sw m${r.i + 1}`} />
                <span>{methodNames[r.m] || r.m}</span>
                <b>{money(r.v)}</b>
                <em>{pct(r.v, sum)}%</em>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <Empty text="Төлбөр бүртгэгдээгүй." />
      )}
    </Panel>
  );
}

function ServicePanel({ services }: { services: NonNullable<Dashboard["byService"]> }) {
  const sorted = [...services].sort((a, b) => b.revenue - a.revenue || b.count - a.count);
  const total = sorted.reduce(
    (t, s) => ({
      count: t.count + s.count,
      completed: t.completed + s.completed,
      treatments: t.treatments + s.treatments,
      charges: t.charges + s.charges,
      revenue: t.revenue + s.revenue,
    }),
    { count: 0, completed: 0, treatments: 0, charges: 0, revenue: 0 },
  );
  const maxRevenue = Math.max(1, ...sorted.map((s) => s.revenue));
  return (
    <Panel
      title="Үйлчилгээ тус бүрийн тайлан"
      subtitle="Орлогоор эрэмбэлсэн · цуглуулалт = хүлээн авсан төлбөр ÷ эмчилгээний дүн"
      className="rpt-services"
    >
      {sorted.length ? (
        <div className="rpt-table-wrap" role="region" aria-label="Үйлчилгээний тайлан · хажуу тийш гүйлгэх" tabIndex={0}>
          <table className="rpt-table">
            <thead>
              <tr>
                <th>Үйлчилгээ</th>
                <th className="num">Захиалга</th>
                <th className="num">Дууссан</th>
                <th className="num">Эмчилгээ</th>
                <th className="num">Эмчилгээний дүн</th>
                <th className="num">Хүлээн авсан</th>
                <th className="num">Цуглуулалт</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((s) => {
                const rate = pct(s.revenue, s.charges);
                return (
                  <tr key={s.id}>
                    <td>
                      <div className="rpt-service-name">{s.name}</div>
                      <div className="rpt-inline-bar"><span style={{ width: `${(s.revenue / maxRevenue) * 100}%` }} /></div>
                    </td>
                    <td className="num">{s.count}</td>
                    <td className="num">
                      {s.completed} <small>{pct(s.completed, s.count)}%</small>
                    </td>
                    <td className="num">{s.treatments}</td>
                    <td className="num">{money(s.charges)}</td>
                    <td className="num strong">{money(s.revenue)}</td>
                    <td className="num">
                      {s.charges ? <span className={`rpt-rate ${rate >= 80 ? "good" : rate >= 60 ? "warn" : "bad"}`}>{rate}%</span> : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <td>Нийт</td>
                <td className="num">{total.count}</td>
                <td className="num">{total.completed} <small>{pct(total.completed, total.count)}%</small></td>
                <td className="num">{total.treatments}</td>
                <td className="num">{money(total.charges)}</td>
                <td className="num">{money(total.revenue)}</td>
                <td className="num">{total.charges ? `${pct(total.revenue, total.charges)}%` : "—"}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      ) : (
        <Empty text="Үйлчилгээгээр харуулах тайлангийн мэдээлэл байхгүй." />
      )}
      <small className="rpt-foot">Захиалгад холбоогүй шууд төлбөрийг үйлчилгээнд хуваарилахгүй.</small>
    </Panel>
  );
}

function CashPanel({ sessions }: { sessions: NonNullable<Dashboard["cashSessions"]> }) {
  return (
    <Panel
      title="Кассын ээлжийн зөрүү"
      subtitle="Тоолсон бэлэн мөнгө ба тооцоолсон дүнгийн зөрүү"
      className="rpt-cash"
      action={<span className="rpt-head-icon"><ShieldCheck size={18} /></span>}
    >
      <div className="rpt-table-wrap" role="region" aria-label="Кассын ээлж · хажуу тийш гүйлгэх" tabIndex={0}>
        <table className="rpt-table">
          <thead>
            <tr>
              <th>Нээсэн / Хаасан</th>
              <th>Ресепшн</th>
              <th className="num">Эхлэх бэлэн</th>
              <th className="num">Тооцоолсон</th>
              <th className="num">Бодит</th>
              <th className="num">Зөрүү</th>
              <th>Тайлбар</th>
            </tr>
          </thead>
          <tbody>
            {sessions.map((cs) => {
              const diff = cs.discrepancy ?? (cs.actualCash != null && cs.expectedCash != null ? cs.actualCash - cs.expectedCash : 0);
              return (
                <tr key={cs.id}>
                  <td>
                    {clinicTimestamp(cs.openedAt)}
                    {cs.closedAt && <small className="rpt-sub">Хаасан: {clinicTimestamp(cs.closedAt)}</small>}
                  </td>
                  <td className="strong">{cs.receptionistName}</td>
                  <td className="num">{money(cs.openingCash)}</td>
                  <td className="num">{cs.expectedCash != null ? money(cs.expectedCash) : "—"}</td>
                  <td className="num">{cs.actualCash != null ? money(cs.actualCash) : "—"}</td>
                  <td className="num">
                    <span className={`rpt-rate ${diff === 0 ? "good" : diff < 0 ? "bad" : "warn"}`}>
                      {diff > 0 ? `+${money(diff)}` : diff === 0 ? "Зөрүүгүй" : money(diff)}
                    </span>
                  </td>
                  <td className="rpt-muted">{cs.explanation || "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
