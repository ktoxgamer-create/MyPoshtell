import { CheckCheck } from 'lucide-react';
import { useState } from 'react';
import type { Pass } from '../../../../shared/types.ts';
import { errorMessage, post } from '../../api.ts';
import { PassCard } from '../../components/PassCard.tsx';
import { Empty, ErrorBanner, LoadingCards } from '../../components/ui.tsx';
import { useResource } from '../../hooks.ts';
import { useToast } from '../../toast.tsx';
import { useAdmin } from './AdminLayout.tsx';

export function Requests() {
  const { refreshKey, changed, now } = useAdmin();
  const list = useResource<{ passes: Pass[] }>('/admin/passes?view=pending', 15_000, refreshKey);
  const [rejecting, setRejecting] = useState<number | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState<number | null>(null);
  const toast = useToast();

  async function decide(pass: Pass, action: 'approve' | 'reject') {
    setBusy(pass.id);
    try {
      const res = await post<{ pass: Pass }>(`/admin/passes/${pass.id}/${action}`, action === 'reject' ? { remarks: reason } : {});
      toast(action === 'approve' ? `Approved ${pass.resident.name}'s pass (${res.pass.passNo}).` : `Rejected ${pass.resident.name}'s request.`);
      list.setData((d) => d && { passes: d.passes.filter((p) => p.id !== pass.id) });
      setRejecting(null);
      setReason('');
      changed();
    } catch (err) {
      toast(errorMessage(err), 'error');
      void list.reload();
    } finally {
      setBusy(null);
    }
  }

  if (!list.data) return list.error ? <ErrorBanner message={list.error} onRetry={() => void list.reload()} /> : <LoadingCards />;
  if (list.data.passes.length === 0) {
    return (
      <Empty icon={CheckCheck} title="All caught up">
        <p>New pass requests will show up here.</p>
      </Empty>
    );
  }

  return (
    <>
      {list.error && <ErrorBanner message={list.error} />}
      {list.data.passes.map((pass) => (
        <PassCard key={pass.id} pass={pass} now={now} showResident>
          {rejecting === pass.id ? (
            <>
              <textarea
                className="input"
                rows={2}
                placeholder="Reason (optional, the resident will see it)"
                value={reason}
                maxLength={200}
                onChange={(e) => setReason(e.target.value)}
                autoFocus
              />
              <div className="btn-row">
                <button type="button" className="btn btn-quiet" onClick={() => setRejecting(null)}>
                  Back
                </button>
                <button type="button" className="btn btn-danger" disabled={busy === pass.id} onClick={() => void decide(pass, 'reject')}>
                  Reject request
                </button>
              </div>
            </>
          ) : (
            <div className="btn-row">
              <button
                type="button"
                className="btn btn-danger-outline"
                disabled={busy === pass.id}
                onClick={() => {
                  setRejecting(pass.id);
                  setReason('');
                }}
              >
                Reject
              </button>
              <button type="button" className="btn btn-primary" disabled={busy === pass.id} onClick={() => void decide(pass, 'approve')}>
                Approve
              </button>
            </div>
          )}
        </PassCard>
      ))}
    </>
  );
}
