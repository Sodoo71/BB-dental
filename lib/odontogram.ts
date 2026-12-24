export const adultRows = [
  [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28],
  [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38],
];

export const babyRows = [
  [55, 54, 53, 52, 51, 61, 62, 63, 64, 65],
  [85, 84, 83, 82, 81, 71, 72, 73, 74, 75],
];

export type ToothSurface =
  | "occlusal"
  | "mesial"
  | "distal"
  | "buccal"
  | "lingual";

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
    bg: "#ffffff",
    border: "#cbd5e1",
    label: "Эрүүл",
    text: "#475569",
  },
  caries: {
    bg: "#ef4444",
    border: "#b91c1c",
    label: "Идэвхтэй цоорол",
    text: "#ffffff",
  },
  restoration: {
    bg: "#3b82f6",
    border: "#1d4ed8",
    label: "Хуучин ломбо / Титэм",
    text: "#ffffff",
  },
  completed: {
    bg: "#10b981",
    border: "#047857",
    label: "BB Dental-д хийсэн",
    text: "#ffffff",
  },
  extracted: {
    bg: "#1f2937",
    border: "#0f172a",
    label: "Авахуулсан",
    text: "#ffffff",
  },
  endodontic: {
    bg: "#f59e0b",
    border: "#d97706",
    label: "Сувгийн эмчилгээ / Имплант",
    text: "#ffffff",
  },
};

const position = ["", "төв үүдэн шүд", "хажуугийн үүдэн шүд", "соёо шүд"];
const permanentBack = ["1-р бага араа", "2-р бага араа", "1-р их араа", "2-р их араа", "3-р их араа (мэргэн араа)"];
const primaryBack = ["1-р араа шүд", "2-р араа шүд"];

/** Mongolian anatomical name for an FDI tooth number (22 → «Дээд зүүн хажуугийн үүдэн шүд»). */
export function toothName(tooth: number) {
  const quadrant = Math.floor(tooth / 10);
  const n = tooth % 10;
  const primary = quadrant >= 5;
  if (quadrant < 1 || quadrant > 8 || n < 1 || n > (primary ? 5 : 8)) return `Шүд ${tooth}`;
  const q = primary ? quadrant - 4 : quadrant;
  const jaw = q <= 2 ? "Дээд" : "Доод";
  const side = q === 1 || q === 4 ? "баруун" : "зүүн";
  const name = position[n] || (primary ? primaryBack : permanentBack)[n - 4];
  return `${jaw} ${side} ${name}${primary ? " (сүүн)" : ""}`;
}

/** Tooth condition inferred from the words a doctor wrote in the treatment record. */
export function treatmentCondition(t: {
  diagnosis?: string;
  procedure?: string;
  note?: string;
}): SurfaceCondition {
  const text = `${t.diagnosis || ""} ${t.procedure || ""} ${t.note || ""}`.toLowerCase();
  const has = (...words: string[]) => words.some((w) => text.includes(w));
  if (has("авах", "авхуулсан", "байхгүй")) return "extracted";
  if (has("суваг", "имплант", "пульпит")) return "endodontic";
  if (has("хуучин", "титэм", "restoration")) return "restoration";
  if (has("цоорол", "caries")) return "caries";
  return "completed";
}

export type PlacedTooth = {
  tooth: number;
  kind: "incisor" | "canine" | "premolar" | "molar";
  x: number;
  y: number;
  angle: number;
  width: number;
  depth: number;
  labelX: number;
  labelY: number;
};

export const ARCH_VIEW = { width: 330, height: 460 };
const permanentWidths = [0, 26, 21, 22, 21, 21, 31, 29, 27];
const primaryWidths = [0, 22, 19, 21, 27, 31];

/**
 * Lays both jaws out along two half ellipses, seen from the front of the
 * patient (their right side is on the left, as in the FDI chart).
 */
export function archLayout(primary: boolean): PlacedTooth[] {
  const rows = primary ? babyRows : adultRows;
  const widths = primary ? primaryWidths : permanentWidths;
  const [a, b] = primary ? [78, 98] : [102, 152];
  const cx = ARCH_VIEW.width / 2;
  const round = (n: number) => Math.round(n * 100) / 100;
  return rows.flatMap((row, rowIndex) => {
    const upper = rowIndex === 0;
    const cy = upper ? 196 : 264;
    const point = (t: number) => ({ x: cx - a * Math.cos(t), y: cy + (upper ? -1 : 1) * b * Math.sin(t) });
    // Cumulative arc length, so teeth touch but never overlap.
    const steps = 720;
    const lengths = [0];
    for (let i = 1; i <= steps; i++) {
      const p = point(((i - 1) / steps) * Math.PI);
      const q = point((i / steps) * Math.PI);
      lengths.push(lengths[i - 1] + Math.hypot(q.x - p.x, q.y - p.y));
    }
    const total = row.reduce((s, tooth) => s + widths[tooth % 10], 0);
    const scale = lengths[steps] / total;
    let walked = 0;
    return row.map((tooth): PlacedTooth => {
      const n = tooth % 10;
      const width = widths[n] * scale;
      const target = walked + width / 2;
      walked += width;
      const t = (lengths.findIndex((l) => l >= target) / steps) * Math.PI;
      const p = point(t);
      // Outward normal of the ellipse.
      const nx = -Math.cos(t) / a;
      const ny = ((upper ? -1 : 1) * Math.sin(t)) / b;
      const len = Math.hypot(nx, ny);
      const kind = n <= 2 ? "incisor" : n === 3 ? "canine" : !primary && n <= 5 ? "premolar" : "molar";
      const depth = { incisor: 29, canine: 27, premolar: 26, molar: 29 }[kind] * Math.min(scale, 1.1);
      const offset = depth / 2 + 13;
      return {
        tooth,
        kind,
        x: round(p.x),
        y: round(p.y),
        angle: round((Math.atan2(nx, -ny) * 180) / Math.PI),
        width: round(width - 1.4),
        depth: round(depth),
        labelX: round(p.x + (nx / len) * offset),
        labelY: round(p.y + (ny / len) * offset),
      };
    });
  });
}
