/**
 * iCalendar (.ics) file for «Хуанлид нэмэх». Clinic times are
 * Asia/Ulaanbaatar (UTC+8, no daylight saving), written as UTC.
 */
const pad = (n: number) => String(n).padStart(2, "0");

export function clinicTimeToUtc(date: string, time: string) {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d, hh - 8, mm));
  return `${utc.getUTCFullYear()}${pad(utc.getUTCMonth() + 1)}${pad(utc.getUTCDate())}T${pad(utc.getUTCHours())}${pad(utc.getUTCMinutes())}00Z`;
}

const escape = (value: string) =>
  value.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/[,;]/g, (c) => `\\${c}`);

export function appointmentIcs(input: {
  id: string;
  date: string;
  startTime: string;
  minutes: number;
  title: string;
  location?: string;
  description?: string;
  now?: Date;
}) {
  const [hh, mm] = input.startTime.split(":").map(Number);
  const endMinutes = hh * 60 + mm + input.minutes;
  const end = `${pad(Math.floor(endMinutes / 60) % 24)}:${pad(endMinutes % 60)}`;
  const stamp = (input.now ?? new Date()).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//BB Dental//Booking//MN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${input.id}@bbdental`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${clinicTimeToUtc(input.date, input.startTime)}`,
    `DTEND:${clinicTimeToUtc(input.date, end)}`,
    `SUMMARY:${escape(input.title)}`,
    ...(input.location ? [`LOCATION:${escape(input.location)}`] : []),
    ...(input.description ? [`DESCRIPTION:${escape(input.description)}`] : []),
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
