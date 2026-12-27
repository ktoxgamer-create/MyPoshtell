import { useRef } from 'react';
import type { Pass } from '../../../../shared/types.ts';
import { useGateScan } from '../../components/useGateScan.ts';
import { Icon, Spinner } from './kit.tsx';

/** Opened from a gate pass: the resident scans the QR at the gate. */
export function GateScan({ pass, onClose, onDone }: { pass: Pass; onClose: () => void; onDone: (pass: Pass, direction: 'out' | 'in') => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const { checking, message } = useGateScan(video, pass, onDone);
  return (
    <div className="m-scanner" role="dialog" aria-modal="true" aria-label="Scan Gate QR">
      <video ref={video} playsInline muted />
      <div className="m-scanner-frame" aria-hidden />
      <header>
        <button type="button" className="m-iconbtn" onClick={onClose} aria-label="Back">
          <Icon name="arrow_back" />
        </button>
        <h1>Scan Gate QR</h1>
        <span className="m-iconbtn" aria-hidden />
      </header>
      <p className="m-scanner-note" role="status">
        {message}
      </p>
      {checking && (
        <div className="m-scrim">
          <Spinner size={40} />
        </div>
      )}
    </div>
  );
}
