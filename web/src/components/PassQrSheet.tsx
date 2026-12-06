import { Check, X } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useRef, useState } from 'react';
import type { Pass, PassCode } from '../../../shared/types.ts';
import { api, errorMessage } from '../api.ts';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

interface Props {
  pass: Pass;
  onClose: () => void;
  /** Called with the updated pass once the gate has scanned it. */
  onScanned: (pass: Pass, direction: 'out' | 'in') => void;
}

/** Full-screen QR for the guard to scan. Refreshes every 30 seconds and closes itself once scanned. */
export function PassQrSheet({ pass, onClose, onScanned }: Props) {
  const goingOut = pass.status === 'approved';
  const [code, setCode] = useState<PassCode | null>(null);
  const [svg, setSvg] = useState('');
  const [error, setError] = useState<string | null>(null);
  const done = useRef(false);
  const scannedRef = useRef(onScanned);
  scannedRef.current = onScanned;

  // Fetch a fresh code just after the current one rolls over.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    const load = async () => {
      clearTimeout(timer);
      try {
        const next = await api<PassCode>(`/passes/${pass.id}/code`);
        const image = await QRCode.toString(next.qr, {
          type: 'svg',
          margin: 0,
          errorCorrectionLevel: 'M',
          color: { dark: '#1F1A17', light: '#FFFFFF' },
        });
        if (stopped) return;
        setCode(next);
        setSvg(image);
        setError(null);
        timer = setTimeout(load, next.expiresInMs + 200);
      } catch (err) {
        if (stopped) return;
        setError(errorMessage(err));
        timer = setTimeout(load, 4000);
      }
    };
    void load();
    const onVisible = () => document.visibilityState === 'visible' && void load();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [pass.id]);

  // Watch for the guard's scan.
  useEffect(() => {
    const t = setInterval(async () => {
      if (done.current || document.visibilityState === 'hidden') return;
      try {
        const { passes } = await api<{ passes: Pass[] }>('/passes');
        const now = passes.find((p) => p.id === pass.id);
        if (now && now.status !== pass.status) {
          done.current = true;
          navigator.vibrate?.(80);
          scannedRef.current(now, now.status === 'out' ? 'out' : 'in');
        }
      } catch {
        // Keep showing the code; the next check may work.
      }
    }, 2500);
    return () => clearInterval(t);
  }, [pass.id, pass.status]);

  const when = goingOut ? pass.outAt : pass.returnBy;
  const d = new Date(when);
  const dateText = `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
  const timeText = `${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${d.getHours() < 12 ? 'AM' : 'PM'}`;

  return (
    <div className="qr-sheet" role="dialog" aria-modal="true" aria-label="Your gate pass QR code">
      <button type="button" className="icon-btn qr-close" onClick={onClose} aria-label="Close">
        <X size={26} />
      </button>
      <div className="qr-sheet-inner">
        <div className="qr-done">
          <Check size={44} strokeWidth={2.4} />
        </div>
        <h2 className="qr-title">Gate Pass Generated</h2>
        <p className="qr-sub">
          {goingOut
            ? 'Gate pass completed. You are authorized to leave the premises.'
            : 'Welcome back. Show this code at the gate to check in.'}
        </p>

        <div className={`qr-frame${error ? ' stale' : ''}`}>
          <div className="qr-image" dangerouslySetInnerHTML={{ __html: svg }} />
        </div>
        {code && (
          <div className="code-timer qr-timer" aria-hidden>
            <span key={code.qr} style={{ animationDuration: `${code.expiresInMs}ms`, ['--from' as string]: code.expiresInMs / code.periodMs }} />
          </div>
        )}
        {error ? (
          <p className="qr-sheet-error">{error}</p>
        ) : (
          code && (
            <p className="qr-short">
              Can't scan? Code {code.short.slice(0, 3)} {code.short.slice(3)}
            </p>
          )
        )}

        <div className="qr-meta">
          <div>
            <small>{goingOut ? 'Out date' : 'Return by'}</small>
            <b>{dateText}</b>
          </div>
          <div>
            <small>{goingOut ? 'Out time' : 'Return time'}</small>
            <b>{timeText}</b>
          </div>
        </div>
      </div>
    </div>
  );
}
