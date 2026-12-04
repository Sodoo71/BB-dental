"use client";
import { useState } from "react";
import { api, EntityForm, Feedback, useResource, PatientPicker, type Entity } from "../../ui";
import { AppointmentForm } from "../../shared/appointment-form";
import { patientFields } from "../../shared/patient-fields";
import { today } from "@/lib/domain";
export function ReceptionAppointmentForm(
  props: Parameters<typeof AppointmentForm>[0],
) {
  const [selectedPatient, setSelectedPatient] = useState(
    String(props.initial?.patientId || ""),
  );
  const [register, setRegister] = useState(false);
  const patient = useResource<Entity>(
    selectedPatient ? `/api/erp/patients/${selectedPatient}` : null,
  );
  return (
    <div className="reception-booking">
      <h3>1. Өвчтөн сонгох</h3>
      {!props.rescheduleId && (
        <>
          <label htmlFor="booking-patient">Өвчтөн</label>
          <PatientPicker
            id="booking-patient"
            value={selectedPatient}
            onChange={(id) => {
              setSelectedPatient(id);
              setRegister(false);
            }}
          />
          {!selectedPatient && (
            <button
              className="erp-secondary"
              onClick={() => setRegister(!register)}
            >
              + Шинэ өвчтөн бүртгэх
            </button>
          )}
        </>
      )}
      {register && (
        <EntityForm
          fields={patientFields(false)}
          onCancel={() => setRegister(false)}
          submitLabel="Өвчтөн бүртгэх"
          onSubmit={async (values) => {
            const p = await api<Entity>("/api/erp/patients", "POST", values);
            setSelectedPatient(p.id);
            setRegister(false);
          }}
        />
      )}
      {patient.error && (
        <Feedback retry={patient.retry}>{patient.error}</Feedback>
      )}
      {patient.data && (
        <p>
          <strong>{patient.data.name}</strong> · {patient.data.phone}
        </p>
      )}
      {selectedPatient && patient.data && (
        <AppointmentForm
          {...props}
          key={selectedPatient}
          initial={{ ...props.initial, patientId: selectedPatient }}
        />
      )}
    </div>
  );
}

/**
 * Walk-in: suggests the nearest open general slot (any doctor or a chosen
 * one); one click books it for the patient and checks them in.
 */
export function WalkInQuickSlot({
  doctors,
  onSaved,
}: {
  doctors: Entity[];
  onSaved: () => void;
}) {
  const [doctorId, setDoctorId] = useState("");
  const [patientId, setPatientId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const suggestion = useResource<{
    slot: { date: string; startTime: string; doctorId: string; doctorName: string } | null;
  }>(`/api/reception/next-free-slot${doctorId ? `?doctorId=${doctorId}` : ""}`);
  const slot = suggestion.data?.slot;
  return (
    <section className="walkin-quick" aria-label="Хамгийн ойрын сул цаг">
      <h3>Шуурхай цаг</h3>
      <div className="walkin-quick-fields">
        <div>
          <label htmlFor="walkin-patient">Өвчтөн</label>
          <PatientPicker id="walkin-patient" value={patientId} onChange={setPatientId} />
        </div>
        <label>
          Эмч
          <select value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
            <option value="">Аль ч эмч</option>
            {doctors.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      {suggestion.loading ? (
        <p role="status">Сул цаг хайж байна…</p>
      ) : suggestion.error ? (
        <Feedback retry={suggestion.retry}>{suggestion.error}</Feedback>
      ) : slot ? (
        <p className="walkin-slot" role="status">
          Хамгийн ойрын сул цаг: <strong>{slot.date} {slot.startTime}</strong> ·{" "}
          {slot.doctorName}
        </p>
      ) : (
        <p role="status">Ойрын өдрүүдэд сул цаг алга.</p>
      )}
      {error && <Feedback>{error}</Feedback>}
      <button
        type="button"
        className="erp-primary"
        disabled={busy || !slot || !patientId}
        onClick={async () => {
          if (!slot) return;
          setBusy(true);
          setError("");
          try {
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
            onSaved();
          } catch (e) {
            setError((e as Error).message);
            suggestion.retry();
          } finally {
            setBusy(false);
          }
        }}
      >
        {slot?.date === today() ? "Энэ цагт бүртгээд ирсэн болгох" : "Энэ цагт бүртгэх"}
      </button>
      <hr />
      <p className="walkin-or">Эсвэл цаггүйгээр шууд дараалалд оруулах:</p>
    </section>
  );
}
