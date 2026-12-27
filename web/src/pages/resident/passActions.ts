import { useCallback, useState } from 'react';
import { formatTime } from '../../../../shared/format.ts';
import type { Pass } from '../../../../shared/types.ts';
import { post } from '../../api.ts';
import { useToast } from '../../toast.tsx';
import { useResident } from './ResidentLayout.tsx';

/** Over and done with: these can be deleted from the resident's history. */
export const isFinished = (pass: Pass) => ['returned', 'rejected', 'cancelled', 'expired'].includes(pass.status);

/** What a resident can do with a pass: show its QR at the gate, cancel it, or delete it once finished. */
export function usePassActions() {
  const { reload } = useResident();
  const toast = useToast();
  const [showing, setShowing] = useState<Pass | null>(null);

  const scanned = useCallback(
    (pass: Pass, direction: 'out' | 'in') => {
      setShowing(null);
      toast(
        direction === 'out'
          ? `You're checked out. Be back by ${formatTime(pass.returnBy)}.`
          : `Welcome back! Checked in at ${formatTime(pass.actualInAt ?? Date.now())}.`,
      );
      void reload();
    },
    [reload, toast],
  );

  const cancel = useCallback(
    async (pass: Pass) => {
      await post(`/passes/${pass.id}/cancel`);
      toast('Gate pass cancelled');
      await reload();
    },
    [reload, toast],
  );

  /** Deletes one finished pass, or all of them. The office keeps its own record. */
  const remove = useCallback(
    async (pass?: Pass) => {
      await post(pass ? `/passes/${pass.id}/delete` : '/passes/delete-history');
      toast(pass ? 'Gate pass deleted.' : 'Gate pass history deleted.');
      await reload();
    },
    [reload, toast],
  );

  return { showing, setShowing, scanned, cancel, remove };
}
