export interface ParsedDeadline {
  /** Local calendar date in YYYY-MM-DD form. */
  date: string;
  /** Local 24-hour time in HH:MM form, when one was mentioned. */
  time: string | null;
}

export interface CalendarEvent {
  title: string;
  /** Local calendar date in YYYY-MM-DD form. */
  date: string;
  /** Local 24-hour time in HH:MM form. Omit or pass null for an all-day event. */
  time?: string | null;
  durationMinutes?: number;
  details?: string;
  location?: string;
}

const MONTHS: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

const MONTH_PATTERN =
  "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";

const MONTH_DAY_RE = new RegExp(
  `\\b(${MONTH_PATTERN})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s*(\\d{4}))?\\b`,
  "i",
);
const DAY_MONTH_RE = new RegExp(
  `\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${MONTH_PATTERN})\\.?(?:,?\\s*(\\d{4}))?\\b`,
  "i",
);
const ISO_DATE_RE = /\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/;
const NUMERIC_DATE_RE = /\b(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})\b/;
const TIME_12_RE = /\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)\b/i;
const TIME_24_RE = /\b(?:at\s+)?([01]?\d|2[0-3]):([0-5]\d)\b/;
const DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_ONLY_RE = /^(\d{2}):(\d{2})$/;

const pad = (value: number) => String(value).padStart(2, "0");

function isValidDate(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return false;
  }
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const value = new Date(year, month - 1, day);
  return (
    value.getFullYear() === year &&
    value.getMonth() === month - 1 &&
    value.getDate() === day
  );
}

function toIsoDate(year: number, month: number, day: number): string | null {
  if (!isValidDate(year, month, day)) return null;
  return `${String(year).padStart(4, "0")}-${pad(month)}-${pad(day)}`;
}

function parseTime(text: string): string | null {
  const twelveHour = TIME_12_RE.exec(text);
  if (twelveHour) {
    let hour = Number(twelveHour[1]);
    const minute = twelveHour[2] ? Number(twelveHour[2]) : 0;
    if (hour < 1 || hour > 12 || minute < 0 || minute > 59) return null;
    const pm = /^p/i.test(twelveHour[3]);
    if (hour === 12) hour = pm ? 12 : 0;
    else if (pm) hour += 12;
    return `${pad(hour)}:${pad(minute)}`;
  }

  const twentyFourHour = TIME_24_RE.exec(text);
  if (twentyFourHour) {
    return `${pad(Number(twentyFourHour[1]))}:${pad(Number(twentyFourHour[2]))}`;
  }

  return null;
}

/**
 * Pull the first concrete deadline out of a piece of text. Vague wording such
 * as "soon" or "next month" intentionally returns null so the person can pick
 * a date themselves.
 */
export function parseDeadline(text: string, now: Date = new Date()): ParsedDeadline | null {
  if (!text.trim()) return null;

  let year: number | null = null;
  let month: number | null = null;
  let day: number | null = null;

  const iso = ISO_DATE_RE.exec(text);
  if (iso) {
    year = Number(iso[1]);
    month = Number(iso[2]);
    day = Number(iso[3]);
  } else {
    const monthDay = MONTH_DAY_RE.exec(text);
    if (monthDay) {
      month = MONTHS[monthDay[1].slice(0, 3).toLowerCase()];
      day = Number(monthDay[2]);
      year = monthDay[3] ? Number(monthDay[3]) : null;
    } else {
      const dayMonth = DAY_MONTH_RE.exec(text);
      if (dayMonth) {
        day = Number(dayMonth[1]);
        month = MONTHS[dayMonth[2].slice(0, 3).toLowerCase()];
        year = dayMonth[3] ? Number(dayMonth[3]) : null;
      } else {
        const numeric = NUMERIC_DATE_RE.exec(text);
        if (numeric) {
          const a = Number(numeric[1]);
          const b = Number(numeric[2]);
          year = Number(numeric[3]);
          if (year < 100) year += 2000;
          // Prefer day-first (common in India/Europe) unless only the second
          // number can be the day.
          if (a > 12) {
            day = a;
            month = b;
          } else if (b > 12) {
            month = a;
            day = b;
          } else {
            day = a;
            month = b;
          }
        }
      }
    }
  }

  if (month === null || day === null) return null;

  let resolvedYear = year;
  if (resolvedYear === null) {
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const candidate = new Date(now.getFullYear(), month - 1, day);
    resolvedYear = candidate.getTime() < today.getTime()
      ? now.getFullYear() + 1
      : now.getFullYear();
  }

  if (!isValidDate(resolvedYear, month, day)) return null;

  const date = toIsoDate(resolvedYear, month, day);
  if (!date) return null;

  return { date, time: parseTime(text) };
}

function splitDate(date: string): [number, number, number] | null {
  const match = DATE_ONLY_RE.exec(date);
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function normaliseTime(time: string | null | undefined): string | null {
  if (!time) return null;
  const match = TIME_ONLY_RE.exec(time);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return `${pad(hour)}:${pad(minute)}`;
}

function localDateTime(date: string, time: string): Date | null {
  const parts = splitDate(date);
  const clock = TIME_ONLY_RE.exec(time);
  if (!parts || !clock) return null;
  return new Date(
    parts[0],
    parts[1] - 1,
    parts[2],
    Number(clock[1]),
    Number(clock[2]),
    0,
    0,
  );
}

function utcStamp(value: Date): string {
  return value.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

function dayStamp(date: string): string {
  const parts = splitDate(date);
  if (!parts) return "";
  return `${String(parts[0]).padStart(4, "0")}${pad(parts[1])}${pad(parts[2])}`;
}

function addDays(date: string, days: number): string {
  const parts = splitDate(date);
  if (!parts) return date;
  const value = new Date(parts[0], parts[1] - 1, parts[2] + days);
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
}

/** Build a no-auth Google Calendar "create event" URL with everything filled in. */
export function buildGoogleCalendarUrl(event: CalendarEvent): string {
  const params = new URLSearchParams();
  params.set("action", "TEMPLATE");
  params.set("text", event.title.trim() || "Project deadline");

  const time = normaliseTime(event.time);
  const start = time ? localDateTime(event.date, time) : null;

  if (start) {
    const minutes = Math.max(15, event.durationMinutes ?? 60);
    const end = new Date(start.getTime() + minutes * 60_000);
    params.set("dates", `${utcStamp(start)}/${utcStamp(end)}`);
  } else {
    const startDay = dayStamp(event.date);
    const endDay = dayStamp(addDays(event.date, 1));
    if (startDay) params.set("dates", `${startDay}/${endDay}`);
  }

  if (event.details?.trim()) params.set("details", event.details.trim());
  if (event.location?.trim()) params.set("location", event.location.trim());

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/** Human-friendly label for the confirmation card. */
export function deadlineLabel(date: string, time: string | null): string {
  const parts = splitDate(date);
  if (!parts) return date;
  const value = new Date(parts[0], parts[1] - 1, parts[2]);
  const label = value.toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  return time ? `${label} at ${time}` : `${label} (all day)`;
}
