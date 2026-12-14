import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';

import { DRIFT_NOTICE_BPS, TOP_N, isDrifting } from './indexBasket.constants';

import { cn } from '@/lib/utils';

const FILTERS = [
  { id: 'all', label: 'All', test: () => true },
  { id: 'drifting', label: 'Drifting', test: isDrifting },
  { id: 'over', label: 'Overweight', test: a => a.driftBps >= DRIFT_NOTICE_BPS },
  { id: 'under', label: 'Underweight', test: a => a.driftBps <= -DRIFT_NOTICE_BPS },
];

/**
 * Search, filter, sort-by-drift and a top-N fold for a large basket's holdings.
 * Returns the rows to render plus the controls; small baskets skip it and keep their order.
 */
export const useListControls = (assets, { filter, setFilter, sortRows }) => {
  const [query, setQuery] = useState('');
  const [showAll, setShowAll] = useState(false);
  const counts = useMemo(() => Object.fromEntries(FILTERS.map(f => [f.id, assets.filter(f.test).length])), [assets]);
  const q = query.trim().toLowerCase();
  const matched = useMemo(() => {
    const test = FILTERS.find(f => f.id === filter)?.test ?? (() => true);
    return assets
      .filter(a => test(a))
      .filter(a => !q || a.symbol?.toLowerCase().includes(q) || a.name?.toLowerCase().includes(q))
      .sort(sortRows ?? ((a, b) => Math.abs(b.driftBps) - Math.abs(a.driftBps) || b.actualBps - a.actualBps));
  }, [assets, filter, q, sortRows]);
  const rows = showAll ? matched : matched.slice(0, TOP_N);

  const controls = (
    <div className="flex flex-wrap items-center gap-2">
      <label className="flex h-10 min-w-[12rem] flex-1 items-center gap-2 rounded-lg border border-steel-800 bg-steel-900 px-3">
        <Search className="h-4 w-4 text-dark-100" aria-hidden="true" />
        <span className="sr-only">Search assets</span>
        <input
          value={query}
          onChange={e => {
            setQuery(e.target.value);
            setShowAll(false);
          }}
          placeholder={`Search ${assets.length} assets`}
          className="w-full bg-transparent text-sm text-white outline-none placeholder:text-dark-100"
        />
      </label>
      {FILTERS.map(f => (
        <button
          key={f.id}
          type="button"
          aria-pressed={filter === f.id}
          onClick={() => {
            setFilter(f.id);
            setShowAll(false);
          }}
          className={cn(
            'h-10 rounded-lg border px-3 text-sm font-medium transition-colors',
            filter === f.id
              ? 'border-green-500 bg-green-500/10 text-green-400'
              : 'border-steel-800 bg-steel-900 text-white hover:border-steel-600'
          )}
        >
          {f.label} <span className="tabular-nums text-dark-100">{counts[f.id]}</span>
        </button>
      ))}
    </div>
  );

  const footer =
    matched.length === 0 ? (
      <p className="py-4 text-center text-sm text-dark-100">No assets match.</p>
    ) : matched.length > TOP_N ? (
      <div className="flex justify-center pt-3">
        <button
          type="button"
          onClick={() => setShowAll(v => !v)}
          className="h-10 rounded-lg border border-steel-800 bg-steel-850 px-4 text-sm font-medium hover:border-steel-600"
        >
          {showAll ? `Show top ${TOP_N}` : `Show all ${matched.length}`}
        </button>
      </div>
    ) : null;

  return { rows, controls, footer };
};
