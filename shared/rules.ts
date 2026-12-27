// Pass types and the rules for them, used by the server to enforce and by the app to guide.

import type { PassStatus, PassTypeId } from './types.ts';
import { dayKey, formatDuration } from './format.ts';

export interface PassTypeDef {
  id: PassTypeId;
  label: string;
  short: string;
  hint: string;
  maxHours: number;
  sameDay: boolean;
  defaultHours: number;
}

export const PASS_TYPES: readonly PassTypeDef[] = [
  { id: 'day_out', label: 'Day Out Pass', short: 'Day Out', hint: 'Same day, up to 6 hours. Warden approval.', maxHours: 6, sameDay: false, defaultHours: 4 },
  { id: 'night_out', label: 'Overnight Pass', short: 'Overnight', hint: 'Return the next day. Parent and warden approval.', maxHours: 72, sameDay: false, defaultHours: 24 },
  { id: 'leave', label: 'Vacation Leave Pass', short: 'Vacation', hint: 'Extended holiday. Parent and warden approval.', maxHours: 24 * 30, sameDay: false, defaultHours: 72 },
  { id: 'medical', label: 'Medical Pass', short: 'Medical', hint: 'Doctor / hospital visit. Parent and warden approval.', maxHours: 24 * 7, sameDay: false, defaultHours: 4 },
  { id: 'academic', label: 'Academic Pass', short: 'Academic', hint: 'Library / industrial visit. Warden approval.', maxHours: 24 * 7, sameDay: false, defaultHours: 8 },
  { id: 'commuter', label: 'Regular Commuter Pass', short: 'Commuter', hint: 'Daily intern / coaching. Parent and warden approval.', maxHours: 16, sameDay: true, defaultHours: 9 },
];

export function passType(id: PassTypeId): PassTypeDef {
  return PASS_TYPES.find((t) => t.id === id) ?? PASS_TYPES[0]!;
}

export function isPassType(v: unknown): v is PassTypeId {
  return PASS_TYPES.some((t) => t.id === v);
}

export const RULES = {
  /** Out time may be this far in the past when requesting (clock drift, slow typing). */
  backdateMs: 15 * 60_000,
  /** Shortest pass. */
  minDurationMs: 15 * 60_000,
  /** How far ahead a pass can be requested. */
  maxLeadMs: 60 * 24 * 60 * 60_000,
};

/** Statuses that still hold a slot: they block overlapping requests. */
export const ACTIVE_STATUSES: readonly PassStatus[] = ['pending', 'approved', 'out'];

/** Returns a human message if the times don't fit the pass type, else null. */
export function checkPassTimes(type: PassTypeId, outAt: number, returnBy: number, now: number, timeZone?: string): string | null {
  const def = passType(type);
  const aLabel = `${/^[AEIOU]/.test(def.label) ? 'An' : 'A'} ${def.label}`;
  if (!Number.isFinite(outAt) || !Number.isFinite(returnBy)) return 'Choose when you go out and when you will be back.';
  if (outAt < now - RULES.backdateMs) return 'The out time has already passed.';
  if (outAt > now + RULES.maxLeadMs) return 'Passes can be requested up to 60 days ahead.';
  if (returnBy <= outAt) return 'Return time must be after the out time.';
  if (returnBy - outAt < RULES.minDurationMs) return 'A pass must be at least 15 minutes long.';
  if (type === 'day_out' && returnBy - outAt > def.maxHours * 3_600_000) {
    return 'A day out pass can be valid for a maximum of 6 hours.';
  }
  if (returnBy - outAt > def.maxHours * 3_600_000) {
    return `${aLabel} can be at most ${formatDuration(def.maxHours * 3_600_000)}.`;
  }
  if (def.sameDay && dayKey(outAt, timeZone) !== dayKey(returnBy, timeZone)) {
    return `${aLabel} must end the same day. Choose an Overnight Pass to stay out overnight.`;
  }
  return null;
}
