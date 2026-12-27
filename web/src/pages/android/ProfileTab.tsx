import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import moveOut from '../../assets/orig/move_out.png';
import { Avatar, useProfilePhoto } from '../../components/Avatar.tsx';
import { canEditDetails } from '../../components/StayFields.tsx';
import { switchUi } from '../../platform.ts';
import { useSession } from '../../session.tsx';
import { bedName, dayTime, hasStay, stayLine, towerName } from '../../stay.ts';
import { WARDENS } from './hostel.ts';
import type { MaterialIcon } from './icons.ts';
import { longDate } from './format.ts';
import { AppBar, Dialog, Icon, Spinner, Tinted } from './kit.tsx';

/** "Sign Out" asks first, as in the original. */
export function useSignOut() {
  const { signOut } = useSession();
  const [asking, setAsking] = useState(false);
  const dialog = asking && (
    <Dialog
      title="Sign Out"
      onClose={() => setAsking(false)}
      actions={
        <>
          <button type="button" className="quiet" onClick={() => setAsking(false)}>
            Cancel
          </button>
          <button type="button" onClick={() => void signOut()}>
            Sign Out
          </button>
        </>
      }
    >
      Are you sure you want to sign out of your account?
    </Dialog>
  );
  return { ask: () => setAsking(true), dialog };
}

/** Used by residents and by the office. */
export function ProfileTab() {
  const { user, busy, fileInput, choose, remove } = useProfilePhoto();
  const signOut = useSignOut();
  const resident = user.role === 'resident';
  return (
    <>
      <AppBar title={resident ? 'Student Profile' : 'Profile'} />
      <main className="m-profile">
        <section className="m-profile-card">
          <button type="button" onClick={choose} disabled={busy} aria-label="Change profile photo">
            <Avatar name={user.name} src={user.avatar} className="m-avatar" />
            <span className="m-avatar-badge">{busy ? <Spinner size={10} /> : <Icon name="camera_alt" size={11} />}</span>
          </button>
          <div>
            <h2>
              {user.name} <Icon name="check_circle" size={16} />
            </h2>
            <p>{user.application?.no ?? user.username}</p>
            {resident && <p>{stayLine(user, ' • ')}</p>}
          </div>
          {canEditDetails(user) && (
            <Link to="/profile/edit" className="m-iconbtn" aria-label="Edit details" title="Edit details">
              <Icon name="edit_outlined" size={20} />
            </Link>
          )}
        </section>
        {fileInput}

        <Section icon="person_outline_rounded" title="Personal Information">
          <Info label="Full Name" value={user.name} />
          <Info label="Username" value={user.username} />
          {user.phone && <Info label="Mobile Number" value={user.phone} />}
        </Section>
        {resident && (
          <>
            <Section icon="people_outline_rounded" title="Family Details">
              <Info label="Parent's Mobile" value={user.parentPhone || '—'} />
            </Section>
            <Section icon="home_outlined" title="Stay Details">
              {hasStay(user) && <Info label="Tower" value={towerName(user.tower) ?? '—'} />}
              <Info label="Room" value={user.unit || '—'} />
              {hasStay(user) && (
                <>
                  <Info label="Bed" value={bedName(user.bed) ?? '—'} />
                  <Info label="Move-in" value={user.moveIn ? longDate(dayTime(user.moveIn)) : '—'} />
                  <Info label="Move-out" value={user.moveOut ? longDate(dayTime(user.moveOut)) : '—'} />
                </>
              )}
              <Info label="Warden" value={WARDENS} />
            </Section>
          </>
        )}

        <Section icon="smartphone" title="App">
          {canEditDetails(user) && <LinkRow icon="edit_outlined" title="Edit my details" to="/profile/edit" />}
          {user.avatar && <Row icon="close" title="Remove profile photo" onClick={remove} />}
          <Row icon="desktop_windows_outlined" title="Switch to web look" onClick={switchUi} />
        </Section>

        <button type="button" className="m-btn primary m-logout" onClick={signOut.ask}>
          <Tinted src={moveOut} size={20} /> Logout
        </button>
        <p className="m-version">Version {__APP_VERSION__}</p>
      </main>
      {signOut.dialog}
    </>
  );
}

function Section({ icon, title, children }: { icon: MaterialIcon; title: string; children: ReactNode }) {
  return (
    <section className="m-profile-section">
      <h3>
        <Icon name={icon} size={18} /> {title}
      </h3>
      {children}
    </section>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="m-infobox">
      <small>{label}</small>
      <b>{value}</b>
    </div>
  );
}

function LinkRow({ icon, title, to }: { icon: MaterialIcon; title: string; to: string }) {
  return (
    <Link className="m-row" to={to}>
      <span>
        <Icon name={icon} size={18} />
      </span>
      <b>{title}</b>
      <Icon name="chevron_right_rounded" size={20} />
    </Link>
  );
}

function Row({ icon, title, onClick }: { icon: MaterialIcon; title: string; onClick: () => void }) {
  return (
    <button type="button" className="m-row" onClick={onClick}>
      <span>
        <Icon name={icon} size={18} />
      </span>
      <b>{title}</b>
      <Icon name="chevron_right_rounded" size={20} />
    </button>
  );
}
