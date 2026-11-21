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
