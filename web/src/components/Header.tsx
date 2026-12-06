import { LogOut, RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';
import { useSession } from '../session.tsx';
import { UiSwitchIcon } from './UiSwitch.tsx';

interface Props {
  subtitle: string;
  onRefresh?: () => void;
  refreshing?: boolean;
  extra?: ReactNode;
}

export function Header({ subtitle, onRefresh, refreshing, extra }: Props) {
  const { signOut } = useSession();
  return (
    <header className="topbar">
      <div>
        <h1 className="brand">MyPoshtell</h1>
        <p className="brand-sub">{subtitle}</p>
      </div>
      <div className="top-actions">
        {extra}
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
