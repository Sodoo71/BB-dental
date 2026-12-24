import { nowTime } from "./domain";

/** Time-of-day greeting in clinic time (Asia/Ulaanbaatar). */
export function greeting(name: string, time = nowTime()) {
  const hour = Number(time.slice(0, 2));
  const text = hour < 5 || hour >= 18 ? "Оройн мэнд" : hour < 12 ? "Өглөөний мэнд" : "Өдрийн мэнд";
  return `${text}, ${name}`;
}
