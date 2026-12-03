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
