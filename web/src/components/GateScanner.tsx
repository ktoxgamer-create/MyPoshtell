import { X } from 'lucide-react';
import { useRef, useState } from 'react';
import type { Pass } from '../../../shared/types.ts';
import { errorMessage, post } from '../api.ts';
import { useQrCamera } from './useQrCamera.ts';

interface Props {
  pass: Pass;
  onClose: () => void;
  onShowQr: () => void;
  onDone: (pass: Pass, direction: 'out' | 'in') => void;
}

/** The resident scans the QR on the security phone to go out or come back. */
export function GateScanner({ pass, onClose, onShowQr, onDone }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const busy = useRef(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const problem = useQrCamera(video, (token) => {
    if (busy.current) return;
    busy.current = true;
    if (!token.startsWith('MPGATE:')) {
      setError('That is not the gate QR. Scan the one on the security phone.');
      setTimeout(() => (busy.current = false), 1500);
      return;
    }
    setChecking(true);
    setError(null);
    post<{ pass: Pass; direction: 'out' | 'in' }>(`/passes/${pass.id}/scan-gate`, { token, direction: pass.status === 'out' ? 'in' : 'out' })
      .then((res) => {
        navigator.vibrate?.(80);
        onDone(res.pass, res.direction);
      })
      .catch((err: unknown) => {
        setError(errorMessage(err));
        setTimeout(() => (busy.current = false), 2500);
      })
      .finally(() => setChecking(false));
  });

  return (
    <div className="w-scanner" role="dialog" aria-modal="true" aria-label="Scan Gate QR">
      <header>
        <h2>Scan Gate QR</h2>
        <button type="button" onClick={onClose} aria-label="Close">
          <X size={22} />
        </button>
      </header>
      <div className="w-scanner-view">
        <video ref={video} playsInline muted />
        <div className="w-scanner-frame" aria-hidden />
      </div>
      <footer>
        {checking ? 'Checking…' : (problem ?? error ?? 'Point the camera at the QR code shown on the security phone.')}
        <button type="button" onClick={onShowQr}>
          Show my QR to the guard instead
        </button>
      </footer>
    </div>
  );
}
