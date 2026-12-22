import { assetAmount } from './aiGovernanceFormat';

const usd = n =>
  Number(n).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: n < 1 ? 6 : 2 });

const pct = n => `${Number(n).toFixed(1)}%`;

/** Amount held, in people units: ADA for the ADA asset, token units otherwise. */
const held = a => (a.id === 'ada' ? assetAmount(a.units, 'ADA', true) : assetAmount(a.units, a.label));

/**
 * What a basket vault holds: every asset at its Pyth price with its share of NAV and the
 * contract's weight cap, plus the USDCx part.
 */
export const BasketComposition = ({ vault }) => {
  const stableUsd = Number(vault.usdcxHeld) / 1e6;
  return (
    <div className="mt-6 overflow-x-auto rounded-xl border border-steel-750 bg-steel-850">
      <table className="w-full text-left text-sm">
        <caption className="px-4 pt-4 text-left text-xs uppercase tracking-wide text-dark-100">
          Basket composition (prices from Pyth, checked on chain in every trade)
        </caption>
        <thead className="text-xs text-dark-100">
          <tr>
            <th className="px-4 py-2 font-normal">Asset</th>
            <th className="px-4 py-2 font-normal">Held</th>
            <th className="px-4 py-2 font-normal">Price</th>
            <th className="px-4 py-2 font-normal">Value</th>
            <th className="px-4 py-2 font-normal">Share of NAV</th>
            <th className="px-4 py-2 font-normal">Cap</th>
          </tr>
        </thead>
        <tbody className="text-white">
          {vault.assets.map(a => (
            <tr key={a.id} className="border-t border-steel-750">
              <td className="px-4 py-2">
                {a.label}
                {a.marketSession && a.marketSession.toLowerCase() !== 'regular' && (
                  <span className="ml-2 text-xs text-yellow-300">market {a.marketSession.toLowerCase()}</span>
                )}
              </td>
              <td className="px-4 py-2">{held(a)}</td>
              <td className="px-4 py-2">
                {usd(a.priceUsd)}
                {a.feedUnit && a.feedUnit !== 'ADA' && <span className="text-xs text-dark-100"> / {a.feedUnit}</span>}
              </td>
              <td className="px-4 py-2">{usd(a.valueUsd)}</td>
              <td className="px-4 py-2">
                <div className="flex items-center gap-2">
                  <div className="h-1.5 w-20 rounded bg-steel-750" aria-hidden="true">
                    <div className="h-1.5 rounded bg-orange-500" style={{ width: `${Math.min(100, a.weightPct)}%` }} />
                  </div>
                  {pct(a.weightPct)}
                </div>
              </td>
              <td className="px-4 py-2 text-dark-100">{a.maxWeightPct == null ? '—' : pct(a.maxWeightPct)}</td>
            </tr>
          ))}
          <tr className="border-t border-steel-750">
            <td className="px-4 py-2">USDCx</td>
            <td className="px-4 py-2">{stableUsd.toLocaleString('en-US', { maximumFractionDigits: 2 })}</td>
            <td className="px-4 py-2">{usd(1)}</td>
            <td className="px-4 py-2">{usd(stableUsd)}</td>
            <td className="px-4 py-2">{pct(vault.stablePct)}</td>
            <td className="px-4 py-2 text-dark-100">—</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
};
