"use client";

import React, { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { Search, Calendar, FileText, CreditCard, Clock, AlertCircle } from "lucide-react";
import { money } from "@/lib/domain";

export type SearchPatientItem = {
  id: string;
  name: string;
  phone: string;
  birthYear: string | null;
  lastVisit: string | null;
  todayAppointment: {
    time: string;
    status: string;
    doctor?: string;
  } | null;
  unpaidBalance: number;
};

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  role: string;
}

export function CommandPalette({ open, onClose, role }: CommandPaletteProps) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchPatientItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 50);
      setQuery("");
      setResults([]);
      setSelectedIndex(0);
    }
  }, [open]);

  useEffect(() => {
    if (!query.trim() || query.length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }

    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/erp/global-search?q=${encodeURIComponent(query.trim())}`);
        if (res.ok) {
          const data = (await res.json()) as { items: SearchPatientItem[] };
          setResults(data.items || []);
          setSelectedIndex(0);
        }
      } catch {
        // Ignore fetch errors
      } finally {
        setLoading(false);
      }
    }, 200);

    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!open) return;

      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((prev) => (results.length > 0 ? (prev + 1) % results.length : 0));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((prev) => (results.length > 0 ? (prev - 1 + results.length) % results.length : 0));
      } else if (e.key === "Enter" && results[selectedIndex]) {
        e.preventDefault();
        handleOpenCard(results[selectedIndex].id);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, results, selectedIndex, onClose]);

  if (!open) return null;

  const handleOpenCard = (patientId: string) => {
    onClose();
    router.push(`/erp/patients?patient=${patientId}`);
  };

  const handleBook = (patientId: string) => {
    onClose();
    router.push(role === "DOCTOR" ? `/erp/calendar?patient=${patientId}` : `/erp/appointments?patient=${patientId}`);
  };

  const handlePay = (patientId: string) => {
    onClose();
    router.push(`/erp/payments?patient=${patientId}`);
  };

  return (
    <div className="command-palette-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="command-palette-modal" onClick={(e) => e.stopPropagation()}>
        <div className="command-palette-input-wrap">
          <Search size={20} />
          <input
            ref={inputRef}
            className="command-palette-input"
            placeholder="Өвчтөний нэр, утасны дугаар, регистрээр хайх..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Өвчтөн хайх"
          />
          <kbd className="command-palette-esc">ESC</kbd>
        </div>

        <div className="command-palette-results">
          {loading && <div className="command-palette-empty">Хайж байна...</div>}

          {!loading && query.length >= 2 && results.length === 0 && (
            <div className="command-palette-empty">Өвчтөн олдсонгүй.</div>
          )}

          {!loading && query.length < 2 && (
            <div className="command-palette-empty">Нэр эсвэл утасны дугаараар хайлт хийнэ үү.</div>
          )}

          {!loading &&
            results.map((patient, index) => {
              const isSelected = index === selectedIndex;
              return (
                <div
                  key={patient.id}
                  className={`command-item ${isSelected ? "is-selected" : ""}`}
                  onMouseEnter={() => setSelectedIndex(index)}
                >
                  <div className="command-patient-main" onClick={() => handleOpenCard(patient.id)}>
                    <div className="command-patient-name">
                      <span>{patient.name}</span>
                      <small style={{ color: "#64748b", fontWeight: "normal" }}>({patient.phone})</small>
                      {patient.birthYear && (
                        <small style={{ color: "#94a3b8", fontWeight: "normal" }}>· {patient.birthYear} он</small>
                      )}
                    </div>

                    <div className="command-patient-meta">
                      {patient.todayAppointment && (
                        <span style={{ color: "#0d9488", fontWeight: 600 }}>
                          <Clock size={12} /> Өнөөдөр: {patient.todayAppointment.time} ({patient.todayAppointment.doctor || "Эмч"})
                        </span>
                      )}

                      {patient.lastVisit && (
                        <span>
                          <Calendar size={12} /> Сүүлийн үзлэг: {patient.lastVisit}
                        </span>
                      )}

                      {patient.unpaidBalance > 0 && (
                        <span style={{ color: "#ef4444", fontWeight: 600 }}>
                          <AlertCircle size={12} /> Үлдэгдэл: {money(patient.unpaidBalance)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="command-patient-actions">
                    <button
                      type="button"
                      className="command-action-btn"
                      onClick={() => handleBook(patient.id)}
                      title="Цаг авах"
                    >
                      <Calendar size={13} />
                      <span>Цаг авах</span>
                    </button>
                    <button
                      type="button"
                      className="command-action-btn"
                      onClick={() => handleOpenCard(patient.id)}
                      title="Карт нээх"
                    >
                      <FileText size={13} />
                      <span>Карт</span>
                    </button>
                    {role !== "DOCTOR" && (
                      <button
                        type="button"
                        className="command-action-btn"
                        onClick={() => handlePay(patient.id)}
                        title="Төлбөр авах"
                      >
                        <CreditCard size={13} />
                        <span>Төлбөр</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
        </div>

        <div className="command-palette-footer">
          <span>Сонгох: ↑ ↓ · Нээх: Enter</span>
          <span>Хаах: Esc</span>
        </div>
      </div>
    </div>
  );
}
