import { env } from '../config/env.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function parts(date, tz) {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: tz, hour12: false,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
  const p = Object.fromEntries(
    fmt.formatToParts(date).filter((x) => x.type !== 'literal').map((x) => [x.type, Number(x.value)])
  );
  p.hour = p.hour % 24;
  return p;
}

/** Offset in ms of `tz` from UTC at the given instant (+5:30 => 19800000). */
export function tzOffsetMs(date = new Date(), tz = env.timezone) {
  const p = parts(date, tz);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/** Local calendar fields of an instant, in the app timezone. */
export function zoned(date = new Date(), tz = env.timezone) {
  return parts(date, tz);
}

/** UTC Date for 00:00 of the local day that contains `date`. */
export function startOfDay(date = new Date(), tz = env.timezone) {
  const p = parts(date, tz);
  return new Date(Date.UTC(p.year, p.month - 1, p.day) - tzOffsetMs(date, tz));
}

export function addDays(date, n) {
  return new Date(date.getTime() + n * 86400000);
}

/** Monday-based start of the local week. */
export function startOfWeek(date = new Date(), tz = env.timezone) {
  const sod = startOfDay(date, tz);
  const dow = new Date(sod.getTime() + tzOffsetMs(sod, tz)).getUTCDay(); // 0=Sun
  const back = (dow + 6) % 7;
  return startOfDay(addDays(sod, -back), tz);
}

export function startOfMonth(date = new Date(), tz = env.timezone) {
  const p = parts(date, tz);
  const guess = new Date(Date.UTC(p.year, p.month - 1, 1));
  return new Date(Date.UTC(p.year, p.month - 1, 1) - tzOffsetMs(guess, tz));
}

/** { from, to } half-open UTC range for today | week | month. */
export function rangeFor(range = 'today', date = new Date(), tz = env.timezone) {
  const now = date;
  if (range === 'week') return { from: startOfWeek(now, tz), to: now };
  if (range === 'month') return { from: startOfMonth(now, tz), to: now };
  return { from: startOfDay(now, tz), to: now };
}

/** "2026-12" -- the bucket a bill number belongs to. */
export function billPeriod(date = new Date(), tz = env.timezone) {
  const p = parts(date, tz);
  return `${p.year}-${String(p.month).padStart(2, '0')}`;
}

/** "Dec'26" -- the month label used inside a bill number. */
export function billMonthLabel(date = new Date(), tz = env.timezone) {
  const p = parts(date, tz);
  return `${MONTHS[p.month - 1]}'${String(p.year).slice(-2)}`;
}

/** "YYYY-MM-DD" local day key, used to bucket report series. */
export function dayKey(date, tz = env.timezone) {
  const p = parts(date, tz);
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}
