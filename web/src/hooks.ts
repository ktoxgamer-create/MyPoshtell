import { useCallback, useEffect, useRef, useState } from 'react';
import { api, errorMessage } from './api.ts';

/** Current time, refreshed every `everyMs` so "overdue" and similar labels stay true. */
export function useNow(everyMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(t);
  }, [everyMs]);
  return now;
}

/**
 * Runs `fn` now, every `everyMs` while the page is visible, and again when the app comes back
 * to the foreground. Calls never overlap.
 */
export function usePolling(fn: () => Promise<unknown>, everyMs: number) {
  const fnRef = useRef(fn);
  fnRef.current = fn;
  useEffect(() => {
    let running = false;
    const tick = async () => {
      if (running || document.visibilityState === 'hidden') return;
      running = true;
      try {
        await fnRef.current();
      } catch {
        // The caller shows its own errors.
      } finally {
        running = false;
      }
    };
    void tick();
    const t = setInterval(tick, everyMs);
    const onVisible = () => document.visibilityState === 'visible' && void tick();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, [everyMs]);
}

/** Loads a GET endpoint, polls it, and reloads when `refreshKey` changes. */
export function useResource<T>(path: string, everyMs: number, refreshKey = 0) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const pathRef = useRef(path);
  pathRef.current = path;

  const reload = useCallback(async () => {
    const requested = pathRef.current;
    setLoading(true);
    try {
      const result = await api<T>(requested);
      if (requested === pathRef.current) {
        setData(result);
        setError(null);
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  usePolling(reload, everyMs);
  // usePolling already loads on mount; this reloads on later changes only.
  const mounted = useRef(false);
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    void reload();
  }, [path, refreshKey, reload]);

  return { data, setData, error, loading, reload };
}

/** Keeps the screen on (used by the gate display). */
export function useWakeLock() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    const request = async () => {
      try {
        if ('wakeLock' in navigator && document.visibilityState === 'visible') lock = await navigator.wakeLock.request('screen');
      } catch {
        // Not allowed (battery saver, old browser): the display will just dim as usual.
      }
    };
    void request();
    const onVisible = () => void request();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      void lock?.release();
    };
  }, []);
}
