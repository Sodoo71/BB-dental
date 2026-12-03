"use client";

import { AlertTriangle } from "lucide-react";
import { useResource } from "../ui";

/**
 * Lists bookings that a planned hours change / leave would affect, before
 * the change is sent (GET /api/erp/schedule-impact).
 */
export default function ImpactWarning({
  doctorId,
  date,
  kind,
  startTime,
  endTime,
}: {
  doctorId: string;
  date: string;
  kind: "hours" | "block" | "dayoff";
  startTime?: string;
  endTime?: string;
}) {
  const ready = doctorId && date && (kind === "dayoff" || (startTime && endTime && startTime < endTime));
  const query = new URLSearchParams({
    doctorId,
    date,
    kind,
    ...(kind !== "dayoff" && startTime && endTime ? { startTime, endTime } : {}),
  });
  const { data } = useResource<{ items: { id: string; startTime: string; endTime: string; patient: { name: string } }[] }>(
    ready ? `/api/erp/schedule-impact?${query}` : null,
  );
  if (!data?.items.length) return null;
  return (
    <div className="impact-warning" role="alert">
      <strong>
        <AlertTriangle size={16} aria-hidden="true" /> {data.items.length} захиалгад нөлөөлнө
      </strong>
      <ul>
        {data.items.map((a) => (
          <li key={a.id}>
            {a.startTime}–{a.endTime} · {a.patient.name}
          </li>
        ))}
      </ul>
      <small>Эдгээр цагийг эхлээд шилжүүлэх эсвэл цуцлах шаардлагатай.</small>
    </div>
  );
}
