import { useEffect, useState } from 'react';
import type { Pass, PassCode } from '../../../shared/types.ts';
import { api, errorMessage } from '../api.ts';

export interface PassQr {
  text: string | null;
  /** Set for a code that is replaced every few seconds. */
  rotating: PassCode | null;
  error: string | null;
}

/**
 * The QR text for a pass. With `fixed`, that is the pass's own code, which can be saved as a picture;
 * otherwise (and on a server that has no such code yet) it is one that is replaced every 30 seconds.
 */
export function usePassQr(pass: Pass, fixed: boolean): PassQr {
  const own = fixed ? (pass.passCode ?? null) : null;
  const [code, setCode] = useState<PassCode | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (own) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    const load = async () => {
      clearTimeout(timer);
      try {
        const next = await api<PassCode>(`/passes/${pass.id}/code`);
        if (stopped) return;
        setCode(next);
        setError(null);
        timer = setTimeout(load, next.expiresInMs + 200);
      } catch (err) {
        if (stopped) return;
        setError(errorMessage(err));
        timer = setTimeout(load, 4000);
      }
    };
    void load();
    const onVisible = () => document.visibilityState === 'visible' && void load();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [pass.id, pass.status, own]);

  return own ? { text: own, rotating: null, error: null } : { text: code?.qr ?? null, rotating: code, error };
}
