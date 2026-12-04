"use client";
import { serviceLabel } from "@/lib/booking-rules";
import { leaveKindNames, leaveStatusNames } from "@/lib/work-schedule";
import { Badge, Money, type Entity } from "../ui";
import { methodNames, clinicTimestamp } from "@/lib/domain";
import { weekdayNames } from "./workspace-config";
export function columns(module: string): string[] {
  switch (module) {
    case "appointments":
      return ["Өвчтөн", "Өдөр, цаг", "Үйлчилгээ", "Эмч", "Төлөв"];
    case "patients":
      return ["Өвчтөн", "Утас", "Төрсөн огноо", "Харшил"];
    case "services":
      return ["Үйлчилгээ", "Ангилал", "Үнэ", "Хугацаа", "Төлөв"];
    case "doctors":
      return ["Эмч", "Мэргэжил", "Данс", "Төлөв"];
    case "schedules":
      return ["Эмч", "Гараг", "Эхлэх", "Дуусах"];
    case "leaves":
      return ["Эмч", "Огноо", "Төрөл / цаг", "Шалтгаан", "Хяналт"];
    case "treatments":
      return ["Өвчтөн", "Огноо", "Эмч / Үйлчилгээ", "Шүд / Онош", "Дүн"];
    case "payments":
      return ["Өвчтөн", "Огноо", "Хэлбэр", "Дүн", "Төлөв"];
    case "expenses":
      return ["Зардал", "Ангилал", "Огноо", "Дүн"];
    case "inventory":
      return ["Бараа / Код", "Үлдэгдэл", "Доод нөөц", "Нийлүүлэгч"];
    case "documents":
      return ["Баримт", "Өвчтөн", "Төрөл", "Огноо"];
    case "audit":
      return ["Огноо", "Үйлдэл", "Модуль", "Бүртгэл", "Ажилтны ID"];
    default:
      return ["Нэр"];
  }
}

export function cells(
  module: string,
  i: Entity,
  onPatient: (id: string) => void,
): React.ReactNode[] {
  const person = i.patient ? (
    <button
      className="patient-cell"
      onClick={() => onPatient(i.patientId || i.patient!.id)}
    >
      <span className="patient-avatar">{i.patient.name?.slice(0, 1)}</span>
      <span>
        <strong>
          {module === "appointments"
            ? i.contactName || i.patient.name
            : i.patient.name}
        </strong>
        <small>{i.patient.phone}</small>
      </span>
    </button>
  ) : null;
  const active = (
    <span
      className={`erp-badge ${i.active ? "badge-completed" : "badge-cancelled"}`}
    >
      {i.active ? "Идэвхтэй" : "Идэвхгүй"}
    </span>
  );
  switch (module) {
    case "appointments":
      return [
        <span key="person">
          {person}
          {i.guardianName && (
            <small>
              Асран хамгаалагч: {i.guardianName} · {i.guardianPhone}
            </small>
          )}
          {i.note && (
            <small className="appointment-symptom">Зовиур: {i.note}</small>
          )}
        </span>,
        <span key="date">
          <strong>{i.date}</strong>
          <small>
            {i.startTime}–{i.endTime}
          </small>
        </span>,
        serviceLabel(i.service),
        i.doctor?.name,
        <Badge key="status" value={i.status || ""} />,
      ];
    case "patients":
      return [
        <button
          key="name"
          className="patient-cell"
          onClick={() => onPatient(i.id)}
        >
          <span className="patient-avatar">{i.name?.slice(0, 1)}</span>
          <strong>{i.name}</strong>
        </button>,
        i.phone,
        i.birthDate || "—",
        i.allergies || "—",
      ];
    case "services":
      return [
        <strong key="name">{i.name}</strong>,
        <span className="category-tag" key="cat">
          {i.category}
        </span>,
        <Money key="price" value={i.price || 0} />,
        `${i.duration} мин`,
        active,
      ];
    case "doctors":
      return [
        <strong key="name">{i.name}</strong>,
        i.specialty,
        i.user?.phone || "Данс холбоогүй",
        active,
      ];
    case "schedules":
      return [
        i.doctor?.name,
        weekdayNames[i.weekday || 0],
        i.startTime,
        i.endTime,
      ];
    case "leaves":
      return [
        i.doctor?.name,
        i.date,
        `${leaveKindNames[i.kind || "BLOCKED_RANGE"]} · ${i.startTime}–${i.endTime}`,
        i.reason,
        leaveStatusNames[i.status || "APPROVED"],
      ];
    case "treatments":
      return [
        person,
        i.date,
        <span key="doctor">
          <strong>{i.doctor?.name}</strong>
          <small>{serviceLabel(i.service)}</small>
        </span>,
        <span key="tooth">
          <strong>{i.tooth ? `Шүд ${i.tooth}` : "—"}</strong>
          <small>{i.diagnosis}</small>
        </span>,
        <Money key="amount" value={i.amount || 0} />,
      ];
    case "payments":
      return [
        person,
        i.date,
        <span className="erp-badge" key="method">{i.methodName || methodNames[i.method || ""]}</span>,
        <Money key="amount" value={i.amount || 0} />,
        <span
          key="status"
          className={`erp-badge ${i.voidedAt ? "badge-cancelled" : "badge-completed"}`}
        >
          {i.voidedAt ? "Хүчингүй" : "Хадгалсан"}
        </span>,
      ];
    case "expenses":
      return [
        i.title,
        i.category,
        i.date,
        <Money key="amount" value={i.amount || 0} />,
      ];
    case "inventory":
      return [
        <span key="name">
          <strong>{i.name}</strong>
          <small>{i.sku}</small>
        </span>,
        <span
          key="stock"
          className={
            (i.quantity || 0) <= (i.minimum || 0) ? "stock-low erp-stock-warning" : "stock-ok"
          }
          style={(i.quantity || 0) <= (i.minimum || 0) ? { color: "#ef4444", display: "inline-flex", alignItems: "center", gap: "6px" } : undefined}
        >
          <strong>{i.quantity} {i.unit}</strong>
          {(i.quantity || 0) <= (i.minimum || 0) && (
            <span style={{ background: "#fee2e2", color: "#b91c1c", fontSize: "11px", fontWeight: 700, padding: "2px 6px", borderRadius: "4px" }}>
              ⚠️ Дуусах дөхсөн
            </span>
          )}
        </span>,
        i.minimum,
        i.supplier || "—",
      ];
    case "documents":
      return [
        i.title,
        i.patient?.name,
        (
          {
            CONSENT: "Зөвшөөрөл",
            NOTE: "Тэмдэглэл",
            REFERRAL: "Илгээх бичиг",
          } as Record<string, string>
        )[i.type || ""] || i.type,
        i.createdAt ? clinicTimestamp(i.createdAt).slice(0, 10) : "",
      ];
    case "audit":
      return [
        i.createdAt ? clinicTimestamp(i.createdAt) : "",
        i.action,
        i.entity,
        i.entityId,
        i.actorId,
      ];
    default:
      return [i.name];
  }
}
