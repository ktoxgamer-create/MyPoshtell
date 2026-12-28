import { DoorOpen, History, Inbox, Users } from 'lucide-react';
import { useState } from 'react';
import { Outlet, useOutletContext } from 'react-router';
import type { AdminSummary } from '../../../../shared/types.ts';
import { Header } from '../../components/Header.tsx';
import { Tabs } from '../../components/Tabs.tsx';
import { useNow, useResource } from '../../hooks.ts';
import { NotificationsOff } from '../../push.tsx';

export interface AdminOutlet {
  refreshKey: number;
  /** Call after any change so the tab badges update. */
  changed: () => void;
  now: number;
}

export const useAdmin = () => useOutletContext<AdminOutlet>();

export function AdminLayout() {
  const [refreshKey, setRefreshKey] = useState(0);
  const summary = useResource<AdminSummary>('/admin/summary', 15_000, refreshKey);
  const now = useNow();
  const s = summary.data;

  return (
    <div className="page">
      <Header subtitle="Office" onRefresh={() => setRefreshKey((k) => k + 1)} refreshing={summary.loading} />
      <Tabs
        items={[
          { to: '/', label: 'Requests', icon: Inbox, badge: s?.pending, end: true },
          { to: '/out', label: 'Out', icon: DoorOpen, badge: s?.out, badgeTone: s?.overdue ? 'alert' : undefined },
          { to: '/history', label: 'History', icon: History },
          { to: '/people', label: 'People', icon: Users },
        ]}
      />
      <main className="stack">
        <NotificationsOff className="banner banner-error" />
        <Outlet context={{ refreshKey, changed: () => void summary.reload(), now } satisfies AdminOutlet} />
      </main>
    </div>
  );
}
