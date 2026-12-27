import type { ReactNode } from 'react';
import { Link } from 'react-router';
import active from '../../assets/orig/active.png';
import bg from '../../assets/orig/hm-bg2.webp';
import gatepass from '../../assets/orig/gatepass.png';
import hi from '../../assets/orig/hi.png';
import logo from '../../assets/orig/logo_black.webp';
import moveIn from '../../assets/orig/move_in_calendar.png';
import moveOut from '../../assets/orig/move_out.png';
import complaint from '../../assets/orig/raise_complaint.png';
import room from '../../assets/orig/room.png';
import tower from '../../assets/orig/tower.png';
import visitor from '../../assets/orig/visitor.png';
import { useSession } from '../../session.tsx';
import { useResident } from '../resident/ResidentLayout.tsx';
import { statDate } from './format.ts';
import { Icon } from './kit.tsx';

export function HomeHeader({ name, sub, action }: { name: string; sub: string; action?: ReactNode }) {
  return (
    <header className="m-homehead" style={{ backgroundImage: `url("${bg}")` }}>
      <div className="m-homehead-top">
        <img src={logo} alt="My Poshtell" />
        {action}
      </div>
      <p className="m-hi">
        Hi, <img src={hi} alt="" />
      </p>
      <h1>{name}</h1>
      <p className="m-homehead-sub">{sub}</p>
    </header>
  );
}

export function HomeTab() {
  const { user } = useSession();
  const { passes } = useResident();
  const waiting = passes?.filter((p) => p.status === 'pending').length ?? 0;
  return (
    <>
      <HomeHeader
        name={user.name}
        sub={[user.unit && `Room ${user.unit}`, user.application?.no].filter(Boolean).join('  •  ')}
        action={
          <Link to="/requests" className="m-bell" aria-label="Notifications">
            <Icon name="notifications_outlined" size={20} />
            {waiting > 0 && <i />}
          </Link>
        }
      />
      <main className="m-home">
        <section className="m-stats">
          <Stat image={active}>Active Resident</Stat>
          <Stat image={moveIn}>Move-in: {user.createdAt ? statDate(user.createdAt) : '—'}</Stat>
          <Stat image={moveOut}>Move-out: —</Stat>
        </section>

        <SectionTitle title="Quick Actions" />
        <div className="m-quick">
          <QuickAction to="/requests/complaints" icon={<img src={complaint} alt="" />} title="Complaint" text="Lodge an issue or request" />
          <QuickAction to="/requests" icon={<img src={gatepass} alt="" />} title="Gate Pass" text="Request an exit pass" />
          <QuickAction to="/requests/visitors" icon={<img src={visitor} alt="" />} title="Visitor" text="Request a visitor pass" />
          <QuickAction to="/coming-soon" icon={<Icon name="local_laundry_service_rounded" />} title="Laundry" text="View quota and usage" />
        </div>

        <SectionTitle title="My Room" link="View Details" to="/profile" />
        <section className="m-room">
          <img src={tower} alt="" />
          <div>
            <b>{user.unit ? `Room ${user.unit}` : 'Room not set'}</b>
            <small>My Poshtell</small>
          </div>
          <img src={room} alt="" />
        </section>

        <SectionTitle title="Today's Mess" link="View Menu" to="/coming-soon" />
        <section className="m-mess">Today's menu has not been added yet.</section>

        <SectionTitle title="Announcements" />
        <section className="m-announce">
          <Icon name="campaign_outlined" size={22} /> No recent announcements
        </section>
      </main>
    </>
  );
}

function Stat({ image, children }: { image: string; children: ReactNode }) {
  return (
    <div>
      <img src={image} alt="" />
      <span>{children}</span>
    </div>
  );
}

function SectionTitle({ title, link, to }: { title: string; link?: string; to?: string }) {
  return (
    <div className="m-section">
      <h2>{title}</h2>
      {link && to && <Link to={to}>{link}</Link>}
    </div>
  );
}

function QuickAction({ to, icon, title, text }: { to: string; icon: ReactNode; title: string; text: string }) {
  return (
    <Link to={to} className="m-quick-tile">
      <span>{icon}</span>
      <b>{title}</b>
      <small>{text}</small>
    </Link>
  );
}
