"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarCheck, Check, FileBarChart, Search, UserPlus, UserX, Users, Wallet, X } from "lucide-react";
import { methodNames, money, statusNames } from "@/lib/domain";
import { api, Feedback, type Entity, LoadingSkeleton, useResource } from "../../ui";
import PendingRegistrations from "./pending-registrations";
import { ChipRow, EmptyState } from "../../shared/mobile-kit";
import { ProgressCard, RevenueBars, StatTile, Trend } from "../../shared/finance-kit";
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
  const todayTotal = Object.values(d.appointmentsToday).reduce((s, n) => s + n, 0);
  const todayActive = todayTotal - (d.appointmentsToday.CANCELLED ?? 0) - (d.appointmentsToday.NO_SHOW ?? 0);
  const revenue30 = d.revenueSeries.reduce((sum, r) => sum + r.amount, 0);
  const revenueDays = d.revenueSeries.filter((r) => r.amount > 0).length;
  const topServices = rankBy === "count" ? d.topServicesByCount : d.topServicesByRevenue;
  const alerts: [string, string, number, string?][] = [
    ["/erp/payments", "POS-д бүртгэгдээгүй үзлэг", d.setup.unbilledVisits],
    ["/erp/services", "Хугацаа тохируулаагүй үйлчилгээ", d.setup.unconfiguredServices],
    ["/erp/inventory", "Дуусах дөхсөн бараа", d.lowStock.length],
    ["/erp/finance", "Буцаалтын хүсэлт", d.approvals.refunds],
    [
      "/erp/doctors",
      "Telegram холбогдоогүй эмч",
      d.alerts.telegramUnlinkedDoctors.length,
      d.alerts.telegramUnlinkedDoctors.map((x) => x.name).join(", "),
    ],
  ];
  const activeAlerts = alerts.filter(([, , count]) => count > 0);
  const hasApprovals = d.alerts.pendingLeaves.length > 0 || d.approvals.registrations > 0;

  return (
    <div className="admin-dashboard fx" aria-label="Админы хяналтын самбар">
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
      {activeAlerts.length > 0 && (
        <nav className="fx-alerts" aria-label="Анхаарах зүйлс">
          {activeAlerts.map(([href, label, count, title]) => (
            <Link key={label} href={href} title={title}>
              {label} <strong>{count}</strong>
            </Link>
          ))}
        </nav>
      )}

      <div className="fx-top">
        <section className="fx-card fx-balance" aria-label="Орлого">
          <h3>Орлого</h3>
          <strong className="fx-hero">{money(d.period.revenue.current)}</strong>
          <Trend value={d.period.revenue.change} />
          <div className="fx-buttons">
            <Link href="/erp/finance" className="erp-primary">
              <Wallet size={16} aria-hidden="true" /> Санхүү
            </Link>
            <Link href="/erp/reports" className="erp-secondary">
              <FileBarChart size={16} aria-hidden="true" /> Тайлан
            </Link>
          </div>
          <dl className="fx-wallets">
            <div>
              <dt>Зардал</dt>
              <dd>{money(d.period.expenses)}</dd>
            </div>
            <div>
              <dt>Цэвэр</dt>
              <dd>{money(d.period.revenue.current - d.period.expenses)}</dd>
            </div>
            <div>
              <dt>Авлага</dt>
              <dd>
                <Link href="/erp/receivables">{money(d.receivables.total)}</Link>
              </dd>
              {d.receivables.overdueCount > 0 && (
                <dd className="is-warn">
                  {d.receivables.overdueCount} хугацаа хэтэрсэн · {money(d.receivables.overdue)}
                </dd>
              )}
            </div>
          </dl>
        </section>

        <section className="fx-card fx-tiles" aria-label="Үндсэн үзүүлэлт">
          <StatTile featured label="Цагийн тоо" value={d.period.appointments} hint={`Өнөөдөр ${todayTotal}`} icon={CalendarCheck} href="/erp/calendar" />
          <StatTile label="Шинэ өвчтөн" value={d.period.newPatients} hint="Сонгосон хугацаанд" icon={UserPlus} href="/erp/patients" />
          <StatTile label="Ирээгүй" value={d.period.noShowRate === null ? "—" : `${d.period.noShowRate}%`} hint="Товлосон цагаас" icon={UserX} />
          <StatTile label="Энэ сарын өвчтөн" value={d.patients.total} hint={`Давтан ${d.patients.returning}`} icon={Users} href="/erp/patients" />
        </section>

        <section className="fx-card" aria-label="Орлого, сүүлийн 30 хоног">
          <h3>Өдрийн орлого</h3>
          <p className="fx-sub">
            30 хоногт {money(revenue30)} · өдрийн дундаж {money(revenueDays ? Math.round(revenue30 / revenueDays) : 0)}
          </p>
          <RevenueBars series={d.revenueSeries} />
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
        </section>
      </div>

      {hasApprovals && (
        <section className="fx-card" aria-label="Хүлээгдэж буй хүсэлт">
          <h3>Хүлээгдэж буй хүсэлт</h3>
          {actionError && <Feedback>{actionError}</Feedback>}
          {d.alerts.pendingLeaves.length > 0 && (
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
          )}
          {d.approvals.registrations > 0 && <PendingRegistrations onChanged={() => setVersion((v) => v + 1)} />}
        </section>
      )}

      <div className="fx-bottom">
        <div>
          <ProgressCard title="Өнөөдрийн явц" done={d.appointmentsToday.COMPLETED ?? 0} total={todayActive} unit="үзлэг дууссан" />
          <section className="fx-card" aria-label="Эмчийн ачаалал, энэ долоо хоног">
            <header>
              <h3>Эмчийн ачаалал</h3>
              <Link href="/erp/doctors">Бүгд</Link>
            </header>
            {d.doctorLoad.length === 0 ? (
              <EmptyState title="Идэвхтэй эмч алга" />
            ) : (
              <ul className="fx-doctors" tabIndex={0} aria-label="Эмч нар, энэ долоо хоног">
                {d.doctorLoad.map((doc) => (
                  <li key={doc.id}>
                    <span>Энэ долоо хоног</span>
                    <strong>{doc.name}</strong>
                    <div className="fx-progress" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={doc.utilization ?? 0} aria-label={`${doc.name} дүүргэлт`}>
                      <span style={{ width: `${doc.utilization ?? 0}%` }} />
                    </div>
                    <dl>
                      <div>
                        <dt>Дүүргэлт</dt>
                        <dd>{doc.utilization === null ? "Хуваарьгүй" : `${doc.utilization}%`}</dd>
                      </div>
                      <div>
                        <dt>Цаг</dt>
                        <dd>{doc.appointments}</dd>
                      </div>
                      <div>
                        <dt>Орлого</dt>
                        <dd>{money(doc.revenue)}</dd>
                      </div>
                    </dl>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
        <RecentPayments version={version} />
      </div>

      <div className="fx-thirds">
        <section className="fx-card" aria-label="Өнөөдрийн цагууд">
          <header>
            <h3>Өнөөдрийн цагууд</h3>
            <Link href="/erp/calendar">Хуанли</Link>
          </header>
          {todayTotal === 0 ? (
            <EmptyState title="Өнөөдөр цаг алга" />
          ) : (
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
          )}
        </section>
        <section className="fx-card" aria-label="Шилдэг үйлчилгээ">
          <header>
            <h3>Шилдэг үйлчилгээ</h3>
            <div className="rank-toggle" role="group" aria-label="Эрэмбэлэх">
              <button type="button" aria-pressed={rankBy === "count"} onClick={() => setRankBy("count")}>
                Тоогоор
              </button>
              <button type="button" aria-pressed={rankBy === "revenue"} onClick={() => setRankBy("revenue")}>
                Орлогоор
              </button>
            </div>
          </header>
          <RankList
            rows={topServices.map((sv) => [sv.name, rankBy === "count" ? `${sv.count} удаа` : money(sv.revenue)])}
          />
        </section>
        <section className="fx-card" aria-label="Дуусах дөхсөн бараа">
          <header>
            <h3>Дуусах дөхсөн бараа</h3>
            <Link href="/erp/inventory">Нөөц</Link>
          </header>
          {d.lowStock.length ? (
            <RankList rows={d.lowStock.map((i) => [i.name, `${i.quantity}/${i.minimum} ${i.unit}`])} />
          ) : (
            <EmptyState title="Нөөц хангалттай" />
          )}
        </section>
      </div>
    </div>
  );
}

/** Latest payments with a server-side patient search. */
function RecentPayments({ version }: { version: number }) {
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  const { data, error, loading, retry } = useResource<{ items: Entity[] }>(
    `/api/erp/payments${search ? `?q=${encodeURIComponent(search)}` : ""}`,
    version,
  );
  const items = data?.items.slice(0, 8) ?? [];
  return (
    <section className="fx-card fx-recent" aria-label="Сүүлийн төлбөрүүд">
      <header>
        <h3>Сүүлийн төлбөрүүд</h3>
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            setSearch(text.trim());
          }}
        >
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            aria-label="Төлбөрийг өвчтөнөөр хайх"
            placeholder="Нэр, утас"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (!e.target.value) setSearch("");
            }}
          />
        </form>
        <Link href="/erp/payments">Бүгд</Link>
      </header>
      {error ? (
        <Feedback retry={retry}>{error}</Feedback>
      ) : loading && !data ? (
        <LoadingSkeleton />
      ) : items.length === 0 ? (
        <EmptyState title={search ? "Илэрц олдсонгүй" : "Төлбөр бүртгэгдээгүй"} />
      ) : (
        <table className="fx-table">
          <thead>
            <tr>
              <th scope="col">Өвчтөн</th>
              <th scope="col">Үйлчилгээ</th>
              <th scope="col">Дүн</th>
              <th scope="col">Хэлбэр</th>
              <th scope="col">Төлөв</th>
              <th scope="col">Огноо</th>
            </tr>
          </thead>
          <tbody>
            {items.map((p) => (
              <tr key={p.id}>
                <td data-label="Өвчтөн">
                  <strong>{p.patient?.name}</strong>
                </td>
                <td data-label="Үйлчилгээ">{p.appointment?.service?.name || "—"}</td>
                <td data-label="Дүн" className="is-number">{money(p.amount || 0)}</td>
                <td data-label="Хэлбэр">{p.methodName || methodNames[p.method || ""] || p.method}</td>
                <td data-label="Төлөв">
                  <span className={`fx-status ${p.voidedAt ? "is-bad" : "is-good"}`}>{p.voidedAt ? "Хүчингүй" : "Төлсөн"}</span>
                </td>
                <td data-label="Огноо">{p.date}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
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
