"use client";

import React, { useState } from "react";
import { adultRows, babyRows } from "./dentition";

export type ToothSurface =
  "occlusal" | "mesial" | "distal" | "buccal" | "lingual";
const surfaceOrder: ToothSurface[] = [
  "occlusal",
  "mesial",
  "distal",
  "buccal",
  "lingual",
];
const surfaceNames: Record<ToothSurface, string> = {
  occlusal: "Зажлах / зүсэх ирмэг",
  mesial: "Нумын төв рүү харсан тал",
  distal: "Нумын төвөөс хол тал",
  buccal: "Хацар / уруулын тал",
  lingual: "Хэл / тагнайн тал",
};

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

export const CONDITION_COLORS: Record<
  SurfaceCondition,
  { bg: string; border: string; label: string; text: string }
> = {
  healthy: {
    bg: "var(--surface-color, #ffffff)",
    border: "#cbd5e1",
    label: "Эрүүл",
    text: "#475569",
  },
  caries: {
    bg: "#ef4444",
    border: "#b91c1c",
    label: "Цоорол",
    text: "#ffffff",
  },
  restoration: {
    bg: "#3b82f6",
    border: "#1d4ed8",
    label: "Өмнөх ломбо / бүрээс",
    text: "#ffffff",
  },
  completed: {
    bg: "#10b981",
    border: "#047857",
    label: "Эмнэлэгт хийсэн эмчилгээ",
    text: "#ffffff",
  },
  extracted: {
    bg: "#1f2937",
    border: "#111827",
    label: "Авхуулсан / байхгүй",
    text: "#ffffff",
  },
  endodontic: {
    bg: "#f59e0b",
    border: "#b45309",
    label: "Суваг / имплант",
    text: "#ffffff",
  },
};

interface InteractiveOdontogramProps {
  initialState?: OdontogramState;
  selectedTooth?: number | null;
  onSelectTooth?: (tooth: number) => void;
  onTreatTooth?: (tooth: number) => void;
  onUpdateCondition?: (
    tooth: number,
    surface: ToothSurface | "whole",
    condition: SurfaceCondition,
  ) => void;
  readOnly?: boolean;
}

export function InteractiveOdontogram({
  initialState = {},
  selectedTooth: externalSelected,
  onSelectTooth,
  onTreatTooth,
  onUpdateCondition,
  readOnly = false,
}: InteractiveOdontogramProps) {
  const [internalSelected, setInternalSelected] = useState<number | null>(null);
  const [isPrimary, setIsPrimary] = useState(false);
  const [activeCondition, setActiveCondition] =
    useState<SurfaceCondition>("caries");
  const [selectedSurface, setSelectedSurface] = useState<{
    tooth: number;
    surface: ToothSurface;
  } | null>(null);

  const selectedTooth =
    externalSelected !== undefined ? externalSelected : internalSelected;
  const rows = isPrimary ? babyRows : adultRows;

  const handleToothClick = (tooth: number) => {
    if (externalSelected === undefined) {
      setInternalSelected(tooth);
    }
    setSelectedSurface(null);
    onSelectTooth?.(tooth);
  };

  const handleSurfaceSelect = (tooth: number, surface: ToothSurface) => {
    setSelectedSurface({ tooth, surface });
    if (externalSelected === undefined) setInternalSelected(tooth);
    onSelectTooth?.(tooth);
    if (!readOnly) onUpdateCondition?.(tooth, surface, activeCondition);
  };

  const handleSurfaceClick = (
    tooth: number,
    surface: ToothSurface,
    event: React.MouseEvent<SVGElement>,
  ) => {
    event.stopPropagation();
    handleSurfaceSelect(tooth, surface);
  };

  const handleSurfaceKeyDown = (
    tooth: number,
    surface: ToothSurface,
    event: React.KeyboardEvent<SVGElement>,
  ) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    handleSurfaceSelect(tooth, surface);
  };

  const currentToothData = selectedTooth ? initialState[selectedTooth] : null;

  return (
    <div
      className="odontogram-container"
      role="region"
      aria-label="Шүдний зураглал"
    >
      <div className="odontogram-header">
        <div
          className="odontogram-type-selector"
          role="group"
          aria-label="Шүдний төрөл сонгох"
        >
          <button
            type="button"
            className={`odo-tab-btn ${!isPrimary ? "active" : ""}`}
            aria-pressed={!isPrimary}
            onClick={() => {
              setIsPrimary(false);
              setSelectedSurface(null);
              if (externalSelected === undefined) setInternalSelected(null);
            }}
          >
            Байнгын шүд <span>32</span>
          </button>
          <button
            type="button"
            className={`odo-tab-btn ${isPrimary ? "active" : ""}`}
            aria-pressed={isPrimary}
            onClick={() => {
              setIsPrimary(true);
              setSelectedSurface(null);
              if (externalSelected === undefined) setInternalSelected(null);
            }}
          >
            Сүүн шүд <span>20</span>
          </button>
        </div>

        <div className="odontogram-palette" aria-label="Тэмдэглэгээний тайлбар">
          <span className="palette-label">
            {!readOnly && onUpdateCondition ? "Тэмдэглэх төлөв" : "Тэмдэглэгээ"}
          </span>
          {(
            [
              "caries",
              "restoration",
              "completed",
              "extracted",
              "endodontic",
              "healthy",
            ] as SurfaceCondition[]
          ).map((condition) => {
            const info = CONDITION_COLORS[condition];
            const canUpdate = !readOnly && onUpdateCondition;
            const swatch = (
              <span
                className="palette-swatch"
                style={{
                  backgroundColor: info.bg,
                  borderColor: info.border,
                }}
                aria-hidden="true"
              />
            );
            return canUpdate ? (
              <button
                key={condition}
                type="button"
                className={`palette-item ${activeCondition === condition ? "is-active" : ""}`}
                aria-pressed={activeCondition === condition}
                onClick={() => setActiveCondition(condition)}
              >
                {swatch}
                <span className="palette-name">{info.label}</span>
              </button>
            ) : (
              <span key={condition} className="palette-item palette-static">
                {swatch}
                <span className="palette-name">{info.label}</span>
              </span>
            );
          })}
        </div>
      </div>

      <div
        className="odontogram-orientation"
        aria-label="Өвчтөний харах чиглэл"
      >
        <span>← Өвчтөний баруун тал</span>
        <span>Өвчтөний зүүн тал →</span>
      </div>

      <div className="odontogram-grid">
        {rows.map((row, rowIndex) => (
          <div
            key={rowIndex}
            className={`odontogram-row ${rowIndex === 0 ? "upper-arch" : "lower-arch"}`}
          >
            <span className="arch-label">
              {rowIndex === 0 ? "Дээд эрүү" : "Доод эрүү"}
            </span>
            <div className="teeth-flex">
              {row.map((tooth, toothIndex) => {
                const toothData = initialState[tooth] || {};
                const isSelected = selectedTooth === tooth;
                const isExtracted = toothData.status === "extracted";
                const isWholeEndo = toothData.status === "endodontic";
                const isPatientRightSide = toothIndex < row.length / 2;
                const topSurface: ToothSurface =
                  rowIndex === 0 ? "buccal" : "lingual";
                const bottomSurface: ToothSurface =
                  rowIndex === 0 ? "lingual" : "buccal";
                const leftSurface: ToothSurface = isPatientRightSide
                  ? "distal"
                  : "mesial";
                const rightSurface: ToothSurface = isPatientRightSide
                  ? "mesial"
                  : "distal";

                return (
                  <div
                    key={tooth}
                    className={`tooth-cell ${isSelected ? "selected-tooth" : ""} ${toothIndex === 8 ? "tooth-midline" : ""} ${isExtracted ? "tooth-extracted" : ""}`}
                  >
                    <button
                      type="button"
                      className="tooth-fdi-label"
                      aria-label={`Шүд ${tooth} сонгох`}
                      aria-pressed={isSelected}
                      onClick={() => handleToothClick(tooth)}
                    >
                      {tooth}
                    </button>

                    <div className="tooth-surface-box">
                      {isExtracted ? (
                        <div
                          className="extracted-overlay"
                          title="Авхуулсан / Байхгүй шүд"
                        >
                          <svg viewBox="0 0 44 44" className="extracted-cross">
                            <line
                              x1="6"
                              y1="6"
                              x2="38"
                              y2="38"
                              stroke="#1f2937"
                              strokeWidth="4"
                              strokeLinecap="round"
                            />
                            <line
                              x1="38"
                              y1="6"
                              x2="6"
                              y2="38"
                              stroke="#1f2937"
                              strokeWidth="4"
                              strokeLinecap="round"
                            />
                          </svg>
                        </div>
                      ) : isWholeEndo ? (
                        <div
                          className="endo-whole-overlay"
                          title="Сувгийн эмчилгээ / Имплант"
                        >
                          <div className="endo-ring" />
                        </div>
                      ) : null}

                      <svg
                        viewBox="0 0 50 50"
                        className="tooth-surfaces-svg"
                        role="group"
                        aria-label={`Шүд ${tooth}-ний гадаргуу`}
                      >
                        <polygon
                          points="0,0 50,0 36,14 14,14"
                          className={`surface-poly surface-${topSurface}`}
                          data-selected={
                            selectedSurface?.tooth === tooth &&
                            selectedSurface.surface === topSurface
                          }
                          fill={
                            CONDITION_COLORS[
                              toothData.surfaces?.[topSurface] || "healthy"
                            ].bg
                          }
                          stroke="#94a3b8"
                          strokeWidth="1.2"
                          role="button"
                          tabIndex={0}
                          aria-label={`Шүд ${tooth}, ${surfaceNames[topSurface]}`}
                          aria-pressed={
                            selectedSurface?.tooth === tooth &&
                            selectedSurface.surface === topSurface
                          }
                          onClick={(event) =>
                            handleSurfaceClick(tooth, topSurface, event)
                          }
                          onKeyDown={(event) =>
                            handleSurfaceKeyDown(tooth, topSurface, event)
                          }
                        >
                          <title>{surfaceNames[topSurface]}</title>
                        </polygon>

                        <polygon
                          points="14,36 36,36 50,50 0,50"
                          className={`surface-poly surface-${bottomSurface}`}
                          data-selected={
                            selectedSurface?.tooth === tooth &&
                            selectedSurface.surface === bottomSurface
                          }
                          fill={
                            CONDITION_COLORS[
                              toothData.surfaces?.[bottomSurface] || "healthy"
                            ].bg
                          }
                          stroke="#94a3b8"
                          strokeWidth="1.2"
                          role="button"
                          tabIndex={0}
                          aria-label={`Шүд ${tooth}, ${surfaceNames[bottomSurface]}`}
                          aria-pressed={
                            selectedSurface?.tooth === tooth &&
                            selectedSurface.surface === bottomSurface
                          }
                          onClick={(event) =>
                            handleSurfaceClick(tooth, bottomSurface, event)
                          }
                          onKeyDown={(event) =>
                            handleSurfaceKeyDown(tooth, bottomSurface, event)
                          }
                        >
                          <title>{surfaceNames[bottomSurface]}</title>
                        </polygon>

                        <polygon
                          points="0,0 14,14 14,36 0,50"
                          className={`surface-poly surface-${leftSurface}`}
                          data-selected={
                            selectedSurface?.tooth === tooth &&
                            selectedSurface.surface === leftSurface
                          }
                          fill={
                            CONDITION_COLORS[
                              toothData.surfaces?.[leftSurface] || "healthy"
                            ].bg
                          }
                          stroke="#94a3b8"
                          strokeWidth="1.2"
                          role="button"
                          tabIndex={0}
                          aria-label={`Шүд ${tooth}, ${surfaceNames[leftSurface]}`}
                          aria-pressed={
                            selectedSurface?.tooth === tooth &&
                            selectedSurface.surface === leftSurface
                          }
                          onClick={(event) =>
                            handleSurfaceClick(tooth, leftSurface, event)
                          }
                          onKeyDown={(event) =>
                            handleSurfaceKeyDown(tooth, leftSurface, event)
                          }
                        >
                          <title>{surfaceNames[leftSurface]}</title>
                        </polygon>

                        <polygon
                          points="50,0 50,50 36,36 36,14"
                          className={`surface-poly surface-${rightSurface}`}
                          data-selected={
                            selectedSurface?.tooth === tooth &&
                            selectedSurface.surface === rightSurface
                          }
                          fill={
                            CONDITION_COLORS[
                              toothData.surfaces?.[rightSurface] || "healthy"
                            ].bg
                          }
                          stroke="#94a3b8"
                          strokeWidth="1.2"
                          role="button"
                          tabIndex={0}
                          aria-label={`Шүд ${tooth}, ${surfaceNames[rightSurface]}`}
                          aria-pressed={
                            selectedSurface?.tooth === tooth &&
                            selectedSurface.surface === rightSurface
                          }
                          onClick={(event) =>
                            handleSurfaceClick(tooth, rightSurface, event)
                          }
                          onKeyDown={(event) =>
                            handleSurfaceKeyDown(tooth, rightSurface, event)
                          }
                        >
                          <title>{surfaceNames[rightSurface]}</title>
                        </polygon>

                        <rect
                          x="14"
                          y="14"
                          width="22"
                          height="22"
                          className="surface-poly surface-occlusal"
                          data-selected={
                            selectedSurface?.tooth === tooth &&
                            selectedSurface.surface === "occlusal"
                          }
                          fill={
                            CONDITION_COLORS[
                              toothData.surfaces?.occlusal || "healthy"
                            ].bg
                          }
                          stroke="#64748b"
                          strokeWidth="1.5"
                          role="button"
                          tabIndex={0}
                          aria-label={`Шүд ${tooth}, ${surfaceNames.occlusal}`}
                          aria-pressed={
                            selectedSurface?.tooth === tooth &&
                            selectedSurface.surface === "occlusal"
                          }
                          onClick={(event) =>
                            handleSurfaceClick(tooth, "occlusal", event)
                          }
                          onKeyDown={(event) =>
                            handleSurfaceKeyDown(tooth, "occlusal", event)
                          }
                        >
                          <title>{surfaceNames.occlusal}</title>
                        </rect>
                      </svg>
                    </div>
                    {toothData.status && (
                      <span
                        className="tooth-status-indicator"
                        style={{
                          backgroundColor:
                            CONDITION_COLORS[toothData.status].bg,
                        }}
                        title={CONDITION_COLORS[toothData.status].label}
                        aria-label={CONDITION_COLORS[toothData.status].label}
                      />
                    )}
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
            {selectedSurface?.tooth === selectedTooth && (
              <span className="surface-tag">
                Сонгосон: {surfaceNames[selectedSurface.surface]}
              </span>
            )}
            <span className="tooth-info-badges">
              {currentToothData?.status && (
                <span
                  className="badge-pill"
                  style={{
                    backgroundColor:
                      CONDITION_COLORS[currentToothData.status].bg,
                    color: CONDITION_COLORS[currentToothData.status].text,
                  }}
                >
                  {CONDITION_COLORS[currentToothData.status].label}
                </span>
              )}
              {surfaceOrder.map((surface) => {
                const condition = currentToothData?.surfaces?.[surface];
                if (!condition || condition === "healthy") return null;
                return (
                  <span
                    key={surface}
                    className="surface-tag"
                    style={{
                      borderLeft: `3px solid ${CONDITION_COLORS[condition].bg}`,
                    }}
                  >
                    {surfaceNames[surface]}: {CONDITION_COLORS[condition].label}
                  </span>
                );
              })}
            </span>
          </div>

          {!readOnly && onUpdateCondition && (
            <div className="tooth-whole-actions">
              <button
                type="button"
                className="btn-tooth-action extracted"
                onClick={() =>
                  onUpdateCondition?.(selectedTooth, "whole", "extracted")
                }
              >
                Авхуулсан гэж тэмдэглэх
              </button>
              <button
                type="button"
                className="btn-tooth-action endo"
                onClick={() =>
                  onUpdateCondition?.(selectedTooth, "whole", "endodontic")
                }
              >
                Суваг / имплант тэмдэглэх
              </button>
              <button
                type="button"
                className="btn-tooth-action reset"
                onClick={() =>
                  onUpdateCondition?.(selectedTooth, "whole", "healthy")
                }
              >
                Эрүүл болгох
              </button>
            </div>
          )}
          {!readOnly && onTreatTooth && (
            <div className="tooth-whole-actions">
              <button
                type="button"
                className="btn-tooth-action treatment"
                onClick={() => onTreatTooth(selectedTooth)}
              >
                Эмчилгээ бүртгэх
              </button>
            </div>
          )}
          {!selectedTooth && (
            <div
              className="selected-tooth-bar odontogram-empty-selection"
              role="status"
            >
              <strong>Шүд сонгоогүй байна</strong>
              <span>
                Шүдний дугаар эсвэл таван гадаргуугийн аль нэгийг сонгоно уу.
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
