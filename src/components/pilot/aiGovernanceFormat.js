/** Shared text helpers for AI governance (pilot now, other vaults later). */

export const money = n =>
  Number(n).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 });

const ASSET_INFO = {
  gold: { symbol: 'Gold', image: '/assets/white-list/gold.webp' },
  silver: { symbol: 'Silver', image: null },
  ada: { symbol: 'ADA', image: '/assets/icons/ada.svg' },
};

/** Short name and icon of a vault asset ({ id, label }). */
export const assetInfo = a => ASSET_INFO[a.id] ?? { symbol: a.label ?? a.id, image: null };

const GRAMS_PER_TROY_OUNCE = 31.1034768;

/** Metal held in grams, from its value and price per ounce; null for other assets. */
export const gramsHeld = a =>
  a.feedUnit === 'troy ounce' && a.priceUsd > 0 ? (a.valueUsd / a.priceUsd) * GRAMS_PER_TROY_OUNCE : null;

const REGIME_NAME = {
  'risk-on': 'Risk-on',
  neutral: 'Neutral',
  'risk-off': 'Risk-off',
  defensive: 'Defensive',
};
export const regimeName = name => REGIME_NAME[name] ?? name;

const SIGNAL_NAME = {
  BTC: 'Bitcoin',
  XAU: 'Gold',
  'S&P500': 'S&P 500',
  DXY: 'US dollar',
  US10Y: 'US 10Y yield',
  VXX: 'Volatility (VXX)',
};
export const signalName = label => SIGNAL_NAME[label] ?? label;

export const signedPct = n => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(1)}%`;

/** { gold: 20, ada: 50 } -> "50% ADA · 20% Gold · 30% USDCx", largest first, cash last. */
export const weightsText = weights => {
  const parts = Object.entries(weights).sort((x, y) => y[1] - x[1]);
  const cash = 100 - parts.reduce((n, [, w]) => n + w, 0);
  return [...parts.map(([id, w]) => `${w}% ${assetInfo({ id }).symbol}`), `${cash}% USDCx`].join(' · ');
};

/** Vault asset amount for display: ADA vaults count lovelace, token vaults whole token units. */
export const assetAmount = (units, assetLabel, holdsAda = false) => {
  const n = Number(units);
  if (holdsAda) return `${(n / 1e6).toLocaleString('en-US', { maximumFractionDigits: 6 })} ADA`;
  return `${n} ${assetLabel} unit${n === 1 ? '' : 's'}`;
};

export const describeAction = (action, assetLabel = 'silver', holdsAda = false, assets = null) => {
  switch (action?.type) {
    case 'pause':
      return `Pause buying, redeeming and trading for ${action.hours ?? 72} h`;
    case 'unpause':
      return 'Resume buying and redeeming';
    case 'set_fee':
      return `Set the fee to ${(action.feeBps / 100).toFixed(2)}%`;
    case 'mandate': {
      const m = action.mandate ?? {};
      const mode =
        m.execution === 'auto' ? `trades run after a ${m.vetoHours ?? 2} h veto window` : 'every trade needs a vote';
      return `Change the mandate: ${(m.rules ?? []).length} rule(s), ${mode}`;
    }
    case 'rebalance': {
      // Basket vaults: the trade names its asset (units in its base units; ADA in lovelace).
      const basketAsset = action.assetKey && assets?.find(a => a.id === action.assetKey);
      const what = basketAsset
        ? assetAmount(action.units, basketAsset.label, action.assetKey === 'ada')
        : assetAmount(action.units, assetLabel, holdsAda);
      const est = action.estimatedUsd ? ` (~${money(action.estimatedUsd)})` : '';
      return action.side === 'buy' ? `Buy ${what}${est} with USDCx` : `Sell ${what}${est} for USDCx`;
    }
    default:
      return action?.type ?? 'Unknown action';
  }
};

export const ruleText = rule => {
  switch (rule.type) {
    case 'band':
      return `Keep USDCx between ${rule.minStablePct}% and ${rule.maxStablePct}% of NAV (back to ${rule.targetStablePct}%)`;
    case 'move': {
      const dir = rule.changePct < 0 ? 'falls' : 'rises';
      const days = rule.windowHours % 24 === 0 ? `${rule.windowHours / 24} d` : `${rule.windowHours} h`;
      return `${rule.side === 'buy' ? 'Buy' : 'Sell'} ${rule.tradePct}% of NAV when the price ${dir} ${Math.abs(rule.changePct)}% in ${days}`;
    }
    case 'level': {
      const parts = [];
      if (rule.below) parts.push(`falls to ${money(rule.below)}`);
      if (rule.above) parts.push(`rises to ${money(rule.above)}`);
      return `${rule.side === 'buy' ? 'Buy' : 'Sell'} ${rule.tradePct}% of NAV when the price ${parts.join(' or ')}`;
    }
    case 'regime': {
      const days = rule.windowHours % 24 === 0 ? `${rule.windowHours / 24} d` : `${rule.windowHours} h`;
      const sorted = [...(rule.regimes ?? [])].sort((x, y) => y.minScore - x.minScore);
      const signals = (rule.signals ?? []).map(s => s.label).join(', ');
      // Basket vaults: a target weight per asset in each regime.
      if (sorted.length && sorted.every(r => r.targetWeights)) {
        const weights = sorted
          .map(
            r =>
              `${r.name} ${Object.entries(r.targetWeights)
                .map(([k, w]) => `${k} ${w}%`)
                .join(' + ')}`
          )
          .join(' / ');
        return `Risk regime (${signals}, ${days} change): target weights ${weights}, ±${rule.tolerancePct}% tolerance`;
      }
      const regimes = sorted.map(r => `${r.name} ${r.targetAssetPct}%`).join(' / ');
      return `Macro regime (${signals}, ${days} change): asset share ${regimes}, ±${rule.tolerancePct}% tolerance`;
    }
    default:
      return rule.type;
  }
};

export const STATUS_STYLE = {
  active: 'bg-orange-500/15 text-orange-300',
  submitted: 'bg-orange-500/15 text-orange-300',
  executed: 'bg-green-500/15 text-green-300',
  passed: 'bg-green-500/15 text-green-300',
  rejected: 'bg-steel-750 text-dark-100',
  expired: 'bg-steel-750 text-dark-100',
  failed: 'bg-red-500/15 text-red-300',
};

export const STATUS_HINT = {
  submitted: 'Passed and sent; waiting to be confirmed on chain.',
  expired: 'Passed, but the condition no longer held when it was due to run, so nothing was traded.',
  failed: 'Passed, but the transaction failed.',
};

export const OUTCOME_LABEL = {
  proposed: 'Proposal opened',
  none: 'No trade',
  rejected: 'Answer rejected by the limits',
  blocked: 'Blocked',
  error: 'Error',
};

/** % change of the price over `hours`, from stored samples (null without history). */
export const changeOver = (history, hours, now = Date.now()) => {
  if (!history?.length) return null;
  const from = now - hours * 3600000;
  let start = null;
  for (const p of history) {
    if (p.t <= from) start = p;
    else break;
  }
  if (!start || from - start.t > 2 * 3600000) return null;
  const last = history[history.length - 1].price;
  return ((last - start.price) / start.price) * 100;
};

/** Live value of a rule against the vault, e.g. "now 34.1%". */
export const ruleStatus = (rule, { stablePct, price, history }) => {
  switch (rule.type) {
    case 'band': {
      const hit = stablePct > rule.maxStablePct || stablePct < rule.minStablePct;
      return { text: `now ${stablePct.toFixed(1)}%`, hit };
    }
    case 'move': {
      const c = changeOver(history, rule.windowHours);
      if (c === null) return { text: 'collecting price history', hit: false };
      const hit = rule.changePct < 0 ? c <= rule.changePct : c >= rule.changePct;
      return { text: `now ${c >= 0 ? '+' : ''}${c.toFixed(2)}%`, hit };
    }
    case 'level': {
      const hit = (rule.below && price <= rule.below) || (rule.above && price >= rule.above);
      return { text: `now ${money(price)}`, hit: !!hit };
    }
    case 'regime':
      // Macro signals are evaluated on the server; the decision log shows the score.
      return { text: 'evaluated by the AI run', hit: false };
    default:
      return { text: '', hit: false };
  }
};
