"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  MapPin,
  Phone,
  Sparkles,
  Stethoscope,
  User,
} from "lucide-react";
import { api, Feedback, useResource, type Entity } from "../erp/ui";
import { money, normalizePhone, today } from "@/lib/domain";
import ServiceBrowser from "./service-browser";
import { PRIMARY_CONCERNS, findMatchingService } from "./inline-quick-booking";

type Catalog = {
  services: Entity[];
  doctors: Entity[];
  clinic?: Record<string, string>;
};

// Next 14 days generator for horizontal pills
function getUpcomingDays(count = 14) {
  const days: {
    date: string;
    weekday: string;
    dayNumber: string;
    month: string;
    isToday: boolean;
    isTomorrow: boolean;
  }[] = [];
  const weekdays = ["Ня", "Да", "Мя", "Лх", "Пү", "Ба", "Бя"];
  const now = new Date();

  for (let i = 0; i < count; i++) {
    const d = new Date(now);
    d.setDate(d.getDate() + i);
    const dateStr = d.toISOString().slice(0, 10);
    days.push({
      date: dateStr,
      weekday: weekdays[d.getDay()],
      dayNumber: String(d.getDate()),
      month: `${d.getMonth() + 1}-р сар`,
      isToday: i === 0,
      isTomorrow: i === 1,
    });
  }
  return days;
}

export default function PublicClinic() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const initialServiceId = searchParams.get("service") || "";
  const initialDoctorId = searchParams.get("doctor") || "";
  const initialConcern = searchParams.get("concern") || "";
  const initialDate = searchParams.get("date") || today();
  const initialTime = searchParams.get("time") || "";

  const {
    data: catalogData,
    error: catalogError,
    loading: catalogLoading,
    retry: retryCatalog,
  } = useResource<Catalog>("/api/public/catalog");

  const catalog = catalogData || { services: [], doctors: [] };
  const services = catalog.services;
  const doctors = catalog.doctors;

  // Step 1: Concern/Service, Step 2: Date & Time, Step 3: Name & Phone
  const [step, setStep] = useState(1);
  const [selectedConcern, setSelectedConcern] = useState(
    initialConcern || "pain",
  );
  const [selectedService, setSelectedService] = useState<Entity | null>(null);
  const [showFullCatalog, setShowFullCatalog] = useState(false);

  const [doctorId, setDoctorId] = useState(initialDoctorId);
  const [date, setDate] = useState(initialDate);
  const [time, setTime] = useState(initialTime);

  // Step 3 Inputs
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [bookingSuccess, setBookingSuccess] = useState<{
    id: string;
    date: string;
    startTime: string;
  } | null>(null);

  // Initialize service from URL or concern
  const initialized = useRef(false);
  useEffect(() => {
    if (!services.length || initialized.current) return;
    initialized.current = true;

    if (initialServiceId) {
      const match = services.find((s) => s.id === initialServiceId);
      if (match) {
        setSelectedService(match);
        if (initialTime) setStep(3);
        else setStep(2);
        return;
      }
    }

    if (initialConcern) {
      const match = findMatchingService(services, initialConcern);
      if (match) setSelectedService(match);
      if (initialTime) setStep(3);
      else setStep(2);
      return;
    }

    const defaultMatch = findMatchingService(services, "pain");
    setSelectedService(defaultMatch);
  }, [services, initialServiceId, initialConcern, initialTime]);

  // Determine current active service
  const currentService =
    selectedService || findMatchingService(services, selectedConcern);

  // Suggestions / Available Slots
  const suggestionsUrl =
    currentService && date
      ? `/api/public/suggestions?${new URLSearchParams({
          serviceId: currentService.id,
          date,
        })}`
      : null;

  const {
    data: suggestionData,
    loading: suggestionsLoading,
    error: suggestionsError,
  } = useResource<{ suggestions: { doctor: Entity; slots: string[] }[] }>(
    suggestionsUrl,
  );

  const suggestions = suggestionData?.suggestions || [];

  // If a specific doctor is selected, get slots for that doctor; otherwise aggregate
  const availableSlots: string[] = Array.from(
    new Set(
      suggestions
        .filter((s) => !doctorId || s.doctor.id === doctorId)
        .flatMap((s) => s.slots),
    ),
  ).sort();

  // Divide slots into Morning (before 13:00) and Afternoon (13:00+)
  const morningSlots = availableSlots.filter((s) => s < "13:00");
  const afternoonSlots = availableSlots.filter((s) => s >= "13:00");

  const upcomingDays = getUpcomingDays(14);
  const contactPhone = catalog.clinic?.phone || "9596-3531";
  const contactTel = `tel:+976${contactPhone.replace(/\D/g, "").replace(/^976/, "")}`;

  // Handle concern selection
  function handleSelectConcern(concernId: string) {
    setSelectedConcern(concernId);
    const matched = findMatchingService(services, concernId);
    setSelectedService(matched);
    setTime("");
    setStep(2);
  }

  // Handle specific service from 79-catalog browser
  function handleSelectCustomService(srv: Entity) {
    setSelectedService(srv);
    setTime("");
    setShowFullCatalog(false);
    setStep(2);
  }

  // Submit fast booking
  async function handleSubmitBooking(e: React.FormEvent) {
    e.preventDefault();
    setSubmitError("");

    if (!name.trim() || name.trim().length < 2) {
      setSubmitError("Та нэрээ оруулна уу.");
      return;
    }
    const cleanPhone = normalizePhone(phone);
    if (!/^[6-9]\d{7}$/.test(cleanPhone)) {
      setSubmitError(
        "Утасны дугаараа 8 оронтой зөв оруулна уу (Жишээ: 99112233).",
      );
      return;
    }
    if (!currentService) {
      setSubmitError("Үйлчилгээ сонгогдоогүй байна.");
      return;
    }
    if (!date || !time) {
      setSubmitError("Өдөр болон цагаа сонгоно уу.");
      return;
    }

    // Pick doctor: either selected doctor, or first doctor with this slot available
    let chosenDoctorId = doctorId;
    if (!chosenDoctorId) {
      const match = suggestions.find((s) => s.slots.includes(time));
      chosenDoctorId = match?.doctor.id || doctors[0]?.id || "";
    }

    setSubmitting(true);
    try {
      const created = await api<{
        id: string;
        date: string;
        startTime: string;
      }>("/api/public/booking", "POST", {
        name: name.trim(),
        phone: cleanPhone,
        serviceId: currentService.id,
        doctorId: chosenDoctorId,
        date,
        startTime: time,
        note: note.trim(),
        birthDate: "",
        gender: "",
        guardianName: "",
        guardianPhone: "",
      });

      setBookingSuccess(created);
      setStep(4);
    } catch (err) {
      setSubmitError(
        (err as Error).message || "Захиалга илгээхэд алдаа гарлаа.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flow-30s-container" id="booking-flow">
      {/* Step Progress Pills */}
      {!bookingSuccess && (
        <div className="flow-steps-indicator">
          <div
            className={`flow-step-item ${step === 1 ? "is-active" : step > 1 ? "is-done" : ""}`}
          >
            <span className="step-circle">{step > 1 ? "✓" : "1"}</span>
            <span className="step-label">Зовиур / Чиглэл</span>
          </div>
          <div className="flow-step-divider" />
          <div
            className={`flow-step-item ${step === 2 ? "is-active" : step > 2 ? "is-done" : ""}`}
          >
            <span className="step-circle">{step > 2 ? "✓" : "2"}</span>
            <span className="step-label">Өдөр & 30-мин Цаг</span>
          </div>
          <div className="flow-step-divider" />
          <div className={`flow-step-item ${step === 3 ? "is-active" : ""}`}>
            <span className="step-circle">3</span>
            <span className="step-label">Нэр & Утас</span>
          </div>
        </div>
      )}

      {catalogError && <Feedback retry={retryCatalog}>{catalogError}</Feedback>}

      {/* ================= STEP 1: 5 PRIMARY CONCERNS ================= */}
      {step === 1 && (
        <section className="booking-step-panel">
          <div className="step-panel-header">
            <span className="step-badge">
              Алхам 1 / 3 · 30 секундын захиалга
            </span>
            <h2>Танд шүдний ямар тусламж хэрэгтэй вэ?</h2>
            <p>Өөрт тохирох зовиур эсвэл үйлчилгээний чиглэлийг сонгоно уу.</p>
          </div>

          <div className="flow-concerns-grid">
            {PRIMARY_CONCERNS.map((c) => {
              const active = selectedConcern === c.id;
              return (
                <button
                  type="button"
                  key={c.id}
                  className={`flow-concern-card ${active ? "is-selected" : ""}`}
                  onClick={() => handleSelectConcern(c.id)}
                >
                  <span className="concern-card-icon">{c.icon}</span>
                  <div className="concern-card-body">
                    <span className="concern-card-title">{c.title}</span>
                    <span className="concern-card-desc">{c.subtitle}</span>
                  </div>
                  <span className="concern-card-tag">{c.tag}</span>
                </button>
              );
            })}
          </div>

          {/* Toggle for Full 79 Services */}
          <div className="flow-detailed-tariff-toggle">
            <button
              type="button"
              className="btn-toggle-tariff"
              onClick={() => setShowFullCatalog(!showFullCatalog)}
            >
              <span>↗ Үнийн дэлгэрэнгүй тариф харах (79 үйлчилгээ)</span>
              {showFullCatalog ? (
                <ChevronUp size={16} />
              ) : (
                <ChevronDown size={16} />
              )}
            </button>
          </div>

          {showFullCatalog && (
            <div className="flow-expanded-browser">
              <h4>Бүх 79 үйлчилгээнээс сонгох:</h4>
              <ServiceBrowser
                services={services}
                loading={catalogLoading}
                onSelect={handleSelectCustomService}
              />
            </div>
          )}

          <div className="flow-help-box">
            <Phone size={16} />
            <span>
              Ямар үйлчилгээ сонгохоо мэдэхгүй байна уу? Бид зөвлөе:{" "}
              <a href={contactTel}>9596-3531 залгах</a>
            </span>
          </div>
        </section>
      )}

      {/* ================= STEP 2: DATE & 30-MIN TIME SLOTS ================= */}
      {step === 2 && (
        <section className="booking-step-panel">
          <div className="step-panel-header">
            <span className="step-badge">Алхам 2 / 3 · Өдөр, цагаа сонгох</span>
            <h2>Боломжтой өдөр болон 30 минутын цагаа сонгоно уу</h2>
          </div>

          {/* Selected Concern Pill */}
          <div className="selected-summary-pill">
            <div className="summary-left">
              <span className="pill-icon">
                {PRIMARY_CONCERNS.find((c) => c.id === selectedConcern)?.icon ||
                  "🩺"}
              </span>
              <div>
                <strong>{currentService?.name || "Шүдний үзлэг"}</strong>
                <small>
                  Хугацаа: 30 минут · {money(currentService?.price || 0)}
                </small>
              </div>
            </div>
            <button
              type="button"
              className="btn-pill-change"
              onClick={() => setStep(1)}
            >
              Өөрчлөх
            </button>
          </div>

          {/* Doctor filter dropdown (optional) */}
          <div className="flow-doctor-select-wrapper">
            <label htmlFor="flow-doctor-select">
              <Stethoscope size={16} />
              <span>Үзүүлэх эмч:</span>
            </label>
            <select
              id="flow-doctor-select"
              value={doctorId}
              onChange={(e) => {
                setDoctorId(e.target.value);
                setTime("");
              }}
            >
              <option value="">Бүх эмч нар (Хамгийн ойрын сул цаг)</option>
              {doctors.map((d) => (
                <option value={d.id} key={d.id}>
                  {d.name} · {d.specialty}
                </option>
              ))}
            </select>
          </div>

          {/* Horizontal Scroll Days */}
          <div className="horizontal-days-container">
            <div className="horizontal-days-scroll">
              {upcomingDays.map((d) => {
                const isSelected = date === d.date;
                return (
                  <button
                    type="button"
                    key={d.date}
                    className={`day-pill-btn ${isSelected ? "is-selected" : ""}`}
                    onClick={() => {
                      setDate(d.date);
                      setTime("");
                    }}
                  >
                    <span className="day-weekday">{d.weekday}</span>
                    <span className="day-number">{d.dayNumber}</span>
                    <span className="day-badge">
                      {d.isToday
                        ? "Өнөөдөр"
                        : d.isTomorrow
                          ? "Маргааш"
                          : d.month}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 30-Minute Time Slots Section */}
          <div className="flow-time-slots-section">
            <div className="slots-section-header">
              <Clock size={16} />
              <h4>{date} өдрийн 30 минутын боломжит цагууд:</h4>
            </div>

            {suggestionsLoading ? (
              <div className="flow-slots-loading">
                <Clock size={20} className="spin" /> Боломжит цагуудыг тооцоолж
                байна…
              </div>
            ) : availableSlots.length === 0 ? (
              <div className="flow-slots-empty">
                <p>Энэ өдрийн цагууд захиалагдсан байна.</p>
                <p>
                  Дээрх хуанлигаас өөр өдөр сонгоно уу эсвэл шууд утсаар
                  холбогдоно уу.
                </p>
                <a href={contactTel} className="button button-sm">
                  📞 9596-3531 Залгах
                </a>
              </div>
            ) : (
              <div className="slots-groups-container">
                {/* Morning Slots */}
                {morningSlots.length > 0 && (
                  <div className="slots-group">
                    <span className="slots-group-title">
                      ☀️ Өглөөний цагууд (09:00 - 12:30)
                    </span>
                    <div className="slots-grid">
                      {morningSlots.map((s) => (
                        <button
                          type="button"
                          key={s}
                          className={`time-slot-btn ${time === s ? "is-selected" : ""}`}
                          onClick={() => setTime(s)}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Afternoon Slots */}
                {afternoonSlots.length > 0 && (
                  <div className="slots-group">
                    <span className="slots-group-title">
                      ⛅ Үдээс хойших цагууд (13:00 - 18:30)
                    </span>
                    <div className="slots-grid">
                      {afternoonSlots.map((s) => (
                        <button
                          type="button"
                          key={s}
                          className={`time-slot-btn ${time === s ? "is-selected" : ""}`}
                          onClick={() => setTime(s)}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Navigation */}
          <div className="flow-nav-buttons">
            <button
              type="button"
              className="flow-back-btn"
              onClick={() => setStep(1)}
            >
              <ArrowLeft size={16} /> Буцах
            </button>
            <button
              type="button"
              className="button flow-continue-btn"
              disabled={!time}
              onClick={() => setStep(3)}
            >
              Үргэлжлүүлэх ({time ? `${time} цаг` : "Цагаа сонгоно уу"}){" "}
              <ArrowRight size={16} />
            </button>
          </div>
        </section>
      )}

      {/* ================= STEP 3: NAME & PHONE ONLY ================= */}
      {step === 3 && (
        <section className="booking-step-panel">
          <div className="step-panel-header">
            <span className="step-badge">Алхам 3 / 3 · Баталгаажуулах</span>
            <h2>Захиалгын эзний мэдээлэл</h2>
            <p>Бид таны цагийг утсаар баталгаажуулах болно.</p>
          </div>

          {/* Booking Summary Box */}
          <div className="flow-booking-summary-box">
            <div className="summary-row">
              <span className="label">Үйлчилгээ:</span>
              <strong>{currentService?.name || "Шүдний үзлэг"}</strong>
            </div>
            <div className="summary-row">
              <span className="label">Огноо, Цаг:</span>
              <strong className="text-emerald">
                {date} өдөр · {time} цаг (30 минут)
              </strong>
            </div>
            <div className="summary-row">
              <span className="label">Эмч:</span>
              <span>
                {doctors.find((d) => d.id === doctorId)?.name ||
                  "Хуваарьт сул эмч"}
              </span>
            </div>
            <div className="summary-row">
              <span className="label">Хаяг:</span>
              <small>
                БГД, 3, 4-р хороолол, Бичлийн автобусны буудал дээр, BB Dental
              </small>
            </div>
          </div>

          {submitError && (
            <div className="flow-error-alert" role="alert">
              {submitError}
            </div>
          )}

          <form onSubmit={handleSubmitBooking} className="flow-contact-form">
            <div className="form-group">
              <label htmlFor="patient-name">
                <User size={16} /> Таны нэр <span className="req">*</span>
              </label>
              <input
                id="patient-name"
                type="text"
                required
                minLength={2}
                placeholder="Жишээ: Болд"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoFocus
              />
            </div>

            <div className="form-group">
              <label htmlFor="patient-phone">
                <Phone size={16} /> Утасны дугаар <span className="req">*</span>
              </label>
              <input
                id="patient-phone"
                type="tel"
                required
                pattern="[0-9 +\-]{8,15}"
                placeholder="Жишээ: 88112233 эсвэл 99112233"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
              <span className="form-hint">
                Захиалгын баталгаажуулалт энэ дугаарт ирнэ.
              </span>
            </div>

            <div className="form-group">
              <label htmlFor="patient-note">
                Нэмэлт тэмдэглэл / Зовиур (заавал биш)
              </label>
              <textarea
                id="patient-note"
                rows={2}
                placeholder="Жишээ: Баруун дээд араа хүйтэн усанд янгинаж байна…"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>

            {/* Back Button */}
            <div className="form-action-links">
              <button
                type="button"
                className="flow-back-btn"
                onClick={() => setStep(2)}
              >
                <ArrowLeft size={16} /> Өдөр, цаг солих
              </button>
            </div>

            {/* Sticky Bottom Bar on Mobile */}
            <div className="sticky-booking-bottom-bar">
              <div className="sticky-bottom-summary">
                <span className="sticky-item-date">
                  {date} · {time}
                </span>
                <span className="sticky-item-service">
                  {currentService?.name}
                </span>
              </div>
              <button
                type="submit"
                className="sticky-confirm-btn"
                disabled={submitting}
              >
                {submitting ? "Бүртгэж байна…" : "🟢 ЦАГ БАТАЛГААЖУУЛАХ"}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* ================= STEP 4: SUCCESS CONFIRMATION ================= */}
      {bookingSuccess && (
        <section className="booking-success-panel" aria-live="polite">
          <div className="success-icon-badge">
            <CheckCircle2 size={48} />
          </div>
          <h2>Таны захиалга амжилттай бүртгэгдлээ!</h2>
          <p className="success-subtitle">
            Ресепшн таны <strong>{phone}</strong> дугаарт удахгүй холбогдож
            баталгаажуулна.
          </p>

          <div className="success-details-card">
            <div className="success-detail-row">
              <Calendar size={18} />
              <div>
                <small>Үзлэгийн огноо & цаг</small>
                <strong>
                  {bookingSuccess.date} өдөр · {bookingSuccess.startTime} цаг
                </strong>
              </div>
            </div>
            <div className="success-detail-row">
              <Sparkles size={18} />
              <div>
                <small>Сонгосон үйлчилгээ</small>
                <strong>{currentService?.name}</strong>
              </div>
            </div>
            <div className="success-detail-row">
              <MapPin size={18} />
              <div>
                <small>Эмнэлгийн хаяг</small>
                <span>
                  БГД, 3, 4-р хороолол, Бичлийн автобусны буудал дээр,
                  Азифармтай байр 3 давхар
                </span>
              </div>
            </div>
          </div>

          <div className="success-actions">
            <Link href="/" className="button">
              Нүүр хуудас руу буцах
            </Link>
            <Link href="/my-bookings" className="button button-outline">
              Миний захиалгууд харах
            </Link>
            <a href={contactTel} className="button button-outline">
              <Phone size={16} /> 9596-3531 Лавлах
            </a>
          </div>
        </section>
      )}
    </div>
  );
}
