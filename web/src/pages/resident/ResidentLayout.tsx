import { ClipboardList, Plus } from 'lucide-react';
import { Outlet, useOutletContext } from 'react-router';
import type { Pass } from '../../../../shared/types.ts';
import { Header } from '../../components/Header.tsx';
import { Tabs } from '../../components/Tabs.tsx';
import { useNow, useResource } from '../../hooks.ts';

export interface ResidentOutlet {
  passes: Pass[] | null;
  error: string | null;
  loading: boolean;
  reload: () => Promise<void>;
  now: number;
}

export const useResident = () => useOutletContext<ResidentOutlet>();

/** The resident's passes, kept fresh. Shared by the classic and the Android layouts. */
export function useResidentData(): ResidentOutlet {
  const { data, error, loading, reload } = useResource<{ passes: Pass[] }>('/passes', 30_000);
  const now = useNow();
  return { passes: data?.passes ?? null, error, loading, reload, now };
}

/** iOS and web: the tan design. */
export function ResidentLayout() {
  const data = useResidentData();
  return (
    <div className="page">
      <Header subtitle="Gate Pass" onRefresh={() => void data.reload()} refreshing={data.loading} />
      <Tabs
        items={[
          { to: '/', label: 'My Passes', icon: ClipboardList, end: true },
          { to: '/new', label: 'New Pass', icon: Plus },
        ]}
      />
      <main className="stack">
        <Outlet context={data satisfies ResidentOutlet} />
      </main>
    </div>
  );
}
