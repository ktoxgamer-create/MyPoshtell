// The same web app runs on the web (GitHub Pages) and inside the Android app. Both talk to the
// Supabase backend and keep the session token in localStorage.

import { Capacitor } from '@capacitor/core';

export const isApp = Capacitor.isNativePlatform();

const TOKEN_KEY = 'mp.token';

export function authToken(): string | null {
  return sessionStorage.getItem(TOKEN_KEY) ?? localStorage.getItem(TOKEN_KEY);
}

/** Without `remember`, the session ends when the app or tab is closed. */
export function setAuthToken(token: string | null, remember = true) {
  sessionStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(TOKEN_KEY);
  if (token) (remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, token);
}

/**
 * Which look to use: the Android app gets the orange design, iOS and the web the tan one.
 * Add ?ui=android or ?ui=classic to the address to preview either look (it is remembered).
 */
export type UiMode = 'classic' | 'android';

function pickUi(): UiMode {
  const asked = new URLSearchParams(location.search).get('ui');
  if (asked === 'android' || asked === 'classic') localStorage.setItem('mp.ui', asked);
  const saved = localStorage.getItem('mp.ui');
  if (saved === 'android' || saved === 'classic') return saved;
  return Capacitor.getPlatform() === 'android' ? 'android' : 'classic';
}

export const ui: UiMode = pickUi();

/** Flips between the Android and the iOS/web look and reloads. */
export function switchUi() {
  localStorage.setItem('mp.ui', ui === 'android' ? 'classic' : 'android');
  // Drop a ?ui= from the address so it doesn't override the new choice. Going to the same address
  // with only a #route would not reload the page, so reload explicitly in that case.
  if (location.search) location.replace(location.pathname + location.hash);
  else location.reload();
}
