// The office's Android app: dashboard, resident requests and profile. Who is out, history and the
// people list reuse the web pages (pages/admin).

import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, Navigate, Outlet, Route, Routes, useNavigate, useSearchParams } from 'react-router';
import { passType } from '../../../../shared/rules.ts';
import type { AdminSummary, MenuStatus, Pass } from '../../../../shared/types.ts';
import { errorMessage, post } from '../../api.ts';
import { useNow, useResource } from '../../hooks.ts';
import { NotificationsOff } from '../../push.tsx';
import { useSession } from '../../session.tsx';
import { useToast } from '../../toast.tsx';
import type { AdminOutlet } from '../admin/AdminLayout.tsx';
import { useAdmin } from '../admin/AdminLayout.tsx';
import { History } from '../admin/History.tsx';
import { OutNow } from '../admin/OutNow.tsx';
import { People } from '../admin/People.tsx';
import { fullDate, slashDate } from './format.ts';
import { EditDetails } from './EditDetails.tsx';
import { HomeHeader } from './HomeTab.tsx';
import type { MaterialIcon } from './icons.ts';
import { AppBar, Dialog, Empty, Icon, LoadError, Loading } from './kit.tsx';
import { describeCopy, MessMenuPage } from './MessMenu.tsx';
import { STATUS_LABEL, trackingId } from './passInfo.ts';
import { ProfileTab } from './ProfileTab.tsx';
import { SoonBody } from './ResidentApp.tsx';

export function AndroidStaff() {
  const [refreshKey, setRefreshKey] = useState(0);
  const summary = useResource<AdminSummary>('/admin/summary', 15_000, refreshKey);
  const now = useNow();
  const context: AdminOutlet = { refreshKey, changed: () => void summary.reload(), now };
  const refresh = () => setRefreshKey((k) => k + 1);

  return (
    <Routes>
      <Route element={<Outlet context={context} />}>
        <Route element={<StaffShell context={context} />}>
          <Route index element={<Dashboard summary={summary.data} />} />
          <Route path="requests" element={<RequestList refresh={refresh} />} />
          <Route path="profile" element={<ProfileTab />} />
        </Route>
        <Route
          path="profile/edit"
          element={
            <div className="m-app">
              <EditDetails />
            </div>
          }
        />
        <Route
          path="menu"
          element={
            <div className="m-app">
              <MessMenuPage office />
            </div>
          }
        />
        <Route path="out" element={<WebPage title="Out Now" context={context} refresh={refresh} />}>
          <Route index element={<OutNow />} />
        </Route>
        <Route path="history" element={<WebPage title="Pass History" context={context} refresh={refresh} />}>
          <Route index element={<History />} />
        </Route>
        <Route path="people" element={<WebPage title="People" context={context} refresh={refresh} />}>
          <Route index element={<People />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

const NAV: { to: string; icon: MaterialIcon; label: string }[] = [
  { to: '/', icon: 'home_outlined', label: 'Home' },
  { to: '/requests', icon: 'inbox_outlined', label: 'Requests' },
  { to: '/profile', icon: 'person_outline_rounded', label: 'Profile' },
];

function StaffShell({ context }: { context: AdminOutlet }) {
  return (
    <div className="m-app has-nav">
      <Outlet context={context} />
      <nav className="m-nav">
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.to === '/'}>
            <Icon name={n.icon} />
            {n.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

function RefreshButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="m-iconbtn" onClick={onClick} aria-label="Refresh">
      <Icon name="refresh_rounded" />
    </button>
  );
}

/** A page shared with the web look, under an Android title bar. */
function WebPage({ title, context, refresh }: { title: string; context: AdminOutlet; refresh: () => void }) {
  const navigate = useNavigate();
  return (
    <div className="m-app">
      <AppBar title={title} onBack={() => navigate('/')} action={<RefreshButton onClick={refresh} />} />
      <main className="m-webpage stack">
        <Outlet context={context} />
      </main>
    </div>
  );
}

function Dashboard({ summary }: { summary: AdminSummary | null }) {
  const { user } = useSession();
  const menu = useResource<MenuStatus>('/admin/menu', 300_000).data;
  const n = (value: number | undefined) => value ?? '–';
  return (
    <>
      <HomeHeader name={user.name} sub="Warden  •  Staff Portal" />
      <main className="m-staff">
        <NotificationsOff className="m-loaderror" />
        <h2>Your workspace</h2>
        <div className="m-staff-grid">
          <StatCard to="/requests" icon="badge_outlined" color="#4F46E5" value={n(summary?.pending)} title="Gate Passes" sub="Pending approval" />
          <StatCard to="/requests?tab=visitors" icon="people_outline_rounded" color="#0F766E" value={0} title="Visitor Passes" sub="Pending approval" />
          <StatCard to="/requests?tab=complaints" icon="report_problem" color="#E76F51" value={0} title="Complaints" sub="Open complaints" />
          <StatCard
            to="/out"
            icon="directions_walk_rounded"
            color="#C2410C"
            value={n(summary?.out)}
            title="Out Now"
            sub={summary?.overdue ? `${summary.overdue} overdue` : 'Residents outside'}
          />
          <StatCard to="/history" icon="history" color="#2563EB" value={n(summary?.upcoming)} title="Pass History" sub="Approved, not out yet" />
          <StatCard to="/people" icon="group_outlined" color="#7C3AED" title="People" sub="Residents and staff" />
          {menu && (
            <StatCard
              to="/menu"
              icon="restaurant_menu_rounded"
              color="#B45309"
              title="Mess Menu"
              sub={describeCopy(menu, Date.now()).bad ? 'Needs attention' : menu.updatedAt ? 'Updated daily' : 'Not copied yet'}
            />
          )}
        </div>
      </main>
    </>
  );
}

function StatCard({ to, icon, color, value, title, sub }: { to: string; icon: MaterialIcon; color: string; value?: ReactNode; title: string; sub: string }) {
  return (
    <Link to={to} className="m-stat-card" style={{ ['--c' as string]: color }}>
      <span>
        <Icon name={icon} size={18} />
        {value !== undefined && <strong>{value}</strong>}
      </span>
      <b>{title}</b>
      <small>{sub}</small>
    </Link>
  );
}

type Tab = 'gate' | 'visitors' | 'complaints';
const TABS: { id: Tab; label: string }[] = [
  { id: 'gate', label: 'Gate Pass' },
  { id: 'visitors', label: 'Visitors' },
  { id: 'complaints', label: 'Complaints' },
];

function RequestList({ refresh }: { refresh: () => void }) {
  const { refreshKey, changed } = useAdmin();
  const [params, setParams] = useSearchParams();
  const asked = params.get('tab');
  const [tab, setTab] = useState<Tab>(asked === 'visitors' || asked === 'complaints' ? asked : 'gate');
  // Newest requests of every status, plus all pending ones however old.
  const pending = useResource<{ passes: Pass[] }>('/admin/passes?view=pending', 15_000, refreshKey);
  const recent = useResource<{ passes: Pass[] }>('/admin/passes?view=history', 15_000, refreshKey);
  const [open, setOpen] = useState<Pass | null>(null);

  const waiting = pending.data?.passes ?? [];
  const rest = (recent.data?.passes ?? []).filter((p) => p.status !== 'pending');
  const error = pending.error ?? recent.error;

  // Tapping a notification opens its request (/requests?open=12), even if someone has already decided it.
  const wanted = Number(params.get('open'));
  const found = wanted && pending.data && recent.data ? [...waiting, ...rest].find((p) => p.id === wanted) : undefined;
  useEffect(() => {
    if (!found) return;
    setTab('gate');
    setOpen(found);
    setParams({}, { replace: true });
  }, [found, setParams]);

  return (
    <>
      <AppBar title="Resident Requests" action={<RefreshButton onClick={refresh} />} />
      <nav className="m-tabs staff">
        {TABS.map((t) => (
          <button key={t.id} type="button" className={tab === t.id ? 'active' : undefined} aria-pressed={tab === t.id} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </nav>
      {tab !== 'gate' ? (
        <SoonBody />
      ) : (
        <main className="m-requests">
          {error && <LoadError message={error} onRetry={refresh} />}
          {!pending.data && !error && <Loading />}
          {pending.data && recent.data && waiting.length + rest.length === 0 && <Empty icon="inbox_outlined">No requests found</Empty>}
          {[...waiting, ...rest].map((p) => (
            <button key={p.id} type="button" className="m-request" onClick={() => setOpen(p)}>
              <span className="m-circle">
                <Icon name="badge_outlined" size={20} />
              </span>
              <span className="m-request-text">
                <span>
                  <b>{p.resident.name}</b>
                  <i className={`s-${p.status}`}>{STATUS_LABEL[p.status]}</i>
                </span>
                <em>{trackingId(p)}</em>
                {p.resident.unit && <strong>Room: {p.resident.unit}</strong>}
                <small>
                  {passType(p.type).label} • {p.destination}
                </small>
                <time>{slashDate(p.createdAt)}</time>
              </span>
            </button>
          ))}
        </main>
      )}
      {open && (
        <RequestSheet
          key={open.id}
          pass={open}
          onClose={() => setOpen(null)}
          onDecided={() => {
            setOpen(null);
            changed();
            void pending.reload();
            void recent.reload();
          }}
        />
      )}
    </>
  );
}

function RequestSheet({ pass, onClose, onDecided }: { pass: Pass; onClose: () => void; onDecided: () => void }) {
  const [asking, setAsking] = useState<'approve' | 'reject' | null>(null);
  const [remarks, setRemarks] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  async function decide(action: 'approve' | 'reject') {
    setAsking(null);
    setBusy(true);
    try {
      await post(`/admin/passes/${pass.id}/${action}`, { remarks: remarks.trim() || undefined });
      toast(action === 'approve' ? 'Gate pass approved.' : 'Gate pass rejected.');
      onDecided();
    } catch (err) {
      toast(errorMessage(err), 'error');
      setBusy(false);
    }
  }

  const contact = pass.emergencyContact ?? pass.resident.parentPhone;
  const rows: [string, string | null | undefined][] = [
    ['Request No', trackingId(pass)],
    ['Gate Pass No', pass.passNo],
    ['Resident', pass.resident.name],
    ['Room', pass.resident.unit],
    ['Mobile', pass.resident.phone],
    ['Pass type', passType(pass.type).label],
    ['Purpose', pass.purpose],
    ['Destination', pass.destination],
    ['Emergency contact', contact],
    ['Out date', fullDate(pass.outAt)],
    ['Expected return', fullDate(pass.returnBy)],
    ['Status', STATUS_LABEL[pass.status]],
    ['Approval authority', 'Warden'],
    [pass.status === 'rejected' ? 'Rejected by' : 'Approved by', pass.decidedBy],
    ['Action time', pass.decidedAt && fullDate(pass.decidedAt)],
    ['Remarks', pass.remarks],
  ].map(([k, v]) => [k as string, v ? String(v) : null]);
  const log: [string, number | null | undefined][] = [
    ['Request submitted', pass.createdAt],
    ['Parent approved', pass.parentApproval === 'APPROVED' ? pass.parentApprovalOn : null],
    [pass.status === 'rejected' ? 'Gate pass rejected' : 'Gate pass approved', pass.decidedAt],
    ['Resident marked out', pass.actualOutAt],
    ['Resident returned', pass.actualInAt],
  ];

  return (
    <div className="m-scrim bottom" onClick={onClose}>
      <section className="m-sheet" role="dialog" aria-modal="true" aria-label="Gate Pass Details" onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>Gate Pass Details</h2>
          <button type="button" className="m-iconbtn" onClick={onClose} aria-label="Close">
            <Icon name="close" />
          </button>
        </header>
        <div className="m-sheet-body">
          <dl>
            {rows.map(
              ([label, value]) =>
                value && (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ),
            )}
          </dl>
          <h3>Activity log</h3>
          <ul>
            {log.map(
              ([label, at]) =>
                at && (
                  <li key={label}>
                    <Icon name="check_circle" size={16} />
                    <span>{label}</span>
                    <time>{fullDate(at)}</time>
                  </li>
                ),
            )}
          </ul>
        </div>
        {pass.status === 'pending' && (
          <footer>
            <button type="button" className="m-btn danger" disabled={busy} onClick={() => setAsking('reject')}>
              Reject
            </button>
            <button type="button" className="m-btn primary" disabled={busy} onClick={() => setAsking('approve')}>
              {busy ? 'Processing…' : 'Approve'}
            </button>
          </footer>
        )}
        {asking && (
          <Dialog
            title={asking === 'approve' ? 'Approve request?' : 'Reject request?'}
            onClose={() => setAsking(null)}
            actions={
              <>
                <button type="button" className="quiet" onClick={() => setAsking(null)}>
                  Cancel
                </button>
                <button type="button" className="filled" disabled={asking === 'reject' && !remarks.trim()} onClick={() => void decide(asking)}>
                  Continue
                </button>
              </>
            }
          >
            <textarea
              className="m-input"
              rows={3}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder={asking === 'approve' ? 'Remarks (optional)' : 'Reason *'}
              aria-label={asking === 'approve' ? 'Remarks' : 'Reason'}
              maxLength={200}
              autoFocus
            />
          </Dialog>
        )}
      </section>
    </div>
  );
}
