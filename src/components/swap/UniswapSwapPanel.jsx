import { useCallback, useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import toast from 'react-hot-toast';
import { erc20Abi, formatUnits, parseUnits } from 'viem';
import { useAccount, useBalance, useReadContract, useSendTransaction, useSignTypedData, useSwitchChain } from 'wagmi';
import { waitForTransactionReceipt } from 'wagmi/actions';
import { ArrowLeftRight } from 'lucide-react';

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
import { useAuth } from '@/lib/auth/auth';
import { useNativePrices } from '@/services/api/queries';
import { useModalControls } from '@/lib/modals/modal.context';
import { robinhoodUniswapChain, wagmiConfig } from '@/lib/evm/wagmi.config';
import { RewardsApiProvider } from '@/services/api/rewards';
import { UniswapApiProvider } from '@/services/api/uniswap';

const NATIVE_ETH = '0x0000000000000000000000000000000000000000';
const AMM_ROUTINGS = new Set(['CLASSIC', 'WRAP', 'UNWRAP', 'BRIDGE']);
const UX_ROUTINGS = new Set(['DUTCH_V2', 'DUTCH_V3', 'PRIORITY']);

const SLIPPAGE_OPTIONS = [
  { label: '0.5%', value: 0.5 },
  { label: '1%', value: 1 },
  { label: '3%', value: 3 },
];

function truncateAddr(addr) {
  if (!addr) return '';
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

function formatAmount(raw, decimals, maxFrac = 6) {
  if (raw == null) return '—';
  try {
    const n = Number(formatUnits(BigInt(raw), decimals));
    if (!Number.isFinite(n)) return '—';
    if (n === 0) return '0';
    if (n >= 1000) return n.toLocaleString(undefined, { maximumFractionDigits: 2 });
    return n.toLocaleString(undefined, { maximumFractionDigits: maxFrac });
  } catch {
    return '—';
  }
}

function apiErrorMessage(err) {
  const data = err?.response?.data;
  if (typeof data?.message === 'string') return data.message;
  if (typeof data?.message?.message === 'string') return data.message.message;
  if (typeof data?.detail === 'string') return data.detail;
  return err?.message || 'Swap failed';
}

// Defence in depth: the API only ever asks us to send an ERC-20 approve (to the
// token itself) or a swap through the Universal Router. Anything else is refused.
const PERMIT2_ADDRESS = '0x000000000022D473030F116dDEE9F6B43aC78BA3';
const UNIVERSAL_ROUTER_ADDRESS =
  import.meta.env.VITE_UNISWAP_UNIVERSAL_ROUTER || '0x8876789976dEcBfCbBbe364623C63652db8C0904';

function assertTxTarget(tx, allowed) {
  const to = String(tx?.to || '').toLowerCase();
  if (!allowed.some(a => a && a.toLowerCase() === to)) {
    throw new Error(`Refusing to send a transaction to an unexpected address (${tx?.to})`);
  }
}

/** Lowest output the swap can settle at with the chosen slippage (percent). */
function minAmountOut(amountOut, slippagePct) {
  if (amountOut == null) return null;
  try {
    const bps = BigInt(Math.round(slippagePct * 100));
    return (BigInt(amountOut) * (10000n - bps)) / 10000n;
  } catch {
    return null;
  }
}

function toTxRequest(tx, chainId) {
  if (!tx?.to || !tx?.data) {
    throw new Error('Invalid transaction payload from Uniswap API');
  }
  if (tx.data === '0x' || tx.data === '') {
    throw new Error('Transaction data is empty');
  }
  return {
    to: tx.to,
    data: tx.data,
    value: tx.value != null ? BigInt(tx.value) : 0n,
    // No gas limit from the API: its estimate (~126k) is for a plain ERC-20, but vault tokens
    // checkpoint balances on transfer and need ~370k on Robinhood, so the swap ran out of gas.
    // The wallet estimates against the real call instead.
    ...(tx.maxFeePerGas ? { maxFeePerGas: BigInt(tx.maxFeePerGas) } : {}),
    ...(tx.maxPriorityFeePerGas ? { maxPriorityFeePerGas: BigInt(tx.maxPriorityFeePerGas) } : {}),
    ...(tx.gasPrice && !tx.maxFeePerGas ? { gasPrice: BigInt(tx.gasPrice) } : {}),
    chainId: tx.chainId ?? chainId,
  };
}

/**
 * Robinhood retail swap panel via Uniswap Trading API
 * (quote → permit → /swap or /order → wallet broadcast).
 */
export function UniswapSwapPanel({
  tokenAddress,
  tokenSymbol = 'TOKEN',
  tokenDecimals: tokenDecimalsProp,
  tokenImage,
  disabledReason,
  // Token address still resolving: render the full panel (no layout jump) but keep it inert.
  loading = false,
  // Terminating vaults: content of an extra "redeem" tab, shown first. It works without a pool,
  // so the tabs stay usable even when swapping is locked.
  redeemContent = null,
}) {
  const locked = !!disabledReason || loading || !tokenAddress;
  const { openModal } = useModalControls();
  const { address, isConnected, chainId } = useAccount();
  const { isAuthenticated, user } = useAuth();
  // Same rule as the Cardano DexHunter widget: swapping needs a signed-in session, and
  // for EVM the session must belong to the connected wallet so the swap can be credited.
  const isSignedIn =
    isAuthenticated && isConnected && !!address && user?.address?.toLowerCase() === address.toLowerCase();
  const { switchChainAsync } = useSwitchChain();
  const { sendTransactionAsync } = useSendTransaction();
  const { signTypedDataAsync } = useSignTypedData();

  // buy = ETH→token, sell = token→ETH, redeem = `redeemContent` instead of the swap form
  const [side, setSide] = useState(redeemContent ? 'redeem' : 'buy');
  const isRedeem = side === 'redeem';
  const [amountIn, setAmountIn] = useState('');
  const [slippage, setSlippage] = useState(0.5);
  const [busy, setBusy] = useState(false);
  const [quotePreview, setQuotePreview] = useState(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [apiConfig, setApiConfig] = useState(null);
  // Buying can be typed in USD (as in the acquire modal); `amountIn` always stays the ETH amount sent.
  const [isUsdInput, setIsUsdInput] = useState(false);
  const [usdInput, setUsdInput] = useState('');
  const { data: nativePrices } = useNativePrices();
  const ethUsd = Number(nativePrices?.data?.ethUsd) || 0;
  const usdMode = side === 'buy' && isUsdInput && ethUsd > 0;

  /** Sets the ETH amount and keeps the USD field in step with it. */
  const setEthAmount = eth => {
    setAmountIn(eth);
    const num = Number(eth);
    setUsdInput(eth === '' || !ethUsd || !Number.isFinite(num) ? '' : (num * ethUsd).toFixed(2));
  };

  const onUsdChange = value => {
    setUsdInput(value);
    const usd = Number(value);
    // 8 decimals is well under a cent of ETH and keeps parseUnits happy.
    setAmountIn(value === '' || !Number.isFinite(usd) || !ethUsd ? '' : String(+(usd / ethUsd).toFixed(8)));
  };

  const token = tokenAddress;
  const tokenIn = side === 'buy' ? NATIVE_ETH : token;
  const tokenOut = side === 'buy' ? token : NATIVE_ETH;
  const targetChainId = apiConfig?.chainId || robinhoodUniswapChain.id;

  const { data: tokenDecimalsOnchain } = useReadContract({
    address: token,
    abi: erc20Abi,
    functionName: 'decimals',
    chainId: targetChainId,
    query: { enabled: Boolean(token) },
  });

  const decimalsIn = side === 'buy' ? 18 : Number(tokenDecimalsProp ?? tokenDecimalsOnchain ?? 18);
  const decimalsOut = side === 'buy' ? Number(tokenDecimalsProp ?? tokenDecimalsOnchain ?? 18) : 18;

  const { data: ethBalance } = useBalance({
    address,
    chainId: targetChainId,
    query: { enabled: Boolean(address) },
  });

  const { data: tokenBalance, refetch: refetchTokenBalance } = useReadContract({
    address: token,
    abi: erc20Abi,
    functionName: 'balanceOf',
    args: address ? [address] : undefined,
    chainId: targetChainId,
    query: { enabled: Boolean(address && token) },
  });

  const balanceRaw = side === 'buy' ? ethBalance?.value : tokenBalance;
  const balanceLabel = formatAmount(balanceRaw?.toString(), decimalsIn, 4);

  useEffect(() => {
    let cancelled = false;
    UniswapApiProvider.getConfig()
      .then(cfg => {
        if (!cancelled) setApiConfig(cfg);
      })
      .catch(() => {
        if (!cancelled) setApiConfig(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    setQuotePreview(null);
    const trimmed = amountIn.trim();
    if (locked || !trimmed || !address || !isConnected || Number(trimmed) <= 0) return undefined;

    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        setQuoteLoading(true);
        const amount = parseUnits(trimmed, decimalsIn).toString();
        const data = await UniswapApiProvider.quote({
          tokenIn,
          tokenOut,
          amount,
          swapper: address,
          type: 'EXACT_INPUT',
          slippageTolerance: slippage,
        });
        if (cancelled) return;
        const outAmount = data?.quote?.output?.amount;
        const feeOut = (data?.quote?.aggregatedOutputs || []).find(o => o.fee === 'INTEGRATOR');
        setQuotePreview({
          routing: data.routing,
          amountOut: outAmount,
          feeAmount: feeOut?.amount,
          requestId: data.requestId,
        });
      } catch (err) {
        if (!cancelled) {
          setQuotePreview(null);
          // Quiet during typing; only surface on submit
          console.warn('Uniswap quote preview failed', apiErrorMessage(err));
        }
      } finally {
        if (!cancelled) setQuoteLoading(false);
      }
    }, 450);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [amountIn, address, isConnected, tokenIn, tokenOut, decimalsIn, slippage, locked]);

  const ensureChain = useCallback(async () => {
    if (chainId === targetChainId) return;
    await switchChainAsync({ chainId: targetChainId });
  }, [chainId, switchChainAsync, targetChainId]);

  const onMax = () => {
    if (balanceRaw == null) return;
    // Leave a little ETH for gas when buying
    if (side === 'buy') {
      const leave = parseUnits('0.0005', 18);
      const usable = balanceRaw > leave ? balanceRaw - leave : 0n;
      setEthAmount(formatUnits(usable, 18));
      return;
    }
    setAmountIn(formatUnits(balanceRaw, decimalsIn));
  };

  const executeSwap = useCallback(async () => {
    if (!isSignedIn) {
      openModal('LoginModal');
      return;
    }

    const trimmed = amountIn.trim();
    if (!trimmed || Number(trimmed) <= 0) {
      toast.error('Enter an amount');
      return;
    }

    setBusy(true);
    try {
      await ensureChain();

      const amount = parseUnits(trimmed, decimalsIn).toString();
      const isNativeIn = tokenIn.toLowerCase() === NATIVE_ETH.toLowerCase();

      if (!isNativeIn) {
        const approval = await UniswapApiProvider.checkApproval({
          walletAddress: address,
          token: tokenIn,
          amount,
          tokenOut,
        });
        if (approval?.approval) {
          toast('Approve token spending…');
          // The approval is token.approve(Permit2): it must target the token being sold.
          assertTxTarget(approval.approval, [tokenIn, PERMIT2_ADDRESS]);
          const hash = await sendTransactionAsync(toTxRequest(approval.approval, targetChainId));
          await waitForTransactionReceipt(wagmiConfig, { hash, confirmations: 1, chainId: targetChainId });
        }
      }

      toast('Fetching Uniswap quote…');
      const quoteResponse = await UniswapApiProvider.quote({
        tokenIn,
        tokenOut,
        amount,
        swapper: address,
        type: 'EXACT_INPUT',
        slippageTolerance: slippage,
      });

      const { quote, permitData, routing } = quoteResponse;
      if (!quote || !routing) {
        throw new Error(quoteResponse?.detail || 'No quotes available');
      }

      let signature;
      if (permitData) {
        toast('Sign Permit2…');
        signature = await signTypedDataAsync({
          domain: permitData.domain,
          types: permitData.types,
          primaryType: Object.keys(permitData.types).find(k => k !== 'EIP712Domain') || 'PermitSingle',
          message: permitData.values,
        });
      }

      if (AMM_ROUTINGS.has(routing)) {
        toast('Building swap…');
        const swapBody = { quote, refreshGasPrice: true };
        if (permitData) {
          swapBody.permitData = permitData;
          swapBody.signature = signature;
        }
        const { swap } = await UniswapApiProvider.swap(swapBody);
        assertTxTarget(swap, [UNIVERSAL_ROUTER_ADDRESS]);
        toast('Confirm swap in wallet…');
        const hash = await sendTransactionAsync(toTxRequest(swap, targetChainId));
        const receipt = await waitForTransactionReceipt(wagmiConfig, {
          hash,
          confirmations: 1,
          chainId: targetChainId,
        });
        if (receipt.status !== 'success') throw new Error('Swap transaction reverted');
        refetchTokenBalance();
        toast.success(`Swap confirmed · ${truncateAddr(hash)}`);
        // The API verifies the swap on-chain and credits the logged-in wallet; failing to
        // record it must not surface as a failed swap.
        RewardsApiProvider.trackWidgetSwap({ chainType: 'robinhood', tx_hash: hash }).catch(error =>
          console.error('Failed to track widget swap:', error)
        );
      } else if (UX_ROUTINGS.has(routing)) {
        if (!signature) {
          throw new Error('UniswapX route requires a signature but none was returned');
        }
        toast('Submitting UniswapX order…');
        const order = await UniswapApiProvider.order({ quote, signature, routing });
        toast.success(`UniswapX order submitted · ${truncateAddr(order.orderId || '')}`);
      } else if (routing === 'CHAINED') {
        throw new Error('Cross-chain / chained swaps are not supported in this panel yet');
      } else {
        throw new Error(`Unsupported routing: ${routing}`);
      }

      setAmountIn('');
      setUsdInput('');
      setQuotePreview(null);
    } catch (err) {
      console.error(err);
      toast.error(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }, [
    address,
    amountIn,
    decimalsIn,
    ensureChain,
    isSignedIn,
    openModal,
    refetchTokenBalance,
    sendTransactionAsync,
    signTypedDataAsync,
    slippage,
    targetChainId,
    tokenIn,
    tokenOut,
  ]);

  const feeHint = useMemo(() => {
    if (apiConfig?.integratorFeeBips) {
      return `Includes ${(apiConfig.integratorFeeBips / 100).toFixed(2)}% L4VA fee`;
    }
    return null;
  }, [apiConfig]);

  const chainMismatch = isConnected && targetChainId && chainId != null && Number(chainId) !== Number(targetChainId);

  return (
    <div className={clsx(SWAP_CARD_CLASS, locked && !isRedeem && '[&_input]:cursor-not-allowed [&_input]:opacity-50')}>
      <SwapHeader
        title={isRedeem ? 'Redeem your share' : 'Swap'}
        source={isRedeem ? 'Vault closing' : 'Uniswap · RH'}
      />

      <SwapSideTabs
        sides={redeemContent ? ['redeem', 'buy', 'sell'] : ['buy', 'sell']}
        side={side}
        disabled={locked && !redeemContent}
        onChange={s => {
          setSide(s);
          setEthAmount('');
          setQuotePreview(null);
        }}
      />

      {/* Hidden rather than unmounted, so a pending redemption survives a tab switch. */}
      {redeemContent && <div className={clsx(!isRedeem && 'hidden')}>{redeemContent}</div>}

      {!isRedeem && (
        <>
          <SwapBox>
            <div className="flex items-center justify-between text-[11px] text-dark-100">
              <span>You pay</span>
              <button
                type="button"
                onClick={onMax}
                disabled={locked}
                className="hover:text-white transition-colors disabled:hover:text-dark-100 disabled:cursor-not-allowed"
              >
                Bal {balanceLabel} {side === 'buy' ? 'ETH' : tokenSymbol}
              </button>
            </div>
            <SwapInputRow>
              <input
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                placeholder="0.0"
                onWheel={e => e.currentTarget.blur()}
                value={usdMode ? usdInput : amountIn}
                disabled={locked}
                onChange={e => (usdMode ? onUsdChange(e.target.value) : setEthAmount(e.target.value))}
                className={SWAP_INPUT_CLASS}
              />
              {side === 'buy' && ethUsd > 0 ? (
                <SwapTokenPill
                  disabled={locked}
                  title={usdMode ? 'Enter the amount in ETH' : 'Enter the amount in USD'}
                  onClick={() => setIsUsdInput(prev => !prev)}
                >
                  {usdMode ? 'USD' : 'ETH'}
                  <ArrowLeftRight className="h-3 w-3 text-dark-100" />
                </SwapTokenPill>
              ) : (
                <SwapTokenPill image={side === 'sell' ? tokenImage : undefined}>
                  {side === 'buy' ? 'ETH' : tokenSymbol}
                </SwapTokenPill>
              )}
            </SwapInputRow>
            {side === 'buy' && ethUsd > 0 && Number(amountIn) > 0 && (
              <div className="text-[11px] text-dark-100 tabular-nums">
                ≈ {usdMode ? `${+Number(amountIn).toFixed(6)} ETH` : `$${(Number(amountIn) * ethUsd).toFixed(2)}`}
              </div>
            )}
          </SwapBox>

          <SwapBox>
            <div className="text-[11px] text-dark-100">You receive (est.)</div>
            <div className="flex items-center gap-2">
              <div className="flex-1 text-xl text-white font-medium tabular-nums min-w-0">
                {quoteLoading ? (
                  <div className="scale-50 origin-left">
                    <Spinner />
                  </div>
                ) : (
                  formatAmount(quotePreview?.amountOut, decimalsOut)
                )}
              </div>
              <SwapTokenPill image={side === 'buy' ? tokenImage : undefined}>
                {side === 'buy' ? tokenSymbol : 'ETH'}
              </SwapTokenPill>
            </div>
            {quotePreview?.amountOut && !quoteLoading && (
              <SwapDetailRow
                label={`Minimum received (${slippage}% slippage)`}
                value={`${formatAmount(minAmountOut(quotePreview.amountOut, slippage), decimalsOut)} ${side === 'buy' ? tokenSymbol : 'ETH'}`}
              />
            )}
            {quotePreview?.routing && (
              <div className="text-[11px] text-dark-100">
                Route · {quotePreview.routing}
                {feeHint ? ` · ${feeHint}` : ''}
              </div>
            )}
          </SwapBox>

          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] text-dark-100 mr-1">Slippage</span>
            {SLIPPAGE_OPTIONS.map(opt => (
              <button
                key={opt.value}
                type="button"
                disabled={locked}
                onClick={() => setSlippage(opt.value)}
                className={clsx(
                  'px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors',
                  slippage === opt.value ? 'bg-steel-750 text-orange-400' : 'text-dark-100 hover:text-white'
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {disabledReason && (
            <p className="text-[11px] text-amber-400 rounded-lg border border-amber-400/30 bg-amber-400/5 px-3 py-2">
              {disabledReason}
            </p>
          )}

          {!disabledReason && chainMismatch && (
            <p className="text-[11px] text-amber-400">
              Wallet is on chain {chainId}. Swap targets Robinhood {targetChainId} — you will be prompted to switch.
            </p>
          )}

          {!apiConfig?.apiConfigured && apiConfig != null && (
            <p className="text-[11px] text-rose-400">Uniswap API key is not configured on the server.</p>
          )}

          <SwapSubmitButton
            busy={busy || (loading && !disabledReason)}
            busyText={busy ? 'Swapping…' : 'Loading…'}
            disabled={locked || busy || (isSignedIn && (!amountIn || Number(amountIn) <= 0))}
            onClick={executeSwap}
          >
            {disabledReason
              ? 'Swap unavailable'
              : !isSignedIn
                ? 'Connect wallet to swap'
                : side === 'buy'
                  ? `Buy ${tokenSymbol}`
                  : `Sell ${tokenSymbol}`}
          </SwapSubmitButton>
        </>
      )}
    </div>
  );
}
