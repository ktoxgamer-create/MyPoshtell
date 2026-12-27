import type { PassTypeId } from '../../shared/types.ts';

const pad = (n: number) => String(n).padStart(2, '0');

/** Value for <input type="datetime-local">, in the device's time zone. */
export function toInputValue(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Parses a datetime-local value as local time (some browsers would read it as UTC). */
export function fromInputValue(value: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value);
  if (!m) return NaN;
  return new Date(+m[1]!, +m[2]! - 1, +m[3]!, +m[4]!, +m[5]!).getTime();
}

const addDays = (date: string, days: number) => toInputValue(fromInputValue(`${date}T12:00`) + days * 86_400_000).slice(0, 10);

/**
 * The return time that goes with an out time ("2026-12-05T18:30"), keeping the chosen return where the
 * type allows it. Day out: the same day, or the next one if the return time is earlier in the day.
 * Overnight: the next day. Commuter: the same day. Others: any later date.
 */
export function returnFor(type: PassTypeId, out: string, ret: string): string {
  const outDate = out.slice(0, 10);
  const time = ret.slice(11);
  switch (type) {
    case 'day_out':
      return `${time > out.slice(11) ? outDate : addDays(outDate, 1)}T${time}`;
    case 'night_out':
      return `${addDays(outDate, 1)}T${time}`;
    case 'commuter':
      return `${outDate}T${time}`;
    default:
      return ret.slice(0, 10) < outDate ? `${outDate}T${time}` : ret;
  }
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "19 Dec, 08:07 pm" */
export function cardDate(ms: number): string {
  const d = new Date(ms);
  return `${pad(d.getDate())} ${MONTHS[d.getMonth()]}, ${pad(d.getHours() % 12 || 12)}:${pad(d.getMinutes())} ${d.getHours() < 12 ? 'am' : 'pm'}`;
}

/** "19 Dec 2026, 08:07 PM" */
export function fieldDate(ms: number): string {
  const d = new Date(ms);
  return cardDate(ms).replace(',', ` ${d.getFullYear()},`).replace(/[ap]m$/, (m) => m.toUpperCase());
}

/** "08:07 PM" */
export const fieldTime = (ms: number) => fieldDate(ms).split(', ')[1]!;
