/**
 * Time-zone wall-clock helpers, taken from Minber al-Aqsa's `lib/donations/recurring-schedule.ts`.
 * Yedicihan has no recurring donations, so only the two clock functions the campaign scheduler
 * needs are ported here, without the recurring/Ramadan schedule they live beside in Minber.
 */
export interface WallClock {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  /** 0 = Sunday … 6 = Saturday */
  weekday: number;
}

const WEEKDAYS: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

const formatterCache = new Map<string, Intl.DateTimeFormat>();
function formatter(timezone: string): Intl.DateTimeFormat {
  let f = formatterCache.get(timezone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      weekday: "short",
    });
    formatterCache.set(timezone, f);
  }
  return f;
}

/** The wall-clock reading of an instant in a zone. */
export function wallClock(date: Date, timezone: string): WallClock {
  const parts = formatter(timezone).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return {
    year: Number(get("year")),
    month: Number(get("month")),
    day: Number(get("day")),
    // `hourCycle: "h23"` still yields "24" at midnight in some engines.
    hour: Number(get("hour")) % 24,
    minute: Number(get("minute")),
    second: Number(get("second")),
    weekday: WEEKDAYS[get("weekday")] ?? 0,
  };
}

const asUtc = (w: Omit<WallClock, "weekday">) =>
  Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second);

/**
 * The instant at which a zone's clocks read `wall`. Iterates on the offset
 * so it is exact across a daylight-saving change; a reading that never
 * occurs (the skipped hour) resolves to the instant just after the gap.
 */
export function fromWallClock(wall: Omit<WallClock, "weekday">, timezone: string): Date {
  const target = asUtc(wall);
  let guess = target;
  for (let i = 0; i < 3; i += 1) {
    const back = asUtc(wallClock(new Date(guess), timezone));
    const diff = back - target;
    if (diff === 0) break;
    guess -= diff;
  }
  return new Date(guess);
}
