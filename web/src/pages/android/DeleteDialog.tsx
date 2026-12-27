import { useState } from 'react';
import type { Pass } from '../../../../shared/types.ts';
import { errorMessage } from '../../api.ts';
import { useToast } from '../../toast.tsx';
import { usePassActions } from '../resident/passActions.ts';
import { Dialog } from './kit.tsx';

/** Asks before deleting one finished pass, or all of them when no pass is given. */
export function DeleteDialog({ pass, onClose, onDeleted }: { pass?: Pass; onClose: () => void; onDeleted?: () => void }) {
  const { remove } = usePassActions();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  async function confirm() {
    setBusy(true);
    try {
      await remove(pass);
      onDeleted?.();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
    onClose();
  }

  return (
    <Dialog
      title={pass ? 'Delete Gate Pass?' : 'Delete History?'}
      onClose={onClose}
      actions={
        <>
          <button type="button" className="quiet" onClick={onClose}>
            No
          </button>
          <button type="button" onClick={() => void confirm()} disabled={busy}>
            Yes, Delete
          </button>
        </>
      }
    >
      {pass ? 'This gate pass will be removed from your history.' : 'All your finished gate passes will be removed from your history. Pending and active passes stay.'} The office keeps its own
      record.
    </Dialog>
  );
}
