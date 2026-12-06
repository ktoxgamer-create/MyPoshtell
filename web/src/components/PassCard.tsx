import { MapPin, Phone } from 'lucide-react';
import type { ReactNode } from 'react';
import { formatDateTime, formatDuration } from '../../../shared/format.ts';
import { passType } from '../../../shared/rules.ts';
import type { Pass, PassStatus } from '../../../shared/types.ts';

/** What the status pill says. Once approved, a pass stays "Approved" while out and after it is used. */
export type ShownStatus = Exclude<PassStatus, 'out' | 'returned'>;

const LABEL: Record<ShownStatus, string> = {
  pending: 'Pending',
  approved: 'Approved',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
  expired: 'Expired',
};

export function shownStatus(pass: Pass): ShownStatus {
  return pass.status === 'out' || pass.status === 'returned' ? 'approved' : pass.status;
}

export function StatusPill({ status }: { status: ShownStatus }) {
  return <span className={`pill pill-${status}`}>{LABEL[status]}</span>;
}

function note(pass: Pass, now: number): { text: string; tone?: 'danger' | 'muted' } | null {
  const by = pass.decidedBy ? ` (${pass.decidedBy})` : '';
  switch (pass.status) {
    case 'pending':
      return { text: 'Waiting for the office to approve.', tone: 'muted' };
    case 'rejected':
      return { text: pass.remarks ? `Not approved${by}: ${pass.remarks}` : `Not approved${by}.`, tone: 'danger' };
    case 'expired':
      return { text: 'Not used before the return time.', tone: 'muted' };
    case 'out':
      if (now > pass.returnBy) return { text: `Overdue by ${formatDuration(now - pass.returnBy)}.`, tone: 'danger' };
      return pass.remarks ? { text: `Note${by}: ${pass.remarks}` } : null;
    case 'returned':
      if (pass.actualInAt && pass.actualInAt > pass.returnBy) {
        return { text: `Came back ${formatDuration(pass.actualInAt - pass.returnBy)} late.`, tone: 'danger' };
      }
      return null;
    default:
      return pass.remarks ? { text: `Note${by}: ${pass.remarks}` } : null;
  }
}

interface Props {
  pass: Pass;
  now: number;
  showResident?: boolean;
  children?: ReactNode;
}

export function PassCard({ pass, now, showResident, children }: Props) {
  const status = shownStatus(pass);
  const n = note(pass, now);
  const r = pass.resident;
  const late = !!pass.actualInAt && pass.actualInAt > pass.returnBy;

  return (
    <article className={`card pass-card${pass.status === 'cancelled' || pass.status === 'expired' ? ' dim' : ''}`}>
      <div className="pass-head">
        <div className="pass-heading">
          <h2 className="pass-title">{passType(pass.type).label}</h2>
          <p className="pass-meta">
            Request #{pass.id}
            {pass.passNo && <> · {pass.passNo}</>}
          </p>
        </div>
        <StatusPill status={status} />
      </div>

      {showResident && (
        <p className="pass-resident">
          <strong>{r.name}</strong>
          {r.unit && <span className="unit">{r.unit}</span>}
          {r.phone && (
            <a className="phone" href={`tel:${r.phone.replace(/\s/g, '')}`}>
              <Phone size={14} strokeWidth={1.8} />
              {r.phone}
            </a>
          )}
        </p>
      )}
      {showResident && (pass.emergencyContact || r.parentPhone) && (
        <p className="pass-emergency">
          Emergency:{' '}
          <a className="phone" href={`tel:${(pass.emergencyContact ?? r.parentPhone ?? '').replace(/\s/g, '')}`}>
            {pass.emergencyContact ?? r.parentPhone}
          </a>
          {!pass.emergencyContact && <span className="unit"> (parent)</span>}
        </p>
      )}

      <p className="pass-where">
        <MapPin size={20} strokeWidth={1.7} className="pin" />
        <span>
          {pass.destination} — {pass.purpose}
        </span>
      </p>

      <div className="tiles">
        {pass.actualOutAt ? (
          <Tile label="Went out" value={formatDateTime(pass.actualOutAt)} />
        ) : (
          <Tile label="Out" value={formatDateTime(pass.outAt)} />
        )}
        {pass.actualInAt ? (
          <Tile label="Came back" value={formatDateTime(pass.actualInAt)} tone={late ? 'danger' : undefined} />
        ) : (
          <Tile label="Return by" value={formatDateTime(pass.returnBy)} tone={pass.status === 'out' && now > pass.returnBy ? 'danger' : undefined} />
        )}
      </div>

      {n && <p className={`pass-note${n.tone ? ` ${n.tone}` : ''}`}>{n.text}</p>}
      {children && <div className="pass-actions">{children}</div>}
    </article>
  );
}

export function Tile({ label, value, tone }: { label: string; value: ReactNode; tone?: 'danger' }) {
  return (
    <div className={`tile${tone ? ` ${tone}` : ''}`}>
      <span className="tile-label">{label}</span>
      <span className="tile-value">{value}</span>
    </div>
  );
}
