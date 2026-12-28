// Push notifications for new gate pass requests, in the MyPoshtell Admin app only. The database sends them
// (app.notify_admins in supabase/schema.sql) to every phone where an office account is signed in.

import { useEffect, useRef, useSyncExternalStore } from 'react';
import { useNavigate } from 'react-router';
import { ApiError, post } from './api.ts';
import { isApp } from './platform.ts';

/** Set by scripts/build-apk.ts when the admin app is built with its Firebase settings. */
const available = import.meta.env.VITE_PUSH === '1';

/** Why notifications won't arrive on this phone, or null. */
let problem: string | null = null;
const listeners = new Set<() => void>();
function setProblem(next: string | null) {
  problem = next;
  listeners.forEach((fn) => fn());
}

// The module, not the plugin itself: a Capacitor plugin returned from an async function is mistaken for a promise.
const plugin = () => import('@capacitor/push-notifications');

async function saveToken(token: string) {
  try {
    await post('/admin/devices', { token });
    setProblem(null);
  } catch (err) {
    setProblem(err instanceof ApiError && err.status === 404 ? 'Notifications are not set up on the server yet.' : 'Notifications could not be turned on.');
  }
}

/** Asks for permission if needed, then for this phone's push address, which arrives as a "registration" event. */
async function turnOn() {
  const { PushNotifications: push } = await plugin();
  if ((await push.requestPermissions()).receive !== 'granted') {
    return setProblem("Notifications are off. Allow them for MyPoshtell Admin in the phone's settings.");
  }
  await push.createChannel({ id: 'requests', name: 'Gate pass requests', importance: 4, vibration: true });
  await push.register();
}

/** Tries again when someone comes back from the phone's settings or from being offline, without asking again. */
async function retry() {
  if (!problem || document.visibilityState !== 'visible') return;
  const { PushNotifications: push } = await plugin();
  if ((await push.checkPermissions()).receive === 'granted') await turnOn();
}

/** Mounted while an office account is signed in. Tapping a notification opens its request. */
export function PushNotifications() {
  // navigate changes with every page; the listeners below must not be set up again each time.
  const current = useNavigate();
  const navigate = useRef(current);
  navigate.current = current;

  useEffect(() => {
    if (!available || !isApp) return;
    let handles: { remove(): Promise<void> }[] = [];
    let stopped = false;
    void (async () => {
      const { PushNotifications: push } = await plugin();
      const added = await Promise.all([
        push.addListener('registration', ({ value }) => void saveToken(value)),
        push.addListener('registrationError', () => setProblem('Notifications could not be turned on.')),
        // The lists reload when the window gets focus (usePolling), so this shows the new request at once.
        push.addListener('pushNotificationReceived', () => window.dispatchEvent(new Event('focus'))),
        push.addListener('pushNotificationActionPerformed', ({ notification }) => {
          const path: unknown = notification.data?.path;
          if (typeof path === 'string' && path.startsWith('/')) navigate.current(path);
        }),
      ]);
      if (stopped) return added.forEach((h) => void h.remove());
      handles = added;
      await turnOn();
    })().catch(() => setProblem('Notifications could not be turned on.'));

    const onVisible = () => void retry().catch(() => {});
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stopped = true;
      handles.forEach((h) => void h.remove());
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  return null;
}

/** A line on the office's home page while notifications can't arrive. */
export function NotificationsOff({ className }: { className: string }) {
  const message = useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => problem,
  );
  if (!message) return null;
  return (
    <div className={className} role="status">
      <span>{message}</span>
      <button type="button" className="link-btn" onClick={() => void turnOn().catch(() => {})}>
        Try again
      </button>
    </div>
  );
}
