"use client";
import { option } from "./workspace-config";
import { useMessage } from "../ui";
import { useMemo, useState } from "react";
import { Activity, ArrowUpRight, CalendarDays, Download, FileText, Stethoscope, Wallet } from "lucide-react";
import { useUser } from "../shell";
import { useModalGuard } from "../ui";
import { InteractiveOdontogram, type OdontogramState, type SurfaceCondition } from "../../components/interactive-odontogram";
import { patientAge } from "@/lib/patient-demographics";
import { serviceLabel } from "@/lib/booking-rules";
import { api, Badge, Empty, EntityForm, Money, type Entity } from "../ui";
import { money, roleNames, clinicTimestamp } from "@/lib/domain";
export function PatientCard({
  patient,
  onRepeat,
  onTreatment,
}: {
  patient: Entity;
  onRepeat: (a: Entity) => void;
  onTreatment: (tooth: number) => void;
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
  const odontogramState = useMemo<OdontogramState>(() => {
    const state: OdontogramState = {};
    (patient.treatments || []).forEach((t) => {
      if (!t.tooth) return;
      const num = Number(t.tooth);
      if (!state[num]) state[num] = {};

      const text = `${t.diagnosis || ""} ${t.procedure || ""} ${t.note || ""}`.toLowerCase();
      let cond: SurfaceCondition = "completed";
      if (text.includes("авах") || text.includes("авхуулсан") || text.includes("байхгүй")) {
        cond = "extracted";
      } else if (text.includes("суваг") || text.includes("имплант") || text.includes("пульпит")) {
        cond = "endodontic";
      } else if (text.includes("хуучин") || text.includes("титэм") || text.includes("restoration")) {
        cond = "restoration";
      } else if (text.includes("цоорол") || text.includes("caries")) {
        cond = "caries";
      }
      state[num].status = cond;
    });
    return state;
  }, [patient.treatments]);
  return (
    <div className="patient-card modern-patient-card" style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {/* Top Header Card */}
      <div
        className="patient-card-top"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "20px 24px",
          background: "linear-gradient(135deg, rgba(15, 23, 42, 0.8), rgba(30, 41, 59, 0.7))",
          borderRadius: 20,
          border: "1px solid rgba(255, 255, 255, 0.1)",
          backdropFilter: "blur(12px)",
          flexWrap: "wrap",
          gap: 16,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <span
            className="patient-avatar large"
            style={{
              width: 56,
              height: 56,
              borderRadius: "50%",
              background: "linear-gradient(135deg, #0f766e, #14b8a6)",
              color: "#ffffff",
              display: "grid",
              placeItems: "center",
              fontSize: 22,
              fontWeight: 800,
              boxShadow: "0 4px 14px rgba(20, 184, 166, 0.35)",
            }}
          >
            {patient.name?.slice(0, 1)}
          </span>
          <div>
            <h3 style={{ margin: "0 0 4px", fontSize: "1.35rem", fontWeight: 800, color: "#f8fafc" }}>
              {patient.name}
            </h3>
            <p style={{ margin: 0, color: "#94a3b8", fontSize: "0.9rem" }}>
              📱 {patient.phone} · 🎂 {patient.birthDate || "Төрсөн огноо бүртгэлгүй"}
              {patientAge(patient.birthDate || "") !== null
                ? ` · ${patientAge(patient.birthDate || "")} настай`
                : ""}
            </p>
          </div>
        </div>
        <a
          href={`/api/export/patient?id=${patient.id}`}
          className="erp-secondary"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            padding: "10px 18px",
            borderRadius: 12,
            background: "rgba(20, 184, 166, 0.15)",
            border: "1px solid rgba(20, 184, 166, 0.3)",
            color: "#2dd4bf",
            fontWeight: 600,
            textDecoration: "none",
          }}
        >
          <Download size={16} />
          PDF карт татах
        </a>
      </div>

      {/* Info Cards Grid (Allergies, History, Guardian, Address) */}
      <div
        className="patient-info-grid"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
          gap: 14,
        }}
      >
        <div
          style={{
            padding: "14px 18px",
            borderRadius: 16,
            background: patient.allergies ? "rgba(239, 68, 68, 0.1)" : "rgba(30, 41, 59, 0.5)",
            border: `1px solid ${patient.allergies ? "rgba(239, 68, 68, 0.3)" : "rgba(255, 255, 255, 0.08)"}`,
          }}
        >
          <span style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: patient.allergies ? "#f87171" : "#94a3b8", textTransform: "uppercase", letterSpacing: "0.05em" }}>
            🚨 Харшил
          </span>
          <strong style={{ display: "block", marginTop: 4, fontSize: "0.95rem", color: patient.allergies ? "#fca5a5" : "#cbd5e1" }}>
            {patient.allergies || "Харшил бүртгэгдээгүй"}
          </strong>
        </div>

        <div
          style={{
            padding: "14px 18px",
            borderRadius: 16,
            background: "rgba(30, 41, 59, 0.5)",
            border: "1px solid rgba(255, 255, 255, 0.08)",
          }}
        >
          <span style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "#38bdf8", textTransform: "uppercase", letterSpacing: "0.05em" }}>
            📋 Өвчний түүх
          </span>
          <strong style={{ display: "block", marginTop: 4, fontSize: "0.95rem", color: "#cbd5e1" }}>
            {patient.medicalHistory || "Эмгэг түүх бүртгэгдээгүй"}
          </strong>
        </div>

        {patient.guardianName && (
          <div
            style={{
              padding: "14px 18px",
              borderRadius: 16,
              background: "rgba(30, 41, 59, 0.5)",
              border: "1px solid rgba(255, 255, 255, 0.08)",
            }}
          >
            <span style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "#a78bfa", textTransform: "uppercase", letterSpacing: "0.05em" }}>
              👤 Асран хамгаалагч
            </span>
            <strong style={{ display: "block", marginTop: 4, fontSize: "0.95rem", color: "#cbd5e1" }}>
              {patient.guardianName} ({patient.guardianPhone})
            </strong>
          </div>
        )}

        <div
          style={{
            padding: "14px 18px",
            borderRadius: 16,
            background: "rgba(30, 41, 59, 0.5)",
            border: "1px solid rgba(255, 255, 255, 0.08)",
          }}
        >
          <span style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.05em" }}>
            📍 Хаяг
          </span>
          <strong style={{ display: "block", marginTop: 4, fontSize: "0.95rem", color: "#cbd5e1" }}>
            {patient.address || "Хаяг бүртгэлгүй"}
          </strong>
        </div>
      </div>
      <section
        className="patient-internal-notes"
        aria-labelledby="internal-notes-title"
        style={{
          background: "rgba(17, 24, 39, 0.6)",
          border: "1px solid rgba(255, 255, 255, 0.08)",
          borderRadius: 20,
          padding: 24,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ padding: 8, borderRadius: 12, background: "rgba(20, 184, 166, 0.12)", color: "#14b8a6", border: "1px solid rgba(20, 184, 166, 0.25)" }}>
              <FileText size={18} />
            </span>
            <div>
              <h3 id="internal-notes-title" style={{ margin: 0, fontSize: "1.1rem", fontWeight: 700, color: "#f8fafc" }}>
                Эмнэлгийн дотоод тэмдэглэл
              </h3>
              <p style={{ margin: "2px 0 0", fontSize: "0.8rem", color: "#94a3b8" }}>
                Эмч, ресепшний өвчтөнтэй холбоотой дотоод санамж, онцгой анхааруулга
              </p>
            </div>
          </div>
          {user.role !== "RECEPTION" && (
            <button
              className="erp-secondary"
              onClick={async () => {
                try {
                  const response = await api<{ items: Entity[] }>(
                    "/api/erp/transfer-options",
                  );
                  setTransferDoctors(response.items);
                  setTransferOpen(true);
                  setCardError("");
                } catch (e) {
                  setCardError((e as Error).message);
                }
              }}
              style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "8px 14px", borderRadius: 12 }}
            >
              <ArrowUpRight size={15} />
              Эмчид шилжүүлэх
            </button>
          )}
        </div>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setNoteBusy(true);
            setCardError("");
            try {
              await api("/api/erp/patient-notes", "POST", {
                patientId: patient.id,
                content: noteText,
              });
              const updated = await api<Entity>(
                `/api/erp/patients/${patient.id}`,
              );
              setNotes(updated.notes || []);
              setNoteText("");
              setCardMessage("Тэмдэглэл карт дээр хадгалагдлаа.");
            } catch (e) {
              setCardError((e as Error).message);
            } finally {
              setNoteBusy(false);
            }
          }}
          style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 18 }}
        >
          <label htmlFor="patient-note" style={{ fontSize: "0.85rem", fontWeight: 600, color: "#cbd5e1" }}>
            Шинэ тэмдэглэл нэмэх
          </label>
          <textarea
            id="patient-note"
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            maxLength={10000}
            required
            rows={3}
            placeholder="Өвчтөний тухай эмнэлгийн дотоод тэмдэглэл, зан байдал, онцгой анхаарах зүйлс…"
            style={{
              width: "100%",
              borderRadius: 14,
              background: "rgba(30, 41, 59, 0.6)",
              border: "1px solid rgba(255, 255, 255, 0.12)",
              padding: "12px 14px",
              color: "#f8fafc",
              fontSize: "0.9rem",
              lineHeight: 1.5,
              resize: "vertical",
            }}
          />
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <button
              className="erp-primary"
              disabled={noteBusy || !noteText.trim()}
              style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "10px 20px", borderRadius: 12, fontWeight: 700 }}
            >
              {noteBusy ? "Хадгалж байна…" : "Тэмдэглэл хадгалах"}
            </button>
          </div>
        </form>
        {notes.length ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {notes.map((note) => (
              <div
                key={note.id}
                style={{
                  background: "rgba(30, 41, 59, 0.4)",
                  border: "1px solid rgba(255, 255, 255, 0.06)",
                  borderRadius: 14,
                  padding: "14px 18px",
                }}
              >
                <p style={{ margin: "0 0 8px", color: "#f1f5f9", fontSize: "0.92rem", lineHeight: 1.6, whiteSpace: "pre-wrap" }}>
                  {note.content}
                </p>
                <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: "0.78rem", color: "#94a3b8" }}>
                  <span style={{ fontWeight: 700, color: "#cbd5e1" }}>{note.author?.name}</span>
                  <span style={{ padding: "2px 8px", borderRadius: 6, background: "rgba(255, 255, 255, 0.08)", color: "#a5b4fc" }}>
                    {roleNames[note.author?.role || "DOCTOR"]}
                  </span>
                  <span>{note.createdAt ? clinicTimestamp(note.createdAt) : ""}</span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="muted" style={{ margin: "8px 0 0", color: "#64748b", fontSize: "0.88rem" }}>
            Дотоод тэмдэглэл бүртгэлгүй байна.
          </p>
        )}
      </section>
      {transferOpen && (
        <section
          className="patient-transfer-form"
          style={{
            background: "rgba(17, 24, 39, 0.7)",
            border: "1px solid rgba(20, 184, 166, 0.3)",
            borderRadius: 20,
            padding: 24,
            boxShadow: "0 10px 30px rgba(0, 0, 0, 0.25)",
          }}
        >
          <div style={{ marginBottom: 16 }}>
            <h3 style={{ margin: "0 0 4px", fontSize: "1.1rem", fontWeight: 700, color: "#f8fafc" }}>
              Өвчтөнийг эмчид шилжүүлэх
            </h3>
            <p style={{ margin: 0, fontSize: "0.85rem", color: "#94a3b8" }}>
              Карт, эмчилгээний түүхийг хүлээн авах эмчид нээнэ.
            </p>
          </div>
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
                options: option(
                  transferDoctors.filter((d) => d.id !== user.doctorId),
                ),
              },
              {
                key: "reason",
                label: "Шилжүүлэх шалтгаан",
                type: "textarea",
                required: true,
              },
            ]}
            initial={{
              sourceDoctorId:
                user.doctorId || patient.appointments?.[0]?.doctorId,
            }}
            onCancel={() => setTransferOpen(false)}
            submitLabel="Шилжүүлэх"
            onSubmit={async (data) => {
              await api("/api/erp/transfers", "POST", {
                ...data,
                sourceDoctorId: user.doctorId || data.sourceDoctorId,
                patientId: patient.id,
              });
              const updated = await api<Entity>(
                `/api/erp/patients/${patient.id}`,
              );
              setTransfers(updated.transfers || []);
              setTransferOpen(false);
              setCardMessage("Өвчтөний карт хүлээн авах эмчид нээгдлээ.");
            }}
          />
        </section>
      )}
      {transfers.length > 0 && (
        <section
          className="patient-transfer-history"
          style={{
            background: "rgba(17, 24, 39, 0.6)",
            border: "1px solid rgba(255, 255, 255, 0.08)",
            borderRadius: 20,
            padding: 20,
          }}
        >
          <h3 style={{ margin: "0 0 12px", fontSize: "1rem", fontWeight: 700, color: "#f8fafc" }}>
            Эмч хоорондын шилжүүлэг
          </h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {transfers.map((t) => (
              <div
                key={t.id}
                style={{
                  background: "rgba(30, 41, 59, 0.4)",
                  border: "1px solid rgba(255, 255, 255, 0.06)",
                  borderRadius: 14,
                  padding: "12px 16px",
                  display: "flex",
                  flexDirection: "column",
                  gap: 4,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <strong style={{ color: "#38bdf8", fontSize: "0.92rem" }}>
                    {t.sourceDoctor?.name} ➔ {t.targetDoctor?.name}
                  </strong>
                  <small style={{ color: "#94a3b8", fontSize: "0.78rem" }}>
                    {t.createdAt ? clinicTimestamp(t.createdAt) : ""}
                  </small>
                </div>
                <p style={{ margin: 0, color: "#cbd5e1", fontSize: "0.88rem" }}>{t.reason}</p>
              </div>
            ))}
          </div>
        </section>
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
      <section className="tooth-chart-wrapper">
        <div className="odontogram-section-heading">
          <span className="odontogram-section-icon" aria-hidden="true">
            <Activity size={18} />
          </span>
          <div className="odontogram-section-copy">
            <h3>
              Шүдний схем · Интерактив одонтограм
            </h3>
            <p>
              Таван гадаргууг тус тусад нь харах, шүд сонгон эмчилгээний
              бүртгэлд шилжих боломжтой.
            </p>
          </div>
        </div>
        <InteractiveOdontogram
          initialState={odontogramState}
          onTreatTooth={user.role === "RECEPTION" ? undefined : onTreatment}
          readOnly={user.role === "RECEPTION"}
        />
      </section>

      <section
        className="patient-appointments"
        style={{
          background: "rgba(17, 24, 39, 0.6)",
          border: "1px solid rgba(255, 255, 255, 0.08)",
          borderRadius: 20,
          padding: 24,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ padding: 8, borderRadius: 12, background: "rgba(20, 184, 166, 0.12)", color: "#14b8a6", border: "1px solid rgba(20, 184, 166, 0.25)" }}>
              <CalendarDays size={18} />
            </span>
            <div>
              <h3 style={{ margin: 0, fontSize: "1.1rem", fontWeight: 700, color: "#f8fafc" }}>
                Үзлэгийн түүх
              </h3>
              <p style={{ margin: "2px 0 0", fontSize: "0.8rem", color: "#94a3b8" }}>
                Өвчтөний цаг товлол, ирц ба үзлэгийн явцын бүртгэл
              </p>
            </div>
          </div>
          <span style={{ fontSize: "0.8rem", fontWeight: 700, padding: "4px 12px", borderRadius: 20, background: "rgba(30, 41, 59, 0.8)", color: "#94a3b8", border: "1px solid rgba(255, 255, 255, 0.08)" }}>
            {patient.appointments?.length || 0} үзлэг
          </span>
        </div>
        {!patient.appointments?.length ? (
          <Empty text="Үзлэгийн түүх бүртгэлгүй байна." />
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {patient.appointments.map((a) => (
              <div
                key={a.id}
                style={{
                  background: "rgba(30, 41, 59, 0.45)",
                  border: "1px solid rgba(255, 255, 255, 0.07)",
                  borderRadius: 16,
                  padding: "16px 20px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 16,
                  flexWrap: "wrap",
                }}
              >
                <div style={{ display: "flex", flexDirection: "column", gap: 6, flex: "1 1 300px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                    <strong style={{ fontSize: "1.05rem", color: "#f8fafc", fontWeight: 700 }}>
                      {serviceLabel(a.service)}
                    </strong>
                    <span style={{ fontSize: "0.8rem", fontWeight: 600, color: "#2dd4bf", background: "rgba(20, 184, 166, 0.12)", border: "1px solid rgba(20, 184, 166, 0.25)", padding: "2px 8px", borderRadius: 8 }}>
                      {a.date} · {a.startTime}
                    </span>
                    <span style={{ fontSize: "0.82rem", color: "#94a3b8" }}>
                      Эмч: <strong style={{ color: "#cbd5e1" }}>{a.doctor?.name}</strong>
                    </span>
                  </div>
                  {a.birthDate && (
                    <div style={{ fontSize: "0.78rem", color: "#94a3b8" }}>
                      Төрсөн: {a.birthDate} · ({patientAge(a.birthDate)} настай)
                    </div>
                  )}
                  {a.guardianName && (
                    <div style={{ fontSize: "0.78rem", color: "#94a3b8" }}>
                      Асран хамгаалагч: <span style={{ color: "#cbd5e1" }}>{a.guardianName} ({a.guardianPhone})</span>
                    </div>
                  )}
                  {a.note && (
                    <div style={{ fontSize: "0.84rem", color: "#e2e8f0", background: "rgba(15, 23, 42, 0.5)", border: "1px solid rgba(255, 255, 255, 0.05)", padding: "8px 12px", borderRadius: 10, marginTop: 4 }}>
                      <span style={{ color: "#94a3b8" }}>Зовиур: </span>{a.note}
                    </div>
                  )}
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <Badge value={a.status || ""} />
                  {user.role !== "DOCTOR" && (
                    <button
                      className="erp-secondary"
                      onClick={() => onRepeat(a)}
                      style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "8px 14px", borderRadius: 12, fontSize: "0.85rem" }}
                    >
                      <CalendarDays size={15} />
                      Давтан цаг
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section
        className="patient-treatments"
        style={{
          background: "rgba(17, 24, 39, 0.6)",
          border: "1px solid rgba(255, 255, 255, 0.08)",
          borderRadius: 20,
          padding: 24,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ padding: 8, borderRadius: 12, background: "rgba(139, 92, 246, 0.12)", color: "#a78bfa", border: "1px solid rgba(139, 92, 246, 0.25)" }}>
              <Stethoscope size={18} />
            </span>
            <div>
              <h3 style={{ margin: 0, fontSize: "1.1rem", fontWeight: 700, color: "#f8fafc" }}>
                Эмчилгээний түүх
              </h3>
              <p style={{ margin: "2px 0 0", fontSize: "0.8rem", color: "#94a3b8" }}>
                Шүд бүрийн онош, хийгдсэн ажилбар, протокол ба өртөг
              </p>
            </div>
          </div>
          <span style={{ fontSize: "0.8rem", fontWeight: 700, padding: "4px 12px", borderRadius: 20, background: "rgba(30, 41, 59, 0.8)", color: "#94a3b8", border: "1px solid rgba(255, 255, 255, 0.08)" }}>
            {patient.treatments?.length || 0} эмчилгээ
          </span>
        </div>
        {!patient.treatments?.length ? (
          <Empty text="Эмчилгээний тэмдэглэл бүртгэлгүй байна." />
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {patient.treatments.map((t) => (
              <div
                key={t.id}
                style={{
                  background: "rgba(30, 41, 59, 0.45)",
                  border: "1px solid rgba(255, 255, 255, 0.07)",
                  borderRadius: 16,
                  padding: "18px 20px",
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <span style={{ fontSize: "0.82rem", fontWeight: 800, padding: "3px 10px", borderRadius: 8, background: "rgba(20, 184, 166, 0.15)", color: "#2dd4bf", border: "1px solid rgba(20, 184, 166, 0.3)" }}>
                      🦷 Шүд #{t.tooth || "—"}
                    </span>
                    <strong style={{ fontSize: "1.05rem", color: "#f8fafc", fontWeight: 700 }}>
                      {t.service?.name}
                    </strong>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 12, fontSize: "0.82rem", color: "#94a3b8" }}>
                    <span>{t.date}</span>
                    <span>·</span>
                    <span style={{ color: "#cbd5e1" }}>{t.doctor?.name}</span>
                  </div>
                </div>

                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                  <span style={{ fontSize: "0.82rem", fontWeight: 600, padding: "4px 10px", borderRadius: 8, background: "rgba(245, 158, 11, 0.12)", color: "#fcd34d", border: "1px solid rgba(245, 158, 11, 0.25)" }}>
                    Онош: {t.diagnosis}
                  </span>
                </div>

                {t.procedure && (
                  <p style={{ margin: 0, fontSize: "0.9rem", color: "#e2e8f0", lineHeight: 1.5 }}>
                    {t.procedure}
                  </p>
                )}

                {t.note && (
                  <div style={{ fontSize: "0.82rem", color: "#94a3b8", background: "rgba(15, 23, 42, 0.5)", border: "1px solid rgba(255, 255, 255, 0.04)", padding: "8px 12px", borderRadius: 8 }}>
                    Тэмдэглэл: {t.note}
                  </div>
                )}

                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", borderTop: "1px solid rgba(255, 255, 255, 0.06)", paddingTop: 12, marginTop: 4 }}>
                  <span style={{ fontSize: "0.82rem", color: "#94a3b8" }}>Эмчилгээний дүн:</span>
                  <strong style={{ fontSize: "1.1rem", color: "#2dd4bf" }}>
                    <Money value={t.amount || 0} />
                  </strong>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {user.role !== "DOCTOR" && (
        <section
          className="patient-payments"
          style={{
            background: "rgba(17, 24, 39, 0.6)",
            border: "1px solid rgba(255, 255, 255, 0.08)",
            borderRadius: 20,
            padding: 24,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ padding: 8, borderRadius: 12, background: "rgba(16, 185, 129, 0.12)", color: "#34d399", border: "1px solid rgba(16, 185, 129, 0.25)" }}>
                <Wallet size={18} />
              </span>
              <div>
                <h3 style={{ margin: 0, fontSize: "1.1rem", fontWeight: 700, color: "#f8fafc" }}>
                  Төлбөрийн түүх ба Төлбөрийн үлдэгдэл
                </h3>
                <p style={{ margin: "2px 0 0", fontSize: "0.8rem", color: "#94a3b8" }}>
                  Кассанд хүлээн авсан төлбөрийн баримтууд ба тооцооны нийлбэр
                </p>
              </div>
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 20 }}>
            {patient.payments?.filter((p) => !p.voidedAt).length ? (
              patient.payments
                ?.filter((p) => !p.voidedAt)
                .map((p) => (
                  <div
                    key={p.id}
                    style={{
                      background: "rgba(30, 41, 59, 0.45)",
                      border: "1px solid rgba(255, 255, 255, 0.07)",
                      borderRadius: 14,
                      padding: "12px 18px",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                      <span style={{ fontSize: "0.88rem", fontWeight: 600, color: "#f8fafc" }}>{p.date}</span>
                      <Badge value={p.method || ""} />
                    </div>
                    <strong style={{ fontSize: "1rem", color: "#34d399" }}>
                      <Money value={p.amount || 0} />
                    </strong>
                  </div>
                ))
            ) : (
              <Empty text="Төлбөрийн баримт бүртгэгдээгүй байна." />
            )}
          </div>

          {(() => {
            const totalTreatments = (patient.treatments || []).reduce((s, t) => s + (t.amount || 0), 0);
            const totalPayments = (patient.payments || []).filter((p) => !p.voidedAt).reduce((s, p) => s + (p.amount || 0), 0);
            const diff = totalTreatments - totalPayments;
            return (
              <div
                style={{
                  background: diff > 0 ? "rgba(239, 68, 68, 0.08)" : "rgba(16, 185, 129, 0.08)",
                  border: diff > 0 ? "1px solid rgba(239, 68, 68, 0.25)" : "1px solid rgba(16, 185, 129, 0.25)",
                  borderRadius: 16,
                  padding: "18px 22px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: 16,
                }}
              >
                <div>
                  <div style={{ fontSize: "0.82rem", fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.06em" }}>
                    Тооцооны баланс (Эмчилгээ − Төлсөн төлбөр)
                  </div>
                  <div style={{ fontSize: "0.88rem", color: "#cbd5e1", marginTop: 4 }}>
                    Нийт эмчилгээ: <strong>{money(totalTreatments)}</strong> · Нийт төлсөн: <strong>{money(totalPayments)}</strong>
                  </div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div style={{ fontSize: "0.78rem", fontWeight: 700, color: diff > 0 ? "#f87171" : "#34d399", textTransform: "uppercase" }}>
                    {diff > 0 ? "Төлөгдөөгүй авлага" : diff < 0 ? "Илүү төлөлттэй" : "Тооцоо дууссан"}
                  </div>
                  <div style={{ fontSize: "1.35rem", fontWeight: 800, color: diff > 0 ? "#ef4444" : "#10b981" }}>
                    <Money value={diff} />
                  </div>
                </div>
              </div>
            );
          })()}
        </section>
      )}
    </div>
  );
}
