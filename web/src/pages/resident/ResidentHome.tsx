import { Check, ChevronRight, CircleAlert, Clock, DoorOpen, Download, QrCode, Smartphone, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { formatDateTime, formatTime } from '../../../../shared/format.ts';
import { RULES, passType } from '../../../../shared/rules.ts';
import type { Pass, PassStatus } from '../../../../shared/types.ts';
import { PassQrSheet } from '../../components/PassQrSheet.tsx';
import { shownStatus, StatusPill } from '../../components/PassCard.tsx';
import { ErrorBanner, LoadingCards } from '../../components/ui.tsx';
import { isApp } from '../../platform.ts';
import { useSession } from '../../session.tsx';
import { activePasses } from './MyPasses.tsx';
import { usePassActions } from './passActions.ts';
import { useResident } from './ResidentLayout.tsx';

const APK_URL = 'https://github.com/ktoxgamer-create/MyPoshtell/releases/latest';
const RECENT_MS = 3 * 24 * 3_600_000;

/** The pass to feature: the current one, else one that ended in the last few days. */
function featured(passes: Pass[], now: number): Pass | null {
  const active = activePasses(passes)[0];
  if (active) return active;
  const latest = passes[0];
  return latest && now - latest.createdAt < RECENT_MS ? latest : null;
}

export function ResidentHome() {
  const { passes, error, reload, now } = useResident();
  const { user } = useSession();
  const { showing, setShowing, scanned } = usePassActions();

  if (!passes) return error ? <ErrorBanner message={error} onRetry={() => void reload()} /> : <LoadingCards />;
  const pass = featured(passes, now);

  return (
    <>
      {error && <ErrorBanner message={error} onRetry={() => void reload()} />}

      <section className="hero-card">
        <div className="hero-top">
          <span className="hero-label">{pass ? (pass.passNo ? 'Pass No.' : 'Request No.') : 'Gate Pass'}</span>
          {pass && <StatusPill status={shownStatus(pass)} />}
        </div>
        <h2 className="hero-number">{pass ? (pass.passNo ?? `#${pass.id}`) : 'No active pass'}</h2>
        <p className="hero-name">{user.name}</p>
        {pass ? (
          <>
            <p className="hero-line">Pass Type: {passType(pass.type).label}</p>
            <p className="hero-line">Out: {formatDateTime(pass.actualOutAt ?? pass.outAt)}</p>
            <p className="hero-line">Return by: {formatDateTime(pass.returnBy)}</p>
          </>
        ) : (
          user.unit && <p className="hero-line">Unit: {user.unit}</p>
        )}
      </section>

      {pass && <StatusBanner pass={pass} now={now} onShowQr={() => setShowing(pass)} />}

      <Link to="/passes" className="card link-card">
        <span className="link-card-icon">
          <DoorOpen size={30} strokeWidth={1.5} />
        </span>
        <span className="link-card-text">
          <strong>Gate Pass</strong>
          <small>Request a pass and track its approval</small>
        </span>
        <ChevronRight size={18} strokeWidth={1.8} className="link-card-chevron" />
      </Link>

      {pass ? (
        <>
          <h3 className="home-section">Approval Pipeline</h3>
          <Pipeline pass={pass} />
        </>
      ) : (
        <Link to="/new" className="btn btn-primary btn-big">
          Request a Gate Pass
        </Link>
      )}

      {!isApp && (
        <section className="card app-card">
          <h3>
            <Smartphone size={22} strokeWidth={1.6} /> Get the Android app
          </h3>
          <p>Download the MyPoshtell app to request passes, show your QR at the gate and get updates on your phone.</p>
          <a className="link-btn" href={APK_URL} target="_blank" rel="noreferrer">
            <Download size={17} strokeWidth={1.8} /> Download for Android
          </a>
        </section>
      )}

      {showing && <PassQrSheet pass={showing} onClose={() => setShowing(null)} onScanned={scanned} />}
    </>
  );
}

function StatusBanner({ pass, now, onShowQr }: { pass: Pass; now: number; onShowQr: () => void }) {
  const qr = (
    <button type="button" className="btn btn-primary banner-btn" onClick={onShowQr}>
      <QrCode size={19} strokeWidth={1.7} /> Show QR to go {pass.status === 'out' ? 'IN' : 'OUT'}
    </button>
  );
  switch (pass.status) {
    case 'pending':
      return (
        <Banner tone="amber" icon={<Clock size={26} strokeWidth={1.7} />} title="Waiting for Approval">
          The office will review your request soon. You can use it once it shows as Approved.
        </Banner>
      );
    case 'approved': {
      const opensAt = pass.outAt - RULES.earlyExitMs;
      return (
        <Banner tone="green" icon={<Check size={26} strokeWidth={1.8} />} title="Pass Approved!" action={qr}>
          {now < opensAt
            ? `Show your QR code at the gate when you leave. It works from ${formatDateTime(opensAt)}.`
            : 'Show your QR code at the gate when you leave.'}
        </Banner>
      );
    }
    case 'out':
      return now > pass.returnBy ? (
        <Banner tone="red" icon={<CircleAlert size={26} strokeWidth={1.7} />} title="You're Late" action={qr}>
          You were due back at {formatTime(pass.returnBy)}. Show your QR at the gate when you return.
        </Banner>
      ) : (
        <Banner tone="green" icon={<DoorOpen size={26} strokeWidth={1.6} />} title="You're Out" action={qr}>
          Be back by {formatDateTime(pass.returnBy)}. Show your QR at the gate when you return.
        </Banner>
      );
    case 'returned':
      return (
        <Banner tone="green" icon={<Check size={26} strokeWidth={1.8} />} title="Welcome Back!">
          You checked in at {formatDateTime(pass.actualInAt ?? pass.returnBy)}.
        </Banner>
      );
    case 'rejected':
      return (
        <Banner tone="red" icon={<X size={26} strokeWidth={1.8} />} title="Not Approved">
          {pass.remarks ? `The office said: ${pass.remarks}` : 'The office did not approve this request.'}
        </Banner>
      );
    default:
      return null;
  }
}

function Banner({
  tone,
  icon,
  title,
  action,
  children,
}: {
  tone: 'green' | 'amber' | 'red';
  icon: ReactNode;
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className={`banner banner-${tone}`}>
      <span className="banner-icon">{icon}</span>
      <div>
        <h3>{title}</h3>
        <p>{children}</p>
        {action}
      </div>
    </section>
  );
}

type StepState = 'done' | 'now' | 'todo' | 'failed';

/** How far along the steps each status is: 1 under review, 2 approved, 3 out, 5 back (all done). */
const REACHED: Partial<Record<PassStatus, number>> = { pending: 1, approved: 2, out: 3, returned: 5 };

function Pipeline({ pass }: { pass: Pass }) {
  const s = pass.status;
  const reached = REACHED[s] ?? 1;
  const steps: { title: string; text: string; state: StepState; when?: string }[] = [
    { title: 'Requested', text: 'Pass request sent to the office', state: 'done', when: formatDateTime(pass.createdAt) },
    { title: 'Under Review', text: 'Being reviewed by the office', state: s === 'pending' ? 'now' : 'done' },
  ];
  if (s === 'rejected') {
    steps.push({ title: 'Not Approved', text: pass.remarks ?? 'The office did not approve it', state: 'failed' });
  } else if (s === 'cancelled' || s === 'expired') {
    steps.push({ title: s === 'cancelled' ? 'Cancelled' : 'Expired', text: s === 'cancelled' ? 'You cancelled this pass' : 'Not used before the return time', state: 'failed' });
  } else {
    const state = (i: number): StepState => (reached > i ? 'done' : reached === i ? 'now' : 'todo');
    steps.push(
      { title: 'Approved', text: pass.decidedBy ? `Approved by ${pass.decidedBy}` : 'Approved by the office', state: state(2) },
      {
        title: 'Checked Out',
        text: 'Scanned out at the gate',
        state: state(3),
        when: pass.actualOutAt ? formatDateTime(pass.actualOutAt) : undefined,
      },
      {
        title: 'Checked In',
        text: 'Back inside',
        state: state(4),
        when: pass.actualInAt ? formatDateTime(pass.actualInAt) : undefined,
      },
    );
  }

  return (
    <ol className="card pipeline">
      {steps.map((step) => (
        <li key={step.title} className={`step step-${step.state}`}>
          <span className="step-dot" aria-hidden>
            {step.state === 'done' && <Check size={20} strokeWidth={2.6} />}
            {step.state === 'failed' && <X size={20} strokeWidth={2.6} />}
          </span>
          <div className="step-text">
            <strong>{step.title}</strong>
            <small>{step.when ? `${step.text} · ${step.when}` : step.text}</small>
          </div>
          {step.state === 'now' && <span className="step-badge">Now</span>}
        </li>
      ))}
    </ol>
  );
}
