"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, Check, X } from "lucide-react";
import { money, statusNames } from "@/lib/domain";
import { api, Feedback, LoadingSkeleton, useResource } from "../../ui";
import PendingRegistrations from "./pending-registrations";
import { ChipRow, DashSection, EmptyState, KpiCard, KpiScroller } from "../../shared/mobile-kit";
import "./admin-dashboard.css";

type Period = { current: number; previous: number; change: number | null };
type Dashboard = {
  date: string;
  period: {
    current: { from: string; to: string };
    days: number;
    revenue: Period;
    appointments: number;
    newPatients: number;
    noShowRate: number | null;
    expenses: number;
  };
  revenueSeries: { date: string; amount: number }[];
  alerts: {
    telegramUnlinkedDoctors: { id: string; name: string }[];
    pendingLeaves: { id: string; date: string; kind: string; startTime: string; endTime: string; reason: string; doctorName: string }[];
  };
  receivables: { total: number; overdue: number; overdueCount: number };
  appointmentsToday: Record<string, number>;
  doctorLoad: { id: string; name: string; appointments: number; revenue: number; utilization: number | null }[];
  approvals: { registrations: number; leaves: number; refunds: number };
  lowStock: { id: string; name: string; quantity: number; minimum: number; unit: string }[];
  topServicesByCount: { id: string; name: string; count: number; revenue: number }[];
  topServicesByRevenue: { id: string; name: string; count: number; revenue: number }[];
  patients: { total: number; new: number; returning: number };
  setup: { unconfiguredServices: number; unbilledVisits: number };
};

type Preset = "today" | "7d" | "month" | "custom";
const statusRows: [string, string][] = [
  ["PENDING", "status-pending"],
  ["CONFIRMED", "status-confirmed"],
  ["ARRIVED", "status-arrived"],
  ["COMPLETED", "status-completed"],
  ["NO_SHOW", "status-no_show"],
  ["CANCELLED", "status-cancelled"],
];

function changeText(value: number | null) {
  if (value === null) return "Харьцуулах өгөгдөлгүй";
  return `${value >= 0 ? "+" : ""}${value}% өмнөх үетэй`;
}

/** Admin dashboard: one request per period; every card links onward. */
export default function AdminDashboard() {
  const [preset, setPreset] = useState<Preset>("month");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [version, setVersion] = useState(0);
  const query =
    preset === "custom" && from && to
      ? `period=custom&from=${from}&to=${to}`
      : `period=${preset === "custom" ? "month" : preset}`;
  const { data, error, loading, retry } = useResource<Dashboard>(`/api/erp/admin-dashboard?${query}`, version);
  const [busy, setBusy] = useState("");
  const [rankBy, setRankBy] = useState<"count" | "revenue">("count");
  const [actionError, setActionError] = useState("");

  async function reviewLeave(id: string, status: "APPROVED" | "REJECTED") {
    setBusy(id);
    setActionError("");
    try {
      await api(`/api/erp/leave-review/${id}`, "POST", { status });
      setVersion((v) => v + 1);
    } catch (e) {
      setActionError((e as Error).message);
    } finally {
      setBusy("");
    }
  }

  const chips = (
    <ChipRow<Preset>
      label="Хугацаа"
      value={preset}
      onChange={setPreset}
      options={[
        ["today", "Өнөөдөр"],
        ["7d", "7 хоног"],
        ["month", "Энэ сар"],
        ["custom", "Сонгох"],
      ]}
    />
  );
  if (error) return <Feedback retry={retry}>{error}</Feedback>;
  if (loading || !data)
    return (
      <div className="admin-dashboard">
        <div className="dash-toolbar">{chips}</div>
        <LoadingSkeleton />
      </div>
    );
  if (!data.period || !data.receivables)
    return <Feedback retry={retry}>Самбарын өгөгдөл буруу байна.</Feedback>;
  const d = data;
  const maxRevenue = Math.max(1, ...d.revenueSeries.map((r) => r.amount));
  const todayTotal = Object.values(d.appointmentsToday).reduce((s, n) => s + n, 0);
  const revenue30 = d.revenueSeries.reduce((sum, r) => sum + r.amount, 0);
  const revenueDays = d.revenueSeries.filter((r) => r.amount > 0).length;
  const topServices = rankBy === "count" ? d.topServicesByCount : d.topServicesByRevenue;
  const attention =
    d.approvals.registrations +
    d.alerts.pendingLeaves.length +
    d.approvals.refunds +
    d.lowStock.length +
    d.setup.unconfiguredServices +
    d.setup.unbilledVisits +
    d.alerts.telegramUnlinkedDoctors.length;

  return (
    <div className="admin-dashboard" aria-label="Админы хяналтын самбар">
      <div className="dash-toolbar">
        {chips}
        <p className="dash-period-label">
          {d.period.current.from === d.period.current.to
            ? d.period.current.from
            : `${d.period.current.from} – ${d.period.current.to}`}
        </p>
      </div>
      {preset === "custom" && (
        <div className="period-custom">
          <label>
            Эхлэх
            <input type="date" value={from} max={d.date} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label>
            Дуусах
            <input type="date" value={to} max={d.date} onChange={(e) => setTo(e.target.value)} />
          </label>
        </div>
      )}

      {attention > 0 && (
        <section className="dash-card attention-card" aria-label="Анхаарах зүйлс">
          <header>
            <h3>
              <AlertTriangle size={18} aria-hidden="true" /> Анхаарах
            </h3>
          </header>
          {actionError && <Feedback>{actionError}</Feedback>}
          <ul className="attention-list">
            {d.setup.unbilledVisits > 0 && (
              <li>
                <Link href="/erp/payments">POS-д бүртгэгдээгүй үзлэг <strong>{d.setup.unbilledVisits}</strong></Link>
              </li>
            )}
            {d.setup.unconfiguredServices > 0 && (
              <li>
                <Link href="/erp/services">Хугацаа тохируулаагүй үйлчилгээ <strong>{d.setup.unconfiguredServices}</strong></Link>
              </li>
            )}
            {d.lowStock.length > 0 && (
              <li>
                <Link href="/erp/inventory">Дуусах дөхсөн бараа <strong>{d.lowStock.length}</strong></Link>
              </li>
            )}
            {d.approvals.refunds > 0 && (
              <li>
                <Link href="/erp/finance">Буцаалтын хүсэлт <strong>{d.approvals.refunds}</strong></Link>
              </li>
            )}
            {d.alerts.telegramUnlinkedDoctors.length > 0 && (
              <li>
                <Link href="/erp/doctors">
                  Telegram холбогдоогүй эмч <strong>{d.alerts.telegramUnlinkedDoctors.length}</strong>
                  <small> · {d.alerts.telegramUnlinkedDoctors.map((x) => x.name).join(", ")}</small>
                </Link>
              </li>
            )}
          </ul>
          {d.alerts.pendingLeaves.length > 0 && (
            <>
              <h4>Чөлөө / ажлын цагийн хүсэлт</h4>
              <ul className="attention-approvals">
                {d.alerts.pendingLeaves.map((l) => (
                  <li key={l.id}>
                    <span>
                      <strong>{l.doctorName}</strong>
                      <small>
                        {l.date} · {l.startTime}–{l.endTime}
                        {l.reason ? ` · ${l.reason}` : ""}
                      </small>
                    </span>
                    <span className="pending-actions">
                      <button type="button" className="erp-primary" disabled={busy === l.id} aria-label={`${l.doctorName} ${l.date} — зөвшөөрөх`} onClick={() => reviewLeave(l.id, "APPROVED")}>
                        <Check size={16} aria-hidden="true" /> Зөвшөөрөх
                      </button>
                      <button type="button" className="erp-secondary" disabled={busy === l.id} aria-label={`${l.doctorName} ${l.date} — татгалзах`} onClick={() => reviewLeave(l.id, "REJECTED")}>
                        <X size={16} aria-hidden="true" /> Татгалзах
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
          {d.approvals.registrations > 0 && <PendingRegistrations onChanged={() => setVersion((v) => v + 1)} />}
        </section>
      )}

      <KpiScroller label="Үндсэн үзүүлэлт">
        <KpiCard label="Орлого" value={money(d.period.revenue.current)} hint={changeText(d.period.revenue.change)} href="/erp/finance" />
        <KpiCard
          label="Авлага"
          value={money(d.receivables.total)}
          hint={`Хугацаа хэтэрсэн: ${money(d.receivables.overdue)} (${d.receivables.overdueCount})`}
          tone={d.receivables.overdue ? "warn" : undefined}
          href="/erp/receivables"
        />
        <KpiCard label="Цагийн тоо" value={d.period.appointments} href="/erp/calendar" />
        <KpiCard label="Шинэ өвчтөн" value={d.period.newPatients} href="/erp/patients" />
        <KpiCard label="Ирээгүй %" value={d.period.noShowRate === null ? "—" : `${d.period.noShowRate}%`} />
      </KpiScroller>

      <div className="role-dash-columns">
        <div>
          <DashSection title="Орлого · сүүлийн 30 хоног" href="/erp/reports">
            <dl className="revenue-summary">
              <div>
                <dt>Нийт</dt>
                <dd>{money(revenue30)}</dd>
              </div>
              <div>
                <dt>Орлоготой өдөр</dt>
                <dd>{revenueDays}</dd>
              </div>
              <div>
                <dt>Өдрийн дундаж</dt>
                <dd>{money(revenueDays ? Math.round(revenue30 / revenueDays) : 0)}</dd>
              </div>
            </dl>
            <div className="revenue-chart">
              <svg
                viewBox={`0 0 ${d.revenueSeries.length * 10} 100`}
                preserveAspectRatio="none"
                role="img"
                aria-label={`30 хоногийн орлого, хамгийн их ${money(maxRevenue)}`}
              >
                {d.revenueSeries.map((r, i) => {
                  const h = (r.amount / maxRevenue) * 96;
                  return (
                    <rect key={r.date} x={i * 10 + 1} y={100 - h} width={8} height={Math.max(h, 0.5)} rx={2}>
                      <title>{`${r.date}: ${money(r.amount)}`}</title>
                    </rect>
                  );
                })}
              </svg>
              <div className="revenue-chart-axis">
                <span>{d.revenueSeries[0]?.date.slice(5)}</span>
                <span>{d.revenueSeries.at(-1)?.date.slice(5)}</span>
              </div>
            </div>
            <details>
              <summary>Хүснэгтээр харах</summary>
              <table className="dash-table">
                <thead>
                  <tr>
                    <th scope="col">Өдөр</th>
                    <th scope="col">Орлого</th>
                  </tr>
                </thead>
                <tbody>
                  {d.revenueSeries.filter((r) => r.amount).map((r) => (
                    <tr key={r.date}>
                      <td data-label="Өдөр">{r.date}</td>
                      <td data-label="Орлого">{money(r.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          </DashSection>
          <DashSection title="Эмчийн ачаалал · энэ долоо хоног" href="/erp/doctors">
            {d.doctorLoad.length === 0 ? (
              <EmptyState title="Идэвхтэй эмч алга" />
            ) : (
              <table className="dash-table">
                <thead>
                  <tr>
                    <th scope="col">Эмч</th>
                    <th scope="col">Цаг</th>
                    <th scope="col">Дүүргэлт</th>
                    <th scope="col">Орлого</th>
                  </tr>
                </thead>
                <tbody>
                  {d.doctorLoad.map((doc) => (
                    <tr key={doc.id}>
                      <td data-label="Эмч">{doc.name}</td>
                      <td data-label="Цаг">{doc.appointments}</td>
                      <td data-label="Дүүргэлт">
                        {doc.utilization === null ? (
                          <span className="dash-muted">Хуваарьгүй</span>
                        ) : (
                          <span className="meter">
                            <span className="meter-track" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={doc.utilization} aria-label={`${doc.name} дүүргэлт`}>
                              <span className="meter-fill" style={{ width: `${doc.utilization}%` }} />
                            </span>
                            <span className="meter-value">{doc.utilization}%</span>
                          </span>
                        )}
                      </td>
                      <td data-label="Орлого">{money(doc.revenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </DashSection>
          <DashSection title="Шилдэг үйлчилгээ">
            <div className="rank-toggle" role="group" aria-label="Эрэмбэлэх">
              <button type="button" aria-pressed={rankBy === "count"} onClick={() => setRankBy("count")}>
                Тоогоор
              </button>
              <button type="button" aria-pressed={rankBy === "revenue"} onClick={() => setRankBy("revenue")}>
                Орлогоор
              </button>
            </div>
            <RankList
              rows={topServices.map((sv) => [sv.name, rankBy === "count" ? `${sv.count} удаа` : money(sv.revenue)])}
            />
          </DashSection>
        </div>
        <div>
          <DashSection title="Өнөөдрийн цагууд" href="/erp/calendar" count={todayTotal}>
            {todayTotal === 0 ? (
              <p className="dash-empty">
                Өнөөдөр цаг алга. <Link href="/erp/calendar">Цагийн хуанли</Link>
              </p>
            ) : (
              <>
            <div className="status-stack" role="img" aria-label={statusRows.map(([k]) => `${statusNames[k]}: ${d.appointmentsToday[k] ?? 0}`).join(", ")}>
              {statusRows.map(([key, cls]) =>
                (d.appointmentsToday[key] ?? 0) > 0 ? (
                  <span key={key} className={cls} style={{ flexGrow: d.appointmentsToday[key] }} title={`${statusNames[key]}: ${d.appointmentsToday[key]}`} />
                ) : null,
              )}
            </div>
            <dl className="status-list">
              {statusRows.map(([key, cls]) => (
                <div key={key} className={cls}>
                  <dt>
                    <span className="status-dot" aria-hidden="true" />
                    {statusNames[key]}
                  </dt>
                  <dd>{d.appointmentsToday[key] ?? 0}</dd>
                </div>
              ))}
            </dl>
              </>
            )}
          </DashSection>
          <DashSection title="Санхүү ба өвчтөн" href="/erp/finance">
            <dl className="mini-stats">
              <div>
                <dt>Орлого</dt>
                <dd>{money(d.period.revenue.current)}</dd>
              </div>
              <div>
                <dt>Зардал</dt>
                <dd>{money(d.period.expenses)}</dd>
              </div>
              <div className="is-strong">
                <dt>Цэвэр</dt>
                <dd>{money(d.period.revenue.current - d.period.expenses)}</dd>
              </div>
              <div>
                <dt>Шинэ өвчтөн</dt>
                <dd>{d.patients.new}</dd>
              </div>
              <div>
                <dt>Давтан өвчтөн</dt>
                <dd>{d.patients.returning}</dd>
              </div>
              <div>
                <dt>Нийт өвчтөн</dt>
                <dd>{d.patients.total}</dd>
              </div>
            </dl>
          </DashSection>
          {d.lowStock.length > 0 && (
            <DashSection title="Дуусах дөхсөн бараа" href="/erp/inventory">
              <RankList rows={d.lowStock.map((i) => [i.name, `${i.quantity}/${i.minimum} ${i.unit}`])} />
            </DashSection>
          )}
        </div>
      </div>
    </div>
  );
}

function RankList({ rows, title }: { rows: [string, string][]; title?: string }) {
  return (
    <div>
      {title && <h4 className="rank-title">{title}</h4>}
      {rows.length === 0 ? (
        <p className="dash-empty">Өгөгдөл алга.</p>
      ) : (
        <ol className="rank-list">
          {rows.map(([name, value], i) => (
            <li key={`${name}-${i}`}>
              <span>{name}</span>
              <strong>{value}</strong>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
