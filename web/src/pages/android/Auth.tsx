// The Android app's welcome, sign-in and account help screens. Accounts are made by the office.

import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, Route, Routes, useNavigate } from 'react-router';
import type { Me } from '../../../../shared/types.ts';
import back from '../../assets/orig/back.png';
import layer from '../../assets/orig/layer_design.webp';
import logo from '../../assets/orig/logo_white.webp';
import wave from '../../assets/orig/wave2.webp';
import { UiSwitchLink } from '../../components/UiSwitch.tsx';
import { isAdminApp } from '../../platform.ts';
import { useSession } from '../../session.tsx';
import { useToast } from '../../toast.tsx';
import { useNewPassword, useSignIn } from '../../useAuthForms.ts';
import type { MaterialIcon } from './icons.ts';
import { Icon, Spinner, TextField } from './kit.tsx';

export function AndroidAuth({ onSignedIn }: { onSignedIn: (user: Me) => void }) {
  return (
    <Routes>
      <Route index element={<Welcome />} />
      <Route path="login" element={<Login onSignedIn={onSignedIn} />} />
      <Route
        path="signup"
        element={
          <AccountHelp icon="person_add_alt_1_outlined" title="Signup" lead="Create your account." heading="Get an account">
            Accounts are created by the hostel office. Ask them to add you. They will give you a username and a temporary password to login with.
          </AccountHelp>
        }
      />
      <Route
        path="forgot-password"
        element={
          <AccountHelp icon="lock_reset" title="Forgot Password" lead="Get back into your account." heading="Reset your password">
            Ask the hostel office to reset it. They will give you a temporary password, and you choose a new one when you login.
          </AccountHelp>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

function Welcome() {
  return (
    <div className="m-app m-welcome">
      <img className="m-welcome-layer" src={layer} alt="" />
      <img className="m-welcome-logo" src={logo} alt="My Poshtell" />
      <div className="m-welcome-foot">
        {isAdminApp ? (
          <p>
            For the hostel office: approve gate passes
            <br />
            and see who is out.
          </p>
        ) : (
          <p>
            Login to book your hostel, complete your profile,
            <br />
            make payments, and manage your stay.
          </p>
        )}
        <Link to="/login" className="m-btn white m-tall">
          Get Started
        </Link>
        {!isAdminApp && (
          <Link to="/signup" className="m-btn primary m-tall">
            New to My Poshtell ? &nbsp;Signup
          </Link>
        )}
      </div>
    </div>
  );
}

function AuthHeader({ title, lead, onBack }: { title: string; lead: string; onBack?: () => void }) {
  return (
    <header className="m-authhead">
      <img className="m-authhead-wave" src={wave} alt="" />
      {onBack && (
        <button type="button" className="m-authhead-back" onClick={onBack} aria-label="Back">
          <img src={back} alt="" />
        </button>
      )}
      <div>
        <h1>{title}</h1>
        <p>{lead}</p>
      </div>
    </header>
  );
}

function Login({ onSignedIn }: { onSignedIn: (user: Me) => void }) {
  const { username, setUsername, password, setPassword, busy, signIn } = useSignIn(onSignedIn);
  const [remember, setRemember] = useState(true);
  const [tried, setTried] = useState(false);
  const navigate = useNavigate();
  const toast = useToast();

  async function submit(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    if (!username.trim() || !password) return;
    const problem = await signIn(remember);
    if (problem) toast(problem, 'error', 'Login Failed');
  }

  return (
    <div className="m-app m-auth">
      <AuthHeader title="Login" lead="Welcome back! Please login to your account." onBack={() => navigate('/')} />
      <form className="m-auth-form" onSubmit={submit} noValidate>
        <TextField
          label="Username"
          icon="person_outline_rounded"
          value={username}
          onChange={setUsername}
          placeholder="Your Username"
          autoComplete="username"
          error={tried && !username.trim() ? 'Username is required' : null}
        />
        <TextField
          label="Password"
          icon="lock_outline_rounded"
          value={password}
          onChange={setPassword}
          placeholder="Enter your Password"
          autoComplete="current-password"
          password
          error={tried && !password ? 'Password is required' : null}
        />
        <div className="m-auth-row">
          <label>
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
            Remember Me
          </label>
          <Link to="/forgot-password">Forgot Password ?</Link>
        </div>
        <button type="submit" className="m-btn primary m-tall" disabled={busy}>
          {busy ? <Spinner /> : 'Login Now →'}
        </button>
        {!isAdminApp && (
          <Link to="/signup" className="m-btn outlined m-signup">
            New to My Poshtell ? &nbsp;Signup
          </Link>
        )}
      </form>
      <footer className="m-auth-foot">
        <UiSwitchLink className="m-link" />
        <small>
          Student project, not affiliated with My Poshtell. Version {__APP_VERSION__}
        </small>
      </footer>
    </div>
  );
}

function AccountHelp({ icon, title, lead, heading, children }: { icon: MaterialIcon; title: string; lead: string; heading: string; children: ReactNode }) {
  const navigate = useNavigate();
  return (
    <div className="m-app m-auth">
      <AuthHeader title={title} lead={lead} onBack={() => navigate(-1)} />
      <main className="m-authhelp">
        <Icon name={icon} size={72} />
        <h2>{heading}</h2>
        <p>{children}</p>
        <Link to="/login" replace className="m-btn primary m-tall">
          Back to Login
        </Link>
      </main>
    </div>
  );
}

/** After signing in with a temporary password from the office. */
export function AndroidSetPassword() {
  const { user, signOut } = useSession();
  const { next, setNext, confirm, setConfirm, error, busy, submit } = useNewPassword();
  return (
    <div className="m-app m-auth">
      <AuthHeader title="New Password" lead={`Welcome, ${user.name}. Choose a password only you know.`} />
      <form className="m-auth-form" onSubmit={submit} noValidate>
        <TextField label="New Password" icon="lock_outline_rounded" value={next} onChange={setNext} placeholder="At least 8 characters" autoComplete="new-password" password />
        <TextField label="Confirm Password" icon="lock_outline_rounded" value={confirm} onChange={setConfirm} placeholder="Type it again" autoComplete="new-password" password error={error} />
        <button type="submit" className="m-btn primary m-tall" disabled={busy}>
          {busy ? <Spinner /> : 'Save Password'}
        </button>
        <button type="button" className="m-btn outlined m-signup" onClick={() => void signOut()}>
          Sign Out
        </button>
      </form>
    </div>
  );
}
