import { useState, type FormEvent } from 'react';
import type { Me } from '../../../shared/types.ts';
import { errorMessage, post } from '../api.ts';
import { UiSwitchLink } from '../components/UiSwitch.tsx';
import { setAuthToken } from '../platform.ts';

export function Login({ onSignedIn }: { onSignedIn: (user: Me) => void }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await post<{ user: Me; token: string }>('/auth/login', { username, password });
      setAuthToken(res.token);
      onSignedIn(res.user);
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
        <p className="brand-sub">Gate Pass</p>
      </div>
      <form className="card form" onSubmit={submit}>
        <label className="field">
          <span>Username</span>
          <input
            className="input"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            required
          />
        </label>
        <label className="field">
          <span>Password</span>
          <input
            className="input"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
          />
        </label>
        {error && <p className="form-error">{error}</p>}
        <button className="btn btn-primary" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
      <p className="auth-foot">No account yet? Ask the office to add you.</p>
      <UiSwitchLink className="link-btn auth-foot ui-switch" />
      <p className="auth-foot app-version">v{__APP_VERSION__}</p>
    </div>
  );
}
