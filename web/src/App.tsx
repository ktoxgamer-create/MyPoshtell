import { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate, Route, Routes, useNavigate } from 'react-router';
import type { Me, Role } from '../../shared/types.ts';
import { ApiError, api, post, whenSignedOut } from './api.ts';
import { AdminLayout } from './pages/admin/AdminLayout.tsx';
import { History } from './pages/admin/History.tsx';
import { OutNow } from './pages/admin/OutNow.tsx';
import { People } from './pages/admin/People.tsx';
import { Requests } from './pages/admin/Requests.tsx';
import { Gate } from './pages/Gate.tsx';
import { Login } from './pages/Login.tsx';
import { MyPasses } from './pages/resident/MyPasses.tsx';
import { NewPass } from './pages/resident/NewPass.tsx';
import { ResidentHome } from './pages/resident/ResidentHome.tsx';
import { ResidentLayout } from './pages/resident/ResidentLayout.tsx';
import { SetPassword } from './pages/SetPassword.tsx';
import { authToken, setAuthToken, ui } from './platform.ts';
import {
  AndroidNewRequest,
  AndroidProfile,
  AndroidRequests,
  AndroidResidentLayout,
  comingSoon,
} from './pages/android/AndroidResident.tsx';
import { SessionContext, type Session } from './session.tsx';

type Boot = { state: 'loading' } | { state: 'offline' } | { state: 'ready'; user: Me | null };

export function App() {
  const [boot, setBoot] = useState<Boot>({ state: 'loading' });
  const navigate = useNavigate();

  const check = useCallback(() => {
    if (!authToken()) return setBoot({ state: 'ready', user: null });
    setBoot({ state: 'loading' });
    api<{ user: Me }>('/auth/me')
      .then((res) => setBoot({ state: 'ready', user: res.user }))
      .catch((err: unknown) => {
        if (err instanceof ApiError && err.status === 0) return setBoot({ state: 'offline' });
        setAuthToken(null);
        setBoot({ state: 'ready', user: null });
      });
  }, []);

  useEffect(() => {
    whenSignedOut(() => {
      setAuthToken(null);
      setBoot({ state: 'ready', user: null });
    });
    check();
  }, [check]);

  const setUser = useCallback((user: Me | null) => setBoot({ state: 'ready', user }), []);
  const signOut = useCallback(async () => {
    await post('/auth/logout').catch(() => {});
    setAuthToken(null);
    setBoot({ state: 'ready', user: null });
    navigate('/', { replace: true });
  }, [navigate]);

  const user = boot.state === 'ready' ? boot.user : null;
  const session = useMemo<Session | null>(() => (user ? { user, setUser, signOut } : null), [user, setUser, signOut]);

  if (boot.state === 'loading') return <div className="splash brand">MyPoshtell</div>;
  if (boot.state === 'offline') {
    return (
      <div className="page auth-page">
        <div className="auth-brand">
          <h1 className="brand brand-lg">MyPoshtell</h1>
          <p className="brand-sub">Can't reach the server</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={check}>
          Try again
        </button>
      </div>
    );
  }
  if (!session) return <Login onSignedIn={setUser} />;

  return (
    <SessionContext.Provider value={session}>
      {session.user.mustChangePassword ? <SetPassword /> : <RoleRoutes role={session.user.role} />}
    </SessionContext.Provider>
  );
}

function RoleRoutes({ role }: { role: Role }) {
  switch (role) {
    case 'resident':
      if (ui === 'android') {
        return (
          <Routes>
            <Route element={<AndroidResidentLayout />}>
              <Route index element={<AndroidRequests />} />
              <Route path="new" element={<AndroidNewRequest />} />
              <Route path="complaints" element={comingSoon.complaints} />
              <Route path="visitors" element={comingSoon.visitors} />
              <Route path="home" element={comingSoon.home} />
              <Route path="payments" element={comingSoon.payments} />
              <Route path="profile" element={<AndroidProfile />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        );
      }
      return (
        <Routes>
          <Route element={<ResidentLayout />}>
            <Route index element={<ResidentHome />} />
            <Route path="passes" element={<MyPasses />} />
            <Route path="new" element={<NewPass />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      );
    case 'admin':
      return (
        <Routes>
          <Route element={<AdminLayout />}>
            <Route index element={<Requests />} />
            <Route path="out" element={<OutNow />} />
            <Route path="history" element={<History />} />
            <Route path="people" element={<People />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      );
    case 'gate':
      return (
        <Routes>
          <Route path="*" element={<Gate />} />
        </Routes>
      );
  }
}
