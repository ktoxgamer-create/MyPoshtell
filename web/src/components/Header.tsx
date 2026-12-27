import { LogOut, RefreshCw } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useSession } from '../session.tsx';
import { Avatar, ProfilePhotoSheet } from './Avatar.tsx';
import { UiSwitchIcon } from './UiSwitch.tsx';

interface Props {
  subtitle: string;
  onRefresh?: () => void;
  refreshing?: boolean;
  extra?: ReactNode;
  /** Show the signed-in person's photo (or initial), which opens their photo and details. */
  avatar?: boolean;
}

export function Header({ subtitle, onRefresh, refreshing, extra, avatar }: Props) {
  const { signOut, user } = useSession();
  const [photo, setPhoto] = useState(false);
  return (
    <header className="topbar">
      <div>
        <h1 className="brand">
          <Link to="/">MyPoshtell</Link>
        </h1>
        <p className="brand-sub">{subtitle}</p>
      </div>
      <div className="top-actions">
        {extra}
        {avatar && (
          <button type="button" className="avatar-btn" onClick={() => setPhoto(true)} aria-label="Profile photo and details" title={user.name}>
            <Avatar name={user.name} src={user.avatar} className="avatar header-avatar" />
          </button>
        )}
        <UiSwitchIcon />
        {onRefresh && (
          <button type="button" className="icon-btn" onClick={onRefresh} aria-label="Refresh" title="Refresh">
            <RefreshCw size={21} strokeWidth={1.8} className={refreshing ? 'spin' : undefined} />
          </button>
        )}
        <button type="button" className="signout-btn" onClick={() => void signOut()}>
          <LogOut size={21} strokeWidth={1.8} />
          <span>Sign out</span>
        </button>
      </div>
      {photo && <ProfilePhotoSheet onClose={() => setPhoto(false)} />}
    </header>
  );
}
