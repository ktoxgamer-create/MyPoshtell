import { useCallback, useState } from 'react';
import { formatTime } from '../../../../shared/format.ts';
import type { Pass } from '../../../../shared/types.ts';
import { post } from '../../api.ts';
import { useToast } from '../../toast.tsx';
import { useResident } from './ResidentLayout.tsx';

/** What a resident can do with a pass: show its QR at the gate, or cancel it. */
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

  return { showing, setShowing, scanned, cancel };
}
