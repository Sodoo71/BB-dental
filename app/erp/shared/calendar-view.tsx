"use client";
import { serviceLabel } from "@/lib/booking-rules";
import { Badge, type Entity } from "../ui";
import { today } from "@/lib/domain";
import { weekdayNames } from "./workspace-config";
export function CalendarView({
  items,
  date,
  mode,
  onPatient,
  reception = false,
  onBookSlot,
}: {
  items: Entity[];
  date: string;
  mode: string;
  reception?: boolean;
  onPatient: (id: string) => void;
  onBookSlot?: (date: string, time: string) => void;
}) {
  const start = new Date(`${date}T12:00:00Z`);
  if (mode === "week")
    start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
  const dates =
    mode === "month"
      ? Array.from(
          {
            length: new Date(
              Number(date.slice(0, 4)),
              Number(date.slice(5, 7)),
              0,
            ).getDate(),
          },
          (_, i) => `${date.slice(0, 7)}-${String(i + 1).padStart(2, "0")}`,
        )
      : Array.from({ length: mode === "week" ? 7 : 1 }, (_, i) => {
          const d = new Date(start);
          d.setUTCDate(d.getUTCDate() + i);
          return d.toISOString().slice(0, 10);
        });
  return (
    <div className={`calendar-grid calendar-${mode}`}>
      {dates.map((day) => {
        const appts = items
          .filter((a) => a.date === day)
          .sort((a, b) => (a.startTime || "").localeCompare(b.startTime || ""));
        return (
          <div
            className={`calendar-day ${day === today() ? "is-today" : ""}`}
            key={day}
          >
            <div className="calendar-day-title">
              <strong>
                {day.slice(8)}{" "}
                <small>
                  {weekdayNames[new Date(`${day}T12:00Z`).getUTCDay()]}
                </small>
              </strong>
              <span>{appts.length}</span>
            </div>
            {appts.length ? (
              appts.map((a) => (
                <button
                  className={`calendar-event event-${a.status?.toLowerCase()}`}
                  key={a.id}
                  style={reception ? { borderInlineStart: `4px solid ${["#0d9488", "#3b82f6", "#8b5cf6", "#d97706", "#db2777"][(a.doctorId || "").split("").reduce((n, c) => n + c.charCodeAt(0), 0) % 5]}` } : undefined}
                  onClick={() => onPatient(a.patientId!)}
                >
                  <strong>
                    {a.startTime}{reception ? `–${a.endTime}` : ""} · {a.patient?.name}
                  </strong>
                  <span>{serviceLabel(a.service)}</span>
                  <small>{a.doctor?.name}</small>
                  <Badge value={a.status || ""} />
                </button>
              ))
            ) : (
              <p className="calendar-free">Цаг товлоогүй</p>
            )}
            {onBookSlot && (
              <button
                type="button"
                className="calendar-quick-add-btn"
                onClick={() => onBookSlot(day, "09:00")}
              >
                + Цаг товлох
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
