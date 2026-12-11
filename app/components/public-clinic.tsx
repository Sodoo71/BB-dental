"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Calendar,
  CalendarPlus,
  CheckCircle2,
  MapPin,
  MessageSquareText,
  Phone,
  Stethoscope,
  User,
  Users,
} from "lucide-react";
import { api, Feedback, useResource, type Entity } from "../erp/ui";
import { normalizePhone, today } from "@/lib/domain";
import { cloudinaryUrl } from "@/lib/cloudinary-url";
import { appointmentIcs } from "@/lib/ics";
import { VISIT_REASONS, composeBookingNote } from "@/lib/visit-reasons";
import { DayStrip, TimeSlotChips, addDays } from "../erp/shared/mobile-kit";
import "./general-booking.css";

type Catalog = { services: Entity[]; doctors: Entity[]; clinic?: Record<string, string> };
type Booked = { id: string; date: string; startTime: string; doctorName?: string };

const DAY_COUNT = 14;
const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);
const isTime = (v: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const WEEKDAYS = ["Ням", "Даваа", "Мягмар", "Лхагва", "Пүрэв", "Баасан", "Бямба"];
/** «2026-12-08» → «12/08 Мягмар» (easy to read on a phone). */
function prettyDay(date: string) {
  if (!isDate(date)) return date;
  const [, m, d] = date.split("-");
  return `${m}/${d} ${WEEKDAYS[new Date(`${date}T12:00:00Z`).getUTCDay()]}`;
}

/**
 * Public general booking, one step per screen on phones:
 * 1. doctor (or «Аль ч эмч»; a tap moves on) → 2. day + time →
 * 3. name, phone, complaint → confirm. No service is chosen.
 */
export default function PublicClinic({ embedded = false }: { embedded?: boolean } = {}) {
  const params = useSearchParams();
  const startDay = today();
  const lastDay = addDays(startDay, DAY_COUNT - 1);
  const urlDoctor = params.get("doctor") || "";
  const urlDate = params.get("date") || "";
  const urlTime = params.get("time") || "";
  const [step, setStep] = useState<1 | 2 | 3>(urlDoctor || (isDate(urlDate) && isTime(urlTime)) ? 2 : 1);
  const [doctorId, setDoctorId] = useState(urlDoctor);
  // null = not picked yet: show the earliest day with free time automatically.
  const [pickedDate, setPickedDate] = useState<string | null>(
    isDate(urlDate) && urlDate >= startDay && urlDate <= lastDay ? urlDate : null,
  );
  const [time, setTime] = useState(isTime(urlTime) ? urlTime : "");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [booked, setBooked] = useState<Booked | null>(null);

  const catalog = useResource<Catalog>("/api/public/catalog");
  const doctors = catalog.data?.doctors ?? [];
  const clinic = catalog.data?.clinic ?? {};
  const minutes = Number(clinic.generalAppointmentMinutes) || 30;
  const contactPhone = clinic.phone || "9596-3531";
  const contactTel = `tel:+976${contactPhone.replace(/\D/g, "").replace(/^976/, "")}`;
  const selectedDoctor = doctors.find((d) => d.id === doctorId);
  const doctorQuery: Record<string, string> = doctorId ? { doctorId } : {};
  const calendar = useResource<{ dates: string[] }>(
    step >= 2 ? `/api/public/calendar?${new URLSearchParams({ ...doctorQuery, from: startDay, days: String(DAY_COUNT) })}` : null,
  );
  const openList = (calendar.data?.dates ?? []).filter((d) => d >= startDay && d <= lastDay).sort();
  const openDays = new Set(openList);
  const date = pickedDate ?? openList[0] ?? startDay;
  const waitingForCalendar = !pickedDate && calendar.loading;
  const nextOpen = openList.find((d) => d > date) ?? openList.find((d) => d !== date);
  const slotsRequest = useResource<{ slots: string[] }>(
    step >= 2 && !waitingForCalendar ? `/api/public/availability?${new URLSearchParams({ ...doctorQuery, date })}` : null,
  );
  const slots = slotsRequest.data?.slots ?? [];
  const timeStillOpen = Boolean(time) && slots.includes(time);

  async function submit() {
    setSubmitError("");
    const cleanPhone = normalizePhone(phone);
    if (!reason) return setSubmitError("Юу үзүүлэхээ сонгоно уу.");
    if (name.trim().length < 2) return setSubmitError("Нэрээ оруулна уу.");
    if (!/^[6-9]\d{7}$/.test(cleanPhone))
      return setSubmitError("Утасны дугаараа 8 оронтойгоор зөв оруулна уу (жишээ: 99112233).");
    if (!timeStillOpen) {
      setStep(2);
      return setSubmitError("Сонгосон цаг дүүрсэн байна. Өөр цаг сонгоно уу.");
    }
    setSubmitting(true);
    try {
      setBooked(
        await api<Booked>("/api/public/booking", "POST", {
          name: name.trim(),
          phone: cleanPhone,
          ...(doctorId ? { doctorId } : {}),
          date,
          startTime: time,
          note: composeBookingNote(reason, note),
          birthDate: "",
          gender: "",
          guardianName: "",
          guardianPhone: "",
        }),
      );
    } catch (err) {
      setSubmitError((err as Error).message || "Захиалга илгээхэд алдаа гарлаа.");
      slotsRequest.retry();
    } finally {
      setSubmitting(false);
    }
  }

  function downloadIcs(b: Booked) {
    const ics = appointmentIcs({
      id: b.id,
      date: b.date,
      startTime: b.startTime,
      minutes,
      title: `${clinic.clinicName || "BB Dental"} — үзлэг`,
      location: clinic.address,
      description: `Эмч: ${b.doctorName || selectedDoctor?.name || ""}. Утас: ${contactPhone}`,
    });
    const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "bb-dental-cag.ics";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  if (booked)
    return (
      <section className="booking-success-panel gb-success" aria-live="polite">
        <div className="success-icon-badge">
          <CheckCircle2 size={48} aria-hidden="true" />
        </div>
        {embedded ? <h3>Таны цаг амжилттай бүртгэгдлээ</h3> : <h1>Таны цаг амжилттай бүртгэгдлээ</h1>}
        <p className="success-subtitle">
          Ресепшн <strong>{normalizePhone(phone)}</strong> дугаарт холбогдож баталгаажуулна.
        </p>
        <div className="success-details-card">
          <div className="success-detail-row">
            <Calendar size={18} aria-hidden="true" />
            <div>
              <small>Огноо, цаг</small>
              <strong>
                {prettyDay(booked.date)} · {booked.startTime}
              </strong>
            </div>
          </div>
          <div className="success-detail-row">
            <Stethoscope size={18} aria-hidden="true" />
            <div>
              <small>Эмч</small>
              <strong>{booked.doctorName || selectedDoctor?.name || "Хуваарьт сул эмч"}</strong>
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
        <div className="gb-success-actions">
          <button type="button" className="button" onClick={() => downloadIcs(booked)}>
            <CalendarPlus size={18} aria-hidden="true" /> Хуанлид нэмэх
          </button>
          <a href={contactTel} className="button button-outline">
            <Phone size={18} aria-hidden="true" /> Залгах
          </a>
          <Link href="/" className="button button-outline">
            Нүүр хуудас
          </Link>
        </div>
        <p className="gb-muted">Цагаа өөрчлөх, цуцлах бол эмнэлэг рүү залгана уу.</p>
      </section>
    );

  return (
    <div className={`gb-container gb-steps${embedded ? " gb-embedded" : ""}`} id="booking-flow">
      <header className="gb-header">
        <div className="gb-header-row">
          {step > 1 ? (
            <button
              type="button"
              className="gb-back"
              aria-label="Өмнөх алхам"
              onClick={() => setStep((s) => (s > 1 ? ((s - 1) as 1 | 2) : s))}
            >
              <ArrowLeft size={20} />
            </button>
          ) : (
            <span className="gb-back-spacer" aria-hidden="true" />
          )}
          <div className="gb-header-text">
            {embedded ? <h3 className="gb-embedded-title">Цаг захиалах</h3> : <h1>Цаг захиалах</h1>}
            <p>Ерөнхий үзлэг · {minutes} мин</p>
          </div>
          <span className="gb-back-spacer" aria-hidden="true" />
        </div>
        <ol className="gb-progress" aria-label={`Алхам ${step} / 3`}>
          {["Эмч", "Өдөр, цаг", "Мэдээлэл"].map((label, i) => (
            <li key={label} className={i + 1 < step ? "is-done" : i + 1 === step ? "is-current" : ""} aria-current={i + 1 === step ? "step" : undefined}>
              {i + 1 < step ? (
                <button type="button" className="gb-step-link" onClick={() => setStep((i + 1) as 1 | 2)} aria-label={`${label} алхам руу буцах`}>
                  <span>{i + 1}</span> {label}
                </button>
              ) : (
                <>
                  <span>{i + 1}</span> {label}
                </>
              )}
            </li>
          ))}
        </ol>
      </header>

      {catalog.error && <Feedback retry={catalog.retry}>{catalog.error}</Feedback>}
      {submitError && (
        <div className="flow-error-alert" role="alert">
          {submitError}
        </div>
      )}

      {step === 1 && (
        <section className="gb-section" aria-labelledby="gb-doctor-title">
          <h2 id="gb-doctor-title">Эмч сонгох</h2>
          <div className="gb-doctor-grid" role="radiogroup" aria-label="Эмч сонгох">
            {[{ id: "", name: "Аль ч эмч", specialty: "Хамгийн ойрын сул цаг", imageUrl: "" } as Entity, ...doctors].map((d) => (
              <button
                type="button"
                role="radio"
                aria-checked={doctorId === (d.id || "")}
                key={d.id || "any"}
                className={`gb-doctor ${doctorId === (d.id || "") ? "is-selected" : ""}`}
                onClick={() => {
                  setDoctorId(String(d.id || ""));
                  setPickedDate(null);
                  setTime("");
                  setStep(2);
                }}
              >
                <span
                  className="gb-doctor-avatar"
                  aria-hidden="true"
                  style={d.imageUrl ? { backgroundImage: `url("${cloudinaryUrl(String(d.imageUrl), { width: 96, height: 96 }).replace(/["\\\n]/g, "")}")` } : undefined}
                >
                  {!d.imageUrl && (d.id ? <Stethoscope size={22} /> : <Users size={22} />)}
                </span>
                <span className="gb-doctor-text">
                  <strong>{d.name}</strong>
                  <small>{d.specialty}</small>
                </span>
              </button>
            ))}
            {catalog.loading && [0, 1].map((i) => <span key={i} className="gb-doctor gb-skeleton" />)}
          </div>
        </section>
      )}

      {step === 2 && (
        <section className="gb-section" aria-labelledby="gb-time-title">
          <h2 id="gb-time-title">
            {selectedDoctor ? selectedDoctor.name : "Аль ч эмч"} · өдөр, цаг
          </h2>
          <DayStrip
            value={date}
            onChange={(d) => {
              if (d < startDay || d > lastDay) return;
              setPickedDate(d);
              setTime("");
            }}
            start={startDay}
            count={DAY_COUNT}
            today={startDay}
            disabled={(d) => !calendar.loading && !openDays.has(d)}
          />
          {slotsRequest.error ? (
            <Feedback retry={slotsRequest.retry}>{slotsRequest.error}</Feedback>
          ) : slotsRequest.loading || waitingForCalendar ? (
            <div className="gb-slots-grid" aria-busy="true">
              {Array.from({ length: 8 }, (_, i) => (
                <span key={i} className="time-slot-btn gb-skeleton" />
              ))}
            </div>
          ) : slots.length === 0 ? (
            <div className="gb-empty" role="status">
              <p>
                {openList.length === 0
                  ? "Ойрын 14 хоногт сул цаг алга."
                  : `${prettyDay(date)}-нд сул цаг алга.`}
              </p>
              <div className="gb-empty-actions">
                {nextOpen && (
                  <button type="button" className="button button-sm" onClick={() => { setPickedDate(nextOpen); setTime(""); }}>
                    Хамгийн ойрын сул өдөр: {prettyDay(nextOpen)}
                  </button>
                )}
                {doctorId && (
                  <button
                    type="button"
                    className="button button-sm button-outline"
                    onClick={() => {
                      setDoctorId("");
                      setPickedDate(null);
                      setTime("");
                    }}
                  >
                    <Users size={14} aria-hidden="true" /> Аль ч эмчээр харах
                  </button>
                )}
                <a href={contactTel} className="button button-sm button-outline">
                  <Phone size={14} aria-hidden="true" /> {contactPhone} залгах
                </a>
              </div>
            </div>
          ) : (
            <TimeSlotChips slots={slots} value={time} onChange={setTime} />
          )}
        </section>
      )}

      {step === 3 && (
        <form
          className="gb-section gb-form"
          aria-labelledby="gb-info-title"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
          id="gb-info-form"
        >
          <h2 id="gb-info-title">Таны мэдээлэл</h2>
          <p className="gb-muted">
            {prettyDay(date)} · {time} · {selectedDoctor?.name || "Аль ч эмч"}
          </p>
          <fieldset className="gb-reasons">
            <legend>
              <Stethoscope size={16} aria-hidden="true" /> Юу үзүүлэх вэ? <span className="req">*</span>
            </legend>
            <div className="gb-reason-list" role="radiogroup" aria-label="Юу үзүүлэх вэ?">
              {VISIT_REASONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  role="radio"
                  aria-checked={reason === r}
                  className={`gb-reason${reason === r ? " is-selected" : ""}`}
                  onClick={() => setReason(r)}
                >
                  {r}
                </button>
              ))}
            </div>
          </fieldset>
          <div className="gb-fields">
            <label className="form-group">
              <span>
                <User size={16} aria-hidden="true" /> Нэр <span className="req">*</span>
              </span>
              <input type="text" autoComplete="name" required minLength={2} maxLength={100} placeholder="Жишээ: Болд" value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label className="form-group">
              <span>
                <Phone size={16} aria-hidden="true" /> Утасны дугаар <span className="req">*</span>
              </span>
              <input type="tel" inputMode="tel" autoComplete="tel" required maxLength={15} placeholder="99112233" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </label>
            <label className="form-group gb-wide">
              <span>
                <MessageSquareText size={16} aria-hidden="true" /> Нэмэлт тайлбар{" "}
                <small>(заавал биш)</small>
              </span>
              <textarea
                rows={3}
                maxLength={1500}
                placeholder={reason === "Бусад" ? "Юу үзүүлэхээ товч бичнэ үү" : "Жишээ: зүүн доод араа 3 хоног өвдөж байна"}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
          </div>
        </form>
      )}

      {step > 1 && (
        <div className="gb-confirm gb-sticky">
          <div className="gb-summary" aria-live="polite">
            {timeStillOpen ? (
              <span>
                <strong>
                  {prettyDay(date)} · {time}
                </strong>{" "}
                · {minutes} мин
              </span>
            ) : (
              <span>Цагаа сонгоно уу</span>
            )}
          </div>
          {step === 2 ? (
            <button type="button" className="button gb-submit" disabled={!timeStillOpen} onClick={() => setStep(3)}>
              Үргэлжлүүлэх
            </button>
          ) : (
            <button type="submit" form="gb-info-form" className="button gb-submit" disabled={submitting || !timeStillOpen}>
              {submitting ? "Бүртгэж байна…" : "Цаг баталгаажуулах"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
