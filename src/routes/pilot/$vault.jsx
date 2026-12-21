import { Link, createFileRoute } from '@tanstack/react-router';
import { useMemo, useState } from 'react';
import { ExternalLink } from 'lucide-react';

import { BasketComposition } from '@/components/pilot/BasketComposition';
import { PilotGovernance } from '@/components/pilot/PilotGovernance';
import { assetAmount } from '@/components/pilot/aiGovernanceFormat';
import { Spinner } from '@/components/Spinner';
import {
  USDCX_DECIMALS,
  VT_DECIMALS,
  fromBaseUnits,
  toBaseUnits,
  usePilotTrade,
  usePilotVault,
} from '@/hooks/usePilotVault';

// Catalyst pilot: one vault of the factory (one asset or a basket + USDCx), priced on chain by Pyth Pro.
// Unlisted while in testing: reachable only by URL.

const ZERO = BigInt(0);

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

const TradeForm = ({ kind, vault, onSubmit, busy, disabled }) => {
  const [value, setValue] = useState('');
  const decimals = kind === 'buy' ? USDCX_DECIMALS : VT_DECIMALS;
  const amount = toBaseUnits(value, decimals);

  // Indicative quote from the last NAV; the exact figure is fixed when the tx is built.
  const estimate = useMemo(() => {
    if (!amount || !vault) return null;
    const supply = Number(vault.state.vtSupply);
    const fee = Number(vault.state.feeBps) / 10000;
    if (kind === 'buy') {
      const vt = (Number(amount) / 10 ** USDCX_DECIMALS / vault.navUsd) * supply;
      return `≈ ${fromBaseUnits(Math.floor(vt), VT_DECIMALS, 4)} VT, fee ${usd((Number(amount) / 1e6) * fee)}`;
    }
    const gross = (Number(amount) / supply) * vault.navUsd;
    return `≈ ${usd(gross * (1 - fee))} USDCx after ${(fee * 100).toFixed(2)}% fee`;
  }, [amount, vault, kind]);

  return (
    <form
      className="flex flex-col gap-3 rounded-xl border border-steel-750 bg-steel-850 p-5"
      onSubmit={e => {
        e.preventDefault();
        if (amount && amount > ZERO) onSubmit(amount).then(r => r && setValue(''));
      }}
    >
      <h3 className="text-lg font-semibold text-white">{kind === 'buy' ? 'Buy with USDCx' : 'Redeem for USDCx'}</h3>
      <label className="text-sm text-dark-100" htmlFor={`pilot-${kind}`}>
        {kind === 'buy' ? 'USDCx amount' : 'Vault tokens to redeem'}
      </label>
      <input
        id={`pilot-${kind}`}
        inputMode="decimal"
        autoComplete="off"
        className="rounded-lg border border-steel-750 bg-steel-900 px-3 py-2 text-white outline-none focus:border-orange-500"
        placeholder="0.00"
        value={value}
        onChange={e => setValue(e.target.value)}
        disabled={disabled}
      />
      <div className="min-h-5 text-xs text-dark-100">{value && !amount ? 'Invalid amount' : estimate}</div>
      <button
        type="submit"
        disabled={disabled || busy || !amount || amount <= ZERO}
        className="rounded-lg bg-orange-500 px-4 py-2 font-semibold text-white transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {busy ? 'Working…' : kind === 'buy' ? 'Buy' : 'Redeem'}
      </button>
    </form>
  );
};

function PilotVaultPage() {
  const { vault: slug } = Route.useParams();
  const { data: vault, isLoading, error } = usePilotVault(slug);
  const { status, tx, buy, redeem, retry } = usePilotTrade(slug);

  if (isLoading) {
    return (
      <div className="flex justify-center py-20">
        <Spinner />
      </div>
    );
  }

  const isBasket = vault?.kind === 'basket';
  // Missing session = unknown: the contract refuses it too. Baskets: the API checks every asset.
  const session = (vault?.marketSession ?? '').toLowerCase();
  const closed = !!vault && (isBasket ? !vault.marketOpen : !session || session === 'closed');
  const pausedUntil = Number(vault?.state?.pausedUntil ?? 0);
  const paused = pausedUntil > Date.now();
  const retired = vault?.status === 'retired';
  const unavailable = !vault || paused || closed;
  const busy = status !== 'idle';
  // Clear the form only once the tx is in a block.
  const onDone = r => (r?.state === 'confirmed' ? r : null);
  const txUrl = hash =>
    `https://${import.meta.env.VITE_CARDANO_NETWORK === 'mainnet' ? '' : 'preprod.'}cardanoscan.io/transaction/${hash}`;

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

          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
            <TradeForm
              kind="buy"
              vault={vault}
              busy={busy}
              disabled={unavailable || retired}
              onSubmit={a => buy(a).then(onDone)}
            />
            <TradeForm
              kind="redeem"
              vault={vault}
              busy={busy}
              disabled={unavailable}
              onSubmit={a => redeem(a).then(onDone)}
            />
          </div>

          {tx && (
            <div className="mt-6 flex flex-wrap items-center gap-3 rounded-xl border border-steel-750 bg-steel-850 p-4 text-sm">
              {tx.state === 'pending' && (
                <>
                  <Spinner />
                  <span className="text-dark-100">
                    {tx.kind === 'buy' ? 'Purchase' : 'Redeem'} submitted, waiting for a block…
                  </span>
                </>
              )}
              {tx.state === 'confirmed' && (
                <span className="text-green-400">{tx.kind === 'buy' ? 'Purchase' : 'Redeem'} confirmed.</span>
              )}
              {tx.state === 'expired' && (
                <>
                  <span className="text-yellow-200">
                    The transaction expired before it reached a block (the price is only valid for a short time).
                    Nothing was charged.
                  </span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={retry}
                    className="rounded-lg bg-orange-500 px-3 py-1.5 font-semibold text-white hover:bg-orange-600 disabled:opacity-50"
                  >
                    Try again with a new price
                  </button>
                </>
              )}
              <a
                className="inline-flex items-center gap-1 text-orange-400 hover:underline"
                href={txUrl(tx.txHash)}
                target="_blank"
                rel="noreferrer"
              >
                View transaction <ExternalLink size={14} />
              </a>
            </div>
          )}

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
