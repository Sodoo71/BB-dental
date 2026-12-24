"use client";

import { useMemo, type KeyboardEvent } from "react";
import { ARCH_VIEW, archLayout, toothName, type PlacedTooth, type SurfaceCondition } from "@/lib/odontogram";

/** Outline and fissures per tooth type, in a unit box (y < 0 faces the lip/cheek). */
const SHAPES: Record<PlacedTooth["kind"], { outline: string; detail: string }> = {
  incisor: {
    outline: "M-.44-.42Q0-.58 .44-.42Q.54-.12 .3.26Q.14.52 0 .52Q-.14.52-.3.26Q-.54-.12-.44-.42Z",
    detail: "M-.24-.22Q-.2.14 0 .3Q.2.14 .24-.22",
  },
  canine: {
    outline: "M0-.54Q.36-.46 .47-.14Q.5.2 .22.42Q0 .56-.22.42Q-.5.2-.47-.14Q-.36-.46 0-.54Z",
    detail: "M-.22-.08Q0 .24 .22-.08",
  },
  premolar: {
    outline: "M-.3-.46Q0-.56 .3-.46Q.52-.3 .48 0Q.52.32 .28.45Q0 .54-.28.45Q-.52.32-.48 0Q-.52-.3-.3-.46Z",
    detail: "M-.26 0Q0 .13 .26 0",
  },
  molar: {
    outline:
      "M-.34-.47Q-.14-.53 0-.46Q.14-.53 .34-.47Q.53-.38 .48-.12Q.45 0 .48.14Q.52.38 .33.46Q.14.53 0 .46Q-.14.53-.33.46Q-.52.38-.48.14Q-.45 0-.48-.12Q-.53-.38-.34-.47Z",
    detail: "M-.3-.02Q-.12.1 0 0Q.12-.1 .3.02M-.13-.26Q-.04-.14 0 0Q.04.14 .13.27",
  },
};

/** Arch-shaped odontogram. Teeth are toggle buttons; colour is always paired with a legend and label. */
export default function ToothArch({
  primary,
  conditions,
  labels,
  selected,
  onSelect,
}: {
  primary: boolean;
  conditions: Partial<Record<number, SurfaceCondition>>;
  labels: Record<SurfaceCondition, { label: string }>;
  selected: number | null;
  onSelect: (tooth: number) => void;
}) {
  const teeth = useMemo(() => archLayout(primary), [primary]);
  const cx = ARCH_VIEW.width / 2;
  const cy = ARCH_VIEW.height / 2;
  const onKey = (tooth: number) => (e: KeyboardEvent) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    onSelect(tooth);
  };
  return (
    <svg
      className="tooth-arch"
      viewBox={`0 0 ${ARCH_VIEW.width} ${ARCH_VIEW.height}`}
      role="group"
      aria-label={primary ? "Сүүн шүдний зураглал" : "Байнгын шүдний зураглал"}
    >
      <path className="tooth-arch-axis" d={`M${cx} ${cy - 62}V${cy + 62}M${cx - 56} ${cy}H${cx + 56}`} />
      <text className="tooth-arch-side" x={cx - 30} y={cy - 9}>Баруун</text>
      <text className="tooth-arch-side" x={cx + 30} y={cy - 9}>Зүүн</text>
      {teeth.map((t) => {
        const condition = conditions[t.tooth];
        const shape = SHAPES[t.kind];
        return (
          <g
            key={t.tooth}
            className={`arch-tooth${condition ? ` condition-${condition}` : ""}`}
            role="button"
            tabIndex={0}
            aria-pressed={selected === t.tooth}
            aria-label={`Шүд ${t.tooth}, ${toothName(t.tooth)}${condition ? `, ${labels[condition].label}` : ""}`}
            onClick={() => onSelect(t.tooth)}
            onKeyDown={onKey(t.tooth)}
          >
            <title>{`${t.tooth} · ${toothName(t.tooth)}`}</title>
            <g transform={`translate(${t.x} ${t.y}) rotate(${t.angle})`}>
              <rect
                className="arch-tooth-hit"
                x={-t.width / 2}
                y={-t.depth / 2 - 22}
                width={t.width}
                height={t.depth + 24}
              />
              <g transform={`scale(${t.width} ${t.depth})`}>
                <path className="arch-tooth-outline" d={shape.outline} vectorEffect="non-scaling-stroke" />
                {condition === "extracted" ? (
                  <path className="arch-tooth-cross" d="M-.28-.3L.28.3M.28-.3L-.28.3" vectorEffect="non-scaling-stroke" />
                ) : (
                  <path className="arch-tooth-detail" d={shape.detail} vectorEffect="non-scaling-stroke" />
                )}
              </g>
            </g>
            <text x={t.labelX} y={t.labelY}>
              {t.tooth}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
