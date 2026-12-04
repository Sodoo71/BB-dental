"use client";
import Link from "next/link";
import { ArrowUpRight, CalendarDays, Check, CreditCard, MoreHorizontal, ShieldCheck, Stethoscope, TrendingUp, Users, Wallet } from "lucide-react";
import { Empty, Money } from "../ui";
import { methodNames, money, statusNames, clinicTimestamp } from "@/lib/domain";
import { type Dashboard } from "./workspace-config";
export function DashboardView({
  data,
  admin,
  reports,
}: {
  data: Dashboard;
  admin: boolean;
  reports: boolean;
}) {
  const metrics = admin
    ? [
        {
          label: "Нийт орлого",
          value: money(data.revenue || 0),
          icon: Wallet,
          color: "teal",
          hint: "Хадгалсан төлбөрийн нийлбэр",
        },
        {
          label: "Нийт зардал",
          value: money(data.expense || 0),
          icon: CreditCard,
          color: "amber",
          hint: "Бүртгэсэн зардлын нийлбэр",
        },
        {
          label: "Нийт захиалга",
          value: String(data.appointmentCount),
          icon: CalendarDays,
          color: "violet",
          hint: `${data.statuses.COMPLETED || 0} үзлэг дууссан`,
        },
        {
          label: "Үйлчлүүлэгч",
          value: String(data.patientCount),
          icon: Users,
          color: "blue",
          hint: "Давхардалгүй өвчтөний тоо",
        },
      ]
    : [
        {
          label: "Захиалга",
          value: String(data.appointmentCount),
          icon: CalendarDays,
          color: "teal",
          hint: "Сонгосон хугацаанд",
        },
        {
          label: "Өвчтөн",
          value: String(data.patientCount),
          icon: Users,
          color: "blue",
          hint: "Холбоотой өвчтөний тоо",
        },
        {
          label: "Хүлээгдэж буй",
          value: String(data.statuses.PENDING || 0),
          icon: Stethoscope,
          color: "amber",
          hint: "Баталгаажуулах захиалга",
        },
        {
          label: "Дууссан үзлэг",
          value: String(data.statuses.COMPLETED || 0),
          icon: Check,
          color: "violet",
          hint: "Эмчилгээ дууссан",
        },
      ];
  const monthly = data.monthly || [];
  const max = Math.max(1, ...monthly.flatMap((m) => [m.income, m.expense]));
  const chart =
    monthly.length === 1
      ? [{ label: "", income: 0, expense: 0 }, ...monthly]
      : monthly;
  const points = chart
    .map(
      (m, i) =>
        `${40 + i * (660 / Math.max(1, chart.length - 1))},${225 - (m.income / max) * 180}`,
    )
    .join(" ");
  const colors = [
    "#008a8c",
    "#8d83e8",
    "#5da6e7",
    "#eeae4c",
    "#ed8f9c",
    "#9bacc4",
  ];
  return (
    <>
      {admin && reports && (
        <section className="erp-panel service-report">
          <div className="panel-title">
            <div>
              <h2>Үйлчилгээ тус бүрийн тайлан</h2>
              <p>Эмчилгээний дүн болон тухайн захиалгад холбогдсон төлбөр</p>
            </div>
          </div>
          {data.byService?.length ? (
            <div
              className="erp-table-wrap"
              role="region"
              aria-label="Бүртгэлийн хүснэгт · хажуу тийш гүйлгэх"
              tabIndex={0}
            >
              <table>
                <thead>
                  <tr>
                    <th scope="col">Үйлчилгээ</th>
                    <th scope="col">Захиалга</th>
                    <th scope="col">Дууссан</th>
                    <th scope="col">Эмчилгээ</th>
                    <th scope="col">Эмчилгээний дүн</th>
                    <th scope="col">Хүлээн авсан төлбөр</th>
                  </tr>
                </thead>
                <tbody>
                  {data.byService?.map((s) => (
                    <tr key={s.id}>
                      <td>{s.name}</td>
                      <td>{s.count}</td>
                      <td>{s.completed}</td>
                      <td>{s.treatments}</td>
                      <td>{money(s.charges)}</td>
                      <td>{money(s.revenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty text="Үйлчилгээгээр харуулах тайлангийн мэдээлэл байхгүй." />
          )}
          <small>
            Захиалгад холбоогүй шууд төлбөрийг үйлчилгээнд хуваарилахгүй.
            Үйлчилгээгээр шүүхэд нийтлэг зардлыг оруулахгүй.
          </small>
        </section>
      )}

      <div className="metric-grid">
        {metrics.map((m) => (
          <div className="metric-card" key={m.label}>
            <div className="metric-top">
              <span>{m.label}</span>
              <span className={`metric-icon ${m.color}`}>
                <m.icon size={20} />
              </span>
            </div>
            <strong>{m.value}</strong>
            <small>{m.hint}</small>
          </div>
        ))}
      </div>
      <div className="dashboard-grid">
        {admin && (
          <section className="erp-panel cashflow-panel">
            <div className="panel-title">
              <div>
                <h2>Мөнгөн урсгал</h2>
                <p>Бодитоор бүртгэсэн орлого, зардал</p>
              </div>
              <span className="subtle-icon">
                <TrendingUp size={19} />
              </span>
            </div>
            <div className="cashflow-total">
              <span>
                <small>ЦЭВЭР ДҮН</small>
                <strong>{money(data.net || 0)}</strong>
              </span>
              <span className="chart-legend">
                <span className="inline-block w-2.5 h-2.5 rounded-full bg-teal-500 mr-1.5" />
                Орлого
              </span>
            </div>
            {monthly.length ? (
              <div className="line-chart">
                <svg
                  viewBox="0 0 740 260"
                  role="img"
                  aria-label="Сараар харуулсан орлогын график"
                >
                  <defs>
                    <linearGradient id="chartFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#00858a" stopOpacity=".17" />
                      <stop offset="100%" stopColor="#00858a" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  {[0, 1, 2, 3].map((v) => (
                    <g key={v}>
                      <line
                        x1="40"
                        y1={45 + v * 60}
                        x2="700"
                        y2={45 + v * 60}
                        stroke="#e5eaf0"
                        strokeDasharray="3 6"
                      />
                      <text x="0" y={49 + v * 60} fontSize="10" fill="#94a0b0">
                        {Math.round((max * (1 - v / 3)) / 1000)}k
                      </text>
                    </g>
                  ))}
                  <polygon
                    points={`40,225 ${points} 700,225`}
                    fill="url(#chartFill)"
                  />
                  <polyline
                    points={points}
                    stroke="#00858a"
                    strokeWidth="3"
                    fill="none"
                    strokeLinejoin="round"
                  />
                  {chart.map((m, i) => (
                    <g key={i}>
                      <circle
                        cx={40 + i * (660 / Math.max(1, chart.length - 1))}
                        cy={225 - (m.income / max) * 180}
                        r="4"
                        fill="white"
                        stroke="#00858a"
                        strokeWidth="2"
                      >
                        <title>
                          {m.label}: {money(m.income)}
                        </title>
                      </circle>
                      <text
                        x={40 + i * (660 / Math.max(1, chart.length - 1))}
                        y="252"
                        fontSize="10"
                        fill="#94a0b0"
                        textAnchor="middle"
                      >
                        {m.label}
                      </text>
                    </g>
                  ))}
                </svg>
              </div>
            ) : (
              <Empty text="Орлого бүртгэгдэхэд график харагдана." />
            )}
          </section>
        )}
        <section className="erp-panel status-panel">
          <div className="panel-title">
            <div>
              <h2>Захиалгын төлөв</h2>
              <p>Үзлэгийн явцын тойм</p>
            </div>
            <MoreHorizontal size={20} />
          </div>
          <div
            className="status-donut"
            style={{
              background: data.appointmentCount
                ? `conic-gradient(${Object.entries(data.statuses)
                    .map(([, count], i, all) => {
                      const before =
                        (all.slice(0, i).reduce((s, [, n]) => s + n, 0) /
                          data.appointmentCount) *
                        100;
                      return `${colors[i % colors.length]} ${before}% ${before + (count / data.appointmentCount) * 100}%`;
                    })
                    .join(",")})`
                : "#1e293b",
            }}
          >
            <div>
              <small>НИЙТ ЗАХИАЛГА</small>
              <strong>{data.appointmentCount}</strong>
            </div>
          </div>
          <div className="status-list" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 16 }}>
            {Object.entries(data.statuses).map(([status, count], i) => (
              <div
                key={status}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "8px 12px",
                  borderRadius: 10,
                  background: "rgba(30, 41, 59, 0.4)",
                  border: "1px solid rgba(255, 255, 255, 0.05)",
                }}
              >
                <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "0.82rem", color: "#cbd5e1" }}>
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: "50%",
                      background: colors[i % colors.length],
                      flexShrink: 0,
                    }}
                  />
                  {statusNames[status] || status}
                </span>
                <span
                  style={{
                    fontSize: "0.82rem",
                    fontWeight: 700,
                    padding: "2px 8px",
                    borderRadius: 6,
                    background: "rgba(255, 255, 255, 0.08)",
                    color: "#f8fafc",
                  }}
                >
                  {count}
                </span>
              </div>
            ))}
          </div>
        </section>
        {admin && (
          <section className="erp-panel income-panel">
            <div className="panel-title">
              <div>
                <h2>Орлого ба зардал</h2>
                <p>Сар бүрийн харьцуулалт</p>
              </div>
              <span className="category-tag">MNT</span>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginBottom: 20 }}>
              <div
                style={{
                  padding: "14px 16px",
                  borderRadius: 14,
                  background: "rgba(20, 184, 166, 0.08)",
                  border: "1px solid rgba(20, 184, 166, 0.2)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 4,
                }}
              >
                <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "0.75rem", fontWeight: 700, color: "#2dd4bf", textTransform: "uppercase" }}>
                  <span style={{ width: 8, height: 8, borderRadius: "50%", background: "#14b8a6" }} />
                  Нийт орлого
                </span>
                <strong style={{ fontSize: "1.25rem", fontWeight: 800, color: "#f8fafc" }}>
                  {money(data.revenue || 0)}
                </strong>
              </div>
              <div
                style={{
                  padding: "14px 16px",
                  borderRadius: 14,
                  background: "rgba(245, 158, 11, 0.08)",
                  border: "1px solid rgba(245, 158, 11, 0.2)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 4,
                }}
              >
                <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "0.75rem", fontWeight: 700, color: "#fcd34d", textTransform: "uppercase" }}>
                  <span style={{ width: 8, height: 8, borderRadius: "50%", background: "#f59e0b" }} />
                  Нийт зардал
                </span>
                <strong style={{ fontSize: "1.25rem", fontWeight: 800, color: "#f8fafc" }}>
                  {money(data.expense || 0)}
                </strong>
              </div>
            </div>
            {monthly.length ? (
              <div style={{ display: "flex", alignItems: "flex-end", gap: 12, height: 160, padding: "10px 0", borderBottom: "1px solid rgba(255, 255, 255, 0.08)" }}>
                {monthly.map((m) => (
                  <div key={m.label} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 8, height: "100%", justifyContent: "flex-end" }}>
                    <div style={{ display: "flex", alignItems: "flex-end", gap: 4, height: "100%" }}>
                      <div
                        style={{
                          width: 14,
                          height: `${Math.max(4, (m.income / max) * 120)}px`,
                          borderRadius: "4px 4px 0 0",
                          background: "linear-gradient(180deg, #14b8a6 0%, #0d9488 100%)",
                          boxShadow: "0 2px 8px rgba(20, 184, 166, 0.3)",
                        }}
                        title={`Орлого: ${money(m.income)}`}
                      />
                      <div
                        style={{
                          width: 14,
                          height: `${Math.max(4, (m.expense / max) * 120)}px`,
                          borderRadius: "4px 4px 0 0",
                          background: "linear-gradient(180deg, #f59e0b 0%, #d97706 100%)",
                          boxShadow: "0 2px 8px rgba(245, 158, 11, 0.3)",
                        }}
                        title={`Зардал: ${money(m.expense)}`}
                      />
                    </div>
                    <span style={{ fontSize: "0.72rem", color: "#94a3b8", fontWeight: 600 }}>{m.label.slice(5)}</span>
                  </div>
                ))}
              </div>
            ) : (
              <Empty text="Гүйлгээний мэдээлэл байхгүй." />
            )}
          </section>
        )}
        <section className="erp-panel doctor-workload">
          <div className="panel-title">
            <div>
              <h2>{admin ? "Эмчийн ачаалал" : "Шуурхай үйлдэл"}</h2>
              <p>
                {admin
                  ? "Сонгосон хугацааны захиалгаар"
                  : "Өдөр тутмын ажлын холбоосууд"}
              </p>
            </div>
            <Stethoscope size={20} />
          </div>
          {admin ? (
            data.byDoctor?.length ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {data.byDoctor.map((d) => {
                  const pct = Math.round((d.count / Math.max(1, data.appointmentCount)) * 100);
                  return (
                    <div
                      key={d.name}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 14,
                        padding: "10px 14px",
                        borderRadius: 14,
                        background: "rgba(30, 41, 59, 0.4)",
                        border: "1px solid rgba(255, 255, 255, 0.05)",
                      }}
                    >
                      <span
                        style={{
                          width: 38,
                          height: 38,
                          borderRadius: 12,
                          background: "linear-gradient(135deg, #0f766e 0%, #0284c7 100%)",
                          display: "grid",
                          placeItems: "center",
                          color: "#ffffff",
                          fontWeight: 800,
                          fontSize: "0.95rem",
                          flexShrink: 0,
                        }}
                      >
                        {d.name.slice(0, 1)}
                      </span>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                          <strong style={{ fontSize: "0.92rem", color: "#f8fafc" }}>{d.name}</strong>
                          <span style={{ fontSize: "0.78rem", color: "#94a3b8" }}>{pct}%</span>
                        </div>
                        <div style={{ height: 6, borderRadius: 9999, background: "rgba(255, 255, 255, 0.08)", overflow: "hidden" }}>
                          <div
                            style={{
                              width: `${pct}%`,
                              height: "100%",
                              borderRadius: 9999,
                              background: "linear-gradient(90deg, #14b8a6 0%, #38bdf8 100%)",
                            }}
                          />
                        </div>
                      </div>
                      <span
                        style={{
                          padding: "4px 10px",
                          borderRadius: 20,
                          background: "rgba(20, 184, 166, 0.12)",
                          color: "#2dd4bf",
                          border: "1px solid rgba(20, 184, 166, 0.25)",
                          fontSize: "0.82rem",
                          fontWeight: 700,
                        }}
                      >
                        {d.count} үзлэг
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <Empty text="Эмчийн захиалга бүртгэлгүй." />
            )
          ) : (
            <div className="quick-links">
              <Link href="/erp/calendar">
                <CalendarDays />
                Өнөөдрийн хуваарь
                <ArrowUpRight />
              </Link>
              <Link href="/erp/patients">
                <Users />
                Өвчтөний карт
                <ArrowUpRight />
              </Link>
              <Link href="/erp/services">
                <Stethoscope />
                Үйлчилгээ хайх
                <ArrowUpRight />
              </Link>
            </div>
          )}
        </section>
        {admin && (
          <section className="erp-panel payment-summary">
            <div className="panel-title">
              <div>
                <h2>Төлбөрийн хэлбэр</h2>
                <p>Дотоод кассын бүртгэл</p>
              </div>
              <CreditCard size={20} />
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 12 }}>
              {Object.entries(data.methods || {}).map(([method, amount]) => (
                <div
                  key={method}
                  style={{
                    padding: "14px 16px",
                    borderRadius: 14,
                    background: "rgba(30, 41, 59, 0.45)",
                    border: "1px solid rgba(255, 255, 255, 0.07)",
                    display: "flex",
                    flexDirection: "column",
                    gap: 6,
                  }}
                >
                  <span style={{ fontSize: "0.8rem", color: "#94a3b8", fontWeight: 600 }}>
                    {methodNames[method] || method}
                  </span>
                  <strong style={{ fontSize: "1.1rem", color: "#34d399", fontWeight: 800 }}>
                    <Money value={amount} />
                  </strong>
                </div>
              ))}
            </div>
            {reports && (
              <div className="report-note" style={{ marginTop: 14 }}>
                Энэ нь стандарт тайлан. Тусгай загварыг дараа тохируулна. Банкны
                төлбөр баталгаажуулсан баримт биш.
              </div>
            )}
          </section>
        )}
        {admin && reports && data.cashSessions && data.cashSessions.length > 0 && (
          <section className="erp-panel cash-audit-panel" style={{ gridColumn: "1 / -1" }}>
            <div className="panel-title">
              <div>
                <h2>Кассын ээлжийн зөрүү хяналт (Cash Session Audit)</h2>
                <p>Ресепшний кассын ээлж хаалт, бодит тоолсон бэлэн мөнгө ба тооцооллын зөрүү</p>
              </div>
              <ShieldCheck size={20} />
            </div>
            <div className="erp-table-wrap">
              <table className="erp-table">
                <thead>
                  <tr>
                    <th>Нээсэн / Хаасан</th>
                    <th>Ресепшн</th>
                    <th>Эхлэх бэлэн</th>
                    <th>Тооцоолсон бэлэн</th>
                    <th>Бодит бэлэн</th>
                    <th>Зөрүү</th>
                    <th>Тайлбар</th>
                  </tr>
                </thead>
                <tbody>
                  {data.cashSessions.map((cs) => {
                    const diff = cs.discrepancy ?? (cs.actualCash !== undefined && cs.expectedCash !== undefined ? (cs.actualCash || 0) - (cs.expectedCash || 0) : 0);
                    const hasDiff = diff !== 0;
                    return (
                      <tr key={cs.id}>
                        <td>
                          {clinicTimestamp(cs.openedAt)}
                          {cs.closedAt && <small style={{ display: "block", color: "#64748b" }}>Хаасан: {clinicTimestamp(cs.closedAt)}</small>}
                        </td>
                        <td><strong>{cs.receptionistName}</strong></td>
                        <td>{money(cs.openingCash)}</td>
                        <td>{cs.expectedCash !== null && cs.expectedCash !== undefined ? money(cs.expectedCash) : "—"}</td>
                        <td>{cs.actualCash !== null && cs.actualCash !== undefined ? money(cs.actualCash) : "—"}</td>
                        <td>
                          {hasDiff ? (
                            <span style={{ color: diff < 0 ? "#ef4444" : "#10b981", fontWeight: 700 }}>
                              {diff > 0 ? `+${money(diff)}` : money(diff)}
                            </span>
                          ) : (
                            <span style={{ color: "#10b981" }}>0 ₮ (Зөрүүгүй)</span>
                          )}
                        </td>
                        <td>
                          {cs.explanation ? <span title={cs.explanation}>{cs.explanation}</span> : <span style={{ color: "#94a3b8" }}>—</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </>
  );
}
