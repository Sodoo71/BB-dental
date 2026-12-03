"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Phone,
  Search,
  Calendar,
  Clock,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { ClinicLogo } from "../components/clinic-branding";

type BookingItem = {
  id: string;
  date: string;
  startTime: string;
  status: string;
  service: { name: string };
  doctor: { name: string };
};

const statusMap: Record<string, { label: string; color: string }> = {
  PENDING: { label: "Хүлээгдэж буй", color: "var(--amber, #d97706)" },
  CONFIRMED: { label: "Баталгаажсан", color: "var(--teal, #0f766e)" },
  ARRIVED: { label: "Ирсэн", color: "var(--blue, #0284c7)" },
  COMPLETED: { label: "Дууссан", color: "var(--emerald, #10b981)" },
  CANCELLED: { label: "Цуцлагдсан", color: "var(--red, #ef4444)" },
  NO_SHOW: { label: "Ирээгүй", color: "var(--slate, #64748b)" },
};

export default function MyBookingsPage() {
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [hasSearched, setHasSearched] = useState(false);
  const [appointments, setAppointments] = useState<BookingItem[]>([]);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPhone = phone.trim().replace(/\D/g, "");
    if (!/^[89]\d{7}$/.test(cleanPhone)) {
      setError(
        "Монгол улсын 8 оронтой гар утасны дугаар оруулна уу (жишээ: 99112233).",
      );
      return;
    }

    setLoading(true);
    setError("");
    setHasSearched(true);

    try {
      const res = await fetch("/api/public/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: cleanPhone, confirmed: true }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(
          data.error ||
            "Захиалгын мэдээлэл олдсонгүй эсвэл өөр төхөөрөмжөөс хандаж байна.",
        );
      }

      const data = (await res.json()) as { appointments: BookingItem[] };
      setAppointments(data.appointments || []);
    } catch (err) {
      setError((err as Error).message);
      setAppointments([]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="public-home booking-page">
      <header className="booking-page-header">
        <Link href="/" className="booking-page-brand">
          <ClinicLogo width={40} height={40} alt="BB Dental Clinic" />
          <span>
            <strong>BB Dental Clinic</strong>
            <small>Миний цаг захиалгууд</small>
          </span>
        </Link>
        <div className="booking-header-actions">
          <a href="tel:+97695963531" className="booking-call-badge">
            <Phone size={15} />
            <span>9596-3531 Залгах</span>
          </a>
          <Link href="/" className="booking-back-home">
            <ArrowLeft size={16} /> <span>Нүүр хуудас</span>
          </Link>
        </div>
      </header>

      <main style={{ maxWidth: 720, margin: "40px auto", padding: "0 16px" }}>
        <div className="booking-step-panel">
          <div
            className="section-heading"
            style={{ textAlign: "center", marginBottom: 24 }}
          >
            <p className="eyebrow">ЗАХИАЛГА ШАЛГАХ</p>
            <h1 style={{ fontSize: "1.75rem", margin: "8px 0" }}>
              Таны товлосон цаг захиалгууд
            </h1>
            <p style={{ color: "#64748b" }}>
              Цаг захиалахдаа ашигласан утасны дугаараа оруулан захиалгын
              төлөвөө шалгана уу.
            </p>
          </div>

          <form
            onSubmit={handleLookup}
            style={{ display: "flex", gap: 10, marginBottom: 24 }}
          >
            <div style={{ flex: 1, position: "relative" }}>
              <input
                type="tel"
                placeholder="Утасны дугаар (жишээ: 95963531)"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                maxLength={8}
                style={{
                  width: "100%",
                  padding: "12px 16px",
                  fontSize: "1rem",
                  border: "1px solid #cbd5e1",
                  borderRadius: 12,
                  outline: "none",
                }}
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="button"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                padding: "12px 20px",
                borderRadius: 12,
              }}
            >
              <Search size={16} />
              <span>{loading ? "Шалгаж байна..." : "Шалгах"}</span>
            </button>
          </form>

          {error && (
            <div
              style={{
                padding: 14,
                marginBottom: 20,
                borderRadius: 12,
                backgroundColor: "#fef2f2",
                border: "1px solid #fecaca",
                color: "#991b1b",
                display: "flex",
                alignItems: "center",
                gap: 10,
              }}
            >
              <AlertCircle size={18} />
              <span>{error}</span>
            </div>
          )}

          {hasSearched && !loading && !error && appointments.length === 0 && (
            <div
              style={{
                textAlign: "center",
                padding: "36px 16px",
                color: "#64748b",
                backgroundColor: "#f8fafc",
                borderRadius: 16,
              }}
            >
              <Calendar
                size={36}
                style={{ margin: "0 auto 12px", opacity: 0.5 }}
              />
              <h3>Идэвхтэй захиалга олдсонгүй</h3>
              <p style={{ marginTop: 6, fontSize: "0.875rem" }}>
                Энэ төхөөрөмж дээр бүртгэлтэй захиалга байхгүй байна. Шинээр цаг
                захиалах бол доорх товч дээр дарна уу.
              </p>
              <Link
                href="/booking"
                className="button"
                style={{ display: "inline-block", marginTop: 16 }}
              >
                Шинэ цаг захиалах →
              </Link>
            </div>
          )}

          {appointments.length > 0 && (
            <div style={{ display: "grid", gap: 14 }}>
              {appointments.map((appt) => {
                const st = statusMap[appt.status] || {
                  label: appt.status,
                  color: "#64748b",
                };
                return (
                  <div
                    key={appt.id}
                    style={{
                      padding: 18,
                      border: "1px solid #e2e8f0",
                      borderRadius: 14,
                      backgroundColor: "#ffffff",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      boxShadow: "0 2px 6px rgba(0,0,0,0.03)",
                    }}
                  >
                    <div>
                      <h4
                        style={{
                          margin: "0 0 6px",
                          fontSize: "1.05rem",
                          color: "#0f172a",
                        }}
                      >
                        {appt.service.name}
                      </h4>
                      <div
                        style={{
                          display: "flex",
                          gap: 14,
                          fontSize: "0.875rem",
                          color: "#64748b",
                          flexWrap: "wrap",
                        }}
                      >
                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 5,
                          }}
                        >
                          <Calendar size={14} /> {appt.date}
                        </span>
                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 5,
                          }}
                        >
                          <Clock size={14} /> {appt.startTime}
                        </span>
                        <span>
                          Эмч: <strong>{appt.doctor.name}</strong>
                        </span>
                      </div>
                    </div>
                    <div>
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6,
                          padding: "6px 12px",
                          borderRadius: 20,
                          fontSize: "0.8rem",
                          fontWeight: 600,
                          backgroundColor: `${st.color}15`,
                          color: st.color,
                        }}
                      >
                        <CheckCircle2 size={13} />
                        {st.label}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </main>

      <footer className="booking-page-footer">
        <p>
          BB Dental Clinic · 3, 4-р хороолол, Бичлийн автобусны буудал дээр ·
          Утас: 9596-3531
        </p>
      </footer>
    </div>
  );
}
