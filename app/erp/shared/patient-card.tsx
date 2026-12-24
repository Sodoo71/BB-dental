"use client";
import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  CalendarDays,
  CalendarPlus,
  Check,
  Download,
  NotebookPen,
  Plus,
  Stethoscope,
} from "lucide-react";
import { option } from "./workspace-config";
import { useUser } from "../shell";
import { api, Badge, Empty, EntityForm, Money, useMessage, useModalGuard, type Entity } from "../ui";
import ToothArch from "../../components/tooth-arch";
import { patientAge } from "@/lib/patient-demographics";
import { serviceLabel } from "@/lib/booking-rules";
import { clinicTimestamp, money, roleNames, today } from "@/lib/domain";
import { CONDITION_COLORS, toothName, treatmentCondition, type SurfaceCondition } from "@/lib/odontogram";
import { DateBlock, PatientHead, PatientTabs } from "./patient-parts";

const genders: Record<string, string> = { MALE: "Эрэгтэй", FEMALE: "Эмэгтэй", OTHER: "Бусад" };
type Tab = "record" | "info" | "history" | "next" | "payments" | "notes";

export function PatientCard({
  patient,
  onRepeat,
  onTreatment,
}: {
  patient: Entity;
  onRepeat: (a: Entity) => void;
  onTreatment: (tooth?: number) => void;
}) {
  const user = useUser();
  const [notes, setNotes] = useState(patient.notes || []);
  const [transfers, setTransfers] = useState(patient.transfers || []);
  const [noteText, setNoteText] = useState("");
  const [noteBusy, setNoteBusy] = useState(false);
  useModalGuard(noteBusy);
  const [cardError, setCardError] = useState("");
  const [cardMessage, setCardMessage] = useMessage();
  const [transferDoctors, setTransferDoctors] = useState<Entity[]>([]);
  const [transferOpen, setTransferOpen] = useState(false);
  const [tab, setTab] = useState<Tab>("record");

  const treatments = useMemo(() => patient.treatments || [], [patient.treatments]);
  const appointments = patient.appointments || [];
  const payments = (patient.payments || []).filter((p) => !p.voidedAt);
  const upcoming = appointments
    .filter((a) => (a.date || "") >= today() && ["PENDING", "CONFIRMED"].includes(a.status || ""))
    .sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`));
  // Treatments arrive newest first, so the first record per tooth is its current condition.
  const conditions = useMemo(() => {
    const result: Partial<Record<number, SurfaceCondition>> = {};
    for (const t of treatments) if (t.tooth) result[Number(t.tooth)] ??= treatmentCondition(t);
    return result;
  }, [treatments]);
  const latestTooth = Number(treatments.find((t) => t.tooth)?.tooth) || null;
  const [tooth, setTooth] = useState<number | null>(latestTooth);
  const [primary, setPrimary] = useState((latestTooth ?? 0) > 50);
  const shown = tooth ? treatments.filter((t) => Number(t.tooth) === tooth) : treatments;

  const age = patientAge(patient.birthDate || "");
  const treatmentTotal = treatments.reduce((s, t) => s + (t.amount || 0), 0);
  const paymentTotal = payments.reduce((s, p) => s + (p.amount || 0), 0);
  const diff = treatmentTotal - paymentTotal;
  const lastVisit = appointments[0];

  async function openTransfer() {
    try {
      const response = await api<{ items: Entity[] }>("/api/erp/transfer-options");
      setTransferDoctors(response.items);
      setTransferOpen(true);
      setCardError("");
    } catch (e) {
      setCardError((e as Error).message);
    }
  }

  return (
    <div className="patient-card pcard">
      <PatientHead
        name={patient.name || ""}
        meta={[
          patient.phone,
          age !== null ? `${age} настай` : "",
          genders[patient.gender || ""],
        ]}
        note={
          <>
            <NotebookPen size={16} aria-hidden="true" />
            <span>{notes[0]?.content || "Дотоод тэмдэглэл алга"}</span>
            <button type="button" onClick={() => setTab("notes")}>
              {notes.length ? "Нээх" : "Нэмэх"}
            </button>
          </>
        }
        actions={
          <>
            {user.role !== "DOCTOR" && lastVisit && (
              <button type="button" className="erp-secondary" onClick={() => onRepeat(lastVisit)}>
                <CalendarPlus size={16} aria-hidden="true" /> Давтан цаг
              </button>
            )}
            <a href={`/api/export/patient?id=${patient.id}`} className="erp-secondary">
              <Download size={16} aria-hidden="true" /> PDF карт
            </a>
            {user.role !== "RECEPTION" && (
              <button type="button" className="erp-primary" onClick={() => onTreatment(tooth ?? undefined)}>
                <Plus size={16} aria-hidden="true" /> Эмчилгээ бүртгэх
              </button>
            )}
          </>
        }
      />
      {patient.allergies && (
        <p className="pcard-allergy" role="note">
          <AlertTriangle size={16} aria-hidden="true" /> <strong>Харшил:</strong> {patient.allergies}
        </p>
      )}
      {cardError && (
        <div className="erp-alert" role="alert">
          {cardError}
        </div>
      )}
      {cardMessage && (
        <p className="card-success" role="status">
          {cardMessage}
        </p>
      )}
      <PatientTabs<Tab>
        value={tab}
        onChange={setTab}
        tabs={[
          ["record", "Шүдний карт"],
          ["info", "Өвчтөний мэдээлэл"],
          ["history", "Үзлэгийн түүх", appointments.length],
          ["next", "Дараагийн цаг", upcoming.length],
          ...(user.role !== "DOCTOR" ? ([["payments", "Төлбөр", payments.length]] as const) : []),
          ["notes", "Тэмдэглэл", notes.length],
        ]}
      />

      {tab === "record" && (
        <section className="pcard-panel" aria-label="Шүдний карт">
          <div className="pcard-service">
            <h3>Шүдний төрөл</h3>
            <div className="pcard-segment" role="group" aria-label="Шүдний төрөл сонгох">
              {(
                [
                  [false, "Байнгын"],
                  [true, "Сүүн"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={label}
                  type="button"
                  aria-pressed={primary === value}
                  onClick={() => {
                    if (primary === value) return;
                    setPrimary(value);
                    setTooth(null);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="pcard-record">
            <div className="pcard-chart">
              <h3>Одонтограм</h3>
              <ToothArch
                primary={primary}
                conditions={conditions}
                labels={CONDITION_COLORS}
                selected={tooth}
                onSelect={(n) => setTooth((current) => (current === n ? null : n))}
              />
              <ul className="pcard-legend" aria-label="Тэмдэглэгээний тайлбар">
                {(["caries", "restoration", "completed", "endodontic", "extracted"] as const).map((c) => (
                  <li key={c}>
                    <span className={`condition-${c}`} aria-hidden="true" />
                    {CONDITION_COLORS[c].label}
                  </li>
                ))}
              </ul>
            </div>
            <div className="pcard-timeline">
              <header>
                <h3>
                  {tooth && <span className="pcard-tooth">{tooth}</span>}
                  {tooth ? toothName(tooth) : "Бүх эмчилгээ"}
                </h3>
                {tooth ? (
                  <button type="button" onClick={() => setTooth(null)}>
                    Бүгдийг харах
                  </button>
                ) : (
                  <small>{treatments.length} бүртгэл</small>
                )}
              </header>
              {shown.length === 0 ? (
                <div className="pcard-empty" role="status">
                  <Stethoscope size={24} aria-hidden="true" />
                  <strong>{tooth ? "Энэ шүдэнд эмчилгээ бүртгэгдээгүй" : "Эмчилгээ бүртгэгдээгүй"}</strong>
                  {user.role !== "RECEPTION" && (
                    <button type="button" className="erp-secondary" onClick={() => onTreatment(tooth ?? undefined)}>
                      Эмчилгээ бүртгэх
                    </button>
                  )}
                </div>
              ) : (
                <ol>
                  {shown.map((t) => (
                    <li key={t.id}>
                      <article>
                        <DateBlock date={t.date || ""} />
                        <div className="pcard-entry">
                          <dl>
                            <div>
                              <dt>Онош</dt>
                              <dd>{t.diagnosis || "—"}</dd>
                            </div>
                            <div>
                              <dt>Эмчилгээ</dt>
                              <dd>{t.service?.name || t.procedure || "—"}</dd>
                            </div>
                            <div>
                              <dt>Эмч</dt>
                              <dd>{t.doctor?.name || "—"}</dd>
                            </div>
                          </dl>
                          {t.procedure && t.procedure !== t.service?.name && (
                            <p className="pcard-procedure">{t.procedure}</p>
                          )}
                          {t.note && (
                            <p className="pcard-note">
                              <NotebookPen size={15} aria-hidden="true" /> <span>{t.note}</span>
                            </p>
                          )}
                          <footer>
                            {!tooth && <span>{t.tooth ? `Шүд ${t.tooth}` : "Шүд заагаагүй"}</span>}
                            <strong>
                              <Money value={t.amount || 0} />
                            </strong>
                          </footer>
                        </div>
                        <span className="pcard-done">
                          <Check size={15} aria-hidden="true" /> Хийгдсэн
                        </span>
                      </article>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        </section>
      )}

      {tab === "info" && (
        <section className="pcard-panel" aria-label="Өвчтөний мэдээлэл">
          <dl className="pcard-info">
            {[
              ["Утас", patient.phone],
              ["Төрсөн огноо", patient.birthDate && `${patient.birthDate}${age !== null ? ` · ${age} настай` : ""}`],
              ["Хүйс", genders[patient.gender || ""]],
              ["Хаяг", patient.address],
              ["Харшил", patient.allergies],
              ["Өвчний түүх", patient.medicalHistory],
              ["Асран хамгаалагч", patient.guardianName],
              ["Асран хамгаалагчийн утас", patient.guardianPhone],
            ].map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd className={value ? undefined : "is-empty"}>{value || "Бүртгэлгүй"}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {(tab === "history" || tab === "next") && (
        <section className="pcard-panel" aria-label={tab === "next" ? "Дараагийн цаг" : "Үзлэгийн түүх"}>
          {!(tab === "next" ? upcoming : appointments).length ? (
            <Empty text={tab === "next" ? "Товлосон цаг алга." : "Үзлэгийн түүх бүртгэлгүй байна."} />
          ) : (
            <ul className="pcard-visits">
              {(tab === "next" ? upcoming : appointments).map((a) => (
                <li key={a.id}>
                  <DateBlock date={a.date || ""} />
                  <div className="pcard-visit-main">
                    <strong>{serviceLabel(a.service)}</strong>
                    <span>
                      {a.startTime}
                      {a.endTime ? `–${a.endTime}` : ""} · {a.doctor?.name}
                    </span>
                    {a.guardianName && (
                      <span>
                        Асран хамгаалагч: {a.guardianName} {a.guardianPhone && `(${a.guardianPhone})`}
                      </span>
                    )}
                    {a.note && <span>Зовиур: {a.note}</span>}
                  </div>
                  <Badge value={a.status || ""} />
                  {user.role !== "DOCTOR" && (
                    <button type="button" className="erp-secondary" onClick={() => onRepeat(a)}>
                      <CalendarDays size={15} aria-hidden="true" /> Давтан цаг
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {tab === "payments" && user.role !== "DOCTOR" && (
        <section className="pcard-panel" aria-label="Төлбөр">
          <dl className="pcard-balance">
            <div>
              <dt>Нийт эмчилгээ</dt>
              <dd>{money(treatmentTotal)}</dd>
            </div>
            <div>
              <dt>Нийт төлсөн</dt>
              <dd>{money(paymentTotal)}</dd>
            </div>
            <div className={diff > 0 ? "is-due" : "is-clear"}>
              <dt>{diff > 0 ? "Төлөгдөөгүй авлага" : diff < 0 ? "Илүү төлөлт" : "Тооцоо дууссан"}</dt>
              <dd>{money(Math.abs(diff))}</dd>
            </div>
          </dl>
          {!payments.length ? (
            <Empty text="Төлбөрийн баримт бүртгэгдээгүй байна." />
          ) : (
            <ul className="pcard-visits">
              {payments.map((p) => (
                <li key={p.id}>
                  <DateBlock date={p.date || ""} />
                  <div className="pcard-visit-main">
                    <strong>
                      <Money value={p.amount || 0} />
                    </strong>
                    {p.note && <span>{p.note}</span>}
                  </div>
                  {p.methodName ? <span className="erp-badge">{p.methodName}</span> : <Badge value={p.method || ""} />}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {tab === "notes" && (
        <section className="pcard-panel pcard-notes" aria-labelledby="internal-notes-title">
          <header>
            <h3 id="internal-notes-title">Эмнэлгийн дотоод тэмдэглэл</h3>
            {user.role !== "RECEPTION" && !transferOpen && (
              <button type="button" className="erp-secondary" onClick={openTransfer}>
                <ArrowUpRight size={15} aria-hidden="true" /> Эмчид шилжүүлэх
              </button>
            )}
          </header>
          {transferOpen && (
            <div className="pcard-transfer">
              <h4>Өвчтөнийг эмчид шилжүүлэх</h4>
              <p>Карт, эмчилгээний түүхийг хүлээн авах эмчид нээнэ.</p>
              <EntityForm
                fields={[
                  ...(user.role === "ADMIN"
                    ? [
                        {
                          key: "sourceDoctorId",
                          label: "Шилжүүлж буй эмч",
                          type: "select" as const,
                          required: true,
                          options: option(transferDoctors),
                        },
                      ]
                    : []),
                  {
                    key: "targetDoctorId",
                    label: "Хүлээн авах эмч",
                    type: "select",
                    required: true,
                    options: option(transferDoctors.filter((d) => d.id !== user.doctorId)),
                  },
                  { key: "reason", label: "Шилжүүлэх шалтгаан", type: "textarea", required: true },
                ]}
                initial={{ sourceDoctorId: user.doctorId || appointments[0]?.doctorId }}
                onCancel={() => setTransferOpen(false)}
                submitLabel="Шилжүүлэх"
                onSubmit={async (data) => {
                  await api("/api/erp/transfers", "POST", {
                    ...data,
                    sourceDoctorId: user.doctorId || data.sourceDoctorId,
                    patientId: patient.id,
                  });
                  const updated = await api<Entity>(`/api/erp/patients/${patient.id}`);
                  setTransfers(updated.transfers || []);
                  setTransferOpen(false);
                  setCardMessage("Өвчтөний карт хүлээн авах эмчид нээгдлээ.");
                }}
              />
            </div>
          )}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setNoteBusy(true);
              setCardError("");
              try {
                await api("/api/erp/patient-notes", "POST", { patientId: patient.id, content: noteText });
                const updated = await api<Entity>(`/api/erp/patients/${patient.id}`);
                setNotes(updated.notes || []);
                setNoteText("");
                setCardMessage("Тэмдэглэл карт дээр хадгалагдлаа.");
              } catch (e) {
                setCardError((e as Error).message);
              } finally {
                setNoteBusy(false);
              }
            }}
          >
            <label htmlFor="patient-note">Шинэ тэмдэглэл нэмэх</label>
            <textarea
              id="patient-note"
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              maxLength={10000}
              required
              rows={3}
              placeholder="Эмч, ресепшний дотоод санамж, онцгой анхаарах зүйлс…"
            />
            <button className="erp-primary" disabled={noteBusy || !noteText.trim()}>
              {noteBusy ? "Хадгалж байна…" : "Тэмдэглэл хадгалах"}
            </button>
          </form>
          {notes.length ? (
            <ul className="pcard-note-list">
              {notes.map((note) => (
                <li key={note.id}>
                  <p>{note.content}</p>
                  <small>
                    <strong>{note.author?.name}</strong> · {roleNames[note.author?.role || "DOCTOR"]}
                    {note.createdAt ? ` · ${clinicTimestamp(note.createdAt)}` : ""}
                  </small>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Дотоод тэмдэглэл бүртгэлгүй байна.</p>
          )}
          {transfers.length > 0 && (
            <>
              <h4>Эмч хоорондын шилжүүлэг</h4>
              <ul className="pcard-note-list">
                {transfers.map((t) => (
                  <li key={t.id}>
                    <p>{t.reason}</p>
                    <small>
                      <strong>
                        {t.sourceDoctor?.name} → {t.targetDoctor?.name}
                      </strong>
                      {t.createdAt ? ` · ${clinicTimestamp(t.createdAt)}` : ""}
                    </small>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}
    </div>
  );
}
