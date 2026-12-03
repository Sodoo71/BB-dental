"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarPlus, CreditCard, Phone, Search, Zap } from "lucide-react";
import { money, statusNames, today } from "@/lib/domain";
import { api, Feedback, LoadingSkeleton, useResource } from "../../ui";
import { useUser } from "../../shell";
import BottomSheet from "../../shared/bottom-sheet";
import {
  CardList,
  ChipRow,
  DashSection,
  EmptyState,
  KpiCard,
  KpiScroller,
  QuickActions,
  telHref,
} from "../../shared/mobile-kit";

type Card = {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
  status: string;
  note: string;
  doctorId: string;
  patientId: string;
  serviceName: string;
  patient: { id: string; name: string; phone: string };
  doctor: { id: string; name: string };
  queueEntry: { id: string; status: string; arrivedAt: string } | null;
};
type Home = {
  date: string;
  kpis: { today: number; unconfirmed: number; waiting: number; awaitingPayment: number };
  appointments: Card[];
  queue: { id: string; number: number; status: string; arrivedAt: string; patient: { id: string; name: string } }[];
  awaitingPayment: Card[];
  needsRepeat: { id: string; startTime: string; doctorId: string; doctor: { name: string }; patient: { id: string; name: string; phone: string } }[];
  tomorrow: Card[];
  cash: { open: boolean; collectedToday: number; byMethod: { name: string; amount: number }[] };
};

const waited = (arrivedAt: string) =>
  Math.max(0, Math.round((Date.now() - new Date(arrivedAt).getTime()) / 60000));

/**
 * Reception dashboard (mobile-first): quick actions, KPIs, today's bookings
 * with one-tap actions, then queue, awaiting payment, repeat visits,
 * tomorrow and the cashier's own session. No clinic-wide revenue.
 */
export default function ReceptionHome() {
  const user = useUser();
  const [version, setVersion] = useState(0);
  const { data, error, loading, retry } = useResource<Home>("/api/reception/home", version);
  const [doctor, setDoctor] = useState("all");
  const [busy, setBusy] = useState("");
  const [actionError, setActionError] = useState("");
  const [cancelling, setCancelling] = useState<Card | null>(null);
  const [reason, setReason] = useState("");

  async function act(id: string, run: () => Promise<unknown>) {
    setBusy(id);
    setActionError("");
    try {
      await run();
      setVersion((v) => v + 1);
    } catch (e) {
      setActionError((e as Error).message);
    } finally {
      setBusy("");
    }
  }

  if (error) return <Feedback retry={retry}>{error}</Feedback>;
  if (loading || !data) return <LoadingSkeleton />;
  const doctors = [...new Map(data.appointments.map((a) => [a.doctor.id, a.doctor.name])).entries()];
  const list = data.appointments.filter((a) => doctor === "all" || a.doctorId === doctor);

  return (
    <div className="role-dash">
      <div className="role-dash-greeting">
        <h1>Сайн байна уу, {user.name}</h1>
        <p>{today()} · Ресепшн</p>
      </div>
      <QuickActions>
        <Link href="/erp/appointments?new=appointment">
          <CalendarPlus size={22} aria-hidden="true" /> Шинэ цаг
        </Link>
        <Link href="/erp/appointments?new=walkin">
          <Zap size={22} aria-hidden="true" /> Шуурхай цаг
        </Link>
        <Link href="/erp/patients">
          <Search size={22} aria-hidden="true" /> Өвчтөн хайх
        </Link>
        <Link href="/erp/payments">
          <CreditCard size={22} aria-hidden="true" /> POS
        </Link>
      </QuickActions>
      <KpiScroller label="Өнөөдрийн үзүүлэлт">
        <KpiCard label="Өнөөдрийн цаг" value={data.kpis.today} href="/erp/appointments" />
        <KpiCard label="Баталгаажуулаагүй" value={data.kpis.unconfirmed} tone={data.kpis.unconfirmed ? "warn" : undefined} href="/erp/appointments?status=PENDING" />
        <KpiCard label="Хүлээж буй" value={data.kpis.waiting} href="/erp/queue" />
        <KpiCard label="Төлбөр хүлээж буй" value={data.kpis.awaitingPayment} tone={data.kpis.awaitingPayment ? "warn" : undefined} href="/erp/payments" />
      </KpiScroller>
      {actionError && <Feedback>{actionError}</Feedback>}
      <div className="role-dash-columns">
        <div>
          <DashSection title="Өнөөдрийн цагууд" href="/erp/appointments" count={list.length}>
            {doctors.length > 1 && (
              <ChipRow
                label="Эмчээр шүүх"
                value={doctor}
                onChange={setDoctor}
                options={[["all", "Бүх эмч"], ...doctors] as [string, string][]}
              />
            )}
            {list.length === 0 ? (
              <EmptyState title="Өнөөдөр цаг алга" text="Шинэ цаг үүсгэх эсвэл цаггүй ирсэн өвчтөнийг бүртгэнэ үү." />
            ) : (
              <CardList label="Өнөөдрийн цагууд">
                {list.map((a) => (
                  <li key={a.id} className={`status-accent-${a.status.toLowerCase()}`}>
                    <div className="card-row">
                      <span className="card-title">
                        {a.startTime} · {a.patient.name}
                      </span>
                      <span className="tag-chip">{statusNames[a.status]}</span>
                    </div>
                    <div className="card-meta">
                      {a.doctor.name} · {a.serviceName}
                      {a.note ? ` · ${a.note}` : ""}
                    </div>
                    <div className="card-actions">
                      {["PENDING", "CONFIRMED"].includes(a.status) && !a.queueEntry && (
                        <button
                          type="button"
                          className="erp-primary"
                          disabled={busy === a.id}
                          onClick={() =>
                            act(a.id, () =>
                              api("/api/reception/check-in", "POST", {
                                appointmentId: a.id,
                                patientId: a.patientId,
                                doctorId: a.doctorId,
                              }),
                            )
                          }
                        >
                          Ирсэн
                        </button>
                      )}
                      {a.status === "PENDING" && (
                        <button
                          type="button"
                          className="erp-secondary"
                          disabled={busy === a.id}
                          onClick={() => act(a.id, () => api(`/api/erp/appointments/${a.id}`, "PATCH", { status: "CONFIRMED" }))}
                        >
                          Баталгаажуулах
                        </button>
                      )}
                      {["PENDING", "CONFIRMED"].includes(a.status) && (
                        <>
                          <Link className="erp-secondary" href={`/erp/appointments?reschedule=${a.id}`}>
                            Засах
                          </Link>
                          <button type="button" className="erp-secondary" onClick={() => setCancelling(a)}>
                            Цуцлах
                          </button>
                        </>
                      )}
                    </div>
                  </li>
                ))}
              </CardList>
            )}
          </DashSection>
        </div>
        <div>
          <DashSection title="Дараалал" href="/erp/queue" count={data.queue.length}>
            {data.queue.length === 0 ? (
              <EmptyState title="Хүлээж буй өвчтөн алга" />
            ) : (
              <CardList label="Дараалал">
                {data.queue.map((q) => (
                  <li key={q.id}>
                    <div className="card-row">
                      <span className="card-title">
                        #{q.number} · {q.patient.name}
                      </span>
                      <span className="card-meta">{waited(q.arrivedAt)} мин</span>
                    </div>
                  </li>
                ))}
              </CardList>
            )}
          </DashSection>
          <DashSection title="Төлбөр хүлээж буй" href="/erp/payments" count={data.awaitingPayment.length}>
            {data.awaitingPayment.length === 0 ? (
              <EmptyState title="Бүх үзлэг POS-д орсон" />
            ) : (
              <CardList label="Төлбөр хүлээж буй">
                {data.awaitingPayment.slice(0, 5).map((a) => (
                  <li key={a.id} className="status-accent-pending">
                    <div className="card-row">
                      <span className="card-title">{a.patient.name}</span>
                      <span className="card-meta">
                        {a.date === data.date ? a.startTime : a.date}
                      </span>
                    </div>
                    <div className="card-meta">{a.doctor.name}</div>
                    <div className="card-actions">
                      <Link className="erp-primary" href={`/erp/payments?visit=${a.id}&patient=${a.patientId}`}>
                        POS-д оруулах
                      </Link>
                    </div>
                  </li>
                ))}
              </CardList>
            )}
          </DashSection>
          <DashSection title="Давтан цаг өгөх" count={data.needsRepeat.length}>
            {data.needsRepeat.length === 0 ? (
              <EmptyState title="Давтан цаг шаардлагатай өвчтөн алга" />
            ) : (
              <CardList label="Давтан цаг өгөх">
                {data.needsRepeat.map((a) => (
                  <li key={a.id}>
                    <div className="card-row">
                      <span className="card-title">{a.patient.name}</span>
                      <span className="card-meta">{a.doctor.name}</span>
                    </div>
                    <div className="card-actions">
                      <Link
                        className="erp-secondary"
                        href={`/erp/appointments?new=repeat&patient=${a.patient.id}&doctor=${a.doctorId}&repeat=${a.id}`}
                      >
                        Давтан цаг
                      </Link>
                    </div>
                  </li>
                ))}
              </CardList>
            )}
          </DashSection>
          <DashSection title="Маргаашийн цагууд" count={data.tomorrow.length}>
            {data.tomorrow.length === 0 ? (
              <EmptyState title="Маргааш цаг алга" />
            ) : (
              <CardList label="Маргаашийн цагууд">
                {data.tomorrow.map((a) => (
                  <li key={a.id}>
                    <a className="card-row" href={telHref(a.patient.phone)} aria-label={`${a.patient.name} руу залгах`}>
                      <span className="card-title">
                        {a.startTime} · {a.patient.name}
                      </span>
                      <span className="card-meta">
                        <Phone size={14} aria-hidden="true" /> {a.patient.phone}
                      </span>
                    </a>
                  </li>
                ))}
              </CardList>
            )}
          </DashSection>
          <DashSection title="Миний касс" href="/erp/payments">
            <div className="kpi-card">
              <span>{data.cash.open ? "Ээлж нээлттэй" : "Ээлж хаалттай"}</span>
              <strong>{money(data.cash.collectedToday)}</strong>
              <small>
                {data.cash.byMethod.length
                  ? data.cash.byMethod.map((m) => `${m.name}: ${money(m.amount)}`).join(" · ")
                  : "Өнөөдөр төлбөр аваагүй"}
              </small>
            </div>
          </DashSection>
        </div>
      </div>
      <BottomSheet
        open={Boolean(cancelling)}
        title="Цаг цуцлах"
        onClose={() => setCancelling(null)}
        footer={
          <>
            <button type="button" className="erp-secondary" onClick={() => setCancelling(null)}>
              Болих
            </button>
            <button
              type="button"
              className="erp-primary"
              disabled={!cancelling || busy === cancelling.id || reason.trim().length < 3}
              onClick={() =>
                cancelling &&
                act(cancelling.id, () =>
                  api(`/api/erp/appointments/${cancelling.id}`, "PATCH", { status: "CANCELLED", note: reason.trim() }),
                ).then(() => {
                  setCancelling(null);
                  setReason("");
                })
              }
            >
              Цуцлах
            </button>
          </>
        }
      >
        <p>
          {cancelling?.startTime} · {cancelling?.patient.name}
        </p>
        <label className="form-field">
          Шалтгаан
          <textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} />
        </label>
      </BottomSheet>
    </div>
  );
}
