// The "Book" tab: gate pass, complaint and visitor requests.

import { useState, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router';
import { passType } from '../../../../shared/rules.ts';
import type { Pass } from '../../../../shared/types.ts';
import { useSession } from '../../session.tsx';
import { hasStay } from '../../stay.ts';
import { isFinished } from '../resident/passActions.ts';
import { useResident } from '../resident/ResidentLayout.tsx';
import { DeleteDialog } from './DeleteDialog.tsx';
import { shortDate, tileDate } from './format.ts';
import type { MaterialIcon } from './icons.ts';
import { AppBar, Empty, Icon, LoadError, Loading } from './kit.tsx';
import { TYPE_ICON, whatsappUrl } from './passInfo.ts';

type Filter = 'All' | 'Pending' | 'Approved' | 'Rejected' | 'Cancelled';
const FILTERS: Filter[] = ['All', 'Pending', 'Approved', 'Rejected', 'Cancelled'];

const IN_FILTER: Record<Filter, (p: Pass) => boolean> = {
  All: () => true,
  Pending: (p) => p.status === 'pending',
  Approved: (p) => p.status === 'approved' || p.status === 'out' || p.status === 'returned',
  Rejected: (p) => p.status === 'rejected',
  Cancelled: (p) => p.status === 'cancelled',
};

function RequestsHeader({ action }: { action?: ReactNode }) {
  return (
    <>
      <AppBar title="Requests" start action={action} />
      <nav className="m-tabs">
        <NavLink to="/requests" end>
          Gate Pass
        </NavLink>
        <NavLink to="/requests/complaints">Complaints</NavLink>
        <NavLink to="/requests/visitors">Visitors</NavLink>
      </nav>
    </>
  );
}

export function GatePassList() {
  const { passes, error, reload } = useResident();
  const [filter, setFilter] = useState<Filter>('All');
  const [deleting, setDeleting] = useState(false);
  const canDelete = hasStay(useSession().user) && !!passes?.some(isFinished);
  const shown = passes?.filter(IN_FILTER[filter]) ?? [];

  return (
    <>
      <RequestsHeader
        action={
          canDelete && (
            <button type="button" className="m-iconbtn" onClick={() => setDeleting(true)} aria-label="Delete gate pass history" title="Delete gate pass history">
              <Icon name="delete_outline_rounded" />
            </button>
          )
        }
      />
      {deleting && <DeleteDialog onClose={() => setDeleting(false)} />}
      <div className="m-chips">
        {FILTERS.map((f) => (
          <button key={f} type="button" className="m-chip" aria-pressed={filter === f} onClick={() => setFilter(f)}>
            {f}
          </button>
        ))}
      </div>
      <main className="m-passes">
        {error && <LoadError message={error} onRetry={() => void reload()} />}
        {!passes && !error && <Loading />}
        {passes && shown.length === 0 && <Empty icon="exit_to_app">No gate passes found.</Empty>}
        {shown.map((pass) => (
          <PassTile key={pass.id} pass={pass} />
        ))}
      </main>
      <Link to="/apply" className="m-fab">
        <Icon name="add" /> New Request
      </Link>
    </>
  );
}

const BADGE: Record<Pass['status'], string> = {
  pending: 'Pending',
  approved: 'Approved',
  out: 'Approved',
  returned: 'Returned',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
  expired: 'Expired',
};

export function PassTile({ pass }: { pass: Pass }) {
  const label = passType(pass.type).label;
  const wa = pass.status === 'pending' && pass.parentApproval === 'PENDING' ? whatsappUrl(pass, label, shortDate(pass.outAt)) : null;
  return (
    <article className={`m-tile s-${pass.status}`}>
      <Link to={`/pass/${pass.id}`} className="m-tile-main">
        <span className="m-tile-top">
          <span className={`m-circle t-${pass.type}`}>
            <Icon name={TYPE_ICON[pass.type]} />
          </span>
          <span className="m-tile-title">
            <small>Reason</small>
            <b>{label}</b>
          </span>
          <span className={`m-badge s-${pass.status}`}>
            <i aria-hidden />
            {BADGE[pass.status]}
          </span>
        </span>
        <hr />
        <span className="m-tile-dates">
          <DateBlock icon="logout" label="Out Date & Time" at={pass.outAt} />
          <DateBlock icon="login" label="Return Date & Time" at={pass.returnBy} />
        </span>
      </Link>
      {wa && (
        <a className="m-btn outlined m-wa" href={wa} target="_blank" rel="noreferrer">
          <Icon name="chat_outlined" size={19} /> Send WhatsApp message
        </a>
      )}
    </article>
  );
}

function DateBlock({ icon, label, at }: { icon: MaterialIcon; label: string; at: number }) {
  return (
    <span className="m-dateblock">
      <span>
        <Icon name={icon} size={20} />
      </span>
      <span>
        <small>{label}</small>
        <b>{tileDate(at)}</b>
      </span>
    </span>
  );
}

export const Complaints = () => (
  <>
    <RequestsHeader />
    <main className="m-passes">
      <Empty icon="report_problem">No complaints found.</Empty>
    </main>
  </>
);

export const Visitors = () => (
  <>
    <RequestsHeader />
    <main className="m-passes">
      <Empty icon="people_outline">No visitor passes found.</Empty>
    </main>
  </>
);
