const NAIROBI_TIME_ZONE = "Africa/Nairobi";

const nairobiCalendarFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: NAIROBI_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

export type SeasonalThemeId = "christmas" | "new-year" | "easter" | "kenya" | "april-fools";

export interface ActiveSeason {
  id: SeasonalThemeId;
  title: string;
}

interface NairobiDateParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

interface SeasonCandidate extends ActiveSeason {
  priority: number;
}

const KENYAN_HOLIDAYS: Record<string, string> = {
  "05-01": "Labour Day",
  "06-01": "Madaraka Day",
  "10-20": "Mashujaa Day",
  "12-12": "Jamhuri Day",
};

function getNairobiDateParts(date: Date): NairobiDateParts {
  const parts = nairobiCalendarFormatter.formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));

  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day),
    hour: Number(values.hour),
    minute: Number(values.minute),
    second: Number(values.second),
  };
}

function dateKey(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function shiftDateKey(value: string, days: number): string {
  const [yearText, monthText, dayText] = value.split("-");
  const shifted = new Date(Date.UTC(Number(yearText), Number(monthText) - 1, Number(dayText) + days));
  return dateKey(shifted.getUTCFullYear(), shifted.getUTCMonth() + 1, shifted.getUTCDate());
}

function easterSundayKey(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;

  return dateKey(year, month, day);
}

function getTimeZoneOffsetMs(date: Date): number {
  const parts = getNairobiDateParts(date);
  const localClockAsUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
  const wholeSecondTimestamp = Math.floor(date.getTime() / 1000) * 1000;
  return localClockAsUtc - wholeSecondTimestamp;
}

export function getNairobiDateKey(date: Date): string {
  const { year, month, day } = getNairobiDateParts(date);
  return dateKey(year, month, day);
}

export function getNextNairobiMidnight(date: Date): Date {
  const parts = getNairobiDateParts(date);
  const nextLocalDateAsUtc = Date.UTC(parts.year, parts.month - 1, parts.day + 1);
  const firstGuess = nextLocalDateAsUtc - getTimeZoneOffsetMs(date);
  const resolvedOffset = getTimeZoneOffsetMs(new Date(firstGuess));
  return new Date(nextLocalDateAsUtc - resolvedOffset);
}

export function getSeasonForDate(date: Date): ActiveSeason | null {
  if (!Number.isFinite(date.getTime())) return null;

  const { year, month, day } = getNairobiDateParts(date);
  const currentKey = dateKey(year, month, day);
  const monthDay = `${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const candidates: SeasonCandidate[] = [];

  if (month === 4 && day === 1) {
    candidates.push({ id: "april-fools", title: "April Fools' Day", priority: 100 });
  }

  const holidayName = KENYAN_HOLIDAYS[monthDay];
  if (holidayName) {
    candidates.push({ id: "kenya", title: holidayName, priority: 90 });
  }

  const easterSunday = easterSundayKey(year);
  const easterWindowStart = shiftDateKey(easterSunday, -2);
  const easterWindowEnd = shiftDateKey(easterSunday, 1);
  if (currentKey >= easterWindowStart && currentKey <= easterWindowEnd) {
    candidates.push({ id: "easter", title: "Easter", priority: 80 });
  }

  if ((month === 12 && day >= 26) || (month === 1 && day <= 2)) {
    candidates.push({ id: "new-year", title: "New Year", priority: 70 });
  }

  if (month === 12 && day >= 1 && day <= 25) {
    candidates.push({ id: "christmas", title: "Christmas", priority: 50 });
  }

  candidates.sort((left, right) => right.priority - left.priority);
  const active = candidates[0];
  return active ? { id: active.id, title: active.title } : null;
}