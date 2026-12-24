import { Link, Navigate, createFileRoute } from '@tanstack/react-router';

import { BasketComposition } from '@/components/pilot/BasketComposition';
import { PilotGovernance } from '@/components/pilot/PilotGovernance';
import { PilotTradePanel } from '@/components/pilot/PilotTradePanel';
import { assetAmount } from '@/components/pilot/aiGovernanceFormat';
import { Spinner } from '@/components/Spinner';
import { USDCX_DECIMALS, VT_DECIMALS, fromBaseUnits, usePilotVault } from '@/hooks/usePilotVault';

// Catalyst pilot: one vault of the factory (one asset or a basket + USDCx), priced on chain by Pyth Pro.
// Unlisted while in testing: reachable only by URL.

const usd = n =>
  Number(n).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: n < 1 ? 6 : 2 });

const ago = ms => {
  const s = Math.max(0, Math.round((Date.now() - ms) / 1000));
  return s < 60 ? `${s}s ago` : `${Math.round(s / 60)} min ago`;
};

const Stat = ({ label, value, hint }) => (
  <div className="rounded-xl border border-steel-750 bg-steel-850 p-4">
    <div className="text-xs uppercase tracking-wide text-dark-100">{label}</div>
    <div className="mt-1 text-xl font-semibold text-white">{value}</div>
    {hint && <div className="mt-1 text-xs text-dark-100">{hint}</div>}
  </div>
);

function PilotVaultPage() {
  const { vault: slug } = Route.useParams();
  const { data: vault, isLoading, error } = usePilotVault(slug);

  if (isLoading) {
    return (
      <div className="flex justify-center py-20">
        <Spinner />
      </div>
    );
  }

  // AI vaults with a regular vault page live at /vaults/:id (?pilot=1 keeps this page for testing).
  const keepPilotPage = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('pilot');
  if (vault?.vaultId && !keepPilotPage) {
    return <Navigate replace to="/vaults/$id" params={{ id: vault.vaultId }} />;
  }

  const isBasket = vault?.kind === 'basket';
  // Missing session = unknown: the contract refuses it too. Baskets: the API checks every asset.
  const session = (vault?.marketSession ?? '').toLowerCase();
  const closed = !!vault && (isBasket ? !vault.marketOpen : !session || session === 'closed');
  const pausedUntil = Number(vault?.state?.pausedUntil ?? 0);
  const paused = pausedUntil > Date.now();
  const retired = vault?.status === 'retired';
  const unavailable = !vault || paused || closed;
  return (
    <div className="container mx-auto max-w-5xl px-4 py-10">
      <div className="mb-8">
        <Link to="/pilot" className="text-xs uppercase tracking-wide text-orange-500 hover:underline">
          ← Catalyst pilot vaults
        </Link>
        <h1 className="mt-1 text-3xl font-bold text-white">{vault?.name ?? 'Vault'}</h1>
        <p className="mt-2 max-w-2xl text-dark-100">
          Buy or redeem vault tokens with USDCx at the vault&apos;s net asset value.{' '}
          {isBasket
            ? `The vault holds a basket (${vault.assets.map(a => a.label).join(', ')}) and USDCx; every asset price is read on chain from Pyth Pro in the same transaction.`
            : `The ${vault?.assetLabel ?? 'asset'} price is read on chain from Pyth Pro in the same transaction.`}
        </p>
      </div>

      {error || !vault ? (
        <div className="rounded-xl border border-steel-750 bg-steel-850 p-6 text-dark-100">
          This vault is not available right now. {error?.response?.data?.message ?? ''}
        </div>
      ) : (
        <>
          {retired && (
            <div className="mb-6 rounded-xl border border-steel-750 bg-steel-850 p-4 text-sm text-dark-100">
              This vault is retired: buying is closed, redeeming stays open.
            </div>
          )}
          {closed && (
            <div className="mb-6 rounded-xl border border-yellow-600/40 bg-yellow-600/10 p-4 text-sm text-yellow-200">
              {isBasket
                ? `The market of a basket asset (${vault.assets
                    .filter(a => a.marketSession && a.marketSession.toLowerCase() !== 'regular')
                    .map(a => a.label)
                    .join(', ')}) is closed. Buying and redeeming reopen when it trades again.`
                : `The ${vault.assetLabel} market is closed. Buying and redeeming reopen when it trades again.`}
            </div>
          )}
          {paused && (
            <div className="mb-6 rounded-xl border border-red-600/40 bg-red-600/10 p-4 text-sm text-red-200">
              The vault is paused until {new Date(pausedUntil).toLocaleString()} (a pause lasts at most 7 days).
              {vault.state.approver && ' You can still redeem for all assets.'}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
            {isBasket ? (
              <Stat
                label="Basket"
                value={`${vault.assets.length} assets`}
                hint={`Powered by Pyth · ${ago(vault.priceTimestampMs)}`}
              />
            ) : (
              <Stat
                label={`${vault.assetLabel} / USD`}
                value={usd(vault.priceUsd)}
                hint={`Powered by Pyth · ${ago(vault.priceTimestampMs)}`}
              />
            )}
            <Stat
              label="Net asset value"
              value={usd(vault.navUsd)}
              hint={
                isBasket
                  ? `${vault.assets.map(a => a.label).join(' + ')} + USDCx`
                  : vault.holdsAda
                    ? `${assetAmount(vault.rwaUnits, vault.assetLabel, true)} + USDCx`
                    : `${vault.rwaUnits} tokens of ${vault.assetLabel} + USDCx`
              }
            />
            <Stat
              label="Vault token price"
              value={usd(vault.vtPriceUsd * 10 ** VT_DECIMALS)}
              hint={`${fromBaseUnits(vault.state.vtSupply, VT_DECIMALS)} VT outstanding`}
            />
            <Stat
              label="USDCx available"
              value={usd(Number(vault.usdcxHeld) / 10 ** USDCX_DECIMALS)}
              hint="Redeems are paid from this balance"
            />
          </div>

          {isBasket && <BasketComposition vault={vault} />}

          <div className={vault.state.approver ? 'mt-8 max-w-md space-y-4' : ''}>
            <PilotTradePanel
              slug={slug}
              vault={{ ...vault, redeemableUsd: Number(vault.usdcxHeld) / 10 ** USDCX_DECIMALS }}
              buyDisabled={unavailable || retired}
              redeemDisabled={unavailable}
              // Vaults that also pay in assets need the card: the two-form grid has no choice of payout.
              layout={vault.state.approver ? 'card' : 'grid'}
              symbol="VT"
              inKind={vault.state.approver ? { assets: vault.assets, usdcxHeld: vault.usdcxHeld } : null}
            />
          </div>

          <PilotGovernance vault={vault} />

          <p className="mt-10 text-xs text-dark-100">
            Fee {Number(vault.state.feeBps) / 100}% on each buy and redeem. Prices update every few seconds; the final
            amount is fixed by the price in your transaction. Vault script {vault.scriptHash.slice(0, 10)}…
          </p>
        </>
      )}
    </div>
  );
}

export const Route = createFileRoute('/pilot/$vault')({
  component: PilotVaultPage,
});
