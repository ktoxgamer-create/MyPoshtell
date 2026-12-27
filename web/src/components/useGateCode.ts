import { useEffect, useState } from 'react';
import type { GateCode } from '../../../shared/types.ts';
import { ApiError, api, errorMessage } from '../api.ts';

/** The gate's own QR, which residents scan. `missing` when the server has none (an older schema.sql). */
export function useGateCode() {
  const [code, setCode] = useState<GateCode | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    const load = async () => {
      clearTimeout(timer);
      try {
        const next = await api<GateCode>('/gate/qr');
        if (stopped) return;
        setCode(next);
        setError(null);
        timer = setTimeout(load, next.expiresInMs + 200);
      } catch (err) {
        if (stopped) return;
        if (err instanceof ApiError && err.status === 404) return setMissing(true);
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
  }, []);
  return { code, error, missing };
}
