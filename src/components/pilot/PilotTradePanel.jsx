import { useMemo, useState } from 'react';
import { useWallet } from '@ada-anvil/weld/react';
import { ExternalLink } from 'lucide-react';
import toast from 'react-hot-toast';

import { Spinner } from '@/components/Spinner';
import {
  SWAP_CARD_CLASS,
  SWAP_INPUT_CLASS,
  SwapBox,
  SwapDetailRow,
  SwapHeader,
  SwapInputRow,
  SwapSideTabs,
  SwapSubmitButton,
  SwapTokenPill,
} from '@/components/swap/SwapPanelUi';
import { useCurrency } from '@/hooks/useCurrency';
import { useNetwork } from '@/hooks/useNetwork';
import { USDCX_DECIMALS, VT_DECIMALS, fromBaseUnits, toBaseUnits, usePilotTrade } from '@/hooks/usePilotVault';
import { useAuth } from '@/lib/auth/auth';
import { useModalControls } from '@/lib/modals/modal.context';

// Buy / redeem of a Catalyst pilot (AI) vault: user-signed txs priced on chain by Pyth.
// Used by /pilot/:slug and by the regular vault page (/vaults/:id) of AI vaults.

const ZERO = BigInt(0);

const usd = n =>
  Number(n).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: n < 1 ? 6 : 2 });

const amountText = n => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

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

const STATUS_TEXT = {
  building: 'Preparing…',
  signing: 'Confirm in your wallet…',
  submitting: 'Sending…',
  confirming: 'Waiting for the network…',
};

const SIDES = ['buy', 'redeem'];

/** One card with a Buy / Redeem switch, in the look of the Robinhood swap panel. */
const TradeCard = ({ vault, symbol, status, buyDisabled, redeemDisabled, onBuy, onRedeem }) => {
  const { openModal } = useModalControls();
  const isConnected = useWallet('isConnected').isConnected;
  const { isAuthenticated } = useAuth();
  const { isRobinHood, updateNetwork } = useNetwork();
  const { currency, updateCurrency } = useCurrency();
  const [side, setSide] = useState('buy');
  const [value, setValue] = useState('');
  const isBuy = side === 'buy';
  const busy = status !== 'idle';
  const disabled = isBuy ? buyDisabled : redeemDisabled;
  const amount = toBaseUnits(value, isBuy ? USDCX_DECIMALS : VT_DECIMALS);
  const invalid = value !== '' && amount === null;
  const feeRate = Number(vault.state.feeBps) / 10000;
  const supply = Number(vault.state.vtSupply);

  // Indicative, from the last NAV; the exact figures are fixed when the transaction is built.
  const n = amount ? Number(amount) : 0;
  const gross = isBuy ? n / 1e6 : supply > 0 ? (n / supply) * vault.navUsd : 0;
  const fee = gross * feeRate;
  const vtOut = isBuy && vault.navUsd > 0 ? Math.floor((gross / vault.navUsd) * supply) : 0;
  const receive = isBuy ? fromBaseUnits(vtOut, VT_DECIMALS, 4) : amountText(gross - fee);
  const tooMuch = !isBuy && gross > vault.redeemableUsd;

  // These vaults live on Cardano, while the login offers wallets of the network chosen in the header.
  const connectWallet = () => {
    if (isRobinHood) {
      if (isAuthenticated) {
        toast.error('Disconnect your Robinhood wallet first: this vault is on Cardano');
        return;
      }
      updateNetwork('cardano');
      if (currency === 'eth') updateCurrency('ada');
    }
    openModal('LoginModal');
  };

  const buttonText = disabled
    ? `${isBuy ? 'Buy' : 'Redeem'} is not available now`
    : !isConnected
      ? `Connect wallet to ${side}`
      : invalid
        ? 'Check the amount'
        : tooMuch
          ? 'Not enough USDCx in the vault'
          : `${isBuy ? 'Buy' : 'Redeem'} ${symbol}`;

  return (
    <form
      className={SWAP_CARD_CLASS}
      onSubmit={e => {
        e.preventDefault();
        if (busy || disabled) return;
        if (!isConnected) {
          connectWallet();
          return;
        }
        if (!n || tooMuch) return;
        (isBuy ? onBuy : onRedeem)(amount).then(r => r && setValue(''));
      }}
    >
      <SwapHeader source="Pyth · Cardano" />
      <SwapSideTabs
        sides={SIDES}
        side={side}
        // The form keeps its amount while a transaction is in progress.
        disabled={busy}
        onChange={next => {
          setSide(next);
          setValue('');
        }}
      />

      <SwapBox>
        <div className="text-[11px] text-dark-100">You pay</div>
        <SwapInputRow>
          <input
            aria-invalid={invalid}
            aria-label={isBuy ? 'USDCx to pay' : `${symbol} to redeem`}
            autoComplete="off"
            className={SWAP_INPUT_CLASS}
            disabled={disabled || busy}
            inputMode="decimal"
            placeholder="0.0"
            value={value}
            onChange={e => setValue(e.target.value)}
          />
          <SwapTokenPill>{isBuy ? 'USDCx' : symbol}</SwapTokenPill>
        </SwapInputRow>
      </SwapBox>

      <SwapBox>
        <div className="text-[11px] text-dark-100">You receive (est.)</div>
        <div className="flex items-center gap-2">
          <output className="flex-1 truncate text-xl text-white font-medium tabular-nums min-w-0">
            {n ? receive : '—'}
          </output>
          <SwapTokenPill>{isBuy ? symbol : 'USDCx'}</SwapTokenPill>
        </div>
        <SwapDetailRow
          label={`Fee (${(feeRate * 100).toFixed(2)}%)`}
          value={n ? `${amountText(fee)} USDCx${isBuy ? ' on top' : ''}` : '—'}
        />
        {!isBuy && <SwapDetailRow label="Available now" value={`${amountText(vault.redeemableUsd)} USDCx`} />}
      </SwapBox>

      <SwapSubmitButton
        busy={busy}
        busyText={STATUS_TEXT[status] ?? 'Working…'}
        disabled={busy || disabled || (isConnected && (!n || tooMuch))}
        type="submit"
      >
        {buttonText}
      </SwapSubmitButton>
    </form>
  );
};

/**
 * `slug`: pilot vault key. `vault`: { navUsd, state: { vtSupply, feeBps } } for the estimate.
 * `layout`: 'grid' (two forms, pilot page) or 'card' (one card with a switch, side panel of the
 * vault page; it also needs vault.redeemableUsd and `symbol`, the vault token ticker).
 */
export const PilotTradePanel = ({ slug, vault, buyDisabled, redeemDisabled, layout = 'grid', symbol, onConfirmed }) => {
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
      {layout === 'card' ? (
        <TradeCard
          buyDisabled={buyDisabled}
          redeemDisabled={redeemDisabled}
          status={status}
          symbol={symbol}
          vault={vault}
          onBuy={a => buy(a).then(onDone)}
          onRedeem={a => redeem(a).then(onDone)}
        />
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
          <TradeForm kind="buy" vault={vault} busy={busy} disabled={buyDisabled} onSubmit={a => buy(a).then(onDone)} />
          <TradeForm
            kind="redeem"
            vault={vault}
            busy={busy}
            disabled={redeemDisabled}
            onSubmit={a => redeem(a).then(onDone)}
          />
        </div>
      )}
      {tx && (
        <div
          className={`${layout === 'card' ? '' : 'mt-6'} flex flex-wrap items-center gap-3 rounded-xl border border-steel-750 bg-steel-850 p-4 text-sm`}
        >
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
