import { useMemo, useState } from 'react';
import { ExternalLink } from 'lucide-react';

import { Spinner } from '@/components/Spinner';
import { USDCX_DECIMALS, VT_DECIMALS, fromBaseUnits, toBaseUnits, usePilotTrade } from '@/hooks/usePilotVault';

// Buy / redeem of a Catalyst pilot (AI) vault: user-signed txs priced on chain by Pyth.
// Used by /pilot/:slug and by the regular vault page (/vaults/:id) of AI vaults.

const ZERO = BigInt(0);

const usd = n =>
  Number(n).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: n < 1 ? 6 : 2 });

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

/**
 * `slug`: pilot vault key. `vault`: { navUsd, state: { vtSupply, feeBps } } for the estimate.
 * `layout`: 'grid' (two columns, pilot page) or 'stack' (side panel of the vault page).
 */
export const PilotTradePanel = ({ slug, vault, buyDisabled, redeemDisabled, layout = 'grid', onConfirmed }) => {
  const { status, tx, buy, redeem, retry } = usePilotTrade(slug);
  const busy = status !== 'idle';
  // Clear the form only once the tx is in a block.
  const onDone = r => {
    if (r?.state === 'confirmed') {
      onConfirmed?.();
      return r;
    }
    return null;
  };
  const txUrl = hash =>
    `https://${import.meta.env.VITE_CARDANO_NETWORK === 'mainnet' ? '' : 'preprod.'}cardanoscan.io/transaction/${hash}`;

  return (
    <>
      <div className={layout === 'grid' ? 'mt-8 grid grid-cols-1 gap-6 md:grid-cols-2' : 'flex flex-col gap-4'}>
        <TradeForm kind="buy" vault={vault} busy={busy} disabled={buyDisabled} onSubmit={a => buy(a).then(onDone)} />
        <TradeForm
          kind="redeem"
          vault={vault}
          busy={busy}
          disabled={redeemDisabled}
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
                The transaction expired before it reached a block (the price is only valid for a short time). Nothing
                was charged.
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
    </>
  );
};
