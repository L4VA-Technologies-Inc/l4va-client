import { useQueryClient } from '@tanstack/react-query';

import { PilotTradePanel } from '@/components/pilot/PilotTradePanel';

// Side panel of an AI vault (archetype ai_liquid) on /vaults/:id: buy / redeem with USDCx, in place
// of the phase countdown and Contribute. NAV and token price are in the page header already.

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
  const tradeVault = {
    navUsd: ai.navUsd,
    redeemableUsd: Number(ai.usdcxHeld) / 1e6,
    state: { vtSupply: ai.vtSupply, feeBps: ai.feeBps },
  };

  return (
    <div className="space-y-4">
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
          {ai.canRedeemInKind && ' You can still redeem for all assets.'}
        </Banner>
      )}

      <PilotTradePanel
        slug={ai.slug}
        vault={tradeVault}
        layout="card"
        symbol={vault.vaultTokenTicker || 'VT'}
        buyDisabled={unavailable || retired}
        redeemDisabled={unavailable}
        inKind={ai.canRedeemInKind ? { assets: ai.assets, usdcxHeld: ai.usdcxHeld } : null}
        onConfirmed={() => queryClient.invalidateQueries({ queryKey: ['vault', vault.id] })}
      />
    </div>
  );
};
