// The resident's Android app: Home, Book (requests), Payments and Profile.

import { NavLink, Navigate, Outlet, Route, Routes, useNavigate } from 'react-router';
import book from '../../assets/orig/book_color.png';
import home from '../../assets/orig/home_color.png';
import payments from '../../assets/orig/payments_color.png';
import profile from '../../assets/orig/profile_color.png';
import { useSession } from '../../session.tsx';
import { useResident, useResidentData, type ResidentOutlet } from '../resident/ResidentLayout.tsx';
import { ApplyPass } from './ApplyPass.tsx';
import { EditDetails } from './EditDetails.tsx';
import { HomeTab } from './HomeTab.tsx';
import { AppBar, Icon, Tinted } from './kit.tsx';
import { MessMenuPage } from './MessMenu.tsx';
import { PassDetails } from './PassDetails.tsx';
import { ProfileTab } from './ProfileTab.tsx';
import { Complaints, GatePassList, Visitors } from './Requests.tsx';

const TABS = [
  { to: '/', icon: home, label: 'Home' },
  { to: '/requests', icon: book, label: 'Book' },
  { to: '/payments', icon: payments, label: 'Payments' },
  { to: '/profile', icon: profile, label: 'Profile' },
];

export function AndroidResident() {
  const data = useResidentData();
  return (
    <Routes>
      <Route element={<Outlet context={data satisfies ResidentOutlet} />}>
        <Route element={<TabShell />}>
          <Route index element={<HomeTab />} />
          <Route path="requests" element={<GatePassList />} />
          <Route path="requests/complaints" element={<Complaints />} />
          <Route path="requests/visitors" element={<Visitors />} />
          <Route path="payments" element={<Payments />} />
          <Route path="profile" element={<ProfileTab />} />
        </Route>
        <Route element={<FullScreen />}>
          <Route path="profile/edit" element={<EditDetails />} />
          <Route path="apply" element={<ApplyPass />} />
          <Route path="pass/:id" element={<PassDetails />} />
          <Route path="menu" element={<MessMenuPage />} />
          <Route path="coming-soon" element={<ComingSoon />} />
        </Route>
      </Route>
      {/* The web look's addresses, for after switching. */}
      <Route path="new" element={<Navigate to="/apply" replace />} />
      <Route path="details" element={<Navigate to="/profile/edit" replace />} />
      <Route path="passes" element={<Navigate to="/requests" replace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

const outlet = (data: ResidentOutlet) => <Outlet context={data} />;

function TabShell() {
  const data = useResident();
  return (
    <div className="m-app has-nav">
      {outlet(data)}
      <nav className="m-nav">
        {TABS.map((t) => (
          <NavLink key={t.to} to={t.to} end={t.to === '/'}>
            <Tinted src={t.icon} size={24} />
            {t.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

function FullScreen() {
  return <div className="m-app">{outlet(useResident())}</div>;
}

export function ComingSoon() {
  const navigate = useNavigate();
  return (
    <>
      <AppBar title="Coming Soon" onBack={() => navigate(-1)} />
      <SoonBody />
    </>
  );
}

export function SoonBody() {
  return (
    <main className="m-soon">
      <Icon name="construction_outlined" size={72} />
      <h2>Coming Soon</h2>
      <p>This feature is not available yet.</p>
    </main>
  );
}

const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`;

function Payments() {
  const fees = useSession().user.application?.fees;
  const rows = [
    ['Hostel Fee', fees?.hostel],
    ['Caution Deposit', fees?.deposit],
    ['Mess Fee', fees?.mess],
  ].filter((r): r is [string, number] => typeof r[1] === 'number');
  return (
    <>
      <AppBar title="Payments" start />
      <main className="m-payments">
        {rows.length === 0 && (
          <div className="m-empty">
            <Icon name="receipt_long_outlined" size={56} />
            <p>No payments found.</p>
          </div>
        )}
        {rows.map(([label, amount]) => (
          <article key={label} className="m-card m-payment">
            <span className="m-circle small">
              <Icon name="payments_outlined" size={18} />
            </span>
            <b>{label}</b>
            <strong>{rupees(amount)}</strong>
          </article>
        ))}
      </main>
    </>
  );
}
