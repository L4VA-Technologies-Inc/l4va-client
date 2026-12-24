import { VaultIndexAllocationView } from '@/components/vault-profile/VaultIndexAllocation';
import { assetInfo, gramsHeld, money } from '@/components/pilot/aiGovernanceFormat';
import { useAiMandate, useAiRegime } from '@/hooks/usePilotVault';

// Assets of an AI vault in the same basket view the Robinhood index vaults use. "Target" is what
// the vault's rules ask for right now; without live signals only the current shares are shown.

const bps = pct => Math.round(Number(pct) * 100);
const price = n =>
  Number(n).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: n < 1 ? 4 : 2 });
const formatValue = v => money(v.valueUsd ?? 0);

const holdingText = a => {
  if (a.id === 'ada') {
    return `${(Number(a.units) / 1e6).toLocaleString('en-US', { maximumFractionDigits: 2 })} ADA`;
  }
  const grams = gramsHeld(a);
  if (grams !== null) return `${grams.toLocaleString('en-US', { maximumFractionDigits: 2 })} g`;
  return `${Number(a.units).toLocaleString('en-US')} units`;
};

export const AiVaultBasket = ({ vault }) => {
  const { data: regime } = useAiRegime(vault.slug);
  const { data: mandate } = useAiMandate(vault.slug);
  const tolerance = mandate?.rules?.find(r => r.type === 'regime')?.tolerancePct;

  if (!vault.assets?.length) {
    return <p className="p-4 text-sm text-dark-100">Live prices are not available right now.</p>;
  }

  const targetOf = a =>
    regime?.targetWeights ? (regime.targetWeights[a.id] ?? 0) : vault.kind === 'single' ? regime?.targetAssetPct : null;
  const showTargets = vault.assets.every(a => targetOf(a) != null);

  const assets = vault.assets.map(a => {
    const info = assetInfo(a);
    const actualBps = bps(a.weightPct);
    const targetBps = showTargets ? bps(targetOf(a)) : actualBps;
    return {
      assetAddress: a.id,
      symbol: info.symbol,
      name: `${price(a.priceUsd)}${a.feedUnit === 'troy ounce' ? ' / oz' : ''}`,
      image: info.image,
      inBasket: true,
      actualBps,
      targetBps,
      driftBps: actualBps - targetBps,
      valueUsd: a.valueUsd,
      holding: holdingText(a),
    };
  });
  const sum = key => assets.reduce((n, a) => n + a[key], 0);

  return (
    <VaultIndexAllocationView
      title="Basket"
      info="Prices come from Pyth. The target is what the vault's rules ask for right now; the AI moves toward it one trade at a time."
      cash={{ label: 'USDCx', name: 'USDCx', symbol: 'Cash for redeems' }}
      driftInfo={
        tolerance
          ? `How far an asset is from its target. A trade is due when an asset is more than ${tolerance}% off; USDCx follows from those trades.`
          : 'How far an asset is from its target.'
      }
      showTargets={showTargets}
      showSchedule={false}
      config={{
        targets: assets.map(a => ({ ...a, weightBps: a.targetBps })),
        reserveBps: 10000 - sum('targetBps'),
      }}
      portfolio={{
        assets,
        reserve: {
          actualBps: 10000 - sum('actualBps'),
          targetBps: 10000 - sum('targetBps'),
          valueUsd: Number(vault.usdcxHeld) / 1e6,
        },
      }}
      formatValue={formatValue}
    />
  );
};
