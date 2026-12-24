import { useEffect, useId, useMemo, useState } from 'react';
import { useWallet } from '@ada-anvil/weld/react';
import { CheckCircle2, ExternalLink, LoaderCircle } from 'lucide-react';
import toast from 'react-hot-toast';

import { assetInfo } from './aiGovernanceFormat';
import { IN_KIND_MIN_VT, inKindShares } from './inKindRedeem';

import { Spinner } from '@/components/Spinner';
import {
  SWAP_CARD_CLASS,
  SWAP_INPUT_CLASS,
  SwapBox,
  SwapDetailRow,
  SwapHeader,
  SwapInputRow,
  SwapSideTabs,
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
  signing: 'Sign in your wallet',
  submitting: 'Sending…',
  confirming: 'Confirming on Cardano…',
};

const TX_LABEL = { buy: 'Purchase', redeem: 'Redeem', redeemInKind: 'Redeem for the assets' };

const EXPIRED_TEXT = 'Not completed: the network was too slow. Your funds did not move.';

const txUrl = hash =>
  `https://${import.meta.env.VITE_CARDANO_NETWORK === 'mainnet' ? '' : 'preprod.'}cardanoscan.io/transaction/${hash}`;

/** Seconds left until `at` (ms), ticking; null when there is no deadline. */
const useSecondsLeft = at => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!at) return undefined;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [at]);
  return at ? Math.max(0, Math.ceil((at - now) / 1000)) : null;
};

/** Shows the whole progress of a trade, at the same size in every state. */
const TradeButton = ({ status, signBy, disabled, children }) => {
  const busy = status !== 'idle';
  const left = useSecondsLeft(status === 'signing' ? signBy : null);
  return (
    <button
      type="submit"
      aria-busy={busy}
      disabled={busy || disabled}
      className={`flex h-11 w-full items-center justify-center gap-2 rounded-xl border px-4 text-sm font-medium transition-colors ${
        busy
          ? 'cursor-progress border-steel-750 bg-steel-900 text-white'
          : 'border-transparent bg-orange-500 text-steel-950 hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50'
      }`}
    >
      {busy ? (
        <>
          <LoaderCircle aria-hidden="true" className="size-4 shrink-0 animate-spin text-orange-400" />
          <span>{STATUS_TEXT[status] ?? 'Working…'}</span>
          {/* A redeem for assets has 15 minutes to sign: count down only when it is urgent. */}
          {left !== null && left <= 60 && (
            <span aria-hidden="true" className="text-dark-100 tabular-nums">
              {left}s
            </span>
          )}
        </>
      ) : (
        children
      )}
    </button>
  );
};

/** One line under the button once the trade has ended. */
const TradeResult = ({ tx }) => (
  <div role="status" className="text-center text-xs empty:hidden">
    {tx?.state === 'confirmed' && (
      <span className="inline-flex flex-wrap items-center justify-center gap-1.5 text-green-400">
        <CheckCircle2 aria-hidden="true" size={14} />
        {TX_LABEL[tx.kind]} confirmed
        <a
          className="inline-flex items-center gap-1 text-dark-100 underline hover:text-white"
          href={txUrl(tx.txHash)}
          target="_blank"
          rel="noreferrer"
        >
          View transaction <ExternalLink aria-hidden="true" size={12} />
        </a>
      </span>
    )}
    {tx?.state === 'expired' && <span className="text-yellow-200">{EXPIRED_TEXT}</span>}
  </div>
);

const SIDES = ['buy', 'redeem'];

const AssetRow = ({ label, value }) => (
  <div className="flex justify-between gap-2 text-sm">
    <span className="text-dark-100">{label}</span>
    <span className="font-medium text-white tabular-nums">{value}</span>
  </div>
);

const RECEIVE = [
  { id: 'usdcx', label: 'USDCx' },
  { id: 'assets', label: 'All assets' },
];

/** Redeem only: be paid in USDCx, or with a share of every asset. */
const ReceiveChoice = ({ value, usdcxDisabled, disabled, onChange }) => {
  const name = useId();
  return (
    <fieldset className="flex items-center justify-between gap-2" disabled={disabled}>
      <legend className="float-left text-[11px] text-dark-100">Receive</legend>
      <div className="flex gap-1">
        {RECEIVE.map(o => {
          const off = o.id === 'usdcx' && usdcxDisabled;
          return (
            <label
              key={o.id}
              className="cursor-pointer rounded-full border border-steel-750 px-2.5 py-1 text-xs text-dark-100 transition-colors hover:text-white has-checked:border-orange-500 has-checked:text-orange-400 has-disabled:cursor-not-allowed has-disabled:opacity-60 has-focus-visible:outline-2 has-focus-visible:outline-orange-500"
            >
              <input
                type="radio"
                className="sr-only"
                name={name}
                value={o.id}
                checked={value === o.id}
                disabled={off}
                onChange={() => onChange(o.id)}
              />
              {o.label}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
};

/**
 * One card with a Buy / Redeem switch, in the look of the Robinhood swap panel. With `inKind` the
 * redeem side also pays in assets; that needs no price, so it is open when `redeemDisabled` is set.
 */
const TradeCard = ({
  vault,
  symbol,
  status,
  tx,
  signBy,
  buyDisabled,
  redeemDisabled,
  inKind,
  onBuy,
  onRedeem,
  onRedeemInKind,
  onEdit,
}) => {
  const { openModal } = useModalControls();
  const isConnected = useWallet('isConnected');
  const { isAuthenticated } = useAuth();
  const { isRobinHood, updateNetwork } = useNetwork();
  const { currency, updateCurrency } = useCurrency();
  const [side, setSide] = useState('buy');
  const [value, setValue] = useState('');
  const [receiveAs, setReceiveAs] = useState('usdcx');
  const isBuy = side === 'buy';
  const toAssets = !isBuy && !!inKind && (redeemDisabled || receiveAs === 'assets');
  const busy = status !== 'idle';
  const disabled = isBuy ? buyDisabled : redeemDisabled && !toAssets;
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
  const tooMuch = !isBuy && (toAssets ? supply > 0 && n > supply : gross > vault.redeemableUsd);
  const tooSmall = toAssets && n > 0 && amount < IN_KIND_MIN_VT;
  const shares = toAssets ? inKindShares(inKind, vault.state, amount) : null;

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
          ? toAssets
            ? 'More than all vault tokens'
            : 'Not enough USDCx in the vault'
          : tooSmall
            ? `Smallest redeem is 1 ${symbol}`
            : tx?.state === 'expired'
              ? toAssets
                ? 'Try again'
                : 'Try again with a new price'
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
        if (!n || tooMuch || tooSmall) return;
        (isBuy ? onBuy : toAssets ? onRedeemInKind : onRedeem)(amount).then(r => r && setValue(''));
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
          onEdit();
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
            onChange={e => {
              setValue(e.target.value);
              onEdit();
            }}
          />
          <SwapTokenPill>{isBuy ? 'USDCx' : symbol}</SwapTokenPill>
        </SwapInputRow>
      </SwapBox>

      <SwapBox>
        {!isBuy && inKind ? (
          <ReceiveChoice
            value={toAssets ? 'assets' : 'usdcx'}
            usdcxDisabled={redeemDisabled}
            disabled={busy}
            onChange={next => {
              setReceiveAs(next);
              onEdit();
            }}
          />
        ) : (
          <div className="text-[11px] text-dark-100">You receive (est.)</div>
        )}
        {toAssets ? (
          <>
            {(shares?.rows ?? inKind.assets.map(a => ({ id: a.id, label: assetInfo(a).symbol, text: '—' }))).map(x => (
              <AssetRow key={x.id} label={x.label} value={x.text} />
            ))}
            <AssetRow label="USDCx" value={shares ? fromBaseUnits(shares.usdcx, USDCX_DECIMALS) : '—'} />
            <SwapDetailRow label="Fee, stays in the vault" value={`${(feeRate * 100).toFixed(2)}%`} />
            {shares?.missing.length > 0 && (
              <p className="text-[11px] text-yellow-200">
                Too small for a whole unit of {shares.missing.join(', ')}: you would receive none of it.
              </p>
            )}
            <p className="text-[11px] text-dark-100">
              Your share of the vault. Works without a price, even when paused.
            </p>
          </>
        ) : (
          <>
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
          </>
        )}
      </SwapBox>

      <TradeButton status={status} signBy={signBy} disabled={disabled || (isConnected && (!n || tooMuch || tooSmall))}>
        {buttonText}
      </TradeButton>
      <TradeResult tx={tx} />
    </form>
  );
};

/**
 * `slug`: pilot vault key. `vault`: { navUsd, state: { vtSupply, feeBps } } for the estimate.
 * `layout`: 'grid' (two forms, pilot page) or 'card' (one card with a switch, side panel of the
 * vault page; it also needs vault.redeemableUsd and `symbol`, the vault token ticker).
 * `inKind`: { assets, usdcxHeld } when the vault can pay a share of every asset; not bound to
 * `redeemDisabled`, because it works while the vault is paused or a market is closed.
 */
export const PilotTradePanel = ({
  slug,
  vault,
  buyDisabled,
  redeemDisabled,
  layout = 'grid',
  symbol,
  inKind,
  onConfirmed,
}) => {
  const { status, tx, signBy, clearTx, buy, redeem, redeemInKind, retry } = usePilotTrade(slug);
  const busy = status !== 'idle';
  // Clear the form only once the tx is in a block.
  const onDone = r => {
    if (r?.state === 'confirmed') {
      onConfirmed?.();
      return r;
    }
    return null;
  };

  return (
    <>
      {layout === 'card' ? (
        <TradeCard
          buyDisabled={buyDisabled}
          redeemDisabled={redeemDisabled}
          signBy={signBy}
          status={status}
          tx={tx}
          onEdit={clearTx}
          symbol={symbol}
          vault={vault}
          onBuy={a => buy(a).then(onDone)}
          inKind={inKind}
          onRedeem={a => redeem(a).then(onDone)}
          onRedeemInKind={a => redeemInKind(a).then(onDone)}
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
      {tx && layout !== 'card' && (
        <div
          className={`mt-6 flex flex-wrap items-center gap-3 rounded-xl border border-steel-750 bg-steel-850 p-4 text-sm`}
        >
          {tx.state === 'pending' && (
            <>
              <Spinner />
              <span className="text-dark-100">{TX_LABEL[tx.kind]} submitted, waiting for a block…</span>
            </>
          )}
          {tx.state === 'confirmed' && <span className="text-green-400">{TX_LABEL[tx.kind]} confirmed.</span>}
          {tx.state === 'expired' && (
            <>
              <span className="text-yellow-200">{EXPIRED_TEXT}</span>
              <button
                type="button"
                disabled={busy}
                onClick={retry}
                className="rounded-lg bg-orange-500 px-3 py-1.5 font-semibold text-white hover:bg-orange-600 disabled:opacity-50"
              >
                {tx.kind === 'redeemInKind' ? 'Try again' : 'Try again with a new price'}
              </button>
            </>
          )}
          {tx.state !== 'expired' && (
            <a
              className="inline-flex items-center gap-1 text-orange-400 hover:underline"
              href={txUrl(tx.txHash)}
              target="_blank"
              rel="noreferrer"
            >
              View transaction <ExternalLink size={14} />
            </a>
          )}
        </div>
      )}
    </>
  );
};
