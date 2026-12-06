import { ClipboardList, QrCode } from 'lucide-react';
import { Link } from 'react-router';
import { ACTIVE_STATUSES } from '../../../../shared/rules.ts';
import type { Pass } from '../../../../shared/types.ts';
import { PassCard } from '../../components/PassCard.tsx';
import { PassQrSheet } from '../../components/PassQrSheet.tsx';
import { ConfirmButton, Empty, ErrorBanner, LoadingCards } from '../../components/ui.tsx';
import { usePassActions } from './passActions.ts';
import { useResident } from './ResidentLayout.tsx';

const ORDER = { out: 0, approved: 1, pending: 2 } as Record<string, number>;

/** Only current passes are shown: pending, approved and out. */
export function activePasses(passes: Pass[]): Pass[] {
  return passes
    .filter((p) => ACTIVE_STATUSES.includes(p.status))
    .sort((a, b) => ORDER[a.status]! - ORDER[b.status]! || a.outAt - b.outAt);
}

export function MyPasses() {
  const { passes, error, reload, now } = useResident();
  const { showing, setShowing, scanned, cancel } = usePassActions();

  if (!passes) return error ? <ErrorBanner message={error} onRetry={() => void reload()} /> : <LoadingCards />;
  const active = activePasses(passes);

  return (
    <>
      {error && <ErrorBanner message={error} onRetry={() => void reload()} />}

      {active.length === 0 && (
        <Empty icon={ClipboardList} title="No active pass">
          <p>Request a pass before you go out. Once the office approves it, show its QR code at the gate.</p>
          <Link to="/new" className="btn btn-primary">
            Request a pass
          </Link>
        </Empty>
      )}

      {active.map((pass) => (
        <PassCard key={pass.id} pass={pass} now={now}>
          {(pass.status === 'approved' || pass.status === 'out') && (
            <button type="button" className="btn btn-outline" onClick={() => setShowing(pass)}>
              <QrCode size={20} strokeWidth={1.7} />
              Show QR to go {pass.status === 'out' ? 'IN' : 'OUT'}
            </button>
          )}
          {(pass.status === 'pending' || pass.status === 'approved') && (
            <ConfirmButton className="link-btn" confirmLabel="Tap again to cancel this pass" onConfirm={() => cancel(pass)}>
              {pass.status === 'pending' ? 'Cancel request' : 'Cancel pass'}
            </ConfirmButton>
          )}
        </PassCard>
      ))}

      {showing && <PassQrSheet pass={showing} onClose={() => setShowing(null)} onScanned={scanned} />}
    </>
  );
}
