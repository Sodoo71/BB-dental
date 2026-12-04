"use client";
import { useState } from "react";
import Link from "next/link";
import { Feedback, LoadingSkeleton, useResource } from "../ui";
import { serviceLabel } from "@/lib/booking-rules";
import { Badge, type Entity } from "../ui";
/**
 * Opened from the Telegram «Веб дээр нээх» button: shows the appointment and
 * moves the calendar to its day. Doctors can only open their own.
 */
export function AppointmentFocus({
  id,
  onDate,
}: {
  id: string;
  onDate: (date: string) => void;
}) {
  const { data, error, loading, retry } = useResource<Entity>(`/api/erp/appointments/${id}`);
  const [shownFor, setShownFor] = useState("");
  const [closed, setClosed] = useState(false);
  if (data?.date && shownFor !== data.id) {
    setShownFor(String(data.id));
    onDate(String(data.date));
  }
  if (closed) return null;
  if (loading) return <LoadingSkeleton />;
  if (error) return <Feedback retry={retry}>{error}</Feedback>;
  if (!data) return null;
  return (
    <section className="appointment-focus" aria-label="Сонгосон захиалга" role="region">
      <div>
        <p className="erp-kicker">Telegram-аас нээсэн захиалга</p>
        <h2>
          {data.patient?.name} · {data.date} {data.startTime}–{data.endTime}
        </h2>
        <p>
          {data.doctor?.name} · {serviceLabel(data.service)} ·{" "}
          <Badge value={String(data.status)} />
        </p>
        {data.note && <p className="appointment-focus-note">{data.note}</p>}
      </div>
      <div className="appointment-focus-actions">
        <Link className="erp-secondary" href={`/erp/patients?patient=${data.patientId}`}>
          Өвчтөний карт
        </Link>
        <button type="button" className="erp-secondary" onClick={() => setClosed(true)}>
          Хаах
        </button>
      </div>
    </section>
  );
}
