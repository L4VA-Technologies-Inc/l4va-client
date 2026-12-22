import { useQueryClient } from '@tanstack/react-query';

import { PilotTradePanel } from '@/components/pilot/PilotTradePanel';

// Side panel of an AI vault (archetype ai_liquid) on /vaults/:id: NAV, VT price, USDCx for
// redeems and buy / redeem with USDCx, in place of the phase countdown and Contribute.

const usd = n =>
  Number(n).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: n < 1 ? 6 : 2 });

const ago = ms => {
  const s = Math.max(0, Math.round((Date.now() - ms) / 1000));
  return s < 60 ? `${s}s ago` : `${Math.round(s / 60)} min ago`;
};

const Row = ({ label, value, hint }) => (
  <div className="flex items-baseline justify-between gap-3">
    <span className="text-sm text-dark-100">{label}</span>
    <span className="text-right">
      <span className="font-semibold text-white">{value}</span>
      {hint && <span className="block text-xs text-dark-100">{hint}</span>}
    </span>
  </div>
);

const Banner = ({ tone, children }) => {
  const tones = {
    yellow: 'border-yellow-600/40 bg-yellow-600/10 text-yellow-200',
    red: 'border-red-600/40 bg-red-600/10 text-red-200',
    grey: 'border-steel-750 bg-steel-850 text-dark-100',
  };
  return <div className={`rounded-lg border p-3 text-sm ${tones[tone]}`}>{children}</div>;
};

export const AiVaultPanel = ({ vault }) => {
  const queryClient = useQueryClient();
  const ai = vault.aiVault;
  if (!ai) {
    return <Banner tone="grey">This AI vault is not connected to its engine yet.</Banner>;
  }

  const paused = Number(ai.pausedUntil) > Date.now();
  const retired = ai.status === 'retired';
  const closedAssets = ai.assets
    .filter(a => a.marketSession && a.marketSession.toLowerCase() !== 'regular')
    .map(a => a.label);
  const unavailable = !!ai.error || paused || !ai.marketOpen;
  // The trade panel estimates from NAV, supply and fee.
  const tradeVault = { navUsd: ai.navUsd, state: { vtSupply: ai.vtSupply, feeBps: ai.feeBps } };

  return (
    <div className="space-y-4">
      <div className="space-y-2 rounded-lg border border-steel-750 bg-steel-900 p-4">
        <Row label="Net asset value" value={usd(ai.navUsd)} hint={`Powered by Pyth · ${ago(ai.priceTimestampMs)}`} />
        <Row label="Vault token price" value={usd(ai.vtPriceUsd)} />
        <Row
          label="USDCx for redeems"
          value={usd(Number(ai.usdcxHeld) / 1e6)}
          hint={`${ai.stablePct.toFixed(1)}% of NAV`}
        />
        <Row label="Fee" value={`${(ai.feeBps / 100).toFixed(2)}%`} hint="on each buy and redeem" />
      </div>

      {ai.error && <Banner tone="yellow">Live prices are not available right now. Trading resumes with them.</Banner>}
      {retired && <Banner tone="grey">This vault is retired: buying is closed, redeeming stays open.</Banner>}
      {!ai.error && !ai.marketOpen && (
        <Banner tone="yellow">
          The market of {closedAssets.length ? closedAssets.join(', ') : 'a vault asset'} is closed. Buying and
          redeeming reopen when it trades again.
        </Banner>
      )}
      {paused && (
        <Banner tone="red">
          The vault is paused until {new Date(Number(ai.pausedUntil)).toLocaleString()} (a pause lasts at most 7 days).
        </Banner>
      )}

      <PilotTradePanel
        slug={ai.slug}
        vault={tradeVault}
        layout="stack"
        buyDisabled={unavailable || retired}
        redeemDisabled={unavailable}
        onConfirmed={() => queryClient.invalidateQueries({ queryKey: ['vault', vault.id] })}
      />
    </div>
  );
};
