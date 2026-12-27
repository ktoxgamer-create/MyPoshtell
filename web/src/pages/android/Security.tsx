// The guard's Android app: pick what to scan, scan it, confirm.

import { useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, Route, Routes, useNavigate } from 'react-router';
import { formatTime } from '../../../../shared/format.ts';
import { passType } from '../../../../shared/rules.ts';
import type { GateActivity, ScanResult } from '../../../../shared/types.ts';
import { errorMessage } from '../../api.ts';
import { Avatar } from '../../components/Avatar.tsx';
import { QrImage } from '../../components/QrImage.tsx';
import { isPassCode, lookUp, recordScan } from '../../components/scan.ts';
import { useGateCode } from '../../components/useGateCode.ts';
import { useQrCamera } from '../../components/useQrCamera.ts';
import { useResource, useWakeLock } from '../../hooks.ts';
import { switchUi } from '../../platform.ts';
import { useToast } from '../../toast.tsx';
import { AppBar, Dialog, Icon, Spinner } from './kit.tsx';
import type { MaterialIcon } from './icons.ts';
import { ComingSoon } from './ResidentApp.tsx';
import { useSignOut } from './ProfileTab.tsx';
import { STATUS_LABEL, trackingId } from './passInfo.ts';

export function AndroidSecurity() {
  return (
    <div className="m-app">
      <Routes>
        <Route index element={<Desk />} />
        <Route path="scan" element={<Scanner />} />
        <Route path="show-qr" element={<ShowQr />} />
        <Route path="coming-soon" element={<ComingSoon />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </div>
  );
}

function Desk() {
  const signOut = useSignOut();
  return (
    <>
      <AppBar
        title="Security Desk"
        action={
          <>
            <button type="button" className="m-iconbtn" onClick={switchUi} aria-label="Switch to web look" title="Switch to web look">
              <Icon name="desktop_windows_outlined" />
            </button>
            <button type="button" className="m-iconbtn" onClick={signOut.ask} aria-label="Logout" title="Logout">
              <Icon name="logout" />
            </button>
          </>
        }
      />
      <main className="m-desk">
        <h2>Pass Scanner</h2>
        <p>Select the pass type and scan the QR code.</p>
        <DeskCard to="/scan" icon="directions_walk_rounded" title="Gate Pass Scan" text="Record resident exit or return" />
        <DeskCard to="/coming-soon" icon="badge_outlined" title="Visitor Pass Scan" text="Record visitor check-in or check-out" />
        <DeskCard to="/show-qr" icon="qr_code_2_rounded" title="Show Gate QR" text="Residents scan it to go out or return" />
      </main>
      {signOut.dialog}
    </>
  );
}

function DeskCard({ to, icon, title, text }: { to: string; icon: MaterialIcon; title: string; text: string }) {
  return (
    <Link to={to} className="m-desk-card">
      <Icon name={icon} size={52} />
      <span>
        <b>{title}</b>
        <small>{text}</small>
      </span>
      <Icon name="qr_code_scanner_rounded" />
    </Link>
  );
}

type Stage = { at: 'scanning' } | { at: 'busy' } | { at: 'confirm'; code: string; found: ScanResult } | { at: 'refused'; message: string } | { at: 'typing' };

function Scanner() {
  const navigate = useNavigate();
  const toast = useToast();
  const video = useRef<HTMLVideoElement>(null);
  const [stage, setStage] = useState<Stage>({ at: 'scanning' });
  const stageRef = useRef(stage);
  const go = (next: Stage) => {
    stageRef.current = next;
    setStage(next);
  };
  const [typed, setTyped] = useState('');
  /** The code just handled stays in front of the camera for a moment: don't read it again. */
  const handled = useRef({ code: '', at: 0 });
  useWakeLock();

  const problem = useQrCamera(video, (text) => {
    if (stageRef.current.at !== 'scanning' || !isPassCode(text)) return;
    if (handled.current.code === text && Date.now() - handled.current.at < 5000) return;
    void check(text);
  });

  const finish = (code: string, next: Stage) => {
    handled.current = { code, at: Date.now() };
    go(next);
  };

  async function check(code: string) {
    go({ at: 'busy' });
    navigator.vibrate?.(60);
    try {
      const found = await lookUp(code);
      if (found) return go({ at: 'confirm', code, found });
      done(code, await recordScan(code));
    } catch (err) {
      finish(code, { at: 'refused', message: errorMessage(err) });
    }
  }

  async function confirm(code: string, direction: 'out' | 'in') {
    go({ at: 'busy' });
    try {
      done(code, await recordScan(code, direction));
    } catch (err) {
      finish(code, { at: 'refused', message: errorMessage(err) });
    }
  }

  function done(code: string, { pass, direction }: ScanResult) {
    toast(direction === 'out' ? `${pass.resident.name} marked as OUT. Back by ${formatTime(pass.returnBy)}.` : `${pass.resident.name} marked as RETURNED.`);
    setTyped('');
    finish(code, { at: 'scanning' });
  }

  function submitTyped(e: FormEvent) {
    e.preventDefault();
    const digits = typed.replace(/\D/g, '');
    if (digits.length === 6) void check(digits);
  }

  const close = () => go({ at: 'scanning' });

  return (
    <div className="m-scanner">
      <video ref={video} playsInline muted />
      <div className="m-scanner-frame" aria-hidden />
      <header>
        <button type="button" className="m-iconbtn" onClick={() => navigate('/')} aria-label="Back">
          <Icon name="arrow_back" />
        </button>
        <h1>Scan Gate Pass</h1>
        <button type="button" className="m-iconbtn" onClick={() => go({ at: 'typing' })} aria-label="Type the code instead">
          <Icon name="keyboard_outlined" />
        </button>
      </header>
      {problem && (
        <p className="m-scanner-note">
          {problem} You can also type the code shown on the resident's phone.
        </p>
      )}
      {stage.at === 'busy' && (
        <div className="m-scrim">
          <Spinner size={40} />
        </div>
      )}

      {stage.at === 'confirm' && (
        <Dialog
          title="Gate Pass"
          onClose={() => finish(stage.code, { at: 'scanning' })}
          actions={
            <>
              <button type="button" onClick={() => finish(stage.code, { at: 'scanning' })}>
                Cancel
              </button>
              <button type="button" className="filled" onClick={() => void confirm(stage.code, stage.found.direction)}>
                Confirm
              </button>
            </>
          }
        >
          <span className="m-scan-person">
            <Avatar name={stage.found.pass.resident.name} src={stage.found.avatar} className="m-avatar" />
            <span>
              <b>{stage.found.pass.resident.name}</b>
              <small>
                {[stage.found.pass.resident.unit, passType(stage.found.pass.type).label, trackingId(stage.found.pass)].filter(Boolean).join(' • ')}
              </small>
            </span>
          </span>
          Status: {STATUS_LABEL[stage.found.pass.status]}
          <br />
          <br />
          {stage.found.direction === 'out' ? 'Mark resident as OUT?' : 'Mark resident as RETURNED?'}
        </Dialog>
      )}

      {stage.at === 'refused' && (
        <Dialog onClose={close} className="m-refused">
          <Icon name="error_outline_rounded" size={56} />
          <h2>Pass Not Allowed</h2>
          <p>{stage.message}</p>
          <button type="button" className="m-btn primary" onClick={close}>
            Close
          </button>
        </Dialog>
      )}

      {stage.at === 'typing' && (
        <Dialog title="Type the code" onClose={close}>
          <form onSubmit={submitTyped}>
            <label className="m-input">
              <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="6-digit code" aria-label="6-digit code" inputMode="numeric" maxLength={7} autoFocus />
            </label>
            <div className="m-dialog-actions">
              <button type="button" onClick={close}>
                Cancel
              </button>
              <button type="submit" className="filled" disabled={typed.replace(/\D/g, '').length !== 6}>
                Check
              </button>
            </div>
          </form>
        </Dialog>
      )}
    </div>
  );
}

function ShowQr() {
  const navigate = useNavigate();
  const { code, error, missing } = useGateCode();
  const { data } = useResource<GateActivity>('/gate/activity', 3000);
  const last = data?.movements[0];
  useWakeLock();
  return (
    <>
      <AppBar title="Gate QR" onBack={() => navigate('/')} />
      <main className="m-showqr">
        {missing ? (
          <p>The gate QR needs the latest database setup. Scan the residents' passes instead.</p>
        ) : (
          <>
            <div className="m-pass-qr big">{code ? <QrImage text={code.qr} dark="#000000" /> : <Spinner size={36} />}</div>
            <h2>Scan to go out or return</h2>
            <p>{error ?? 'Residents scan this from My Passes in the web app. The code changes by itself.'}</p>
          </>
        )}
        {last && (
          <section className={`m-card m-last ${last.direction}`}>
            <Icon name={last.direction === 'out' ? 'logout' : 'login'} size={22} />
            <div>
              <b>
                {last.resident.name}
                {last.resident.unit && ` • ${last.resident.unit}`}
              </b>
              <small>
                {last.direction === 'out' ? 'Marked OUT' : last.late ? 'RETURNED late' : 'RETURNED'} at {formatTime(last.at)}
              </small>
            </div>
          </section>
        )}
      </main>
    </>
  );
}
