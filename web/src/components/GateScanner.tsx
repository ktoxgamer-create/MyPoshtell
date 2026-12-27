import { X } from 'lucide-react';
import { useRef } from 'react';
import type { Pass } from '../../../shared/types.ts';
import { useGateScan } from './useGateScan.ts';

interface Props {
  pass: Pass;
  onClose: () => void;
  onShowQr: () => void;
  onDone: (pass: Pass, direction: 'out' | 'in') => void;
}

/** The resident scans the QR on the security phone to go out or come back. */
export function GateScanner({ pass, onClose, onShowQr, onDone }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const { message } = useGateScan(video, pass, onDone);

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
        {message}
        <button type="button" onClick={onShowQr}>
          Show my QR to the guard instead
        </button>
      </footer>
    </div>
  );
}
