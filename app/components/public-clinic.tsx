"use client";

import { cloudinaryUrl } from "@/lib/cloudinary-url";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Calendar,
  CheckCircle2,
  Clock,
  MapPin,
  MessageSquareText,
  Phone,
  Stethoscope,
  User,
  Users,
} from "lucide-react";
import { api, Feedback, useResource, type Entity } from "../erp/ui";
import { normalizePhone, today } from "@/lib/domain";
import "./general-booking.css";

type Catalog = {
  services: Entity[];
  doctors: Entity[];
  clinic?: Record<string, string>;
};

const WEEKDAYS = ["Ня", "Да", "Мя", "Лх", "Пү", "Ба", "Бя"];
const DAY_COUNT = 14;

/** Clinic-local calendar days starting today (Asia/Ulaanbaatar). */
function upcomingDays(from: string, count: number) {
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(Date.parse(`${from}T12:00:00Z`) + i * 86_400_000);
    return {
      date: d.toISOString().slice(0, 10),
      weekday: WEEKDAYS[d.getUTCDay()],
      dayNumber: String(d.getUTCDate()),
      label:
        i === 0 ? "Өнөөдөр" : i === 1 ? "Маргааш" : `${d.getUTCMonth() + 1}-р сар`,
    };
  });
}

const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);
const isTime = (v: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v);

/**
 * Public general booking on one screen:
 * doctor (or "Аль ч эмч") → day → open time → name, phone, complaint → confirm.
 * No service is chosen; reception adds performed services at checkout (POS).
 */
export default function PublicClinic() {
  const params = useSearchParams();
  const startDay = today();
  const days = upcomingDays(startDay, DAY_COUNT);
  const lastDay = days[days.length - 1].date;

  const urlDate = params.get("date") || "";
  const urlTime = params.get("time") || "";
  const [doctorId, setDoctorId] = useState(params.get("doctor") || "");
  const [date, setDate] = useState(
    isDate(urlDate) && urlDate >= startDay && urlDate <= lastDay ? urlDate : startDay,
  );
  const [time, setTime] = useState(isTime(urlTime) ? urlTime : "");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [booked, setBooked] = useState<{
    id: string;
    date: string;
    startTime: string;
    doctorName?: string;
  } | null>(null);

  const catalog = useResource<Catalog>("/api/public/catalog");
  const doctors = catalog.data?.doctors ?? [];
  const clinic = catalog.data?.clinic ?? {};
  const minutes = Number(clinic.generalAppointmentMinutes) || 30;
  const contactPhone = clinic.phone || "9596-3531";
  const contactTel = `tel:+976${contactPhone.replace(/\D/g, "").replace(/^976/, "")}`;
  const selectedDoctor = doctors.find((d) => d.id === doctorId);

  const doctorQuery: Record<string, string> = doctorId ? { doctorId } : {};
  const calendar = useResource<{ dates: string[] }>(
    `/api/public/calendar?${new URLSearchParams({
      ...doctorQuery,
      from: startDay,
      days: String(DAY_COUNT),
    })}`,
  );
  const openDays = new Set(calendar.data?.dates ?? []);
  const slotsRequest = useResource<{ slots: string[] }>(
    `/api/public/availability?${new URLSearchParams({ ...doctorQuery, date })}`,
  );
  const slots = slotsRequest.data?.slots ?? [];
  const groups: [string, string[]][] = [
    ["Өглөө", slots.filter((s) => s < "13:00")],
    ["Үдээс хойш", slots.filter((s) => s >= "13:00")],
  ];
  const timeStillOpen = Boolean(time) && slots.includes(time);

  function chooseDoctor(id: string) {
    setDoctorId(id);
    setTime("");
  }
  function chooseDate(value: string) {
    setDate(value);
    setTime("");
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitError("");
    const cleanPhone = normalizePhone(phone);
    if (name.trim().length < 2) return setSubmitError("Нэрээ оруулна уу.");
    if (!/^[6-9]\d{7}$/.test(cleanPhone))
      return setSubmitError(
        "Утасны дугаараа 8 оронтойгоор зөв оруулна уу (жишээ: 99112233).",
      );
    if (!timeStillOpen) return setSubmitError("Сул цагаас сонгоно уу.");
    setSubmitting(true);
    try {
      const created = await api<{
        id: string;
        date: string;
        startTime: string;
        doctorName?: string;
      }>("/api/public/booking", "POST", {
        name: name.trim(),
        phone: cleanPhone,
        ...(doctorId ? { doctorId } : {}),
        date,
        startTime: time,
        note: note.trim(),
        birthDate: "",
        gender: "",
        guardianName: "",
        guardianPhone: "",
      });
      setBooked(created);
    } catch (err) {
      setSubmitError(
        (err as Error).message || "Захиалга илгээхэд алдаа гарлаа.",
      );
      slotsRequest.retry();
    } finally {
      setSubmitting(false);
    }
  }

  if (booked)
    return (
      <section className="booking-success-panel gb-success" aria-live="polite">
        <div className="success-icon-badge">
          <CheckCircle2 size={48} aria-hidden="true" />
        </div>
        <h2>Таны цаг амжилттай бүртгэгдлээ</h2>
        <p className="success-subtitle">
          Ресепшн <strong>{normalizePhone(phone)}</strong> дугаарт холбогдож
          баталгаажуулна.
        </p>
        <div className="success-details-card">
          <div className="success-detail-row">
            <Calendar size={18} aria-hidden="true" />
            <div>
              <small>Огноо, цаг</small>
              <strong>
                {booked.date} · {booked.startTime}
              </strong>
            </div>
          </div>
          <div className="success-detail-row">
            <Stethoscope size={18} aria-hidden="true" />
            <div>
              <small>Эмч</small>
              <strong>
                {booked.doctorName || selectedDoctor?.name || "Хуваарьт сул эмч"}
              </strong>
            </div>
          </div>
          {clinic.address && (
            <div className="success-detail-row">
              <MapPin size={18} aria-hidden="true" />
              <div>
                <small>Хаяг</small>
                <span>{clinic.address}</span>
              </div>
            </div>
          )}
        </div>
        <p className="gb-muted">
          Цагаа өөрчлөх, цуцлах бол эмнэлэг рүү залгана уу.
        </p>
        <div className="success-actions">
          <Link href="/" className="button">
            Нүүр хуудас
          </Link>
          <a href={contactTel} className="button button-outline">
            <Phone size={16} aria-hidden="true" /> {contactPhone}
          </a>
        </div>
      </section>
    );

  return (
    <div className="gb-container" id="booking-flow">
      <header className="gb-header">
        <h1>Цаг захиалах</h1>
        <p>
          Ерөнхий үзлэгийн цаг · {minutes} минут. Эмч, өдөр, цагаа сонгоод
          нэр, утсаа үлдээгээрэй.
        </p>
      </header>

      {catalog.error && (
        <Feedback retry={catalog.retry}>{catalog.error}</Feedback>
      )}

      <section className="gb-section" aria-labelledby="gb-doctor-title">
        <h2 id="gb-doctor-title">
          <span className="gb-step">1</span> Эмч
        </h2>
        <div
          className="gb-doctor-grid"
          role="radiogroup"
          aria-label="Эмч сонгох"
        >
          <button
            type="button"
            role="radio"
            aria-checked={!doctorId}
            className={`gb-doctor ${!doctorId ? "is-selected" : ""}`}
            onClick={() => chooseDoctor("")}
          >
            <span className="gb-doctor-avatar" aria-hidden="true">
              <Users size={22} />
            </span>
            <span className="gb-doctor-text">
              <strong>Аль ч эмч</strong>
              <small>Хамгийн ойрын сул цаг</small>
            </span>
          </button>
          {catalog.loading &&
            [0, 1, 2].map((i) => (
              <span key={i} className="gb-doctor gb-skeleton" />
            ))}
          {doctors.map((d) => (
            <button
              type="button"
              role="radio"
              aria-checked={doctorId === d.id}
              key={d.id}
              className={`gb-doctor ${doctorId === d.id ? "is-selected" : ""}`}
              onClick={() => chooseDoctor(String(d.id))}
            >
              <span
                className="gb-doctor-avatar"
                aria-hidden="true"
                style={
                  d.imageUrl
                    ? {
                        backgroundImage: `url("${cloudinaryUrl(String(d.imageUrl), { width: 96, height: 96 }).replace(/["\\\n]/g, "")}")`,
                      }
                    : undefined
                }
              >
                {!d.imageUrl && <Stethoscope size={22} />}
              </span>
              <span className="gb-doctor-text">
                <strong>{d.name}</strong>
                <small>{d.specialty}</small>
              </span>
            </button>
          ))}
        </div>
      </section>

      <section className="gb-section" aria-labelledby="gb-day-title">
        <h2 id="gb-day-title">
          <span className="gb-step">2</span> Өдөр
        </h2>
        <div className="gb-days" role="radiogroup" aria-label="Өдөр сонгох">
          {days.map((d) => {
            const open = calendar.loading || openDays.has(d.date);
            return (
              <button
                type="button"
                role="radio"
                aria-checked={date === d.date}
                key={d.date}
                disabled={!open}
                className={`day-pill-btn ${date === d.date ? "is-selected" : ""}`}
                aria-label={`${d.date}${open ? "" : " — сул цаггүй"}`}
                onClick={() => chooseDate(d.date)}
              >
                <span className="day-weekday">{d.weekday}</span>
                <span className="day-number">{d.dayNumber}</span>
                <span className="day-badge">{d.label}</span>
              </button>
            );
          })}
        </div>
        {calendar.error && (
          <Feedback retry={calendar.retry}>{calendar.error}</Feedback>
        )}
      </section>

      <section className="gb-section" aria-labelledby="gb-time-title">
        <h2 id="gb-time-title">
          <span className="gb-step">3</span> Сул цаг <small>{date}</small>
        </h2>
        {slotsRequest.error ? (
          <Feedback retry={slotsRequest.retry}>{slotsRequest.error}</Feedback>
        ) : slotsRequest.loading ? (
          <div className="gb-slots-grid" aria-busy="true">
            {Array.from({ length: 8 }, (_, i) => (
              <span key={i} className="time-slot-btn gb-skeleton" />
            ))}
          </div>
        ) : slots.length === 0 ? (
          <div className="gb-empty" role="status">
            <p>
              Энэ өдөр сул цаг алга. Өөр өдөр эсвэл «Аль ч эмч»-ийг сонгоно
              уу.
            </p>
            <a href={contactTel} className="button button-sm">
              <Phone size={14} aria-hidden="true" /> {contactPhone} залгах
            </a>
          </div>
        ) : (
          groups.map(([label, list]) =>
            list.length ? (
              <div className="gb-slot-group" key={label}>
                <span className="gb-slot-label">{label}</span>
                <div
                  className="gb-slots-grid"
                  role="radiogroup"
                  aria-label={`${label} цагууд`}
                >
                  {list.map((s) => (
                    <button
                      type="button"
                      role="radio"
                      aria-checked={time === s}
                      key={s}
                      className={`time-slot-btn ${time === s ? "is-selected" : ""}`}
                      onClick={() => setTime(s)}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            ) : null,
          )
        )}
      </section>

      <form
        className="gb-section gb-form"
        onSubmit={submit}
        aria-labelledby="gb-info-title"
        noValidate
      >
        <h2 id="gb-info-title">
          <span className="gb-step">4</span> Таны мэдээлэл
        </h2>
        <div className="gb-fields">
          <label className="form-group">
            <span>
              <User size={16} aria-hidden="true" /> Нэр{" "}
              <span className="req">*</span>
            </span>
            <input
              type="text"
              autoComplete="name"
              required
              minLength={2}
              maxLength={100}
              placeholder="Жишээ: Болд"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label className="form-group">
            <span>
              <Phone size={16} aria-hidden="true" /> Утасны дугаар{" "}
              <span className="req">*</span>
            </span>
            <input
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              required
              maxLength={15}
              placeholder="99112233"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </label>
          <label className="form-group gb-wide">
            <span>
              <MessageSquareText size={16} aria-hidden="true" /> Гомдол /
              тайлбар <small>(заавал биш)</small>
            </span>
            <textarea
              rows={3}
              maxLength={2000}
              placeholder="Юу хийлгэх гэж байгаа, юу зовоож байгаагаа бичиж болно…"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
        </div>

        {submitError && (
          <div className="flow-error-alert" role="alert">
            {submitError}
          </div>
        )}

        <div className="gb-confirm">
          <div className="gb-summary" aria-live="polite">
            <Clock size={16} aria-hidden="true" />
            <span>
              {timeStillOpen ? (
                <>
                  <strong>
                    {date} · {time}
                  </strong>{" "}
                  · {selectedDoctor?.name || "Аль ч эмч"} · {minutes} мин
                </>
              ) : (
                "Цагаа сонгоно уу"
              )}
            </span>
          </div>
          <button
            type="submit"
            className="button gb-submit"
            disabled={submitting || !timeStillOpen}
          >
            {submitting ? "Бүртгэж байна…" : "Цаг баталгаажуулах"}
          </button>
        </div>
      </form>
    </div>
  );
}
