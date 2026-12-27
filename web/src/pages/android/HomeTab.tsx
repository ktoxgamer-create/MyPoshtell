import type { ReactNode } from 'react';
import { Link } from 'react-router';
import active from '../../assets/orig/active.png';
import bg from '../../assets/orig/hm-bg2.webp';
import gatepass from '../../assets/orig/gatepass.png';
import hi from '../../assets/orig/hi.png';
import logo from '../../assets/orig/logo_black.webp';
import moveIn from '../../assets/orig/move_in_calendar.png';
import moveOut from '../../assets/orig/move_out.png';
import bed from '../../assets/orig/bed.png';
import cleaning from '../../assets/orig/cleaning_icon.png';
import person from '../../assets/orig/iconamoon_profile-thin.png';
import complaint from '../../assets/orig/raise_complaint.png';
import room from '../../assets/orig/room.png';
import tower from '../../assets/orig/tower.png';
import visitor from '../../assets/orig/visitor.png';
import { canEditDetails } from '../../components/StayFields.tsx';
import { useSession } from '../../session.tsx';
import { bedName, dayTime, roomName, stayLine, towerName } from '../../stay.ts';
import { useResident } from '../resident/ResidentLayout.tsx';
import { statDate } from './format.ts';
import { HOUSEKEEPING, WARDENS } from './hostel.ts';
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
        sub={stayLine(user) || (user.application?.no ?? '')}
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
          <Stat image={moveIn}>Move-in: {user.moveIn ? statDate(dayTime(user.moveIn)) : '—'}</Stat>
          <Stat image={moveOut}>Move-out: {user.moveOut ? statDate(dayTime(user.moveOut)) : '—'}</Stat>
        </section>

        <SectionTitle title="Quick Actions" link="See All" to="/requests" />
        <div className="m-quick">
          <QuickAction to="/requests/complaints" icon={<img src={complaint} alt="" />} title="Complaint" text="Lodge an issue or request" />
          <QuickAction to="/requests" icon={<img src={gatepass} alt="" />} title="Gate Pass" text="Request an exit pass" />
          <QuickAction to="/requests/visitors" icon={<img src={visitor} alt="" />} title="Visitor" text="Request a visitor pass" />
          <QuickAction to="/coming-soon" icon={<Icon name="local_laundry_service_rounded" />} title="Laundry" text="View quota and usage" />
        </div>

        <section className="m-homecard room">
          {stayLine(user) || !canEditDetails(user) ? (
            <SectionTitle title="My Room" link="View Details" to="/profile" />
          ) : (
            <SectionTitle title="My Room" link="Add Details" to="/profile/edit" />
          )}
          <div className="m-roomtiles">
            <RoomTile image={tower} label="TOWER" value={towerName(user.tower)} />
            <RoomTile image={room} label="ROOM NO." value={roomName(user.unit)} />
            <RoomTile image={bed} label="BED NO." value={bedName(user.bed)} />
          </div>
          <hr />
          <RoomPerson image={person} color="#a0f399" label="WARDEN" value={WARDENS} />
          <RoomPerson image={cleaning} color="#cefaff" label="HOUSEKEEPING" value={HOUSEKEEPING} />
        </section>

        <section className="m-homecard mess">
          <SectionTitle icon={<Icon name="cookie_outlined" size={24} />} title="Today's Mess" badge={WEEKDAYS[new Date().getDay()]} link="View Menu" to="/coming-soon" />
          <hr />
          <p>Today's menu has not been added yet.</p>
        </section>

        <section className="m-homecard announce">
          <SectionTitle icon={<Icon name="campaign_outlined" size={20} />} title="Announcements" link="View All" to="/coming-soon" />
          <hr />
          <p>No recent announcements</p>
        </section>
      </main>
    </>
  );
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function RoomTile({ image, label, value }: { image: string; label: string; value: string | null }) {
  return (
    <div>
      <img src={image} alt="" />
      <small>{label}</small>
      <b>{value ?? '—'}</b>
    </div>
  );
}

function RoomPerson({ image, color, label, value }: { image: string; color: string; label: string; value: string }) {
  return (
    <div className="m-roomperson">
      <span style={{ background: color }}>
        <img src={image} alt="" />
      </span>
      <div>
        <small>{label}</small>
        <b>{value}</b>
      </div>
    </div>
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

function SectionTitle({ icon, title, badge, link, to }: { icon?: ReactNode; title: string; badge?: string; link?: string; to?: string }) {
  return (
    <div className="m-section">
      {icon}
      <h2>{title}</h2>
      {badge && <span className="m-daybadge">{badge}</span>}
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
