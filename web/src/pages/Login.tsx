import { ChevronRight, Eye, EyeOff, LogIn, UserPlus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { Me } from '../../../shared/types.ts';
import { errorMessage, post } from '../api.ts';
import { Logo } from '../components/Logo.tsx';
import { UiSwitchLink } from '../components/UiSwitch.tsx';
import { setAuthToken } from '../platform.ts';

type Tab = 'new' | 'signin';

export function Login({ onSignedIn }: { onSignedIn: (user: Me) => void }) {
  const [tab, setTab] = useState<Tab>('signin');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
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
      <Logo className="logo auth-logo" />

      <div className="card auth-card">
        <div className="auth-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'new'} className="auth-tab" onClick={() => setTab('new')}>
            <UserPlus size={21} strokeWidth={1.7} /> New Account
          </button>
          <button type="button" role="tab" aria-selected={tab === 'signin'} className="auth-tab" onClick={() => setTab('signin')}>
            <LogIn size={21} strokeWidth={1.7} /> Sign In
          </button>
        </div>

        {tab === 'signin' ? (
          <form className="auth-body" onSubmit={submit}>
            <p className="auth-lead">Already have an account? Sign in to continue.</p>
            <label className="field caps">
              <span>
                Username <i className="req">*</i>
              </span>
              <input
                className="input"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. aarav.mehta"
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                required
              />
            </label>
            <label className="field caps">
              <span>
                Password <i className="req">*</i>
              </span>
              <span className="input-icon">
                <input
                  className="input"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  autoComplete="current-password"
                  required
                />
                <button
                  type="button"
                  className="input-icon-btn"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  title={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <Eye size={22} strokeWidth={1.7} /> : <EyeOff size={22} strokeWidth={1.7} />}
                </button>
              </span>
            </label>
            {error && <p className="form-error">{error}</p>}
            <button type="submit" className="btn btn-primary btn-pill" disabled={busy}>
              {busy ? 'Signing in…' : 'Sign In'}
            </button>
          </form>
        ) : (
          <div className="auth-body">
            <p className="auth-lead">
              Accounts are created by the office. Ask them to add you, and they'll give you a username and a temporary password.
            </p>
            <button type="button" className="btn btn-primary btn-pill" onClick={() => setTab('signin')}>
              I have my sign-in details <ChevronRight size={20} strokeWidth={2} />
            </button>
          </div>
        )}
      </div>

      <footer className="auth-links">
        <UiSwitchLink className="link-btn ui-switch" />
        <span className="app-version">v{__APP_VERSION__}</span>
      </footer>
    </div>
  );
}
