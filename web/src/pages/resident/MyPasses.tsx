import { ClipboardList, ScanLine } from 'lucide-react';
import { useState } from 'react';
import type { Pass } from '../../../../shared/types.ts';
import { GateScanner } from '../../components/GateScanner.tsx';
import { PassCard } from '../../components/PassCard.tsx';
import { PassQrSheet } from '../../components/PassQrSheet.tsx';
import { ConfirmButton, ErrorBanner, LoadingCards } from '../../components/ui.tsx';
import { useSession } from '../../session.tsx';
import { hasStay } from '../../stay.ts';
import { isFinished, usePassActions } from './passActions.ts';
import { useResident } from './ResidentLayout.tsx';

export function MyPasses() {
  const { passes, error, reload, now } = useResident();
  const { showing, setShowing, scanned, cancel, remove } = usePassActions();
  const canDelete = hasStay(useSession().user);
  const [scanning, setScanning] = useState<Pass | null>(null);

  if (!passes) return error ? <ErrorBanner message={error} onRetry={() => void reload()} /> : <LoadingCards />;

  return (
    <>
      {error && <ErrorBanner message={error} onRetry={() => void reload()} />}

      {passes.length === 0 && (
        <div className="w-card w-empty">
          <ClipboardList size={28} strokeWidth={1.5} />
          <h2>No gate passes yet</h2>
          <p>Tap “New Pass” to request one.</p>
        </div>
      )}

      {passes.map((pass) => {
        const usable = pass.status === 'approved' || pass.status === 'out';
        const out = pass.status === 'out';
        // Scanning the gate's QR needs the current schema.sql, which is also what sends parentApproval.
        const canScan = pass.parentApproval !== undefined;
        return (
          <PassCard key={pass.id} pass={pass} now={now}>
            {usable && canScan && (
              <button type="button" className="w-btn outline" onClick={() => setScanning(pass)}>
                <ScanLine size={16} /> {out ? 'Scan Gate QR on return' : 'Scan Gate QR to go OUT'}
              </button>
            )}
            {usable && (
              <button type="button" className={canScan ? 'w-textbtn' : 'w-btn outline'} onClick={() => setShowing(pass)}>
                {canScan ? 'Show my QR to the guard instead' : `Show QR to go ${out ? 'IN' : 'OUT'}`}
              </button>
            )}
            {pass.status === 'pending' && (
              <ConfirmButton className="w-btn danger" confirmLabel="Tap again to cancel" onConfirm={() => cancel(pass)}>
                Cancel request
              </ConfirmButton>
            )}
            {canDelete && isFinished(pass) && (
              <ConfirmButton className="w-textbtn" confirmLabel="Tap again to delete" onConfirm={() => remove(pass)}>
                Delete from history
              </ConfirmButton>
            )}
          </PassCard>
        );
      })}

      {canDelete && passes.filter(isFinished).length > 1 && (
        <>
          <ConfirmButton className="w-btn danger" confirmLabel="Tap again to delete all finished passes" onConfirm={() => remove()}>
            Delete all history
          </ConfirmButton>
          <p className="w-note">Only finished passes are deleted. The office keeps its own record.</p>
        </>
      )}

      {scanning && (
        <GateScanner
          pass={scanning}
          onClose={() => setScanning(null)}
          onShowQr={() => {
            setShowing(scanning);
            setScanning(null);
          }}
          onDone={(pass, direction) => {
            setScanning(null);
            scanned(pass, direction);
          }}
        />
      )}
      {showing && <PassQrSheet pass={showing} onClose={() => setShowing(null)} onScanned={scanned} />}
    </>
  );
}
