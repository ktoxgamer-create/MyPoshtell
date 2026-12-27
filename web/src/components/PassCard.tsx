import { Clock, MapPin, Phone } from 'lucide-react';
import type { ReactNode } from 'react';
import { passType } from '../../../shared/rules.ts';
import type { Pass } from '../../../shared/types.ts';
import { cardDate } from '../time.ts';

type Tone = 'amber' | 'green' | 'blue' | 'slate' | 'red';

/** The badge on a pass. */
export function passBadge(pass: Pass, now: number): { label: string; tone: Tone } {
  switch (pass.status) {
    case 'pending':
      return { label: pass.parentApproval === 'PENDING' ? 'Awaiting Parent' : 'Awaiting Warden', tone: 'amber' };
    case 'approved':
      return { label: 'Approved', tone: 'green' };
    case 'out':
      return now > pass.returnBy ? { label: 'Overdue', tone: 'red' } : { label: 'Out', tone: 'blue' };
    case 'returned':
      return { label: 'Returned', tone: 'slate' };
    case 'rejected':
      return { label: 'Rejected', tone: 'red' };
    case 'cancelled':
      return { label: 'Cancelled', tone: 'slate' };
    case 'expired':
      return { label: 'Expired', tone: 'slate' };
  }
}

const tel = (phone: string) => `tel:${phone.replace(/[^\d+]/g, '')}`;

interface Props {
  pass: Pass;
  now: number;
  /** For the office: who it is and how to reach them. */
  showResident?: boolean;
  children?: ReactNode;
}

export function PassCard({ pass, now, showResident, children }: Props) {
  const badge = passBadge(pass, now);
  const r = pass.resident;
  const contact = pass.emergencyContact ?? r.parentPhone;
  const late = pass.actualInAt ? pass.actualInAt > pass.returnBy : pass.status === 'out' && now > pass.returnBy;

  return (
    <article className="w-card w-pass">
      <div className="w-pass-top">
        <div>
          <h2>{passType(pass.type).label}</h2>
          <p>
            Request #{pass.id}
            {pass.passNo && ` · ${pass.passNo}`}
          </p>
        </div>
        <span className={`w-badge ${badge.tone}`}>{badge.label}</span>
      </div>

      {showResident && (
        <p className="w-pass-person">
          <b>{r.name}</b>
          {r.unit && <span>{r.unit}</span>}
          {r.phone && (
            <a href={tel(r.phone)}>
              <Phone size={12} /> {r.phone}
            </a>
          )}
          {contact && (
            <span>
              Emergency: <a href={tel(contact)}>{contact}</a>
              {!pass.emergencyContact && ' (parent)'}
            </span>
          )}
        </p>
      )}

      <p className="w-pass-where">
        <MapPin size={13} />
        <span>
          {pass.destination} — {pass.purpose}
        </span>
      </p>

      <div className="w-pass-dates">
        <div>
          <small>{pass.actualOutAt ? 'Went out' : 'Out'}</small>
          {cardDate(pass.actualOutAt ?? pass.outAt)}
        </div>
        <div className={late ? 'late' : undefined}>
          <small>{pass.actualInAt ? 'Returned' : 'Return by'}</small>
          {cardDate(pass.actualInAt ?? pass.returnBy)}
        </div>
      </div>

      {pass.parentApproval && pass.parentApproval !== 'NA' && (pass.status === 'pending' || pass.parentApproval === 'APPROVED') && (
        <p className="w-pass-parent">
          <Clock size={12} /> Parent approval: {pass.parentApproval.toLowerCase()}
        </p>
      )}
      {pass.remarks && <p className={`w-pass-remarks${pass.status === 'rejected' ? ' red' : ''}`}>{pass.remarks}</p>}
      {children && <div className="w-pass-actions">{children}</div>}
    </article>
  );
}
