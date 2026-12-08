import { LayoutGrid, List as ListIcon, SlidersHorizontal } from 'lucide-react';

// Drift below this is noise and shown muted; above the second bound it is flagged.
// Both are shares of basket plus cash, in bps.
export const DRIFT_NOTICE_BPS = 200;
export const DRIFT_ALERT_BPS = 500;

/** From this many assets the summary cards and the List / Tiles / Drift switch appear. */
export const SWITCHER_MIN_ASSETS = 4;
/**
 * Above this many assets the basket is "large": the bar shows the top N plus one "Others"
 * segment, and the list gets search, filters, drift sort and a "Show all" fold.
 */
export const LARGE_BASKET_ASSETS = 12;
export const TOP_N = 10;

export const OTHERS_COLOR = '#64748B';

export const VIEWS = [
  { id: 'list', label: 'List', Icon: ListIcon },
  { id: 'tiles', label: 'Tiles', Icon: LayoutGrid },
  { id: 'drift', label: 'Drift', Icon: SlidersHorizontal },
];

export const isDrifting = a => Math.abs(a.driftBps) >= DRIFT_NOTICE_BPS;
