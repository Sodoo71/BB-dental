import { minutes } from "./domain";

const DAY = 86_400_000;
export const addDays = (date: string, n: number) =>
  new Date(Date.parse(`${date}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);

export type DateWindow = { from: string; to: string };

/**
 * Current period (to date) and the equal-length previous period:
 * today vs yesterday, this week (Mon–today) vs last week's same days,
 * this month (1st–today) vs last month's same days (clamped to month end).
 */
export function periodWindows(today: string) {
  const weekday = (new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7; // Mon=0
  const weekStart = addDays(today, -weekday);
  const monthStart = `${today.slice(0, 8)}01`;
  const day = Number(today.slice(8, 10));
  const prevMonthStart = new Date(Date.parse(`${monthStart}T12:00:00Z`));
  prevMonthStart.setUTCMonth(prevMonthStart.getUTCMonth() - 1);
  const pms = prevMonthStart.toISOString().slice(0, 10);
  const prevMonthDays = new Date(
    Date.UTC(prevMonthStart.getUTCFullYear(), prevMonthStart.getUTCMonth() + 1, 0),
  ).getUTCDate();
  return {
    today: {
      current: { from: today, to: today },
      previous: { from: addDays(today, -1), to: addDays(today, -1) },
    },
    week: {
      current: { from: weekStart, to: today },
      previous: { from: addDays(weekStart, -7), to: addDays(today, -7) },
    },
    month: {
      current: { from: monthStart, to: today },
      previous: { from: pms, to: `${pms.slice(0, 8)}${String(Math.min(day, prevMonthDays)).padStart(2, "0")}` },
    },
  };
}

export const inWindow = (date: string, w: DateWindow) => date >= w.from && date <= w.to;

/** Percent change; null when there is nothing to compare with. */
export function pctChange(current: number, previous: number) {
  if (!previous) return null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

/**
 * Spreads an invoice discount over its lines in proportion to their gross
 * amount (largest remainder), so per-service revenue adds up to the net
 * invoice total exactly.
 */
export function allocateDiscount(gross: readonly number[], discount: number) {
  const total = gross.reduce((s, g) => s + g, 0);
  if (!total || !discount) return [...gross];
  const d = Math.min(discount, total);
  const shares = gross.map((g) => (g * d) / total);
  const floors = shares.map(Math.floor);
  let rest = d - floors.reduce((s, f) => s + f, 0);
  const order = shares
    .map((s, i) => ({ i, frac: s - Math.floor(s) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (const { i } of order) {
    if (rest <= 0) break;
    floors[i] += 1;
    rest -= 1;
  }
  return gross.map((g, i) => g - floors[i]);
}

export const intervalMinutes = (intervals: readonly { startTime: string; endTime: string }[]) =>
  intervals.reduce((s, i) => s + Math.max(0, minutes(i.endTime) - minutes(i.startTime)), 0);

/** Booked share of available working time, 0–100 (null with no hours). */
export function utilization(booked: number, available: number) {
  if (available <= 0) return null;
  return Math.min(100, Math.round((booked / available) * 100));
}

export type PeriodPreset = "today" | "7d" | "month" | "custom";

/**
 * Selected period and the equal-length period right before it.
 * custom: from..to (inclusive, at most 366 days, never in the future).
 */
export function periodRange(
  preset: PeriodPreset,
  today: string,
  from?: string | null,
  to?: string | null,
): { current: DateWindow; previous: DateWindow; days: number } {
  let start = today;
  let end = today;
  if (preset === "7d") start = addDays(today, -6);
  else if (preset === "month") start = `${today.slice(0, 8)}01`;
  else if (preset === "custom" && from && to && /^\d{4}-\d{2}-\d{2}$/.test(from) && /^\d{4}-\d{2}-\d{2}$/.test(to)) {
    start = from <= to ? from : to;
    end = from <= to ? to : from;
    if (end > today) end = today;
    if (start > end) start = end;
    const maxStart = addDays(end, -365);
    if (start < maxStart) start = maxStart;
  }
  const days = Math.round((Date.parse(`${end}T12:00:00Z`) - Date.parse(`${start}T12:00:00Z`)) / 86_400_000) + 1;
  return {
    current: { from: start, to: end },
    previous: { from: addDays(start, -days), to: addDays(start, -1) },
    days,
  };
}

/** Daily totals for every day in [from, to] (missing days are 0). */
export function dailySeries(rows: readonly { date: string; amount: number }[], from: string, to: string) {
  const totals = new Map<string, number>();
  for (const r of rows) if (r.date >= from && r.date <= to) totals.set(r.date, (totals.get(r.date) ?? 0) + r.amount);
  const out: { date: string; amount: number }[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push({ date: d, amount: totals.get(d) ?? 0 });
  return out;
}

/** Share of no-shows among appointments that were due (0–100, 1 decimal). */
export function noShowRate(statuses: readonly string[]) {
  const due = statuses.filter((s) => ["COMPLETED", "NO_SHOW", "ARRIVED"].includes(s)).length;
  if (!due) return null;
  return Math.round((statuses.filter((s) => s === "NO_SHOW").length / due) * 1000) / 10;
}

/** Round axis maximum with four even steps. */
export function chartScale(value: number) {
  if (value <= 0) return { max: 1, ticks: [0] };
  const rough = value / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((n) => n * power).find((n) => n >= rough)!;
  const count = Math.ceil(value / step);
  return { max: step * count, ticks: Array.from({ length: count + 1 }, (_, i) => step * i) };
}

/** Compact ₮ label for axes: 1500000 → «1.5 сая», 250000 → «250 мян». */
export function shortMoney(value: number) {
  const trim = (n: number) => String(Math.round(n * 100) / 100);
  if (value >= 1_000_000) return `${trim(value / 1_000_000)} сая`;
  if (value >= 1_000) return `${trim(value / 1_000)} мян`;
  return String(value);
}
