"use client";
import { serviceLabel } from "@/lib/booking-rules";
import Link from "next/link";
import { Feedback, LoadingSkeleton, useResource } from "../../ui";
import { clinicTimestamp, money } from "@/lib/domain";
import { receptionActionNames } from "@/lib/reception-domain";
import { WaitingTime } from "./reception-common";
import { type Queue, type Report } from "./reception-types";
export function DashboardOperations({
  report,
  queue,
  version,
  onPatient,
}: {
  report: Report;
  queue: Queue[];
  version: number;
  onPatient: (id: string) => void;
}) {
  const notifications = useResource<{
    events: { id: string; action: string; createdAt: string }[];
    readAt: string | null;
  }>("/api/reception/notifications", version);
  const waiting = queue.filter((q) => ["WAITING", "CALLED"].includes(q.status));
  const pending = report.appointments.filter((a) => a.status === "PENDING");
  return (
    <div className="dashboard-operations">
      <section className="reception-panel">
        <div className="reception-section-title">
          <h2>Хүлээж буй өвчтөнүүд</h2>
          <Link href="/erp/queue">Дараалал нээх</Link>
        </div>
        {waiting.length ? (
          waiting.slice(0, 6).map((q) => (
            <div className="operational-row" key={q.id}>
              <div>
                <button
                  className="reception-link"
                  onClick={() => onPatient(q.patientId!)}
                >
                  #{q.number} · {q.patient?.name}
                </button>
                <small>
                  {q.doctor?.name} ·{" "}
                  {q.appointment ? serviceLabel(q.appointment.service) : "Цаггүй үзлэг"}
                </small>
              </div>
              <WaitingTime arrivedAt={q.arrivedAt} />
            </div>
          ))
        ) : (
          <p>Одоогоор хүлээж буй өвчтөн алга.</p>
        )}
      </section>
      <section className="reception-panel">
        <h2>Эмч нарын өнөөдрийн хуваарь</h2>
        {report.doctorStatus.map((d) => (
          <div className="operational-row" key={d.id}>
            <div>
              <strong>{d.name}</strong>
              <small>
                {d.hours}
                {d.nextTime ? ` · Дараагийн захиалга ${d.nextTime}` : ""}
              </small>
            </div>
            <span className="reception-status">{d.status}</span>
          </div>
        ))}
        {!report.doctorStatus.length && <p>Идэвхтэй эмч бүртгээгүй.</p>}
      </section>
      <section className="reception-panel">
        <div className="reception-section-title">
          <h2>Баталгаажуулах захиалга · {pending.length}</h2>
          <Link href="/erp/appointments">Захиалга нээх</Link>
        </div>
        {pending.slice(0, 5).map((a) => (
          <p key={a.id}>
            {a.startTime} · {a.patient?.name} · {a.doctor?.name}
          </p>
        ))}
        {!pending.length && <p>Өнөөдрийн захиалгууд баталгаажсан.</p>}
        {report.statistics.outstanding > 0 && (
          <p className="reception-alert">
            <Link href="/erp/receivables">
              Төлөгдөөгүй төлбөр: {money(report.statistics.outstanding)}
            </Link>
          </p>
        )}
      </section>
      <section className="reception-panel">
        <div className="reception-section-title">
          <h2>Анхаарах мэдээлэл</h2>
          <Link href="/erp/notifications">Бүгдийг харах</Link>
        </div>
        {notifications.error ? (
          <Feedback retry={notifications.retry}>{notifications.error}</Feedback>
        ) : notifications.loading ? (
          <LoadingSkeleton />
        ) : (
          (notifications.data?.events ?? [])
            .filter(
              (e) =>
                !notifications.data?.readAt ||
                e.createdAt > notifications.data.readAt,
            )
            .slice(0, 4)
            .map((e) => (
              <div className="operational-row" key={e.id}>
                <strong>
                  {receptionActionNames[e.action] || "Мэдээлэл шинэчлэгдсэн"}
                </strong>
                <small>{clinicTimestamp(e.createdAt)}</small>
              </div>
            ))
        )}
        {notifications.data &&
          !notifications.data.events.some(
            (e) =>
              !notifications.data?.readAt ||
              e.createdAt > notifications.data.readAt,
          ) && <p>Шинэ мэдэгдэл алга.</p>}
      </section>
    </div>
  );
}
