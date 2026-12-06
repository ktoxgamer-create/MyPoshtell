// The Android app's resident screens: orange, Poppins, bottom navigation.

import {
  ArrowLeft,
  BedDouble,
  Building2,
  Bus,
  Camera,
  ClipboardList,
  CreditCard,
  GraduationCap,
  House,
  ImagePlus,
  LoaderCircle,
  LogIn,
  LogOut,
  MessageSquareWarning,
  MoonStar,
  Plus,
  QrCode,
  Sparkles,
  Stethoscope,
  TrainFront,
  Trash2,
  UserRound,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { passType } from '../../../../shared/rules.ts';
import type { Pass, PassTypeId } from '../../../../shared/types.ts';
import { Avatar, useProfilePhoto } from '../../components/Avatar.tsx';
import { PassQrSheet } from '../../components/PassQrSheet.tsx';
import { shownStatus, type ShownStatus } from '../../components/PassCard.tsx';
import { ConfirmButton, ErrorBanner } from '../../components/ui.tsx';
import { UiSwitchLink } from '../../components/UiSwitch.tsx';
import { useSession } from '../../session.tsx';
import { activePasses } from '../resident/MyPasses.tsx';
import { usePassActions } from '../resident/passActions.ts';
import { useResident, useResidentData, type ResidentOutlet } from '../resident/ResidentLayout.tsx';
import { AndroidNewPass } from './AndroidNewPass.tsx';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "6 Dec 26 | 12:30 PM" */
function formatShort(ms: number): string {
  const d = new Date(ms);
  const h = d.getHours();
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${String(d.getFullYear() % 100).padStart(2, '0')} | ${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

const TYPE_ICON: Record<PassTypeId, LucideIcon> = {
  day_out: Bus,
  night_out: MoonStar,
  leave: House,
  medical: Stethoscope,
  academic: GraduationCap,
  commuter: TrainFront,
};

const PILL: Record<ShownStatus, string> = {
  pending: 'Pending',
  approved: 'Approved',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
  expired: 'Expired',
};

type Filter = 'all' | 'pending' | 'approved';
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'pending', label: 'Pending' },
  { id: 'approved', label: 'Approved' },
];

export function AndroidResidentLayout() {
  const data = useResidentData();
  // The request form fills the screen, with its own Back arrow.
  const form = useLocation().pathname === '/new';
  return (
    <div className={`a-app${form ? ' a-app-form' : ''}`}>
      <Outlet context={data satisfies ResidentOutlet} />
      {!form && <BottomNav />}
    </div>
  );
}

function BottomNav() {
  const { pathname } = useLocation();
  const items: { to: string; label: string; icon: LucideIcon; end?: boolean }[] = [
    { to: '/home', label: 'Home', icon: Building2 },
    { to: '/', label: 'Book', icon: BedDouble, end: true },
    { to: '/payments', label: 'Payments', icon: CreditCard },
    { to: '/profile', label: 'Profile', icon: UserRound },
  ];
  return (
    <nav className="a-bottom-nav">
      {items.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          className={({ isActive }) =>
            `a-nav-item${isActive || (to === '/' && ['/complaints', '/visitors', '/new'].includes(pathname)) ? ' active' : ''}`
          }
        >
          <Icon size={21} strokeWidth={2} />
          <span>{label}</span>
        </NavLink>
      ))}
    </nav>
  );
}

function RequestsHeader() {
  return (
    <>
      <header className="a-header">
        <h1>Requests</h1>
      </header>
      <nav className="a-tabs">
        <NavLink to="/" end className={({ isActive }) => `a-tab${isActive ? ' active' : ''}`}>
          Gate Pass
        </NavLink>
        <NavLink to="/complaints" className={({ isActive }) => `a-tab${isActive ? ' active' : ''}`}>
          Complaints
        </NavLink>
        <NavLink to="/visitors" className={({ isActive }) => `a-tab${isActive ? ' active' : ''}`}>
          Visitors
        </NavLink>
      </nav>
    </>
  );
}

export function AndroidRequests() {
  const { passes, error, reload, now } = useResident();
  const { showing, setShowing, scanned, cancel } = usePassActions();
  const [filter, setFilter] = useState<Filter>('all');

  const active = passes ? activePasses(passes) : [];
  const shown = filter === 'all' ? active : active.filter((p) => shownStatus(p) === filter);

  return (
    <>
      <RequestsHeader />
      <div className="a-chips" role="tablist">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            role="tab"
            aria-selected={filter === f.id}
            className={`a-chip${filter === f.id ? ' active' : ''}`}
            onClick={() => setFilter(f.id)}
          >
            {f.label}
          </button>
        ))}
      </div>

      <main className="a-list">
        {error && <ErrorBanner message={error} onRetry={() => void reload()} />}
        {!passes && !error && <div className="a-card a-skeleton" aria-hidden />}
        {passes && shown.length === 0 && (
          <div className="a-empty">
            <span className="a-icon">
              <ClipboardList size={26} />
            </span>
            <h2>{filter === 'all' ? 'No active pass' : `No ${filter} passes`}</h2>
            <p>Tap New Request to ask for a gate pass. Once approved, show its QR code at the gate.</p>
          </div>
        )}
        {shown.map((pass) => (
          <AndroidPassCard key={pass.id} pass={pass} now={now}>
            {(pass.status === 'approved' || pass.status === 'out') && (
              <button type="button" className="a-btn" onClick={() => setShowing(pass)}>
                <QrCode size={20} /> Show QR to go {pass.status === 'out' ? 'IN' : 'OUT'}
              </button>
            )}
            {pass.status === 'pending' && (
              <ConfirmButton className="a-link" confirmLabel="Tap again to cancel" onConfirm={() => cancel(pass)}>
                Cancel request
              </ConfirmButton>
            )}
          </AndroidPassCard>
        ))}
      </main>

      <Link to="/new" className="a-fab">
        <Plus size={20} strokeWidth={2.4} /> New Request
      </Link>

      {showing && <PassQrSheet pass={showing} onClose={() => setShowing(null)} onScanned={scanned} />}
    </>
  );
}

function AndroidPassCard({ pass, now, children }: { pass: Pass; now: number; children?: ReactNode }) {
  const status = shownStatus(pass);
  const Icon = TYPE_ICON[pass.type];
  return (
    <article className={`a-card a-card-${status}`}>
      <div className="a-card-top">
        <span className="a-icon">
          <Icon size={22} strokeWidth={2} />
        </span>
        <div className="a-card-title">
          <small>Reason</small>
          <h2>{passType(pass.type).label}</h2>
        </div>
        <span className={`a-pill a-pill-${status}`}>
          <i aria-hidden />
          {PILL[status]}
        </span>
      </div>
      <div className="a-times">
        <div className="a-time">
          <span className="a-time-icon">
            <LogOut size={19} strokeWidth={2} />
          </span>
          <div>
            <small>Out date &amp; time</small>
            <b>{formatShort(pass.actualOutAt ?? pass.outAt)}</b>
          </div>
        </div>
        <div className={`a-time${pass.status === 'out' && now > pass.returnBy ? ' late' : ''}`}>
          <span className="a-time-icon">
            <LogIn size={19} strokeWidth={2} />
          </span>
          <div>
            <small>Return date &amp; time</small>
            <b>{formatShort(pass.returnBy)}</b>
          </div>
        </div>
      </div>
      {children && <div className="a-card-actions">{children}</div>}
    </article>
  );
}

export function AndroidNewRequest() {
  const navigate = useNavigate();
  return (
    <>
      <header className="a-header a-header-back">
        <button type="button" className="a-back" onClick={() => navigate('/')} aria-label="Back">
          <ArrowLeft size={24} strokeWidth={2} />
        </button>
        <h1>Apply Gate Pass</h1>
      </header>
      <main>
        <AndroidNewPass />
      </main>
    </>
  );
}

export function AndroidComingSoon({ title, icon: Icon, tabs }: { title: string; icon: LucideIcon; tabs?: boolean }) {
  return (
    <>
      {tabs ? (
        <RequestsHeader />
      ) : (
        <header className="a-header">
          <h1>{title}</h1>
        </header>
      )}
      <main className="a-list">
        <div className="a-empty">
          <span className="a-icon">
            <Icon size={26} />
          </span>
          <h2>{tabs ? title : 'Coming soon'}</h2>
          <p>This part of MyPoshtell is on its way.</p>
          <span className="a-soon">
            <Sparkles size={16} /> Coming soon
          </span>
        </div>
      </main>
    </>
  );
}

export const comingSoon = {
  complaints: <AndroidComingSoon title="Complaints" icon={MessageSquareWarning} tabs />,
  visitors: <AndroidComingSoon title="Visitors" icon={UsersRound} tabs />,
  home: <AndroidComingSoon title="Home" icon={Building2} />,
  payments: <AndroidComingSoon title="Payments" icon={CreditCard} />,
};

export function AndroidProfile() {
  const { signOut } = useSession();
  const { user, busy, fileInput, choose, remove } = useProfilePhoto();
  return (
    <>
      <header className="a-header">
        <h1>Profile</h1>
      </header>
      <main className="a-list">
        <div className="a-card a-profile">
          <button type="button" className="a-avatar-btn" onClick={choose} disabled={busy} aria-label="Choose a profile photo">
            <Avatar name={user.name} src={user.avatar} className="a-avatar" />
            <span className="a-avatar-badge">{busy ? <LoaderCircle size={16} className="spin" /> : <Camera size={16} />}</span>
          </button>
          <h2>{user.name}</h2>
          <p>
            {user.username}
            {user.unit && ` · ${user.unit}`}
          </p>
          <div className="a-photo-actions">
            <button type="button" className="a-link a-link-accent" onClick={choose} disabled={busy}>
              <ImagePlus size={17} /> {user.avatar ? 'Change photo' : 'Add a photo'}
            </button>
            {user.avatar && (
              <button type="button" className="a-link" onClick={remove} disabled={busy}>
                <Trash2 size={17} /> Remove
              </button>
            )}
          </div>
          {fileInput}
        </div>
        <UiSwitchLink className="a-btn a-btn-soft" />
        <button type="button" className="a-btn a-btn-outline" onClick={() => void signOut()}>
          <LogOut size={20} /> Sign out
        </button>
        <p className="a-version">MyPoshtell v{__APP_VERSION__}</p>
      </main>
    </>
  );
}
