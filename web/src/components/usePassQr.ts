import { useEffect, useState } from 'react';
import type { Pass, PassCode } from '../../../shared/types.ts';
import { api, errorMessage } from '../api.ts';

/** The QR for a pass, replaced every 30 seconds. */
export function usePassQr(pass: Pass): { code: PassCode | null; error: string | null } {
  const [code, setCode] = useState<PassCode | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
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
  }, [pass.id, pass.status]);

  return { code, error };
}
