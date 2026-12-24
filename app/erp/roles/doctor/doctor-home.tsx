"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, CalendarPlus, Clock, FileText, Stethoscope, Users } from "lucide-react";
import { statusNames, today } from "@/lib/domain";
import { leaveKindNames, leaveStatusNames } from "@/lib/work-schedule";
import { api, Feedback, LoadingSkeleton, Modal, useResource } from "../../ui";
import { useUser } from "../../shell";
import BottomSheet from "../../shared/bottom-sheet";
import { TreatmentFormModal } from "../../shared/treatment-form";
import type { Options } from "../../shared/workspace-config";
import "../../shared/work-form.css";
import {
  CardList,
  DashSection,
  EmptyState,
  KpiCard,
  KpiScroller,
  QuickActions,
} from "../../shared/mobile-kit";

type PatientCard = {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
  status: string;
  note: string;
  serviceName: string;
  queueStatus: string | null;
  patient: { id: string; name: string; phone: string; age: number | null; returning: boolean; alerts: string[] };
};
type Home = {
  date: string;
  next: (PatientCard & { minutesUntil: number }) | null;
  current: PatientCard | null;
  kpis: { today: number; seen: number; remaining: number; unconfirmed: number };
  patients: PatientCard[];
  pending: { id: string; date: string; startTime: string; serviceName: string; patient: { name: string } }[];
  load: { date: string; count: number }[];
  transfers: { id: string; createdAt: string; reason: string; patient: { id: string; name: string }; sourceDoctor: { name: string } }[];
  leaves: { id: string; date: string; kind: string; status: string; startTime: string; endTime: string }[];
  monthSeen: number;
};

const DONE = "Үзлэг дууслаа. Төлбөр ресепшний жагсаалтад орлоо.";
const WEEKDAYS = ["Ня", "Да", "Мя", "Лх", "Пү", "Ба", "Бя"];

/** The booked service, when there is one, starts the treatment form. */
function bookedService(options: Options, name: string) {
  const service = options.services.find((s) => s.name === name);
  return service ? { serviceId: service.id, amount: service.price || 0 } : {};
}

/**
 * Doctor dashboard (mobile-first). Own appointments and patients only; the
 * server never sends revenue, cash or other doctors' patients.
 */
export default function DoctorHome() {
  const user = useUser();
  const [version, setVersion] = useState(0);
  const { data, error, loading, retry } = useResource<Home>("/api/erp/doctor-home", version);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [actionError, setActionError] = useState("");
  const options = useResource<Options>("/api/erp/options");
  const [treating, setTreating] = useState<PatientCard | null>(null);
  const [finish, setFinish] = useState(true);
  const [cancelling, setCancelling] = useState<Home["pending"][number] | null>(null);
  const [reason, setReason] = useState("");

  async function act(id: string, run: () => Promise<unknown>, done?: string) {
    setBusy(id);
    setActionError("");
    setMessage("");
    try {
      await run();
      if (done) setMessage(done);
      setVersion((v) => v + 1);
    } catch (e) {
      setActionError((e as Error).message);
    } finally {
      setBusy("");
    }
  }

  if (error) return <Feedback retry={retry}>{error}</Feedback>;
  if (loading || !data) return <LoadingSkeleton />;
  const current = data.current;
  const maxLoad = Math.max(1, ...data.load.map((d) => d.count));

  return (
    <div className="role-dash">
      <div className="role-dash-greeting">
        <h1>Сайн байна уу, {user.name}</h1>
        <p>{today()} · Эмч</p>
      </div>
      {data.next ? (
        <Link href={`/erp/patients?patient=${data.next.patient.id}`} className="next-patient-banner">
          <span>
            Дараагийн өвчтөн <strong>{data.next.startTime}</strong> — {data.next.patient.name}
          </span>
          <span>{data.next.minutesUntil} минутын дараа</span>
        </Link>
      ) : (
        <p className="next-patient-banner" role="status">
          Өнөөдөр дараагийн цаг алга.
        </p>
      )}
      <KpiScroller label="Өнөөдрийн үзүүлэлт">
        <KpiCard label="Өнөөдрийн цаг" value={data.kpis.today} href="/erp/calendar" />
        <KpiCard label="Үзсэн" value={data.kpis.seen} tone="ok" />
        <KpiCard label="Үлдсэн" value={data.kpis.remaining} />
        <KpiCard label="Баталгаажуулаагүй" value={data.kpis.unconfirmed} tone={data.kpis.unconfirmed ? "warn" : undefined} href="/erp/calendar" />
      </KpiScroller>
      {actionError && <Feedback>{actionError}</Feedback>}
      {message && (
        <p className="reception-success" role="status">
          {message}
        </p>
      )}
      {current && (
        <section className="current-patient" aria-label="Одоогийн өвчтөн">
          <span className="tag-chip">
            Одоогийн өвчтөн · {current.startTime}–{current.endTime}
          </span>
          <h2>{current.patient.name}</h2>
          <p className="card-meta">
            {current.patient.age !== null ? `${current.patient.age} настай · ` : ""}
            {current.patient.returning ? "Давтан" : "Анх ирж буй"} · {current.serviceName}
          </p>
          {current.note && <p>Гомдол: {current.note}</p>}
          {current.patient.alerts.map((a) => (
            <span key={a} className="alert-chip">
              <AlertTriangle size={13} aria-hidden="true" /> {a}
            </span>
          ))}
          <div className="card-actions">
            <Link className="erp-secondary" href={`/erp/patients?patient=${current.patient.id}`}>
              <FileText size={16} aria-hidden="true" /> Карт нээх
            </Link>
            <button type="button" className="erp-primary" disabled={!options.data} onClick={() => { setMessage(""); setFinish(true); setTreating(current); }}>
              <Stethoscope size={16} aria-hidden="true" /> Эмчилгээ бүртгэх
            </button>
            <button
              type="button"
              className="erp-secondary"
              disabled={busy === current.id || !["ARRIVED", "CONFIRMED"].includes(current.status)}
              onClick={() =>
                act(
                  current.id,
                  () => api(`/api/erp/appointments/${current.id}`, "PATCH", { status: "COMPLETED" }),
                  DONE,
                )
              }
            >
              Эмчилгээгүй дуусгах
            </button>
          </div>
          <details>
            <summary>Ресепшн рүү дохио</summary>
            <div className="btn-row">
              {(
                [
                  ["CALL_NEXT", "🚪 Дараагийн өвчтөн"],
                  ["XRAY_REQUEST", "📷 Рентген"],
                  ["DELAY_15", "⏳ 15 мин сунах"],
                  ["HANDOFF_INVOICE", "🧾 Төлбөрт илгээх"],
                ] as const
              ).map(([type, label]) => (
                <button
                  key={type}
                  type="button"
                  className="erp-secondary"
                  disabled={busy === type}
                  onClick={() =>
                    act(
                      type,
                      () =>
                        api("/api/erp/intercom", "POST", {
                          type,
                          patientId: current.patient.id,
                          ...(type === "HANDOFF_INVOICE" ? { appointmentId: current.id } : {}),
                        }),
                      "Дохио илгээлээ.",
                    )
                  }
                >
                  {label}
                </button>
              ))}
            </div>
          </details>
        </section>
      )}
      <QuickActions>
        <Link href="/erp/calendar">
          <Clock size={22} aria-hidden="true" /> Миний цагууд
        </Link>
        <Link href="/erp/patients">
          <Users size={22} aria-hidden="true" /> Өвчтөн
        </Link>
        <Link href="/erp/treatments?new=1">
          <Stethoscope size={22} aria-hidden="true" /> Эмчилгээ бүртгэх
        </Link>
        <Link href="/erp/schedules">
          <CalendarPlus size={22} aria-hidden="true" /> Ажлын цаг
        </Link>
      </QuickActions>
      <div className="role-dash-columns">
        <div>
          <DashSection title="Өнөөдрийн өвчтөнүүд" href="/erp/calendar" count={data.patients.length}>
            {data.patients.length === 0 ? (
              <EmptyState title="Өнөөдөр үзлэг алга" />
            ) : (
              <CardList label="Өнөөдрийн өвчтөнүүд">
                {data.patients.map((p) => (
                  <li key={p.id} className={`status-accent-${p.status.toLowerCase()}`}>
                    <Link href={`/erp/patients?patient=${p.patient.id}`} className="card-row">
                      <span className="card-title">
                        {p.startTime} · {p.patient.name}
                      </span>
                      <span className="tag-chip">{statusNames[p.status]}</span>
                    </Link>
                    <div className="card-meta">
                      {p.patient.age !== null ? `${p.patient.age} нас · ` : ""}
                      {p.patient.returning ? "Давтан" : "Анх ирж буй"} · {p.serviceName}
                    </div>
                    {p.note && <div className="card-meta">Гомдол: {p.note}</div>}
                    {p.patient.alerts.map((a) => (
                      <span key={a} className="alert-chip">
                        <AlertTriangle size={13} aria-hidden="true" /> {a}
                      </span>
                    ))}
                    {p.status === "PENDING" && (
                      <div className="card-actions">
                        <button
                          type="button"
                          className="erp-primary"
                          disabled={busy === p.id}
                          onClick={() => act(p.id, () => api(`/api/erp/appointments/${p.id}`, "PATCH", { status: "CONFIRMED" }), "Цаг баталгаажлаа.")}
                        >
                          Баталгаажуулах
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </CardList>
            )}
          </DashSection>
        </div>
        <div>
          <DashSection title="Баталгаажуулах хүлээж буй" href="/erp/calendar" count={data.pending.length}>
            {data.pending.length === 0 ? (
              <EmptyState title="Баталгаажуулах цаг алга" />
            ) : (
              <CardList label="Баталгаажуулах хүлээж буй">
                {data.pending.map((a) => (
                  <li key={a.id} className="status-accent-pending">
                    <div className="card-row">
                      <span className="card-title">{a.patient.name}</span>
                      <span className="card-meta">
                        {a.date} {a.startTime}
                      </span>
                    </div>
                    <div className="card-actions">
                      <button
                        type="button"
                        className="erp-primary"
                        disabled={busy === a.id}
                        onClick={() => act(a.id, () => api(`/api/erp/appointments/${a.id}`, "PATCH", { status: "CONFIRMED" }), "Цаг баталгаажлаа.")}
                      >
                        Баталгаажуулах
                      </button>
                      <button
                        type="button"
                        className="erp-secondary"
                        disabled={busy === a.id}
                        onClick={() => { setReason(""); setCancelling(a); }}
                      >
                        Цуцлах
                      </button>
                    </div>
                  </li>
                ))}
              </CardList>
            )}
          </DashSection>
          <DashSection title="Ирэх 7 хоногийн ачаалал">
            <div className="load-bars" role="img" aria-label={data.load.map((d) => `${d.date}: ${d.count}`).join(", ")}>
              {data.load.map((d) => (
                <div key={d.date} title={`${d.date}: ${d.count} цаг`}>
                  <span>{d.count}</span>
                  <span className="bar" style={{ height: `${(d.count / maxLoad) * 80}px` }} />
                  <span>{WEEKDAYS[new Date(`${d.date}T12:00:00Z`).getUTCDay()]}</span>
                </div>
              ))}
            </div>
          </DashSection>
          <DashSection title="Шилжүүлгээр ирсэн" count={data.transfers.length}>
            {data.transfers.length === 0 ? (
              <EmptyState title="Шилжүүлэг алга" />
            ) : (
              <CardList label="Шилжүүлгээр ирсэн">
                {data.transfers.map((t) => (
                  <li key={t.id}>
                    <Link href={`/erp/patients?patient=${t.patient.id}`} className="card-row">
                      <span className="card-title">{t.patient.name}</span>
                      <span className="card-meta">{t.sourceDoctor.name}-аас</span>
                    </Link>
                    {t.reason && <div className="card-meta">{t.reason}</div>}
                  </li>
                ))}
              </CardList>
            )}
          </DashSection>
          <DashSection title="Чөлөөний төлөв" href="/erp/schedules">
            {data.leaves.length === 0 ? (
              <EmptyState title="Ирэх чөлөө алга" />
            ) : (
              <CardList label="Чөлөөний төлөв">
                {data.leaves.map((l) => (
                  <li key={l.id} className={l.status === "PENDING" ? "status-accent-pending" : "status-accent-confirmed"}>
                    <div className="card-row">
                      <span className="card-title">
                        {l.date} · {leaveKindNames[l.kind] || l.kind}
                      </span>
                      <span className="tag-chip">{leaveStatusNames[l.status] || l.status}</span>
                    </div>
                  </li>
                ))}
              </CardList>
            )}
          </DashSection>
          <KpiCard label="Энэ сард үзсэн өвчтөн" value={data.monthSeen} />
        </div>
      </div>
      {treating && options.data && (
        <Modal title={`Эмчилгээ · ${treating.patient.name}`} onClose={() => setTreating(null)}>
          {treating.patient.alerts.map((a) => (
            <span key={a} className="alert-chip">
              <AlertTriangle size={13} aria-hidden="true" /> {a}
            </span>
          ))}
          <label className="treat-finish">
            <input type="checkbox" checked={finish} onChange={(e) => setFinish(e.target.checked)} />
            Энэ эмчилгээгээр үзлэг дуусна
          </label>
          <TreatmentFormModal
            options={options.data}
            doctorId={user.doctorId}
            known={["patientId", "doctorId", "date"]}
            initial={{
              patientId: treating.patient.id,
              doctorId: user.doctorId,
              appointmentId: treating.id,
              date: treating.date,
              ...bookedService(options.data, treating.serviceName),
            }}
            submitLabel={finish ? "Хадгалаад үзлэг дуусгах" : "Хадгалах"}
            onCancel={() => setTreating(null)}
            onSaved={async () => {
              const visit = treating;
              setTreating(null);
              if (finish)
                await act(visit.id, () => api(`/api/erp/appointments/${visit.id}`, "PATCH", { status: "COMPLETED" }), DONE);
              else setMessage("Эмчилгээ хадгалагдлаа. Дараагийн эмчилгээгээ нэмж болно.");
            }}
          />
        </Modal>
      )}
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
              onClick={() => {
                const a = cancelling!;
                setCancelling(null);
                void act(a.id, () => api(`/api/erp/appointments/${a.id}`, "PATCH", { status: "CANCELLED", note: reason.trim() }), "Цаг цуцлагдлаа.");
              }}
            >
              Цаг цуцлах
            </button>
          </>
        }
      >
        <div className="wf">
          <p className="wf-hint">
            {cancelling?.patient.name} · {cancelling?.date} {cancelling?.startTime}. Цуцалсан цагийг буцаах боломжгүй.
          </p>
          <section>
            <label htmlFor="doctor-cancel-reason">Шалтгаан</label>
            <textarea id="doctor-cancel-reason" rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
          </section>
        </div>
      </BottomSheet>
    </div>
  );
}
