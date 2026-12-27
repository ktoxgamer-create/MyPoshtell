import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { ui } from './platform.ts';

type Tone = 'ok' | 'error';
/** `title` is only shown in the Android look, where every message has one. */
type Push = (message: string, tone?: Tone, title?: string) => void;

const ToastContext = createContext<Push>(() => {});

let seq = 0;
const KEEP = ui === 'android' ? 1 : 3;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<{ id: number; message: string; tone: Tone; title: string }[]>([]);

  const push = useCallback<Push>((message, tone = 'ok', title = tone === 'ok' ? 'Success' : 'Error') => {
    const id = ++seq;
    setToasts((list) => [...list, { id, message, tone, title }].slice(-KEEP));
    setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), tone === 'error' ? 6000 : 4000);
  }, []);

  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.tone}`}>
            {ui === 'android' && <strong>{t.title}</strong>}
            {t.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
