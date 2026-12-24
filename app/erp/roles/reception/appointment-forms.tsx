"use client";
import { useState } from "react";
import { api, Feedback, useModalGuard, useResource, type Entity } from "../../ui";
import { ChipRow } from "../../shared/mobile-kit";
import { PatientPicker } from "../../shared/patient-picker";
import { today } from "@/lib/domain";
import "../../shared/work-form.css";

type Slot = { date: string; startTime: string; doctorId: string; doctorName: string };

/**
 * A patient who came without a booking: pick the patient, then either join
 * today's queue now or take the nearest open time. One form, two answers.
 */
export function WalkInForm({
  doctors,
  onCancel,
  onSaved,
}: {
  doctors: Entity[];
  onCancel: () => void;
  onSaved: () => void;
}) {
  const [doctorId, setDoctorId] = useState("");
  const [patientId, setPatientId] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  useModalGuard(Boolean(busy));
  const suggestion = useResource<{ slot: Slot | null }>(
    `/api/reception/next-free-slot${doctorId ? `?doctorId=${doctorId}` : ""}`,
  );
  const slot = suggestion.data?.slot;

  async function run(kind: "queue" | "slot") {
    if (!patientId) return setError("Өвчтөнөө сонгоно уу.");
    if (kind === "queue" && !doctorId) return setError("Дараалалд оруулах эмчээ сонгоно уу.");
    setBusy(kind);
    setError("");
    try {
      if (kind === "queue") await api("/api/reception/check-in", "POST", { patientId, doctorId });
      else if (slot) {
        const patient = await api<Entity>(`/api/erp/patients/${patientId}`);
        const created = await api<{ id: string }>("/api/erp/appointments", "POST", {
          patientId,
          name: patient.name,
          phone: patient.phone,
          doctorId: slot.doctorId,
          date: slot.date,
          startTime: slot.startTime,
          note: "Цаггүй ирсэн",
        });
        if (slot.date === today())
          await api("/api/reception/check-in", "POST", {
            appointmentId: created.id,
            patientId,
            doctorId: slot.doctorId,
          });
      }
      onSaved();
    } catch (e) {
      setError((e as Error).message);
      suggestion.retry();
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="wf">
      <section>
        <label htmlFor="walkin-patient">Өвчтөн</label>
        <PatientPicker id="walkin-patient" value={patientId} onChange={setPatientId} allowCreate />
      </section>
      <section>
        <span className="wf-label">Эмч</span>
        <ChipRow
          label="Эмч"
          value={doctorId}
          onChange={setDoctorId}
          options={[["", "Аль ч эмч"], ...doctors.map((d) => [d.id, d.name || ""])] as [string, string][]}
        />
      </section>
      {error && <Feedback>{error}</Feedback>}
      <div className="wf-choices">
        <button type="button" disabled={Boolean(busy)} onClick={() => run("queue")}>
          <strong>{busy === "queue" ? "Бүртгэж байна…" : "Одоо дараалалд оруулах"}</strong>
          <small>Цаг товлохгүй, шууд хүлээнэ</small>
        </button>
        <button type="button" disabled={Boolean(busy) || !slot} onClick={() => run("slot")}>
          <strong>
            {busy === "slot"
              ? "Бүртгэж байна…"
              : suggestion.loading
                ? "Сул цаг хайж байна…"
                : slot
                  ? `${slot.date === today() ? "Өнөөдөр" : slot.date} ${slot.startTime} цагт товлох`
                  : "Ойрын сул цаг алга"}
          </strong>
          <small>
            {slot
              ? `${slot.doctorName}${slot.date === today() ? " · ирсэн гэж бүртгэнэ" : ""}`
              : suggestion.error || "Өөр эмч сонгож үзнэ үү"}
          </small>
        </button>
      </div>
      <footer className="wf-footer">
        <div>
          <button type="button" className="erp-secondary" disabled={Boolean(busy)} onClick={onCancel}>
            Болих
          </button>
        </div>
      </footer>
    </div>
  );
}
