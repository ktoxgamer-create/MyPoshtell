import type { LucideIcon } from 'lucide-react';
import { NavLink } from 'react-router';

export interface TabItem {
  to: string;
  label: string;
  icon?: LucideIcon;
  badge?: number;
  badgeTone?: 'alert';
  end?: boolean;
}

export function Tabs({ items }: { items: TabItem[] }) {
  return (
    <nav className={`tabs tabs-${items.length}`}>
      {items.map(({ to, label, icon: Icon, badge, badgeTone, end }) => (
        <NavLink key={to} to={to} end={end} className={({ isActive }) => `tab${isActive ? ' active' : ''}`}>
          {Icon && <Icon size={19} strokeWidth={1.8} className="tab-icon" />}
          <span>{label}</span>
          {!!badge && <span className={`tab-badge${badgeTone === 'alert' ? ' alert' : ''}`}>{badge}</span>}
        </NavLink>
      ))}
    </nav>
  );
}
