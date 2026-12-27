// How a resident's tower, room, bed and dates are written on screen.

import type { Stay } from '../../shared/types.ts';
import { fromInputValue } from './time.ts';

const named = (word: string, value: string | null | undefined, join = ' ') =>
  !value ? null : new RegExp(`^${word}\\b`, 'i').test(value) ? value : `${word}${join}${value}`;

/** "5" → "Tower - 5". A longer name is kept as typed. */
export const towerName = (value?: string | null) => (value && value.length > 3 ? value : named('Tower', value, ' - '));
/** "312" → "Room 312" */
export const roomName = (value?: string | null) => named('Room', value);
/** "C" → "Bed C" */
export const bedName = (value?: string | null) => named('Bed', value);

/** "Tower - 5  •  Room 312  •  Bed C", leaving out what isn't set. */
export const stayLine = (user: Stay & { unit: string | null }, separator = '  •  ') =>
  [towerName(user.tower), roomName(user.unit), bedName(user.bed)].filter(Boolean).join(separator);

/** A "2026-08-03" date as a time on that day, on this device. */
export const dayTime = (date: string) => fromInputValue(`${date}T12:00`);

/** The live database only knows about towers, beds and dates (and deleting history) once it has run the current schema.sql. */
export const hasStay = (user: Stay) => user.tower !== undefined;
