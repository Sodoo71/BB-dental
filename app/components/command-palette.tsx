"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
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
  // Mount the dialog fresh on every open so its state starts clean.
  if (!open) return null;
  return <CommandPaletteDialog onClose={onClose} role={role} />;
}

function CommandPaletteDialog({ onClose, role }: Omit<CommandPaletteProps, "open">) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchPatientItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const modalRef = useRef<HTMLDivElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    returnFocusRef.current = document.activeElement as HTMLElement | null;
    const focusTimer = setTimeout(() => inputRef.current?.focus(), 50);
    return () => {
      clearTimeout(focusTimer);
      // Return focus to whatever opened the palette.
      const target = returnFocusRef.current;
      if (target && document.contains(target)) target.focus();
    };
  }, []);

  const trimmed = query.trim();
  const searchable = trimmed.length >= 2;

  useEffect(() => {
    if (!searchable) return;

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      setError("");
      try {
        const res = await fetch(`/api/erp/global-search?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!res.ok) {
          const body = (await res.json().catch(() => null)) as { error?: string } | null;
          throw new Error(body?.error || "Хайлт амжилтгүй боллоо.");
        }
        const data = (await res.json()) as { items: SearchPatientItem[] };
        setResults(data.items || []);
        setSelectedIndex(0);
      } catch (err) {
        if (controller.signal.aborted) return;
        setResults([]);
        setError(err instanceof Error && err.message ? err.message : "Хайлт амжилтгүй боллоо.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 200);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [trimmed, searchable]);

  // Hide results from a previous query while the input is too short.
  const visibleResults = useMemo(() => (searchable ? results : []), [searchable, results]);
  const visibleError = searchable ? error : "";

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

  const openCardRef = useRef(handleOpenCard);
  useEffect(() => {
    openCardRef.current = handleOpenCard;
  });

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "Tab") {
        // Keep keyboard focus inside the dialog.
        const focusable = modalRef.current?.querySelectorAll<HTMLElement>(
          'input, button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
        );
        if (!focusable || focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        const active = document.activeElement;
        if (e.shiftKey && (active === first || !modalRef.current?.contains(active))) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && active === last) {
          e.preventDefault();
          first.focus();
        }
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((prev) => (visibleResults.length > 0 ? (prev + 1) % visibleResults.length : 0));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((prev) => (visibleResults.length > 0 ? (prev - 1 + visibleResults.length) % visibleResults.length : 0));
      } else if (
        e.key === "Enter" &&
        visibleResults[selectedIndex] &&
        document.activeElement === inputRef.current
      ) {
        e.preventDefault();
        openCardRef.current(visibleResults[selectedIndex].id);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [visibleResults, selectedIndex, onClose]);

  return (
    <div className="command-palette-backdrop" onClick={onClose}>
      <div
        ref={modalRef}
        className="command-palette-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Өвчтөн хурдан хайх"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="command-palette-input-wrap">
          <Search size={20} aria-hidden="true" />
          <input
            ref={inputRef}
            className="command-palette-input"
            placeholder="Өвчтөний нэр, утасны дугаар, регистрээр хайх..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Өвчтөн хайх"
            role="combobox"
            aria-expanded={visibleResults.length > 0}
            aria-controls="command-palette-results"
            aria-autocomplete="list"
            aria-activedescendant={visibleResults[selectedIndex] ? `command-item-${visibleResults[selectedIndex].id}` : undefined}
          />
          <kbd className="command-palette-esc" aria-hidden="true">ESC</kbd>
        </div>

        <div className="command-palette-results" id="command-palette-results" role="listbox" aria-label="Хайлтын үр дүн">
          {loading && searchable && <div className="command-palette-empty" role="status">Хайж байна...</div>}

          {!loading && visibleError && (
            <div className="command-palette-empty command-palette-error" role="alert">
              <AlertCircle size={14} aria-hidden="true" /> {visibleError}
            </div>
          )}

          {!loading && !visibleError && searchable && results.length === 0 && (
            <div className="command-palette-empty">Өвчтөн олдсонгүй.</div>
          )}

          {!searchable && (
            <div className="command-palette-empty">Нэр эсвэл утасны дугаараар хайлт хийнэ үү.</div>
          )}

          {!loading &&
            visibleResults.map((patient, index) => {
              const isSelected = index === selectedIndex;
              return (
                <div
                  key={patient.id}
                  id={`command-item-${patient.id}`}
                  role="option"
                  aria-selected={isSelected}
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
                          <Clock size={12} aria-hidden="true" /> Өнөөдөр: {patient.todayAppointment.time} ({patient.todayAppointment.doctor || "Эмч"})
                        </span>
                      )}

                      {patient.lastVisit && (
                        <span>
                          <Calendar size={12} aria-hidden="true" /> Сүүлийн үзлэг: {patient.lastVisit}
                        </span>
                      )}

                      {patient.unpaidBalance > 0 && (
                        <span style={{ color: "#ef4444", fontWeight: 600 }}>
                          <AlertCircle size={12} aria-hidden="true" /> Үлдэгдэл: {money(patient.unpaidBalance)}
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
                      <Calendar size={13} aria-hidden="true" />
                      <span>Цаг авах</span>
                    </button>
                    <button
                      type="button"
                      className="command-action-btn"
                      onClick={() => handleOpenCard(patient.id)}
                      title="Карт нээх"
                    >
                      <FileText size={13} aria-hidden="true" />
                      <span>Карт</span>
                    </button>
                    {role !== "DOCTOR" && (
                      <button
                        type="button"
                        className="command-action-btn"
                        onClick={() => handlePay(patient.id)}
                        title="Төлбөр авах"
                      >
                        <CreditCard size={13} aria-hidden="true" />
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
