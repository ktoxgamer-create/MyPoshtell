import { LogOut, RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useSession } from '../session.tsx';
import { UiSwitchIcon } from './UiSwitch.tsx';

interface Props {
  subtitle: string;
  onRefresh?: () => void;
  refreshing?: boolean;
  extra?: ReactNode;
  /** Show the signed-in person's initial in a circle. */
  avatar?: boolean;
}

export function Header({ subtitle, onRefresh, refreshing, extra, avatar }: Props) {
  const { signOut, user } = useSession();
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
          <span className="avatar header-avatar" title={user.name}>
            {user.name.slice(0, 1).toUpperCase()}
          </span>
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
    </header>
  );
}
