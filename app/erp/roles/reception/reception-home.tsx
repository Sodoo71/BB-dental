"use client";

import { useState } from "react";
import Link from "next/link";
import {
  CalendarCheck,
  CalendarClock,
  CalendarPlus,
  CreditCard,
  Hourglass,
  Phone,
  Receipt,
  Search,
  Users,
  Zap,
} from "lucide-react";
import { methodNames, money, statusNames, today } from "@/lib/domain";
import { api, Feedback, LoadingSkeleton, useResource } from "../../ui";
import { canVisitSection, useUser } from "../../shell";
import BottomSheet from "../../shared/bottom-sheet";
import RowMenu from "../../shared/row-menu";
import { ChipRow, EmptyState, telHref } from "../../shared/mobile-kit";
import { ProgressCard, StatTile } from "../../shared/finance-kit";
import { greeting } from "@/lib/greeting";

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
  const [query, setQuery] = useState("");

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
  const needle = query.trim().toLowerCase();
  const list = data.appointments.filter(
    (a) =>
      (doctor === "all" || a.doctorId === doctor) &&
      (!needle || `${a.patient.name} ${a.patient.phone} ${a.serviceName}`.toLowerCase().includes(needle)),
  );
  const unpaid = new Set(data.awaitingPayment.map((a) => a.id));
  const completed = data.appointments.filter((a) => a.status === "COMPLETED").length;

  return (
    <div className="role-dash fx">
      <div className="fx-greeting">
        <div>
          <h1>{greeting(user.name)}</h1>
          <p>{today()} · Өнөөдрийн цаг, дараалал, төлбөр</p>
        </div>
        <div className="fx-buttons">
          <Link href="/erp/appointments?new=appointment" className="erp-primary">
            <CalendarPlus size={17} aria-hidden="true" /> Шинэ цаг
          </Link>
          <Link href="/erp/appointments?new=walkin" className="erp-secondary">
            <Zap size={17} aria-hidden="true" /> Шуурхай цаг
          </Link>
        </div>
      </div>
      {actionError && <Feedback>{actionError}</Feedback>}

      <div className="fx-top">
        <section className="fx-card fx-balance" aria-label="Миний касс">
          <h3>Миний касс</h3>
          <strong className="fx-hero">{money(data.cash.collectedToday)}</strong>
          <span className="trend">
            <b className={data.cash.open ? "is-up" : "is-down"}>{data.cash.open ? "Ээлж нээлттэй" : "Ээлж хаалттай"}</b> өнөөдөр хүлээн авсан
          </span>
          <div className="fx-buttons">
            {canVisitSection(user, "payments") && (
              <Link href="/erp/payments" className="erp-primary">
                <CreditCard size={16} aria-hidden="true" /> POS
              </Link>
            )}
            {canVisitSection(user, "transactions") && (
              <Link href="/erp/transactions" className="erp-secondary">
                <Receipt size={16} aria-hidden="true" /> Гүйлгээ
              </Link>
            )}
          </div>
          {data.cash.byMethod.length ? (
            <dl className="fx-wallets">
              {data.cash.byMethod.map((m) => (
                <div key={m.name}>
                  <dt>{methodNames[m.name] || m.name}</dt>
                  <dd>{money(m.amount)}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="fx-note">Өнөөдөр төлбөр аваагүй байна.</p>
          )}
        </section>

        <section className="fx-card fx-tiles" aria-label="Өнөөдрийн үзүүлэлт">
          <StatTile featured label="Өнөөдрийн цаг" value={data.kpis.today} hint={`${completed} дууссан`} icon={CalendarCheck} href="/erp/appointments" />
          <StatTile label="Баталгаажуулаагүй" value={data.kpis.unconfirmed} hint="Залгаж лавлах" warn={data.kpis.unconfirmed > 0} icon={CalendarClock} href="/erp/appointments?status=PENDING" />
          <StatTile label="Хүлээж буй" value={data.kpis.waiting} hint="Дараалалд" icon={Users} href="/erp/queue" />
          <StatTile label="Төлбөр хүлээж буй" value={data.kpis.awaitingPayment} hint="Сүүлийн 30 хоног" warn={data.kpis.awaitingPayment > 0} icon={Hourglass} href="/erp/payments" />
        </section>

        <section className="fx-card" aria-label="Дараалал">
          <header>
            <h3>Дараалал</h3>
            <Link href="/erp/queue">Бүгд</Link>
          </header>
          {data.queue.length === 0 ? (
            <EmptyState title="Хүлээж буй өвчтөн алга" />
          ) : (
            <ol className="fx-list">
              {data.queue.slice(0, 6).map((q) => (
                <li key={q.id}>
                  <span className="fx-number">{q.number}</span>
                  <strong>{q.patient.name}</strong>
                  <small>{waited(q.arrivedAt)} мин</small>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      <div className="fx-bottom">
        <div>
          <ProgressCard title="Өнөөдрийн явц" done={completed} total={data.kpis.today} unit="үзлэг дууссан" />
          <section className="fx-card" aria-label="Төлбөр хүлээж буй">
            <header>
              <h3>Төлбөр хүлээж буй</h3>
              <Link href="/erp/payments">Бүгд</Link>
            </header>
            {data.awaitingPayment.length === 0 ? (
              <EmptyState title="Төлбөр хүлээсэн үзлэг алга" />
            ) : (
              <ul className="fx-list">
                {data.awaitingPayment.slice(0, 5).map((a) => (
                  <li key={a.id}>
                    <strong>
                      {a.patient.name}
                      <small>
                        {a.date === data.date ? a.startTime : a.date} · {a.doctor.name}
                      </small>
                    </strong>
                    <Link className="erp-secondary" href={`/erp/payments?visit=${a.id}&patient=${a.patientId}`} aria-label={`${a.patient.name} — төлбөр авах`}>
                      Төлбөр авах
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
          {data.needsRepeat.length > 0 && (
            <section className="fx-card" aria-label="Давтан цаг өгөх">
              <h3>Давтан цаг өгөх</h3>
              <ul className="fx-list">
                {data.needsRepeat.map((a) => (
                  <li key={a.id}>
                    <strong>
                      {a.patient.name}
                      <small>{a.doctor.name}</small>
                    </strong>
                    <Link
                      className="erp-secondary"
                      href={`/erp/appointments?new=repeat&patient=${a.patient.id}&doctor=${a.doctorId}&repeat=${a.id}`}
                    >
                      Давтан цаг
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section className="fx-card" aria-label="Маргаашийн цагууд">
            <header>
              <h3>Маргаашийн цагууд</h3>
              <small>{data.tomorrow.length} цаг</small>
            </header>
            {data.tomorrow.length === 0 ? (
              <EmptyState title="Маргааш цаг алга" />
            ) : (
              <ul className="fx-list">
                {data.tomorrow.map((a) => (
                  <li key={a.id}>
                    <span className="fx-number">{a.startTime}</span>
                    <strong>
                      {a.patient.name}
                      <small>{a.doctor.name}</small>
                    </strong>
                    <a className="fx-call" href={telHref(a.patient.phone)} aria-label={`${a.patient.name} руу залгах, ${a.patient.phone}`} title={a.patient.phone}>
                      <Phone size={16} aria-hidden="true" />
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
        <section className="fx-card fx-recent" aria-label="Өнөөдрийн цагууд">
          <header>
            <h3>Өнөөдрийн цагууд</h3>
            <div className="fx-search">
              <Search size={16} aria-hidden="true" />
              <input type="search" aria-label="Өнөөдрийн цагаас хайх" placeholder="Нэр, утас" value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
            <Link href="/erp/appointments">Бүгд</Link>
          </header>
          {doctors.length > 1 && (
            <ChipRow
              label="Эмчээр шүүх"
              value={doctor}
              onChange={setDoctor}
              options={[["all", "Бүх эмч"], ...doctors] as [string, string][]}
            />
          )}
          {list.length === 0 ? (
            <EmptyState
              title={data.appointments.length ? "Илэрц олдсонгүй" : "Өнөөдөр цаг алга"}
              text={data.appointments.length ? "Хайлт эсвэл эмчийн шүүлтээ өөрчилнө үү." : "Шинэ цаг үүсгэх эсвэл цаггүй ирсэн өвчтөнийг бүртгэнэ үү."}
            />
          ) : (
            <table className="fx-table">
              <thead>
                <tr>
                  <th scope="col">Цаг</th>
                  <th scope="col">Өвчтөн</th>
                  <th scope="col">Үйлчилгээ</th>
                  <th scope="col">Төлөв</th>
                  <th scope="col">
                    <span className="sr-only">Үйлдэл</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {list.map((a) => {
                  const open = ["PENDING", "CONFIRMED"].includes(a.status);
                  return (
                    <tr key={a.id}>
                      <td data-label="Цаг" className="is-number">{a.startTime}</td>
                      <td data-label="Өвчтөн">
                        <strong>{a.patient.name}</strong>
                        <small>{a.patient.phone}</small>
                      </td>
                      <td data-label="Үйлчилгээ" title={a.note || undefined}>
                        {a.serviceName}
                        <small>{a.doctor.name}</small>
                      </td>
                      <td data-label="Төлөв">
                        <span className={`fx-status status-${a.status.toLowerCase()}`}>{statusNames[a.status]}</span>
                      </td>
                      <td className="fx-actions">
                        {open && !a.queueEntry && (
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
                        {unpaid.has(a.id) && (
                          <Link className="erp-secondary" href={`/erp/payments?visit=${a.id}&patient=${a.patientId}`}>
                            Төлбөр авах
                          </Link>
                        )}
                        {open && (
                          <RowMenu label={a.patient.name}>
                            {a.status === "PENDING" && (
                              <button
                                type="button"
                                disabled={busy === a.id}
                                onClick={() => act(a.id, () => api(`/api/erp/appointments/${a.id}`, "PATCH", { status: "CONFIRMED" }))}
                              >
                                Баталгаажуулах
                              </button>
                            )}
                            <Link href={`/erp/appointments?reschedule=${a.id}`}>Цаг шилжүүлэх</Link>
                            <button type="button" onClick={() => setCancelling(a)}>
                              Цуцлах
                            </button>
                          </RowMenu>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>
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
