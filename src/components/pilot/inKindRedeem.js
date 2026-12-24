import { assetAmount, assetInfo, gramsHeld } from './aiGovernanceFormat';

import { VT_DECIMALS } from '@/hooks/usePilotVault';

const ZERO = BigInt(0);
const BPS = BigInt(10000);
/** ADA that always stays in the treasury, lovelace. */
const TREASURY_FLOOR = BigInt(5000000);
/** The contract's smallest in-kind redeem: 1 vault token. */
export const IN_KIND_MIN_VT = BigInt(10 ** VT_DECIMALS);

const shareText = (a, share) => {
  if (a.id === 'ada') return assetAmount(share, 'ADA', true);
  const grams = gramsHeld(a);
  return grams !== null && Number(a.units) > 0
    ? `${((grams / Number(a.units)) * Number(share)).toLocaleString('en-US', { maximumFractionDigits: 2 })} g`
    : assetAmount(share, assetInfo(a).symbol);
};

/**
 * What burning `vt` pays in kind, rounded like the contract. The fee stays in the vault (none for
 * the last holder). Null when the amount or the vault's holdings are not known.
 */
export const inKindShares = ({ assets, usdcxHeld }, state, vt) => {
  const supply = BigInt(state.vtSupply || 0);
  if (!vt || supply === ZERO || vt > supply) return null;
  const feeBps = vt === supply ? ZERO : BigInt(state.feeBps || 0);
  const shareOf = units => (units > ZERO ? (units * vt * (BPS - feeBps)) / (supply * BPS) : ZERO);
  const rows = assets.map(a => {
    const share = shareOf(BigInt(a.units) - (a.id === 'ada' ? TREASURY_FLOOR : ZERO));
    return { id: a.id, label: assetInfo(a).symbol, text: shareText(a, share), empty: share === ZERO };
  });
  return {
    rows,
    usdcx: shareOf(BigInt(usdcxHeld || 0)),
    // Whole-unit tokens (gold: 1 unit = 1 g) round down: say so before the user signs.
    missing: rows.filter(r => r.empty).map(r => r.label),
  };
};
