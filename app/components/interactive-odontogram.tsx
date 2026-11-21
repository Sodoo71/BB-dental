"use client";

import React, { useState } from "react";
import { adultRows, babyRows } from "./dentition";

export type ToothSurface = "occlusal" | "mesial" | "distal" | "buccal" | "lingual";

export type SurfaceCondition =
  | "healthy"
  | "caries" // 🔴 Active Caries
  | "restoration" // 🔵 Existing Restorations
  | "completed" // 🟢 Completed at BB Dental
  | "extracted" // ⚫ Extracted / Missing
  | "endodontic"; // 🟡 Endodontic / Implant

export type ToothData = {
  status?: SurfaceCondition;
  surfaces?: Partial<Record<ToothSurface, SurfaceCondition>>;
};

export type OdontogramState = Record<number, ToothData>;

export const CONDITION_COLORS: Record<SurfaceCondition, { bg: string; border: string; label: string; text: string }> = {
  healthy: { bg: "var(--surface-color, #ffffff)", border: "#cbd5e1", label: "Эрүүл", text: "#475569" },
  caries: { bg: "#ef4444", border: "#b91c1c", label: "Идэвхтэй цоорол", text: "#ffffff" },
  restoration: { bg: "#3b82f6", border: "#1d4ed8", label: "Хуучин ломбо / Титэм", text: "#ffffff" },
  completed: { bg: "#10b981", border: "#047857", label: "BB Dental-д хийсэн", text: "#ffffff" },
  extracted: { bg: "#1f2937", border: "#111827", label: "Авхуулсан / Байхгүй", text: "#ffffff" },
  endodontic: { bg: "#f59e0b", border: "#b45309", label: "Сувгийн эмчилгээ / Имплант", text: "#ffffff" },
};

interface InteractiveOdontogramProps {
  initialState?: OdontogramState;
  selectedTooth?: number | null;
  onSelectTooth?: (tooth: number) => void;
  onUpdateCondition?: (tooth: number, surface: ToothSurface | "whole", condition: SurfaceCondition) => void;
  readOnly?: boolean;
}

export function InteractiveOdontogram({
  initialState = {},
  selectedTooth: externalSelected,
  onSelectTooth,
  onUpdateCondition,
  readOnly = false,
}: InteractiveOdontogramProps) {
  const [internalSelected, setInternalSelected] = useState<number | null>(null);
  const [isPrimary, setIsPrimary] = useState(false);
  const [activeCondition, setActiveCondition] = useState<SurfaceCondition>("caries");

  const selectedTooth = externalSelected !== undefined ? externalSelected : internalSelected;
  const rows = isPrimary ? babyRows : adultRows;

  const handleToothClick = (tooth: number) => {
    if (externalSelected === undefined) {
      setInternalSelected(tooth);
    }
    onSelectTooth?.(tooth);
  };

  const handleSurfaceClick = (tooth: number, surface: ToothSurface, e: React.MouseEvent) => {
    e.stopPropagation();
    if (readOnly) {
      handleToothClick(tooth);
      return;
    }
    handleToothClick(tooth);
    onUpdateCondition?.(tooth, surface, activeCondition);
  };

  const currentToothData = selectedTooth ? initialState[selectedTooth] : null;

  return (
    <div className="odontogram-container" role="region" aria-label="Интерактив шүдний схем (Odontogram)">
      {/* Top Header & Dentition Switcher */}
      <div className="odontogram-header">
        <div className="odontogram-type-selector">
          <button
            type="button"
            className={`odo-tab-btn ${!isPrimary ? "active" : ""}`}
            onClick={() => setIsPrimary(false)}
          >
            Байнгын шүд (Adult 32)
          </button>
          <button
            type="button"
            className={`odo-tab-btn ${isPrimary ? "active" : ""}`}
            onClick={() => setIsPrimary(true)}
          >
            Сүүн шүд (Pediatric 20)
          </button>
        </div>

        {/* Legend / Palette Selector */}
        {!readOnly && (
          <div className="odontogram-palette">
            <span className="palette-label">Сонгох төлөв:</span>
            {(["caries", "restoration", "completed", "extracted", "endodontic", "healthy"] as SurfaceCondition[]).map(
              (cond) => {
                const info = CONDITION_COLORS[cond];
                return (
                  <button
                    key={cond}
                    type="button"
                    className={`palette-item ${activeCondition === cond ? "is-active" : ""}`}
                    onClick={() => setActiveCondition(cond)}
                    title={info.label}
                  >
                    <span className="palette-swatch" style={{ backgroundColor: info.bg, borderColor: info.border }} />
                    <span className="palette-name">{info.label}</span>
                  </button>
                );
              },
            )}
          </div>
        )}
      </div>

      {/* Orientation Indicator */}
      <div className="odontogram-orientation">
        <span>◀ Өвчтөний баруун тал (Right)</span>
        <span>Өвчтөний зүүн тал (Left) ▶</span>
      </div>

      {/* Teeth Arch Grid */}
      <div className="odontogram-grid">
        {rows.map((row, rowIndex) => (
          <div key={rowIndex} className={`odontogram-row ${rowIndex === 0 ? "upper-arch" : "lower-arch"}`}>
            <span className="arch-label">{rowIndex === 0 ? "Дээд эрүү (Maxilla)" : "Доод эрүү (Mandible)"}</span>
            <div className="teeth-flex">
              {row.map((tooth) => {
                const toothData = initialState[tooth] || {};
                const isSelected = selectedTooth === tooth;
                const isExtracted = toothData.status === "extracted";
                const isWholeEndo = toothData.status === "endodontic";

                return (
                  <div
                    key={tooth}
                    className={`tooth-cell ${isSelected ? "selected-tooth" : ""} ${isExtracted ? "tooth-extracted" : ""}`}
                    onClick={() => handleToothClick(tooth)}
                    role="button"
                    tabIndex={0}
                    aria-label={`Шүд ${tooth}`}
                  >
                    <div className="tooth-fdi-label">
                      <strong>{tooth}</strong>
                    </div>

                    <div className="tooth-surface-box">
                      {isExtracted ? (
                        <div className="extracted-overlay" title="Авхуулсан / Байхгүй шүд">
                          <svg viewBox="0 0 44 44" className="extracted-cross">
                            <line x1="6" y1="6" x2="38" y2="38" stroke="#1f2937" strokeWidth="4" strokeLinecap="round" />
                            <line x1="38" y1="6" x2="6" y2="38" stroke="#1f2937" strokeWidth="4" strokeLinecap="round" />
                          </svg>
                        </div>
                      ) : isWholeEndo ? (
                        <div className="endo-whole-overlay" title="Сувгийн эмчилгээ / Имплант">
                          <div className="endo-ring" />
                        </div>
                      ) : null}

                      {/* 5 Anatomical Surfaces SVG */}
                      <svg viewBox="0 0 50 50" className="tooth-surfaces-svg" aria-hidden="true">
                        {/* Top: Buccal / Labial */}
                        <polygon
                          points="0,0 50,0 36,14 14,14"
                          className="surface-poly surface-buccal"
                          fill={CONDITION_COLORS[toothData.surfaces?.buccal || "healthy"].bg}
                          stroke="#94a3b8"
                          strokeWidth="1.2"
                          onClick={(e) => handleSurfaceClick(tooth, "buccal", e)}
                        >
                          <title>Buccal (Хацар тал)</title>
                        </polygon>

                        {/* Bottom: Lingual / Palatal */}
                        <polygon
                          points="14,36 36,36 50,50 0,50"
                          className="surface-poly surface-lingual"
                          fill={CONDITION_COLORS[toothData.surfaces?.lingual || "healthy"].bg}
                          stroke="#94a3b8"
                          strokeWidth="1.2"
                          onClick={(e) => handleSurfaceClick(tooth, "lingual", e)}
                        >
                          <title>Lingual / Palatal (Хэл/Тагнай тал)</title>
                        </polygon>

                        {/* Left: Mesial */}
                        <polygon
                          points="0,0 14,14 14,36 0,50"
                          className="surface-poly surface-mesial"
                          fill={CONDITION_COLORS[toothData.surfaces?.mesial || "healthy"].bg}
                          stroke="#94a3b8"
                          strokeWidth="1.2"
                          onClick={(e) => handleSurfaceClick(tooth, "mesial", e)}
                        >
                          <title>Mesial (Төв тал)</title>
                        </polygon>

                        {/* Right: Distal */}
                        <polygon
                          points="50,0 50,50 36,36 36,14"
                          className="surface-poly surface-distal"
                          fill={CONDITION_COLORS[toothData.surfaces?.distal || "healthy"].bg}
                          stroke="#94a3b8"
                          strokeWidth="1.2"
                          onClick={(e) => handleSurfaceClick(tooth, "distal", e)}
                        >
                          <title>Distal (Зах тал)</title>
                        </polygon>

                        {/* Center: Occlusal / Incisal */}
                        <rect
                          x="14"
                          y="14"
                          width="22"
                          height="22"
                          className="surface-poly surface-occlusal"
                          fill={CONDITION_COLORS[toothData.surfaces?.occlusal || "healthy"].bg}
                          stroke="#64748b"
                          strokeWidth="1.5"
                          onClick={(e) => handleSurfaceClick(tooth, "occlusal", e)}
                        >
                          <title>Occlusal / Incisal (Зажлах / Ирмэг гадаргуу)</title>
                        </rect>
                      </svg>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Selected Tooth Quick Details & Whole-Tooth Action */}
      {selectedTooth && (
        <div className="selected-tooth-bar">
          <div className="tooth-summary">
            <strong>Шүд №{selectedTooth}</strong>
            <span className="tooth-info-badges">
              {currentToothData?.status && (
                <span className="badge-pill" style={{ backgroundColor: CONDITION_COLORS[currentToothData.status].bg, color: CONDITION_COLORS[currentToothData.status].text }}>
                  {CONDITION_COLORS[currentToothData.status].label}
                </span>
              )}
              {Object.entries(currentToothData?.surfaces || {}).map(([surf, cond]) => {
                if (cond === "healthy") return null;
                const labels: Record<string, string> = {
                  occlusal: "Зажлах (O)",
                  mesial: "Төв (M)",
                  distal: "Зах (D)",
                  buccal: "Хацар (B)",
                  lingual: "Хэл (L)",
                };
                return (
                  <span
                    key={surf}
                    className="surface-tag"
                    style={{ borderLeft: `3px solid ${CONDITION_COLORS[cond as SurfaceCondition].bg}` }}
                  >
                    {labels[surf]}: {CONDITION_COLORS[cond as SurfaceCondition].label}
                  </span>
                );
              })}
            </span>
          </div>

          {!readOnly && (
            <div className="tooth-whole-actions">
              <button
                type="button"
                className="btn-tooth-action extracted"
                onClick={() => onUpdateCondition?.(selectedTooth, "whole", "extracted")}
              >
                ⚫ Авхуулсан болгох
              </button>
              <button
                type="button"
                className="btn-tooth-action endo"
                onClick={() => onUpdateCondition?.(selectedTooth, "whole", "endodontic")}
              >
                🟡 Имплант / Суваг
              </button>
              <button
                type="button"
                className="btn-tooth-action reset"
                onClick={() => onUpdateCondition?.(selectedTooth, "whole", "healthy")}
              >
                ⚪ Эрүүл болгох
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
