import { ArrowDownLeft, ArrowUpRight, CircleX, LoaderCircle, Maximize, Minimize, SwitchCamera } from 'lucide-react';
import type QrScanner from 'qr-scanner';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { formatTime } from '../../../shared/format.ts';
import { passType } from '../../../shared/rules.ts';
import type { GateActivity, Movement, ScanResult } from '../../../shared/types.ts';
import { api, errorMessage, post } from '../api.ts';
import { Header } from '../components/Header.tsx';
import { Tile } from '../components/PassCard.tsx';
import { usePolling, useWakeLock } from '../hooks.ts';
import { useSession } from '../session.tsx';

type Outcome = { kind: 'ok'; result: ScanResult } | { kind: 'error'; message: string };

const cameraPossible = () => window.isSecureContext && !!navigator.mediaDevices?.getUserMedia;
const FACING_KEY = 'mp.gate.facing';

/** The guard's screen: scan the QR on a resident's phone, see who went in or out. */
export function Gate() {
  const { user } = useSession();
  const [activity, setActivity] = useState<GateActivity | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [checking, setChecking] = useState(false);
  const [typed, setTyped] = useState('');
  const [cameraNote, setCameraNote] = useState<string | null>(
    cameraPossible() ? null : 'The camera needs a secure (https) connection. Type the code from their phone instead.',
  );
  const [facing, setFacing] = useState<'environment' | 'user'>(() => (localStorage.getItem(FACING_KEY) === 'user' ? 'user' : 'environment'));
  const [fullscreen, setFullscreen] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const busy = useRef(false);
  const recent = useRef<{ code: string; at: number } | null>(null);
  const outcomeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useWakeLock();

  const loadActivity = useCallback(async () => setActivity(await api<GateActivity>('/gate/activity')), []);
  usePolling(loadActivity, 5000);

  const check = useCallback(
    async (code: string) => {
      // The same QR stays in front of the camera for a while: only send it once.
      const last = recent.current;
      if (busy.current || (last && last.code === code && Date.now() - last.at < 6000)) return;
      busy.current = true;
      recent.current = { code, at: Date.now() };
      setChecking(true);
      clearTimeout(outcomeTimer.current);
      try {
        const result = await post<ScanResult>('/gate/scan', { code });
        navigator.vibrate?.(80);
        setOutcome({ kind: 'ok', result });
        setTyped('');
        void loadActivity();
      } catch (err) {
        navigator.vibrate?.([60, 60, 60]);
        setOutcome({ kind: 'error', message: errorMessage(err) });
      } finally {
        busy.current = false;
        setChecking(false);
        outcomeTimer.current = setTimeout(() => setOutcome(null), 6000);
      }
    },
    [loadActivity],
  );

  useEffect(() => {
    if (!cameraPossible()) return;
    let scanner: QrScanner | null = null;
    let cancelled = false;
    (async () => {
      const { default: Scanner } = await import('qr-scanner');
      if (cancelled || !videoRef.current) return;
      scanner = new Scanner(
        videoRef.current,
        ({ data }) => {
          if (data.startsWith('MPPASS:')) void check(data);
        },
        { preferredCamera: facing, maxScansPerSecond: 6, returnDetailedScanResult: true },
      );
      try {
        await scanner.start();
        setCameraNote(null);
      } catch {
        if (!cancelled) setCameraNote("Couldn't open the camera. Allow camera access, or type the code from their phone.");
      }
    })();
    return () => {
      cancelled = true;
      scanner?.destroy();
    };
  }, [facing, check]);

  useEffect(() => {
    const onChange = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  function submitTyped(e: FormEvent) {
    e.preventDefault();
    const digits = typed.replace(/\D/g, '');
    if (digits.length !== 6) return setOutcome({ kind: 'error', message: 'The code has 6 digits.' });
    recent.current = null;
    void check(digits);
  }

  const flipCamera = () => {
    const next = facing === 'environment' ? 'user' : 'environment';
    localStorage.setItem(FACING_KEY, next);
    setFacing(next);
  };
  const canFullscreen = !!document.documentElement.requestFullscreen;
  const toggleFullscreen = () =>
    void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {}));

  return (
    <div className="page page-wide gate">
      <Header
        subtitle={user.name}
        extra={
          canFullscreen && (
            <button type="button" className="icon-btn" onClick={toggleFullscreen} aria-label="Full screen" title="Full screen">
              {fullscreen ? <Minimize size={21} strokeWidth={1.8} /> : <Maximize size={21} strokeWidth={1.8} />}
            </button>
          )
        }
      />

      <div className="gate-grid">
        <section className="card gate-scan">
          <h2 className="gate-headline">Scan a resident's pass</h2>
          <p className="gate-eyebrow">Ask them to open MyPoshtell and tap Show QR.</p>

          {cameraPossible() && (
            <div className={`viewfinder gate-viewfinder${cameraNote ? ' off' : ''}`}>
              <video ref={videoRef} muted playsInline />
              <div className="vf-corners" aria-hidden />
              {checking && (
                <div className="vf-busy">
                  <LoaderCircle className="spin" size={28} /> Checking…
                </div>
              )}
              <button type="button" className="vf-flip" onClick={flipCamera} aria-label="Switch camera" title="Switch camera">
                <SwitchCamera size={20} />
              </button>
            </div>
          )}
          {cameraNote && <p className="gate-note">{cameraNote}</p>}

          <form className="gate-type" onSubmit={submitTyped}>
            <label htmlFor="typed-code">Or type the 6-digit code under their QR</label>
            <div className="input-with-btn">
              <input
                id="typed-code"
                className="input mono gate-code-input"
                inputMode="numeric"
                placeholder="000 000"
                maxLength={7}
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
              />
              <button className="btn btn-primary" disabled={checking}>
                Check
              </button>
            </div>
          </form>
        </section>

        <section className="gate-side">
          <div className="tiles gate-stats">
            <Tile label="Out now" value={activity?.outNow ?? '–'} />
            <Tile label="Overdue" value={activity?.overdue ?? '–'} tone={activity?.overdue ? 'danger' : undefined} />
          </div>
          <h3 className="section-label">Last 24 hours</h3>
          <div className="card list-card">
            {activity && activity.movements.length === 0 && <p className="list-empty">No one has gone in or out yet.</p>}
            {activity?.movements.map((m) => <MovementRow key={m.id} m={m} />)}
          </div>
        </section>
      </div>

      {outcome && <OutcomeBanner outcome={outcome} onClose={() => setOutcome(null)} />}
    </div>
  );
}

function OutcomeBanner({ outcome, onClose }: { outcome: Outcome; onClose: () => void }) {
  if (outcome.kind === 'error') {
    return (
      <button type="button" className="gate-flash error" role="alert" onClick={onClose}>
        <span className="gate-flash-icon">
          <CircleX size={34} />
        </span>
        <div>
          <strong>Not allowed</strong>
          <span>{outcome.message}</span>
        </div>
      </button>
    );
  }
  const { direction, pass, avatar } = outcome.result;
  const late = direction === 'in' && !!pass.actualInAt && pass.actualInAt > pass.returnBy;
  return (
    <button type="button" className={`gate-flash ${direction}`} role="alert" onClick={onClose}>
      {avatar && <img className="gate-flash-photo" src={avatar} alt={`Photo of ${pass.resident.name}`} />}
      <span className="gate-flash-icon">{direction === 'out' ? <ArrowUpRight size={34} /> : <ArrowDownLeft size={34} />}</span>
      <div>
        <strong>
          {pass.resident.name}
          {pass.resident.unit && ` · ${pass.resident.unit}`}
        </strong>
        <span>
          {direction === 'out'
            ? `OUT · ${passType(pass.type).label} · back by ${formatTime(pass.returnBy)}`
            : `IN${late ? ' · late' : ''} · ${passType(pass.type).label}`}
        </span>
      </div>
    </button>
  );
}

function MovementRow({ m }: { m: Movement }) {
  return (
    <div className="movement">
      <span className="avatar">{m.resident.name.slice(0, 1).toUpperCase()}</span>
      <span className="person-text">
        <strong>
          {m.resident.name}
          {m.resident.unit && <span className="unit"> · {m.resident.unit}</span>}
        </strong>
        <small>
          {passType(m.passType).short} · {m.via}
        </small>
      </span>
      <span className="movement-right">
        <span className={`dir dir-${m.direction}${m.late ? ' late' : ''}`}>{m.direction === 'out' ? 'OUT' : m.late ? 'IN · late' : 'IN'}</span>
        <small>{formatTime(m.at)}</small>
      </span>
    </div>
  );
}
