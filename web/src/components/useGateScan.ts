import { useRef, useState, type RefObject } from 'react';
import type { Pass } from '../../../shared/types.ts';
import { errorMessage, post } from '../api.ts';
import { useQrCamera } from './useQrCamera.ts';

/** The resident's camera reads the QR on the gate's screen, to go out or come back with this pass. */
export function useGateScan(video: RefObject<HTMLVideoElement | null>, pass: Pass, onDone: (pass: Pass, direction: 'out' | 'in') => void) {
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

  return { checking, message: checking ? 'Checking…' : (problem ?? error ?? 'Point the camera at the QR code shown on the security phone.') };
}

/** Scanning the gate's QR needs a schema.sql from 1.1.0 or later, which is also what sends parentApproval. */
export const canScanGate = (pass: Pass) => pass.parentApproval !== undefined;
