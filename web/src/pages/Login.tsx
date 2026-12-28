import { ChevronRight, Eye, EyeOff, LogIn, UserPlus } from 'lucide-react';
import { useState } from 'react';
import type { Me } from '../../../shared/types.ts';
import logo from '../assets/orig/logo_black.webp';
import { UiSwitchLink } from '../components/UiSwitch.tsx';
import { isAdminApp } from '../platform.ts';
import { useSignIn } from '../useAuthForms.ts';

type Tab = 'new' | 'signin';

export function Login({ onSignedIn }: { onSignedIn: (user: Me) => void }) {
  const [tab, setTab] = useState<Tab>('signin');
  const { username, setUsername, password, setPassword, error, busy, signIn } = useSignIn(onSignedIn);
  const [showPassword, setShowPassword] = useState(false);

  return (
    <div className="page auth-page">
      <img className="auth-logo" src={logo} alt="MyPoshtell" />

      <div className="card auth-card">
        {!isAdminApp && (
          <div className="auth-tabs" role="tablist">
            <button type="button" role="tab" aria-selected={tab === 'new'} className="auth-tab" onClick={() => setTab('new')}>
              <UserPlus size={21} strokeWidth={1.7} /> New Account
            </button>
            <button type="button" role="tab" aria-selected={tab === 'signin'} className="auth-tab" onClick={() => setTab('signin')}>
              <LogIn size={21} strokeWidth={1.7} /> Sign In
            </button>
          </div>
        )}

        {tab === 'signin' ? (
          <form className="auth-body" onSubmit={(e) => {
              e.preventDefault();
              void signIn();
            }}>
            <p className="auth-lead">{isAdminApp ? 'For the hostel office. Sign in to continue.' : 'Already have an account? Sign in to continue.'}</p>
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
        <span className="app-version">Student project, not affiliated with My Poshtell · v{__APP_VERSION__}</span>
      </footer>
    </div>
  );
}
