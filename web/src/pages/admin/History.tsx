import { History as HistoryIcon, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Pass } from '../../../../shared/types.ts';
import { PassCard } from '../../components/PassCard.tsx';
import { Empty, ErrorBanner, LoadingCards } from '../../components/ui.tsx';
import { useResource } from '../../hooks.ts';
import { useAdmin } from './AdminLayout.tsx';

export function History() {
  const { refreshKey, now } = useAdmin();
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 250);
    return () => clearTimeout(t);
  }, [query]);

  const list = useResource<{ passes: Pass[] }>(
    `/admin/passes?view=history${debounced ? `&q=${encodeURIComponent(debounced)}` : ''}`,
    60_000,
    refreshKey,
  );

  return (
    <>
      <label className="search">
        <Search size={18} strokeWidth={1.8} />
        <input
          type="search"
          placeholder="Search name, unit, place or pass no."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoCorrect="off"
        />
      </label>
      {list.error && <ErrorBanner message={list.error} onRetry={() => void list.reload()} />}
      {!list.data ? (
        !list.error && <LoadingCards />
      ) : list.data.passes.length === 0 ? (
        <Empty icon={HistoryIcon} title={debounced ? 'Nothing matches' : 'No passes yet'}>
          <p>{debounced ? 'Try a different name, unit or pass number.' : 'Every pass request will be kept here.'}</p>
        </Empty>
      ) : (
        list.data.passes.map((pass) => <PassCard key={pass.id} pass={pass} now={now} showResident />)
      )}
    </>
  );
}
