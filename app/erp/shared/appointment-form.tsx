"use client";
import { useState, type FormEvent } from "react";
import { useUser } from "../shell";
import { api, Feedback, useModalGuard, useResource, type Entity } from "../ui";
import { GENERAL_APPOINTMENT_LABEL } from "@/lib/booking-rules";
import { today } from "@/lib/domain";
import { addDays, ChipRow, DayStrip, TimeSlotChips } from "./mobile-kit";
import { PatientPicker } from "./patient-picker";
import { type Options } from "./workspace-config";
import "./work-form.css";

const WEEKDAYS = ["Ням", "Даваа", "Мягмар", "Лхагва", "Пүрэв", "Баасан", "Бямба"];
const dayLabel = (date: string) =>
  date === today()
    ? "Өнөөдөр"
    : `${date.slice(5).replace("-", "/")} ${WEEKDAYS[new Date(`${date}T12:00:00Z`).getUTCDay()]}`;

/**
 * Book or move an appointment in one window: who, which doctor, when. An
 * unknown patient is registered in the same field (admin and reception).
 */
export function AppointmentForm({
  options,
  rescheduleId,
  initial,
  onCancel,
  onSaved,
}: {
  options: Options;
  rescheduleId?: string;
  initial?: Record<string, unknown>;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const user = useUser();
  const staff = user.role === "ADMIN" || user.role === "RECEPTION";
  const [patientId, setPatientId] = useState(String(initial?.patientId || ""));
  const [manualTime, setManualTime] = useState(false);
  const [selectedStartTime, setStartTime] = useState(String(initial?.startTime || ""));
  const [selectedDoctorId, setDoctorId] = useState(String(initial?.doctorId || options.doctors[0]?.id || ""));
  // "" = general appointment (no service; length = generalAppointmentMinutes).
  // Only ADMIN/RECEPTION may attach a service while booking.
  const [serviceId, setServiceId] = useState(String(initial?.serviceId || ""));
  const [date, setDate] = useState(() => {
    const start = String(initial?.date || today());
    return start < today() ? today() : start;
  });
  const [note, setNote] = useState(rescheduleId ? "" : String(initial?.note || ""));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useModalGuard(busy);
  const selectedService = options.services.find((s) => s.id === serviceId);
  const doctors = options.doctors.filter(
    (d) =>
      (staff || d.id === user.doctorId) &&
      (!selectedService?.doctorIds?.length || selectedService.doctorIds.includes(d.id)),
  );
  const doctorId = doctors.some((d) => d.id === selectedDoctorId) ? selectedDoctorId : doctors[0]?.id || "";
  const doctorName = doctors.find((d) => d.id === doctorId)?.name;
  const availability = useResource<{ slots: string[] }>(
    doctorId && date
      ? `/api/erp/availability?${new URLSearchParams({ doctorId, date, ...(serviceId ? { serviceId } : {}), ...(rescheduleId ? { excludeId: rescheduleId } : {}) })}`
      : null,
  );
  const slots = availability.data?.slots || [];
  const startTime = manualTime || slots.includes(selectedStartTime) ? selectedStartTime : "";
  const changeDate = (value: string) => {
    if (!value || value < today()) return;
    setDate(value);
    setStartTime("");
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!patientId) return setError("Өвчтөнөө сонгоно уу.");
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime)) return setError("Цагаа сонгоно уу.");
    setBusy(true);
    setError("");
    try {
      const patient = rescheduleId ? null : await api<Entity>(`/api/erp/patients/${patientId}`);
      await api(rescheduleId ? `/api/erp/reschedule/${rescheduleId}` : "/api/erp/appointments", "POST", {
        ...initial,
        patientId,
        ...(patient ? { name: patient.name, phone: patient.phone } : {}),
        ...(rescheduleId ? {} : { note }),
        startTime,
        force: manualTime && staff,
        doctorId,
        serviceId: serviceId || null,
        date,
      });
      onSaved();
    } catch (err) {
      setError((err as Error).message);
      availability.retry();
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="wf" onSubmit={submit} noValidate>
      {!rescheduleId && (
        <section>
          <label htmlFor="appointment-patient">Өвчтөн</label>
          <PatientPicker id="appointment-patient" value={patientId} onChange={setPatientId} allowCreate={staff} />
        </section>
      )}
      {doctors.length > 1 && (
        <section>
          <span className="wf-label">Эмч</span>
          <ChipRow
            label="Эмч"
            value={doctorId}
            onChange={(id) => {
              setDoctorId(id);
              setStartTime("");
            }}
            options={doctors.map((d) => [d.id, d.name || ""] as [string, string])}
          />
        </section>
      )}
      <section>
        <div className="wf-row">
          <span className="wf-label">Өдөр</span>
          <input type="date" aria-label="Өөр өдөр сонгох" value={date} min={today()} onChange={(e) => changeDate(e.target.value)} />
        </div>
        <DayStrip
          value={date}
          onChange={changeDate}
          start={date > addDays(today(), 13) ? addDays(date, -3) : today()}
          today={today()}
        />
      </section>
      <section>
        <span className="wf-label">Эхлэх цаг</span>
        {manualTime ? (
          <>
            <input aria-label="Эхлэх цаг" type="time" step="60" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
            <p className="wf-hint">Ажлын хуваарь, чөлөөнөөс гадуур товлож болно. Өөр захиалгатай давхцаж болохгүй.</p>
          </>
        ) : availability.loading ? (
          <p className="wf-hint" role="status">Сул цаг ачаалж байна…</p>
        ) : availability.error ? (
          <Feedback retry={availability.retry}>{availability.error}</Feedback>
        ) : slots.length ? (
          <TimeSlotChips slots={slots} value={startTime} onChange={setStartTime} />
        ) : (
          <div className="wf-empty" role="status">
            <p>{dayLabel(date)} {doctorName ? `${doctorName} эмчид ` : ""}сул цаг алга.</p>
            <button type="button" className="erp-secondary" onClick={() => changeDate(addDays(date, 1))}>
              {dayLabel(addDays(date, 1))} харах
            </button>
          </div>
        )}
        {staff && (
          <label className="wf-check">
            <input
              type="checkbox"
              checked={manualTime}
              onChange={(e) => {
                setManualTime(e.target.checked);
                setStartTime("");
              }}
            />
            Цагийг гараар оруулах
          </label>
        )}
      </section>
      {(staff || !rescheduleId) && (
        <details className="wf-more" open={Boolean(serviceId || note) || undefined}>
          <summary>Үйлчилгээ, тэмдэглэл нэмэх</summary>
          {staff && (
            <label>
              Үйлчилгээ
              <select
                value={serviceId}
                onChange={(e) => {
                  setServiceId(e.target.value);
                  setStartTime("");
                }}
              >
                <option value="">{GENERAL_APPOINTMENT_LABEL}</option>
                {options.services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                    {s.duration ? ` · ${s.duration} мин` : ""}
                  </option>
                ))}
              </select>
            </label>
          )}
          {!rescheduleId && (
            <label>
              Тэмдэглэл
              <textarea rows={2} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
            </label>
          )}
        </details>
      )}
      <footer className="wf-footer">
        {error && <Feedback>{error}</Feedback>}
        <div>
          <button type="button" className="erp-secondary" disabled={busy} onClick={onCancel}>
            Болих
          </button>
          <button className="erp-primary" disabled={busy}>
            {busy
              ? "Хадгалж байна…"
              : `${rescheduleId ? "Шилжүүлэх" : "Цаг товлох"}${startTime ? ` · ${dayLabel(date)} ${startTime}` : ""}`}
          </button>
        </div>
      </footer>
    </form>
  );
}
