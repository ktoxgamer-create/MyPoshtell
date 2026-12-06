import { DoorOpen } from 'lucide-react';
import type { Pass } from '../../../../shared/types.ts';
import { post } from '../../api.ts';
import { PassCard } from '../../components/PassCard.tsx';
import { ConfirmButton, Empty, ErrorBanner, LoadingCards, SectionLabel } from '../../components/ui.tsx';
import { useResource } from '../../hooks.ts';
import { useToast } from '../../toast.tsx';
import { useAdmin } from './AdminLayout.tsx';

/** Who is out right now, and approved passes that haven't been used yet. */
export function OutNow() {
  const { refreshKey, changed, now } = useAdmin();
  const out = useResource<{ passes: Pass[] }>('/admin/passes?view=out', 15_000, refreshKey);
  const upcoming = useResource<{ passes: Pass[] }>('/admin/passes?view=upcoming', 30_000, refreshKey);
  const toast = useToast();

  async function act(pass: Pass, action: 'mark-in' | 'mark-out' | 'reject', message: string) {
    await post(`/admin/passes/${pass.id}/${action}`, action === 'reject' ? { remarks: 'Approval withdrawn by the office.' } : {});
    toast(message);
    changed();
    await Promise.all([out.reload(), upcoming.reload()]);
  }

  if (!out.data || !upcoming.data) {
    const error = out.error ?? upcoming.error;
    return error ? <ErrorBanner message={error} onRetry={() => void out.reload()} /> : <LoadingCards />;
  }

  const outList = out.data.passes;
  const overdue = outList.filter((p) => now > p.returnBy).length;

  return (
    <>
      {outList.length === 0 ? (
        <Empty icon={DoorOpen} title="Everyone is in">
          <p>Residents who scan out at the gate will be listed here until they come back.</p>
        </Empty>
      ) : (
        <SectionLabel>
          Out now · {outList.length}
          {overdue > 0 && <span className="label-alert"> · {overdue} overdue</span>}
        </SectionLabel>
      )}
      {outList.map((pass) => (
        <PassCard key={pass.id} pass={pass} now={now} showResident>
          <ConfirmButton
            className="btn btn-outline"
            confirmLabel={`Tap again: ${pass.resident.name} is back`}
            onConfirm={() => act(pass, 'mark-in', `${pass.resident.name} marked as back in.`)}
          >
            Mark as returned
          </ConfirmButton>
        </PassCard>
      ))}

      {upcoming.data.passes.length > 0 && <SectionLabel>Approved, not out yet · {upcoming.data.passes.length}</SectionLabel>}
      {upcoming.data.passes.map((pass) => (
        <PassCard key={pass.id} pass={pass} now={now} showResident>
          <div className="btn-row">
            <ConfirmButton
              className="btn btn-danger-outline"
              confirmLabel="Tap to withdraw"
              onConfirm={() => act(pass, 'reject', 'Approval withdrawn.')}
            >
              Withdraw
            </ConfirmButton>
            <ConfirmButton
              className="btn btn-outline"
              confirmLabel="Tap to mark out"
              onConfirm={() => act(pass, 'mark-out', `${pass.resident.name} marked as out.`)}
            >
              Mark as out
            </ConfirmButton>
          </div>
        </PassCard>
      ))}
    </>
  );
}
