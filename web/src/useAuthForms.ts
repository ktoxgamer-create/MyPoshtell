// The sign-in and choose-a-password forms, shared by both looks.

import { useState, type FormEvent } from 'react';
import type { Me } from '../../shared/types.ts';
import { errorMessage, post } from './api.ts';
import { isAdminApp, setAuthToken } from './platform.ts';
import { useSession } from './session.tsx';

export function useSignIn(onSignedIn: (user: Me) => void) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function signIn(remember = true) {
    setError(null);
    setBusy(true);
    try {
      const res = await post<{ user: Me; token: string }>('/auth/login', { username, password });
      setAuthToken(res.token, remember);
      if (isAdminApp && res.user.role !== 'admin') {
        await post('/auth/logout').catch(() => {});
        setAuthToken(null);
        throw new Error('This app is for the hostel office. Please use the MyPoshtell app instead.');
      }
      onSignedIn(res.user);
      return null;
    } catch (err) {
      const message = errorMessage(err);
      setError(message);
      return message;
    } finally {
      setBusy(false);
    }
  }

  return { username, setUsername, password, setPassword, error, busy, signIn };
}

export function useNewPassword() {
  const { setUser } = useSession();
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (next.length < 8) return setError('Use at least 8 characters.');
    if (next !== confirm) return setError("The two passwords don't match.");
    setBusy(true);
    try {
      const res = await post<{ user: Me }>('/auth/password', { next });
      setUser(res.user);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return { next, setNext, confirm, setConfirm, error, busy, submit };
}
