import { passType } from '../../shared/rules.ts';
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

export function roundUpMinutes(ms: number, step: number): number {
  const s = step * 60_000;
  return Math.ceil(ms / s) * s;
}

/** A sensible return time for a pass type: its usual length, kept inside the day for day passes. */
export function defaultReturn(type: PassTypeId, outAt: number): number {
  const def = passType(type);
  let ret = outAt + def.defaultHours * 3_600_000;
  if (def.sameDay) {
    const endOfDay = new Date(outAt);
    endOfDay.setHours(23, 30, 0, 0);
    ret = Math.min(ret, Math.max(endOfDay.getTime(), outAt + 15 * 60_000));
  }
  return ret;
}
