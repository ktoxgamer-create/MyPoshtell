import { useSession } from '../session.tsx';
import { useNewPassword } from '../useAuthForms.ts';

/** Shown after signing in with a temporary password from the office. */
export function SetPassword() {
  const { user, signOut } = useSession();
  const { next, setNext, confirm, setConfirm, error, busy, submit } = useNewPassword();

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
