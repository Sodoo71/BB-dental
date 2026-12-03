"use client";

import Link from "next/link";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CalendarCheck,
  Clock,
  Package,
  Stethoscope,
  Users,
  Wallet,
} from "lucide-react";
import { money } from "@/lib/domain";
import { Feedback, LoadingSkeleton, useResource } from "../../ui";
import PendingRegistrations from "./pending-registrations";
import "./admin-dashboard.css";

type Period = { current: number; previous: number; change: number | null };
type Dashboard = {
  date: string;
  revenue: Record<"today" | "week" | "month", Period>;
  receivables: { total: number; overdue: number; overdueCount: number };
  appointmentsToday: Record<string, number>;
  doctorLoad: {
    id: string;
    name: string;
    appointments: number;
    revenue: number;
    utilization: number | null;
  }[];
  approvals: { registrations: number; leaves: number; refunds: number };
  lowStock: { id: string; name: string; quantity: number; minimum: number; unit: string }[];
  topServicesByCount: { id: string; name: string; count: number; revenue: number }[];
  topServicesByRevenue: { id: string; name: string; count: number; revenue: number }[];
  patients: { total: number; new: number; returning: number };
  setup: { unconfiguredServices: number; unbilledVisits: number };
};

const statusRows: [string, string][] = [
  ["PENDING", "Хүлээгдэж буй"],
  ["CONFIRMED", "Баталгаажсан"],
  ["ARRIVED", "Ирсэн"],
  ["COMPLETED", "Дууссан"],
  ["NO_SHOW", "Ирээгүй"],
  ["CANCELLED", "Цуцалсан"],
];

function Change({ value }: { value: number | null }) {
  if (value === null) return <small className="kpi-change is-flat">Харьцуулах өгөгдөлгүй</small>;
  const up = value >= 0;
  return (
    <small className={`kpi-change ${up ? "is-up" : "is-down"}`}>
      {up ? <ArrowUpRight size={14} aria-hidden="true" /> : <ArrowDownRight size={14} aria-hidden="true" />}
      {up ? "+" : ""}
      {value}% <span>өмнөх үетэй</span>
    </small>
  );
}

/** Admin home: one request, every card links to its detail page. */
export default function AdminDashboard() {
  const { data, error, loading, retry } = useResource<Dashboard>("/api/erp/admin-dashboard");
  if (error) return <Feedback retry={retry}>{error}</Feedback>;
  if (loading || !data) return <LoadingSkeleton />;
  if (!data.revenue || !data.receivables)
    return <Feedback retry={retry}>Самбарын өгөгдөл буруу байна.</Feedback>;
  const d = data;
  const approvalsTotal = d.approvals.registrations + d.approvals.leaves + d.approvals.refunds;
  const returningShare = d.patients.total
    ? Math.round((d.patients.returning / d.patients.total) * 100)
    : null;

  return (
    <div className="admin-dashboard" aria-label="Админы хяналтын самбар">
      <section className="kpi-row" aria-label="Орлого">
        {(
          [
            ["today", "Өнөөдрийн орлого"],
            ["week", "Энэ долоо хоног"],
            ["month", "Энэ сар"],
          ] as const
        ).map(([key, label]) => (
          <Link key={key} href="/erp/finance" className="dash-card kpi-tile">
            <span className="kpi-label">
              <Wallet size={16} aria-hidden="true" /> {label}
            </span>
            <strong className="kpi-value">{money(d.revenue[key].current)}</strong>
            <Change value={d.revenue[key].change} />
          </Link>
        ))}
        <Link href="/erp/receivables" className="dash-card kpi-tile">
          <span className="kpi-label">
            <AlertTriangle size={16} aria-hidden="true" /> Нийт авлага
          </span>
          <strong className="kpi-value">{money(d.receivables.total)}</strong>
          <small className={d.receivables.overdue ? "kpi-warn" : "kpi-change is-flat"}>
            Хугацаа хэтэрсэн: {money(d.receivables.overdue)} ({d.receivables.overdueCount})
          </small>
        </Link>
      </section>

      {(d.setup.unconfiguredServices > 0 || d.setup.unbilledVisits > 0) && (
        <section className="dash-alerts" aria-label="Анхаарах зүйлс">
          {d.setup.unbilledVisits > 0 && (
            <Link href="/erp/payments" className="dash-alert">
              <Clock size={16} aria-hidden="true" />
              <span>
                <strong>{d.setup.unbilledVisits}</strong> дууссан үзлэгт үйлчилгээ оруулаагүй (POS)
              </span>
            </Link>
          )}
          {d.setup.unconfiguredServices > 0 && (
            <Link href="/erp/services" className="dash-alert">
              <AlertTriangle size={16} aria-hidden="true" />
              <span>
                <strong>{d.setup.unconfiguredServices}</strong> үйлчилгээний хугацаа тохируулаагүй
              </span>
            </Link>
          )}
        </section>
      )}

      <div className="dash-grid">
        <Link href="/erp/calendar" className="dash-card">
          <header>
            <h3>
              <CalendarCheck size={18} aria-hidden="true" /> Өнөөдрийн цагууд
            </h3>
            <span className="dash-count">
              {Object.values(d.appointmentsToday).reduce((s, n) => s + n, 0)}
            </span>
          </header>
          <dl className="status-list">
            {statusRows.map(([key, label]) => (
              <div key={key} className={`status-${key.toLowerCase()}`}>
                <dt>
                  <span className="status-dot" aria-hidden="true" />
                  {label}
                </dt>
                <dd>{d.appointmentsToday[key] ?? 0}</dd>
              </div>
            ))}
          </dl>
        </Link>

        <section className="dash-card" aria-labelledby="dash-approvals">
          <header>
            <h3 id="dash-approvals">Хүлээгдэж буй зөвшөөрөл</h3>
            <span className="dash-count">{approvalsTotal}</span>
          </header>
          <ul className="dash-links">
            <li>
              <Link href="/erp/users">
                Бүртгэл <strong>{d.approvals.registrations}</strong>
              </Link>
            </li>
            <li>
              <Link href="/erp/leaves">
                Чөлөө, ажлын цаг <strong>{d.approvals.leaves}</strong>
              </Link>
            </li>
            <li>
              <Link href="/erp/finance">
                Буцаалт <strong>{d.approvals.refunds}</strong>
              </Link>
            </li>
          </ul>
        </section>

        <section className="dash-card dash-wide" aria-labelledby="dash-doctors">
          <header>
            <h3 id="dash-doctors">
              <Stethoscope size={18} aria-hidden="true" /> Эмчийн ачаалал · энэ долоо хоног
            </h3>
            <Link href="/erp/doctors" className="dash-link">
              Дэлгэрэнгүй
            </Link>
          </header>
          {d.doctorLoad.length === 0 ? (
            <p className="dash-empty">Идэвхтэй эмч алга.</p>
          ) : (
            <table className="dash-table">
              <thead>
                <tr>
                  <th scope="col">Эмч</th>
                  <th scope="col">Цаг</th>
                  <th scope="col">Орлого</th>
                  <th scope="col">Дүүргэлт</th>
                </tr>
              </thead>
              <tbody>
                {d.doctorLoad.map((doc) => (
                  <tr key={doc.id}>
                    <td data-label="Эмч">{doc.name}</td>
                    <td data-label="Цаг">{doc.appointments}</td>
                    <td data-label="Орлого">{money(doc.revenue)}</td>
                    <td data-label="Дүүргэлт">
                      {doc.utilization === null ? (
                        <span className="dash-muted">Хуваарьгүй</span>
                      ) : (
                        <span className="meter" title={`${doc.utilization}%`}>
                          <span
                            className="meter-track"
                            role="meter"
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuenow={doc.utilization}
                            aria-label={`${doc.name} дүүргэлт`}
                          >
                            <span className="meter-fill" style={{ width: `${doc.utilization}%` }} />
                          </span>
                          <span className="meter-value">{doc.utilization}%</span>
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="dash-card" aria-labelledby="dash-top-count">
          <header>
            <h3 id="dash-top-count">Шилдэг үйлчилгээ · тоогоор</h3>
          </header>
          <RankList rows={d.topServicesByCount.map((s) => [s.name, `${s.count}×`])} />
        </section>

        <section className="dash-card" aria-labelledby="dash-top-revenue">
          <header>
            <h3 id="dash-top-revenue">Шилдэг үйлчилгээ · орлогоор</h3>
          </header>
          <RankList rows={d.topServicesByRevenue.map((s) => [s.name, money(s.revenue)])} />
        </section>

        <Link href="/erp/patients" className="dash-card">
          <header>
            <h3>
              <Users size={18} aria-hidden="true" /> Өвчтөн · энэ сар
            </h3>
            <span className="dash-count">{d.patients.total}</span>
          </header>
          <dl className="split-stat">
            <div>
              <dt>Шинэ</dt>
              <dd>{d.patients.new}</dd>
            </div>
            <div>
              <dt>Давтан</dt>
              <dd>{d.patients.returning}</dd>
            </div>
          </dl>
          {returningShare !== null && (
            <span className="meter" aria-hidden="true">
              <span className="meter-track">
                <span className="meter-fill" style={{ width: `${returningShare}%` }} />
              </span>
              <span className="meter-value">{returningShare}% давтан</span>
            </span>
          )}
        </Link>

        <section className="dash-card" aria-labelledby="dash-stock">
          <header>
            <h3 id="dash-stock">
              <Package size={18} aria-hidden="true" /> Дуусах дөхсөн бараа
            </h3>
            <Link href="/erp/inventory" className="dash-link">
              Бараа
            </Link>
          </header>
          {d.lowStock.length === 0 ? (
            <p className="dash-empty">Нөөц хангалттай.</p>
          ) : (
            <ul className="rank-list">
              {d.lowStock.map((i) => (
                <li key={i.id}>
                  <span>{i.name}</span>
                  <strong className="kpi-warn">
                    {i.quantity}/{i.minimum} {i.unit}
                  </strong>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <PendingRegistrations />
    </div>
  );
}

function RankList({ rows }: { rows: [string, string][] }) {
  if (!rows.length) return <p className="dash-empty">Энэ сард нэхэмжлэх алга.</p>;
  return (
    <ol className="rank-list">
      {rows.map(([name, value], i) => (
        <li key={`${name}-${i}`}>
          <span>{name}</span>
          <strong>{value}</strong>
        </li>
      ))}
    </ol>
  );
}
