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

import { HoverHelp } from '@/components/shared/HoverHelp';
import { ProposalType, ProposalTypeLabels } from '@/utils/types';

/** One line on what the proposal type does, shown when hovering the badge. */
const DESCRIPTIONS = {
  [ProposalType.STAKING]: 'Stakes vault assets.',
  [ProposalType.DISTRIBUTION]: 'Pays vault funds out to VT holders.',
  [ProposalType.TERMINATION]: 'Closes the vault and returns its assets to VT holders.',
  [ProposalType.BURNING]: 'Permanently burns vault assets.',
  [ProposalType.BUY_SELL]: 'Buys or sells vault assets.',
  [ProposalType.MARKETPLACE_ACTION]: 'Trades vault assets on a marketplace or DEX.',
  [ProposalType.EXPANSION]: 'Reopens the vault to new contributions.',
  [ProposalType.ASSET_WHITELIST_UPDATE]: 'Changes which assets the vault accepts.',
  [ProposalType.ACQUIRE_EXPANSION]: 'Raises more funds and buys assets with them.',
  [ProposalType.INDEX_REWEIGHT]: 'Changes the target weights of the index.',
  [ProposalType.STOP_RECURRING_EXPANSION]: 'Ends the recurring acquire expansion: no more rounds open.',
  [ProposalType.CANCEL_EXPANSION]: 'Closes the running expansion early; contributors so far still get VT.',
  [ProposalType.LP_MIGRATION]: 'Moves the vault liquidity from VyFi pools to Minswap V2 pools through the treasury.',
  [ProposalType.AI_REBALANCE]: 'Trades one vault asset against USDCx at the Pyth price, proposed by the vault AI.',
  [ProposalType.MANDATE_CHANGE]: 'Changes the rules the vault AI follows.',
  [ProposalType.PAUSE]: 'Pauses buying, redeeming and trading.',
  [ProposalType.UNPAUSE]: 'Ends a pause early.',
  [ProposalType.SET_FEE]: 'Changes the buy / redeem fee.',
};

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
  [ProposalType.STOP_RECURRING_EXPANSION]: PieChart,
  [ProposalType.CANCEL_EXPANSION]: TrendingUp,
  [ProposalType.LP_MIGRATION]: TrendingUp,
  [ProposalType.AI_REBALANCE]: Scale,
  [ProposalType.MANDATE_CHANGE]: ListChecks,
  [ProposalType.PAUSE]: Layers,
  [ProposalType.UNPAUSE]: Layers,
  [ProposalType.SET_FEE]: Coins,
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
  ai_rebalance: ORANGE,
};
const DEFAULT_COLOR = 'border-steel-700 bg-steel-850 text-gray-300';

export const ProposalTypeBadge = ({ type, className, compact = false }) => {
  const label = ProposalTypeLabels[type];
  if (!label) return null;
  const Icon = ICONS[type] || Store;

  const description = DESCRIPTIONS[type];
  const badge = (
    <span
      aria-label={label}
      className={clsx(
        'inline-flex items-center gap-1.5 whitespace-nowrap border text-xs font-semibold uppercase tracking-wide',
        compact ? 'h-10 w-10 justify-center rounded-2xl' : 'rounded-full px-3 py-1',
        // Signals there is a hint behind it.
        'cursor-help transition-[border-color,background-color,transform] duration-150 hover:border-steel-600 hover:bg-steel-750 hover:scale-105 motion-reduce:hover:scale-100',
        TYPE_COLORS[type] || DEFAULT_COLOR,
        className
      )}
    >
      <Icon className={clsx('flex-shrink-0', compact ? 'h-5 w-5' : 'h-3.5 w-3.5')} />
      {!compact && label}
    </span>
  );

  return (
    <HoverHelp hint={description ? `${label} proposal: ${description}` : `${label} proposal`} variant="icon">
      {badge}
    </HoverHelp>
  );
};
