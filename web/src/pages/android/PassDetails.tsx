// "Gate Pass Details": the generated pass with its QR code once approved, otherwise where the request is.

import { useState, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router';
import { passType } from '../../../../shared/rules.ts';
import type { Pass } from '../../../../shared/types.ts';
import { errorMessage, post } from '../../api.ts';
import { QrImage } from '../../components/QrImage.tsx';
import { usePassQr } from '../../components/usePassQr.ts';
import { usePolling } from '../../hooks.ts';
import { isApp } from '../../platform.ts';
import { savePass } from '../../savePass.ts';
import { useToast } from '../../toast.tsx';
import { useSession } from '../../session.tsx';
import { hasStay } from '../../stay.ts';
import { isFinished } from '../resident/passActions.ts';
import { useResident } from '../resident/ResidentLayout.tsx';
import { DeleteDialog } from './DeleteDialog.tsx';
import { clock, fullDate, longDate, shortDate, stepDate } from './format.ts';
import type { MaterialIcon } from './icons.ts';
import { AppBar, Dialog, Empty, Icon, LoadError, Loading, Spinner } from './kit.tsx';
import { STATUS_LABEL, TYPE_ICON, shownStatus, trackingId, whatsappUrl } from './passInfo.ts';

export function PassDetails() {
  const { passes, error, reload, now } = useResident();
  const { id } = useParams();
  const navigate = useNavigate();
  const pass = passes?.find((p) => p.id === Number(id));
  const [deleting, setDeleting] = useState(false);
  const canDelete = hasStay(useSession().user);
  // While a pass is in use the screen follows the guard's scan; a request follows the office's decision.
  const live = pass?.status === 'approved' || pass?.status === 'out';
  usePolling(reload, live ? 3000 : 12_000);

  return (
    <>
      <AppBar title="Gate Pass Details" onBack={() => navigate('/requests')} />
      <main className="m-details">
        {!pass && error && <LoadError message={error} onRetry={() => void reload()} />}
        {!passes && !error && <Loading />}
        {passes && !pass && <Empty icon="exit_to_app">Gate pass not found.</Empty>}
        {pass && (live || pass.status === 'returned' ? <GeneratedPass pass={pass} now={now} /> : <PassRequest pass={pass} now={now} reload={reload} />)}
        {pass && canDelete && isFinished(pass) && (
          <button type="button" className="m-btn danger m-round" onClick={() => setDeleting(true)}>
            <Icon name="delete_outline_rounded" size={20} /> Delete from History
          </button>
        )}
      </main>
      {pass && deleting && <DeleteDialog pass={pass} onClose={() => setDeleting(false)} onDeleted={() => navigate('/requests', { replace: true })} />}
    </>
  );
}

interface Face {
  tone: string;
  icon: MaterialIcon;
  title: string;
  message: string;
  footer: string;
}

function faceOf(pass: Pass, now: number): Face {
  switch (shownStatus(pass, now)) {
    case 'overdue':
      return {
        tone: 'overdue',
        icon: 'warning_amber_rounded',
        title: 'Return Overdue',
        message: 'You have not returned by the expected time.',
        footer: 'Please report to the warden immediately.',
      };
    case 'out':
      return {
        tone: 'out',
        icon: 'logout_rounded',
        title: 'Out of Hostel',
        message: `Exited on ${fullDate(pass.actualOutAt ?? pass.outAt)}.`,
        footer: 'You are currently outside the hostel.',
      };
    case 'returned':
      return {
        tone: 'returned',
        icon: 'check_circle',
        title: 'Gate Pass Closed',
        message: `Returned on ${fullDate(pass.actualInAt ?? pass.returnBy)}.`,
        footer: 'You have returned to the hostel.',
      };
    default:
      return {
        tone: 'approved',
        icon: 'check',
        title: 'Gate Pass Generated',
        message: 'Gate pass completed. You are authorized to leave the premises.',
        footer: 'Please show this QR code at the security desk when leaving the hostel.',
      };
  }
}

function GeneratedPass({ pass, now }: { pass: Pass; now: number }) {
  const face = faceOf(pass, now);
  return (
    <section className={`m-pass f-${face.tone}`}>
      <span className="m-pass-icon">
        <Icon name={face.icon} size={36} />
      </span>
      <h2>{face.title}</h2>
      <p className="m-pass-message">{face.message}</p>
      {pass.status === 'returned' ? <PassTimes pass={pass} /> : <PassQrArea pass={pass} />}
      <p className="m-pass-footer">{face.footer}</p>
    </section>
  );
}

function PassTimes({ pass }: { pass: Pass }) {
  return (
    <div className="m-pass-times">
      <div>
        <small>OUT DATE</small>
        <b>{longDate(pass.outAt)}</b>
      </div>
      <i aria-hidden />
      <div>
        <small>OUT TIME</small>
        <b>{clock(pass.outAt)}</b>
      </div>
    </div>
  );
}

function PassQrArea({ pass }: { pass: Pass }) {
  const { text, rotating, error } = usePassQr(pass, true);
  const toast = useToast();
  const [saving, setSaving] = useState(false);

  async function download() {
    if (!text) return;
    setSaving(true);
    try {
      await savePass(pass, text);
      toast(isApp ? 'Gate pass saved to your gallery.' : 'Gate pass downloaded.', 'ok', 'Saved');
    } catch {
      toast('Could not download gate pass. Please try again.', 'error', 'Download Failed');
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className="m-pass-qr">{text ? <QrImage text={text} dark="#000000" /> : <Spinner size={36} />}</div>
      {error && <p className="m-pass-error">{error}</p>}
      {rotating && (
        <p className="m-pass-code">
          Code {rotating.short.slice(0, 3)} {rotating.short.slice(3)}
        </p>
      )}
      <PassTimes pass={pass} />
      {/* A code that changes every 30 seconds would be useless as a saved picture. */}
      {!rotating && (
        <button type="button" className="m-btn primary m-round" onClick={() => void download()} disabled={saving || !text}>
          {saving ? (
            <Spinner />
          ) : (
            <>
              <Icon name="download_rounded" size={20} /> Download Gate Pass
            </>
          )}
        </button>
      )}
    </>
  );
}

function PassRequest({ pass, now, reload }: { pass: Pass; now: number; reload: () => Promise<void> }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const label = passType(pass.type).label;
  const wa = pass.status === 'pending' && pass.parentApproval === 'PENDING' ? whatsappUrl(pass, label, shortDate(pass.outAt)) : null;

  async function cancel() {
    setAsking(false);
    setBusy(true);
    try {
      await post(`/passes/${pass.id}/cancel`);
      toast('Gate pass request cancelled.');
      await reload();
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <section className="m-card">
        <div className="m-detail-top">
          <span className="m-circle small">
            <Icon name={TYPE_ICON[pass.type]} size={18} />
          </span>
          <div>
            <small>REASON</small>
            <b>{label}</b>
          </div>
          <span className="m-pill">{STATUS_LABEL[shownStatus(pass, now)]}</span>
        </div>
        <hr />
        <div className="m-detail-grid">
          <DetailTile icon="logout" label="OUT DATE & TIME" value={shortDate(pass.outAt)} />
          <DetailTile icon="login" label="RETURN DATE & TIME" value={shortDate(pass.returnBy)} />
          <DetailTile icon="location_on_outlined" label="DESTINATION" value={pass.destination} />
          <DetailTile icon="phone_outlined" label="EMGY. CONTACT" value={pass.emergencyContact ?? pass.resident.parentPhone ?? '—'} />
        </div>
      </section>

      <section className="m-card m-reason">
        <h3>
          <Icon name="description_outlined" size={18} /> Reason for Leave
        </h3>
        <p>{pass.purpose}</p>
      </section>

      <Timeline pass={pass} />

      <Banner pass={pass} />

      {wa && (
        <a className="m-btn outlined m-round" href={wa} target="_blank" rel="noreferrer">
          <Icon name="chat_outlined" size={20} /> Send WhatsApp again
        </a>
      )}
      {pass.status === 'pending' && (
        <button type="button" className="m-btn primary m-round" onClick={() => setAsking(true)} disabled={busy}>
          {busy ? <Spinner /> : 'Cancel Request'}
        </button>
      )}
      {asking && (
        <Dialog
          title="Cancel Request?"
          onClose={() => setAsking(false)}
          actions={
            <>
              <button type="button" onClick={() => setAsking(false)}>
                No
              </button>
              <button type="button" onClick={() => void cancel()}>
                Yes, Cancel
              </button>
            </>
          }
        >
          This gate pass request will be cancelled.
        </Dialog>
      )}
    </>
  );
}

function DetailTile({ icon, label, value }: { icon: MaterialIcon; label: string; value: string }) {
  return (
    <div className="m-detail-tile">
      <span className="m-circle tiny">
        <Icon name={icon} size={14} />
      </span>
      <div>
        <small>{label}</small>
        <b>{value}</b>
      </div>
    </div>
  );
}

function Banner({ pass }: { pass: Pass }) {
  let text: ReactNode;
  switch (pass.status) {
    case 'rejected':
      text = pass.remarks ?? 'This gate pass request was rejected.';
      break;
    case 'cancelled':
      text = 'This gate pass request was cancelled.';
      break;
    case 'expired':
      text = 'This gate pass was not used before its return time.';
      break;
    default:
      text = 'Your request is currently under review. You will be notified once the status changes.';
  }
  return (
    <div className="m-info">
      <Icon name="info_outline" size={20} />
      <p>{text}</p>
    </div>
  );
}

type StepState = 'done' | 'active' | 'rejected' | 'todo';
interface Step {
  title: string;
  at?: number | null;
  state: StepState;
}

/** Submitted → parent (if this type needs one) → warden → pass generated. */
export function timelineSteps(pass: Pass): Step[] {
  const parentAsked = !!pass.parentApproval && pass.parentApproval !== 'NA';
  const parentWaiting = pass.parentApproval === 'PENDING';
  const pending = pass.status === 'pending';
  const approved = !!pass.passNo;
  const warden: StepState = approved ? 'done' : pass.status === 'rejected' ? 'rejected' : pending && !parentWaiting ? 'active' : 'todo';
  const steps: Step[] = [{ title: 'Request Submitted', at: pass.createdAt, state: 'done' }];
  if (parentAsked) {
    steps.push({ title: 'Parents Approval', at: pass.parentApprovalOn, state: !parentWaiting ? 'done' : pending ? 'active' : 'todo' });
  }
  steps.push({ title: 'Warden Approval', at: pass.decidedAt, state: warden }, { title: 'Gate Pass Generated', at: approved ? pass.decidedAt : null, state: approved ? 'done' : 'todo' });
  return steps;
}

function headline(pass: Pass): string {
  if (pass.status === 'rejected') return 'Request Rejected';
  if (pass.status === 'cancelled') return 'Request Cancelled';
  if (pass.status === 'expired') return 'Gate Pass Expired';
  return pass.parentApproval === 'PENDING' ? 'Waiting for Parent Approval' : 'Waiting for Warden Approval';
}

function Timeline({ pass }: { pass: Pass }) {
  return (
    <section className="m-card m-timeline">
      <header>
        <Icon name="access_time" size={18} />
        <h3>Request Timeline</h3>
        <span>{trackingId(pass)}</span>
      </header>
      <p className={`m-headline s-${pass.status}`}>{headline(pass)}</p>
      <ol>
        {timelineSteps(pass).map((step) => (
          <li key={step.title} className={step.state}>
            <span className="m-dot">
              {step.state === 'done' && <Icon name="check" size={16} />}
              {step.state === 'rejected' && <Icon name="close" size={16} />}
              {(step.state === 'active' || step.state === 'todo') && <Icon name="circle" size={8} />}
            </span>
            <div>
              <b>{step.title}</b>
              {step.state === 'active' ? <small>In Progress</small> : step.at && step.state !== 'todo' ? <small>{stepDate(step.at)}</small> : null}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
