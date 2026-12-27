// How the Android app names, colours and describes gate passes.

import type { Pass, PassTypeId } from '../../../../shared/types.ts';
import type { MaterialIcon } from './icons.ts';

export const TYPE_ICON: Record<PassTypeId, MaterialIcon> = {
  day_out: 'exit_to_app',
  night_out: 'nightlight_outlined',
  leave: 'home_outlined',
  medical: 'medical_services_outlined',
  academic: 'school_outlined',
  commuter: 'directions_bus_outlined',
};

export type ShownStatus = Pass['status'] | 'overdue';

/** A pass is overdue when its holder is out and should have been back by now. */
export const shownStatus = (pass: Pass, now: number): ShownStatus =>
  pass.status === 'out' && now > pass.returnBy ? 'overdue' : pass.status;

/** The pill on the details page. */
export const STATUS_LABEL: Record<ShownStatus, string> = {
  pending: 'Pending',
  approved: 'Approved',
  out: 'Out of Hostel',
  overdue: 'Overdue',
  returned: 'Returned',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
  expired: 'Expired',
};

/** The request number shown to people. */
export const trackingId = (pass: Pass) => `#GP-${pass.id}`;

/** Opens WhatsApp with a message to the parent, ready to send. */
export function whatsappUrl(pass: Pass, typeLabel: string, when: string): string | null {
  const digits = (pass.resident.parentPhone ?? '').replace(/\D/g, '');
  if (digits.length < 10) return null;
  const number = digits.length === 10 ? `91${digits}` : digits;
  const text = `${pass.resident.name} has requested a ${typeLabel} to ${pass.destination} (${when}). Reason: ${pass.purpose}. Request ${trackingId(pass)}.`;
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}
