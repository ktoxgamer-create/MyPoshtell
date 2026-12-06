import { useState, type FormEvent } from 'react';
import type { Me } from '../../../shared/types.ts';
import { errorMessage, post } from '../api.ts';
import { useSession } from '../session.tsx';

/** Shown after signing in with a temporary password from the office. */
export function SetPassword() {
  const { user, setUser, signOut } = useSession();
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

  return (
    <div className="page auth-page">
      <div className="auth-brand">
        <h1 className="brand brand-lg">MyPoshtell</h1>
        <p className="brand-sub">Welcome, {user.name}</p>
      </div>
      <form className="card form" onSubmit={submit}>
        <div>
          <h2 className="form-title">Choose your password</h2>
          <p className="form-lead">You signed in with a temporary password. Pick one only you know.</p>
        </div>
        <label className="field">
          <span>New password</span>
          <input className="input" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
        </label>
        <label className="field">
          <span>Type it again</span>
          <input className="input" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </label>
        {error && <p className="form-error">{error}</p>}
        <button className="btn btn-primary" disabled={busy}>
          {busy ? 'Saving…' : 'Save password'}
        </button>
      </form>
      <button type="button" className="link-btn auth-foot" onClick={() => void signOut()}>
        Sign out
      </button>
    </div>
  );
}
