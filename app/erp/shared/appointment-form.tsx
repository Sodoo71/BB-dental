"use client";
import { useState } from "react";
import { useUser } from "../shell";
import { Feedback, useResource } from "../ui";
import { GENERAL_APPOINTMENT_LABEL } from "@/lib/booking-rules";
import { api, EntityForm, type Entity } from "../ui";
import { today } from "@/lib/domain";
import { type Options } from "./workspace-config";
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
  const canEnterTime = user.role === "ADMIN" || user.role === "RECEPTION";
  const [manualTime, setManualTime] = useState(false);
  const [selectedStartTime, setStartTime] = useState(String(initial?.startTime || ""));
  const [selectedDoctorId, setDoctorId] = useState(
    String(initial?.doctorId || options.doctors[0]?.id || ""),
  );
  // "" = general appointment (no service; length = generalAppointmentMinutes).
  // Only ADMIN/RECEPTION may attach a service while booking.
  const [serviceId, setServiceId] = useState(String(initial?.serviceId || ""));
  const [date, setDate] = useState(String(initial?.date || today()));
  const selectedService = options.services.find((s) => s.id === serviceId);
  const eligibleDoctors = options.doctors.filter(
    (d) =>
      !selectedService?.doctorIds?.length ||
      selectedService.doctorIds.includes(d.id),
  );
  const doctorId = eligibleDoctors.some((d) => d.id === selectedDoctorId)
    ? selectedDoctorId
    : eligibleDoctors[0]?.id || "";
  const {
    data: availability,
    error: slotError,
    loading: slotsLoading,
    retry,
  } = useResource<{ slots: string[] }>(
    doctorId && date
      ? `/api/erp/availability?${new URLSearchParams({ doctorId, date, ...(serviceId ? { serviceId } : {}), ...(rescheduleId ? { excludeId: rescheduleId } : {}) })}`
      : null,
  );
  const slots = availability?.slots || [];
  const startTime = manualTime || slots.includes(selectedStartTime) ? selectedStartTime : "";
  return (
    <>
      <div className="appointment-availability">
        <h3>{user.role === "RECEPTION" ? "2. Эмч, цаг сонгох" : "Боломжит цаг шалгах"}</h3>
        <div>
          {canEnterTime && <label>Үйлчилгээ (заавал биш)<select
            aria-label="Боломжит цагийн үйлчилгээ"
            value={serviceId}
            onChange={(e) => { setServiceId(e.target.value); setStartTime(""); }}
          >
            <option value="">{GENERAL_APPOINTMENT_LABEL} (ерөнхий хугацаа)</option>
            {options.services.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}{s.duration ? ` · ${s.duration} мин` : ""}
              </option>
            ))}
          </select></label>}
          <label>Эмч<select
            aria-label="Боломжит цагийн эмч"
            value={doctorId}
            onChange={(e) => { setDoctorId(e.target.value); setStartTime(""); }}
          >
            {eligibleDoctors.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select></label>
          <label>Огноо<input
            aria-label="Боломжит цагийн өдөр"
            type="date"
            value={date}
            min={today()}
            onChange={(e) => { setDate(e.target.value); setStartTime(""); }}
          /></label>
        </div>
        <p>
          {slotsLoading
            ? "Боломжит цаг ачаалж байна…"
            : slotError ||
              (slots.length
                ? slots.join(" · ")
                : "Энэ өдөр боломжит цаг байхгүй байна.")}
        </p>
        {slotError && <Feedback retry={retry}>{slotError}</Feedback>}
        {canEnterTime && <label className="appointment-manual-toggle"><input type="checkbox" checked={manualTime} onChange={e => { setManualTime(e.target.checked); setStartTime(""); }} /> Утсаар авсан захиалга — цагийг гараар оруулах</label>}
        <label className="appointment-time-field">Эхлэх цаг
          {manualTime ? <input aria-label="Эхлэх цаг" type="time" step="60" value={startTime} onChange={e => setStartTime(e.target.value)} /> : <select aria-label="Эхлэх цаг" value={startTime} disabled={slotsLoading} onChange={e => setStartTime(e.target.value)}><option value="">{slotsLoading ? "Цаг ачаалж байна…" : "Цаг сонгох"}</option>{slots.map(s => <option key={s} value={s}>{s}</option>)}</select>}
        </label>
        {manualTime && <p>Тусгай цаг оноох: ердийн ажлын хуваарь, чөлөөний хязгаараас гадуур цаг товлож болно. Сонгосон цаг өөр захиалгатай давхцахгүй, үйлчилгээний хугацаанд хүрэлцэх ёстой.</p>}
      </div>
      <EntityForm
        fields={[
          ...(initial?.patientId
            ? []
            : [
                {
                  key: "patientId",
                  label: "Бүртгэлтэй өвчтөн сонгох (эсвэл доор шинээр бүртгэх)",
                  type: "patient" as const,
                },
                { key: "name", label: "Шинэ өвчтөний нэр" },
                {
                  key: "phone",
                  label: "Шинэ өвчтөний утас",
                  type: "tel" as const,
                },
              ]),
          { key: "note", label: "Тэмдэглэл", type: "textarea" },
        ]}
        initial={initial}
        onCancel={onCancel}
        submitLabel="Цаг баталгаажуулах"
        onSubmit={async (values) => {
          if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime))
            throw new Error("Эхлэх цагаа сонгох эсвэл гараар оруулна уу.");
          if (!manualTime && (slotsLoading || !slots.includes(startTime)))
            throw new Error("Одоогийн боломжит цагаас сонгоно уу.");
          let payload: Record<string, unknown> = {
            ...initial,
            ...values,
            startTime,
            force: manualTime && canEnterTime,
            doctorId,
            serviceId: serviceId || null,
            date,
          };
          if (payload.patientId) {
            const patient = await api<Entity>(
              `/api/erp/patients/${payload.patientId}`,
            );
            payload = { ...payload, name: patient.name, phone: patient.phone };
          } else {
            // An unselected optional patient picker is not a patient UUID.
            delete payload.patientId;
            if (!payload.name || !payload.phone)
              throw new Error("Өвчтөн сонгох эсвэл нэр, утсыг оруулна уу.");
          }
          await api(
            rescheduleId
              ? `/api/erp/reschedule/${rescheduleId}`
              : "/api/erp/appointments",
            "POST",
            payload,
          );
          onSaved();
        }}
      />
    </>
  );
}
