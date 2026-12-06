// Date helpers. Pass a timeZone on the server; leave it out in the browser to use the device's zone.

const partsCache = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string | undefined, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${timeZone ?? ''}|${JSON.stringify(options)}`;
  let f = partsCache.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { ...options, timeZone });
    partsCache.set(key, f);
  }
  return f;
}

function parts(ms: number, timeZone?: string) {
  const out: Record<string, string> = {};
  const f = formatter(timeZone, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  for (const p of f.formatToParts(ms)) out[p.type] = p.value;
  return {
    year: Number(out.year),
    month: Number(out.month),
    day: Number(out.day),
    hour: Number(out.hour) % 24,
    minute: Number(out.minute),
  };
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (n: number) => String(n).padStart(2, '0');

/** "06:51 PM" */
export function formatTime(ms: number, timeZone?: string): string {
  const { hour, minute } = parts(ms, timeZone);
  return `${pad(hour % 12 || 12)}:${pad(minute)} ${hour < 12 ? 'AM' : 'PM'}`;
}

/** "05 Dec" */
export function formatDate(ms: number, timeZone?: string): string {
  const { day, month } = parts(ms, timeZone);
  return `${pad(day)} ${MONTHS[month - 1]}`;
}

/** "05 Dec at 06:51 PM" */
export function formatDateTime(ms: number, timeZone?: string): string {
  return `${formatDate(ms, timeZone)} at ${formatTime(ms, timeZone)}`;
}

/** "2026-12-05", for comparing calendar days. */
export function dayKey(ms: number, timeZone?: string): string {
  const { year, month, day } = parts(ms, timeZone);
  return `${year}-${pad(month)}-${pad(day)}`;
}

/** Indian financial year label, April to March: "26-27". */
export function financialYear(ms: number, timeZone?: string): string {
  const { year, month } = parts(ms, timeZone);
  const start = month >= 4 ? year : year - 1;
  return `${pad(start % 100)}-${pad((start + 1) % 100)}`;
}

/** "4h 30m", "2d 3h", "45m" */
export function formatDuration(ms: number): string {
  const totalMin = Math.max(0, Math.round(ms / 60_000));
  const d = Math.floor(totalMin / 1440);
  const h = Math.floor((totalMin % 1440) / 60);
  const m = totalMin % 60;
  if (d > 0) return h > 0 ? `${d}d ${h}h` : `${d}d`;
  if (h > 0) return m > 0 ? `${h}h ${m}m` : `${h}h`;
  return `${m}m`;
}
