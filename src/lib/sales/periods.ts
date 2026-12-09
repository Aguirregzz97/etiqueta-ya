// The sales dashboard's periods and what each is compared with, in
// Monterrey days. Pure: `now` is passed in.

export type PeriodId = "hoy" | "7d" | "mes" | "mes-pasado" | "anio";

export const PERIODS: { id: PeriodId; label: string }[] = [
  { id: "hoy", label: "Hoy" },
  { id: "7d", label: "Últimos 7 días" },
  { id: "mes", label: "Este mes" },
  { id: "mes-pasado", label: "Mes pasado" },
  { id: "anio", label: "Este año" },
];

/** [start, end) as instants. */
export interface Range {
  start: Date;
  end: Date;
}

export interface PeriodRanges {
  current: Range;
  previous: Range;
  /** How the chart groups this period. */
  bucket: "day" | "month";
  /** "1 – 8 dic 2026" */
  label: string;
  previousLabel: string;
}

export const ZONE = "America/Monterrey";

export function parsePeriod(value: unknown): PeriodId {
  return PERIODS.some((p) => p.id === value) ? (value as PeriodId) : "mes";
}

/** A calendar date in Monterrey (month 1–12). */
export interface LocalDate {
  y: number;
  m: number;
  d: number;
}

const parts = new Intl.DateTimeFormat("en-CA", {
  timeZone: ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

function fields(at: Date) {
  const f = Object.fromEntries(
    parts.formatToParts(at).map((p) => [p.type, Number(p.value)]),
  );
  return f as Record<
    "year" | "month" | "day" | "hour" | "minute" | "second",
    number
  >;
}

/** Monterrey's date at an instant. */
export function localDate(at: Date): LocalDate {
  const f = fields(at);
  return { y: f.year, m: f.month, d: f.day };
}

/** The zone's offset from UTC at an instant, in ms (Monterrey: −6 h). */
function offsetMs(at: Date): number {
  const f = fields(at);
  const asUtc = Date.UTC(
    f.year,
    f.month - 1,
    f.day,
    f.hour,
    f.minute,
    f.second,
  );
  return asUtc - Math.floor(at.getTime() / 1000) * 1000;
}

/** The instant a Monterrey day starts (days past a month's end roll over). */
export function midnight({ y, m, d }: LocalDate): Date {
  const guess = new Date(Date.UTC(y, m - 1, d));
  return new Date(guess.getTime() - offsetMs(guess));
}

export function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

const addDays = (date: LocalDate, days: number): LocalDate => {
  const t = new Date(Date.UTC(date.y, date.m - 1, date.d + days));
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
};

const addMonths = ({ y, m }: LocalDate, months: number): LocalDate => {
  const t = new Date(Date.UTC(y, m - 1 + months, 1));
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: 1 };
};

export const MONTHS = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic",
];

/** "8 dic 2026", "1 – 8 dic 2026", "25 nov – 1 dic 2026". */
function rangeLabel({ start, end }: Range): string {
  const a = localDate(start);
  // The last instant inside the range.
  const b = localDate(new Date(end.getTime() - 1));
  const day = (x: LocalDate) => `${x.d} ${MONTHS[x.m - 1]}`;
  if (a.y === b.y && a.m === b.m && a.d === b.d) return `${day(a)} ${a.y}`;
  if (a.y === b.y && a.m === b.m) return `${a.d} – ${day(b)} ${b.y}`;
  if (a.y === b.y) return `${day(a)} – ${day(b)} ${b.y}`;
  return `${day(a)} ${a.y} – ${day(b)} ${b.y}`;
}

export function periodRanges(id: PeriodId, now: Date): PeriodRanges {
  const today = localDate(now);
  const todayStart = midnight(today);
  // How far into today we are: comparisons stop at the same time of day.
  const intoDay = now.getTime() - todayStart.getTime();
  const at = (date: LocalDate) => new Date(midnight(date).getTime() + intoDay);
  const monthStart = { ...today, d: 1 };

  let current: Range;
  let previous: Range;
  switch (id) {
    case "hoy": {
      current = { start: todayStart, end: now };
      const yesterday = addDays(today, -1);
      previous = { start: midnight(yesterday), end: at(yesterday) };
      break;
    }
    case "7d": {
      current = { start: midnight(addDays(today, -6)), end: now };
      previous = {
        start: midnight(addDays(today, -13)),
        end: at(addDays(today, -7)),
      };
      break;
    }
    case "mes": {
      current = { start: midnight(monthStart), end: now };
      const last = addMonths(monthStart, -1);
      const sameDay = {
        ...last,
        d: Math.min(today.d, daysInMonth(last.y, last.m)),
      };
      // Past last month's end (e.g. 31 Mar vs Feb): all of last month.
      const end =
        today.d > daysInMonth(last.y, last.m)
          ? midnight(monthStart)
          : at(sameDay);
      previous = { start: midnight(last), end };
      break;
    }
    case "mes-pasado": {
      const last = addMonths(monthStart, -1);
      current = { start: midnight(last), end: midnight(monthStart) };
      previous = {
        start: midnight(addMonths(monthStart, -2)),
        end: midnight(last),
      };
      break;
    }
    case "anio": {
      current = { start: midnight({ y: today.y, m: 1, d: 1 }), end: now };
      const lastYear = {
        y: today.y - 1,
        m: today.m,
        d: Math.min(today.d, daysInMonth(today.y - 1, today.m)),
      };
      previous = {
        start: midnight({ y: today.y - 1, m: 1, d: 1 }),
        end: at(lastYear),
      };
      break;
    }
  }
  return {
    current,
    previous,
    bucket: id === "anio" ? "month" : "day",
    label: rangeLabel(current),
    previousLabel: rangeLabel(previous),
  };
}
