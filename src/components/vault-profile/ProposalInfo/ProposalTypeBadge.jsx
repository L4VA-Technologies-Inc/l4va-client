import {
  ArrowLeftRight,
  Coins,
  Flame,
  Layers,
  ListChecks,
  PieChart,
  Scale,
  ShoppingCart,
  Store,
  TrendingUp,
  Trash2,
} from 'lucide-react';
import clsx from 'clsx';

import { ProposalType, ProposalTypeLabels } from '@/utils/types';

const ICONS = {
  [ProposalType.STAKING]: Layers,
  [ProposalType.DISTRIBUTION]: Coins,
  [ProposalType.TERMINATION]: Flame,
  [ProposalType.BURNING]: Trash2,
  [ProposalType.BUY_SELL]: ShoppingCart,
  [ProposalType.MARKETPLACE_ACTION]: ArrowLeftRight,
  [ProposalType.EXPANSION]: TrendingUp,
  [ProposalType.ASSET_WHITELIST_UPDATE]: ListChecks,
  [ProposalType.ACQUIRE_EXPANSION]: PieChart,
  [ProposalType.INDEX_REWEIGHT]: Scale,
};

/** `compact` renders only the icon (label in tooltip / aria-label). */
// Same tile as the Activity cards (steel background) and only the site's own accents:
// rose = destructive, emerald = pays holders, orange = trades/rebalances, grey = config.
const ROSE = 'border-steel-750 bg-steel-850 text-rose-500';
const EMERALD = 'border-steel-750 bg-steel-850 text-emerald-500';
const ORANGE = 'border-steel-750 bg-steel-850 text-orange-500';
const TYPE_COLORS = {
  termination: ROSE,
  burning: ROSE,
  distribution: EMERALD,
  staking: EMERALD,
  buy_sell: ORANGE,
  marketplace_action: ORANGE,
  acquire_expansion: ORANGE,
  index_reweight: ORANGE,
};
const DEFAULT_COLOR = 'border-steel-700 bg-steel-850 text-gray-300';

export const ProposalTypeBadge = ({ type, className, compact = false }) => {
  const label = ProposalTypeLabels[type];
  if (!label) return null;
  const Icon = ICONS[type] || Store;

  return (
    <span
      title={label}
      aria-label={label}
      className={clsx(
        'inline-flex items-center gap-1.5 whitespace-nowrap border text-xs font-semibold uppercase tracking-wide',
        compact ? 'h-10 w-10 justify-center rounded-2xl' : 'rounded-full px-3 py-1',
        TYPE_COLORS[type] || DEFAULT_COLOR,
        className
      )}
    >
      <Icon className={clsx('flex-shrink-0', compact ? 'h-5 w-5' : 'h-3.5 w-3.5')} />
      {!compact && label}
    </span>
  );
};
