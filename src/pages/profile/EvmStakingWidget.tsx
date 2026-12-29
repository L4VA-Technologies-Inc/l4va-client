import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, RefreshCw } from 'lucide-react';
import { erc20Abi, formatUnits, parseUnits } from 'viem';
import { useAccount, useReadContract } from 'wagmi';

import { L4vaIcon } from '@/components/shared/L4vaIcon';
import { HoverHelp } from '@/components/shared/HoverHelp.jsx';
import PrimaryButton from '@/components/shared/PrimaryButton';
import SecondaryButton from '@/components/shared/SecondaryButton';
import { Button } from '@/components/ui/button';
import { useModalControls } from '@/lib/modals/modal.context';
import { robinhoodChain } from '@/lib/evm/wagmi.config';
import { cn } from '@/lib/utils';
import { useEvmStakeTransaction } from '@/hooks/useEvmStakeTransaction';
import { useEvmStakeConfig, useMyStakedBalance, StakedBoxItem } from '@/services/api/queries';
import {
  clampDecimalInput,
  formatDateTime as formatDateTimeUtil,
  formatNum,
  sumExactDecimals,
} from '@/utils/core.utils';

/** Display precision; amounts themselves are exact (parseUnits on the raw input). */
const DISPLAY_DECIMALS = 6;

/** Share of the wallet balance each shortcut fills in. */
const AMOUNT_SHORTCUTS = [25, 50, 75, 100] as const;
const SECONDS_PER_YEAR = 365 * 24 * 60 * 60;

type TabKey = 'stake' | 'positions';

const formatTokenInputValue = (raw: string) => {
  if (!raw) return '';
  if (raw === '.') return raw;
  if (raw.endsWith('.')) return `${formatNum(raw.slice(0, -1), DISPLAY_DECIMALS)}.`;
  return String(formatNum(raw, DISPLAY_DECIMALS));
};

const safeParseUnits = (raw: string, decimals: number): bigint => {
  try {
    return raw && raw !== '.' ? parseUnits(raw, decimals) : 0n;
  } catch {
    return 0n;
  }
};

/** Enough digits for the value to stay readable: small rewards need more of them. */
const formatReward = (value: number) => formatNum(value, value >= 1000 ? 0 : value >= 1 ? 2 : DISPLAY_DECIMALS);

/** Current time, ticking once a second while `active`. */
const useNow = (active: boolean) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [active]);
  return now;
};

type StatProps = {
  label: string;
  value: React.ReactNode;
  unit?: string;
  accent?: boolean;
  className?: string;
};

const Stat = ({ label, value, unit, accent = false, className }: StatProps) => (
  <div className={cn('min-w-0 px-4 py-3 sm:px-5 sm:py-4', className)}>
    <div className="text-[13px] text-dark-100">{label}</div>
    <div
      className={cn(
        'mt-1 truncate text-[20px] sm:text-[24px] font-semibold leading-tight',
        accent ? 'text-green-400' : 'text-white'
      )}
    >
      {value}
      {unit ? <span className="ml-1.5 text-[13px] font-normal text-dark-100">{unit}</span> : null}
    </div>
  </div>
);

type EvmStakingWidgetProps = {
  focusOnMount?: boolean;
};

/**
 * Robinhood staking (L4VAStaking) — the EVM counterpart of StakingWidget.
 * Each stake opens its own position, like a Cardano box; Unstake / Harvest /
 * Compound act on the selected positions straight from the wallet.
 */
export const EvmStakingWidget: React.FC<EvmStakingWidgetProps> = ({ focusOnMount = false }) => {
  const widgetRef = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<TabKey>('stake');
  const [amountRaw, setAmountRaw] = useState('');
  const [selected, setSelected] = useState<string[]>([]);

  const { openModal, updateModal } = useModalControls();
  const { address } = useAccount();

  const { data: config, isLoading: isConfigLoading } = useEvmStakeConfig();
  const token = useMemo(
    // Prefer the L4VA listing that is open for new stakes; a retired one stays listed for its open positions.
    () =>
      config?.tokens.find(t => t.type === 'L4VA' && t.enabled) ??
      config?.tokens.find(t => t.type === 'L4VA') ??
      config?.tokens.find(t => t.enabled),
    [config]
  );
  const symbol = token?.symbol ?? 'L4VA';
  const decimals = token?.decimals ?? 18;
  const maxBatch = config?.maxBatch ?? 25;
  const minStake = token ? BigInt(token.minStake) : 0n;
  const stakeFee = BigInt(config?.fees?.stakeFee ?? '0');
  const stakeFeeEth = stakeFee > 0n ? formatUnits(stakeFee, 18) : undefined;

  const {
    data: rawBalance,
    isLoading: isBalanceLoading,
    refetch: refetchBalance,
  } = useReadContract({
    address: token?.address,
    abi: erc20Abi,
    functionName: 'balanceOf',
    args: address ? [address] : undefined,
    chainId: robinhoodChain.id,
    query: { enabled: !!token && !!address },
  });
  const balance = (rawBalance as bigint | undefined) ?? 0n;

  const { stake, unstake, harvest, compound, emergencyUnstake, status, isProcessing } = useEvmStakeTransaction({
    stakingAddress: config?.stakingAddress ?? undefined,
  });
  const {
    data: stakedBoxes,
    isLoading: isBoxesLoading,
    isFetching: isBoxesFetching,
    dataUpdatedAt: boxesUpdatedAt,
    refetch: refetchBoxes,
  } = useMyStakedBalance();

  const openPositions: StakedBoxItem[] = useMemo(
    () => (stakedBoxes?.boxes ?? []).filter(b => !!b.positionId),
    [stakedBoxes]
  );

  // Rewards accrue linearly on chain, so between refetches they are extrapolated from the last response.
  const now = useNow(openPositions.length > 0);
  const positions: StakedBoxItem[] = useMemo(() => {
    const elapsedSeconds = Math.max(0, now - boxesUpdatedAt) / 1000;
    return openPositions.map(p => {
      const accrued = (p.stakedAmount * ((p.apy ?? 0) / 100) * elapsedSeconds) / SECONDS_PER_YEAR;
      return {
        ...p,
        estimatedReward: p.estimatedReward + accrued,
        estimatedPayout: p.estimatedPayout + accrued,
      };
    });
  }, [openPositions, boxesUpdatedAt, now]);

  const totalStaked = openPositions.reduce((sum, p) => sum + p.stakedAmount, 0);
  const totalReward = positions.reduce((sum, p) => sum + p.estimatedReward, 0);

  useEffect(() => {
    if (!focusOnMount) return;
    setTab('stake');
    const timer = setTimeout(() => {
      const element = widgetRef.current;
      if (!element) return;
      const offsetPosition = element.getBoundingClientRect().top + window.pageYOffset - 72 - 24;
      window.scrollTo({ top: offsetPosition, behavior: 'smooth' });
    }, 100);
    return () => clearTimeout(timer);
  }, [focusOnMount]);

  useEffect(() => {
    updateModal('StakingConfirmModal', { confirmStatus: status });
  }, [status, updateModal]);

  // Drop selections whose positions disappeared after a refetch.
  useEffect(() => {
    setSelected(prev => prev.filter(id => openPositions.some(p => p.positionId === id)));
  }, [openPositions]);

  const amount = useMemo(() => safeParseUnits(amountRaw, decimals), [amountRaw, decimals]);

  const stakeValidationMessage = useMemo(() => {
    if (amount === 0n) return '';
    if (amount < minStake) return `Minimum stake is ${formatNum(formatUnits(minStake, decimals), 2)} ${symbol}.`;
    if (amount > balance) return `Insufficient ${symbol} balance.`;
    return '';
  }, [amount, minStake, balance, decimals, symbol]);

  const canStake = !!token?.enabled && !isProcessing && amount > 0n && !stakeValidationMessage;

  const selectedTotals = useMemo(() => {
    const chosen = positions.filter(p => selected.includes(p.positionId!));
    if (!chosen.length) return [];
    return [
      {
        symbol,
        reward: sumExactDecimals(chosen.map(p => p.estimatedReward)),
        payout: sumExactDecimals(chosen.map(p => p.estimatedPayout)),
        principal: sumExactDecimals(chosen.map(p => p.stakedAmount)),
        maximumFractionDigits: DISPLAY_DECIMALS,
      },
    ];
  }, [positions, selected, symbol]);

  // The reward pool can't cover the selection: Unstake / Harvest / Compound
  // would revert, so offer the deposit-only exit instead.
  const reserveShort = useMemo(() => {
    if (!token || !selectedTotals[0]) return false;
    return safeParseUnits(String(selectedTotals[0].reward), decimals) > BigInt(token.rewardReserve);
  }, [token, selectedTotals, decimals]);

  const handleStake = () => {
    if (!canStake || !token) return;
    openModal('StakingConfirmModal', {
      action: 'stake',
      confirmStatus: status,
      tokens: [{ symbol, amount: Number(amountRaw) }],
      stakeFeeEth,
      stakeDescription: 'You are about to stake the following tokens. The stake opens a new on-chain position.',
      positionNoun: 'position',
      onConfirm: async () => {
        const hash = await stake({ token: token.address, amount, stakeFee });
        if (hash) {
          setAmountRaw('');
          refetchBalance();
        }
      },
    });
  };

  const openAction = (action: 'unstake' | 'harvest' | 'compound' | 'emergencyUnstake') => {
    const positionIds = [...selected];
    const send = { unstake, harvest, compound, emergencyUnstake }[action];
    openModal('StakingConfirmModal', {
      action,
      confirmStatus: status,
      selectedCount: positionIds.length,
      selectedTotals,
      positionNoun: 'position',
      onConfirm: async () => {
        const hash = await send({ positionIds });
        if (hash) {
          setSelected([]);
          refetchBalance();
        }
      },
    });
  };

  const toggle = (id: string) => {
    setSelected(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : prev.length >= maxBatch ? prev : [...prev, id]
    );
  };

  const handleReload = async () => {
    await Promise.all([refetchBalance(), refetchBoxes()]);
  };

  const selectableIds = openPositions.slice(0, maxBatch).map(p => p.positionId!);
  const allSelected = selectableIds.length > 0 && selected.length >= selectableIds.length;

  const apy = token?.apy ?? 0;
  const yearlyReward = (Number(formatUnits(amount, decimals)) * apy) / 100;
  const projection = [
    { label: 'Per day', value: yearlyReward / 365 },
    { label: 'Per month', value: yearlyReward / 12 },
    { label: 'Per year', value: yearlyReward },
  ];

  const stakeButtonLabel = isProcessing
    ? 'Processing…'
    : token && !token.enabled
      ? 'New stakes are paused'
      : amount === 0n
        ? 'Enter an amount'
        : `Stake ${formatNum(amountRaw, 2)} ${symbol}`;

  const balanceHuman = formatUnits(balance, decimals);
  const notConfigured = !isConfigLoading && (!config?.configured || !token);

  return (
    <div ref={widgetRef} className="flex w-full min-w-0">
      <div className="flex w-full min-w-0 flex-col rounded-2xl border border-steel-750 bg-steel-950 p-4 sm:p-6 shadow-[0_20px_60px_-30px_rgba(0,0,0,0.7)]">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <L4vaIcon className="size-10 shrink-0" aria-hidden="true" />
            <h2 className="text-[20px] font-semibold text-white">Stake {symbol}</h2>
            <div className="flex items-center">
              <HoverHelp
                hint={
                  'Each stake opens its own on-chain position.\n\n' +
                  'Actions (for selected positions):\n' +
                  '- Unstake: sends deposit + reward to your wallet.\n' +
                  '- Harvest: sends only reward to your wallet; deposit stays staked.\n' +
                  '- Compound: adds the reward to the deposit; nothing is sent to wallet.\n\n' +
                  'Harvest and Compound restart the position timer.'
                }
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={isProcessing || isBalanceLoading || isBoxesFetching}
                onClick={handleReload}
                title="Reload balances"
                aria-label="Reload balances"
                className="size-8 text-dark-100 hover:text-white hover:bg-steel-850"
              >
                <RefreshCw className={isBoxesFetching || isBalanceLoading ? 'animate-spin' : ''} />
              </Button>
            </div>
          </div>

          {notConfigured ? null : (
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-steel-900 p-1">
              {(
                [
                  ['stake', 'Stake'],
                  ['positions', 'Positions'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={tab === key}
                  onClick={() => setTab(key)}
                  className={cn(
                    'flex h-9 cursor-pointer items-center justify-center gap-2 rounded-lg px-4 text-[14px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-white/40',
                    tab === key ? 'bg-steel-750 text-white' : 'text-dark-100 hover:text-white'
                  )}
                >
                  {label}
                  {key === 'positions' && openPositions.length > 0 ? (
                    <span className="rounded-md bg-primary/15 px-1.5 text-[12px] leading-5 text-green-400">
                      {openPositions.length}
                    </span>
                  ) : null}
                </button>
              ))}
            </div>
          )}
        </div>

        {notConfigured ? (
          <div className="py-8 text-[14px] text-dark-100">Staking is not available on this network yet.</div>
        ) : (
          <>
            {/* Summary */}
            <div className="mt-5 grid grid-cols-[1fr_auto] divide-steel-750 rounded-xl bg-[linear-gradient(100deg,var(--color-steel-900)_35%,color-mix(in_srgb,var(--color-primary)_16%,var(--color-steel-900)))] sm:grid-cols-[1fr_1.3fr_auto] sm:divide-x">
              <Stat label="Your stake" value={isBoxesLoading ? '…' : formatNum(totalStaked, 2)} unit={symbol} />
              <Stat
                label="Unclaimed rewards"
                value={isBoxesLoading ? '…' : totalReward > 0 ? `+${totalReward.toFixed(DISPLAY_DECIMALS)}` : '0'}
                unit={symbol}
                accent={totalReward > 0}
                className="order-last col-span-2 border-t sm:order-none sm:col-span-1 sm:border-t-0"
              />
              <Stat label="APY" value={token ? `${formatNum(apy, 2)}%` : '…'} accent />
            </div>

            {tab === 'stake' ? (
              <div className="mt-5 flex flex-1 flex-col gap-4">
                <div className="rounded-xl border border-steel-750 bg-steel-900 p-4 transition-colors focus-within:border-primary/60 sm:p-5">
                  <div className="flex items-center justify-between gap-3 text-[13px] text-dark-100">
                    <label htmlFor="evm-stake-amount">Amount to stake</label>
                    <span className="truncate">
                      Balance <span className="text-white">{isBalanceLoading ? '…' : formatNum(balanceHuman, 2)}</span>
                    </span>
                  </div>
                  <div className="mt-2 flex items-center gap-3">
                    <input
                      id="evm-stake-amount"
                      inputMode="decimal"
                      autoComplete="off"
                      placeholder="0"
                      value={formatTokenInputValue(amountRaw)}
                      onChange={e => setAmountRaw(clampDecimalInput(e.target.value, decimals))}
                      className="lava-input h-auto w-full min-w-0 border-none bg-transparent px-0 py-1 text-[32px] font-semibold leading-none tracking-tight text-white outline-none placeholder:text-gray-500 focus:ring-0 sm:text-[40px]"
                    />
                    <span className="shrink-0 text-[18px] font-semibold text-white">{symbol}</span>
                  </div>
                  <div className="mt-4 grid grid-cols-4 gap-2">
                    {AMOUNT_SHORTCUTS.map(percent => {
                      const value = (balance * BigInt(percent)) / 100n;
                      const isActive = value > 0n && value === amount;
                      return (
                        <button
                          key={percent}
                          type="button"
                          disabled={isProcessing || balance === 0n}
                          onClick={() => setAmountRaw(formatUnits(value, decimals))}
                          className={cn(
                            'h-9 cursor-pointer rounded-lg text-[13px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-white/40 disabled:cursor-not-allowed disabled:opacity-50',
                            isActive
                              ? 'bg-primary/15 text-green-400'
                              : 'bg-steel-850 text-white enabled:hover:bg-steel-750'
                          )}
                        >
                          {percent === 100 ? 'Max' : `${percent}%`}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="px-1">
                  <div className="text-[13px] text-dark-100">Estimated rewards</div>
                  <dl className="mt-2 grid grid-cols-3 gap-3">
                    {projection.map(({ label, value }) => (
                      <div key={label} className="min-w-0">
                        <dd
                          className={cn(
                            'truncate text-[16px] font-semibold sm:text-[18px]',
                            value > 0 ? 'text-green-400' : 'text-dark-100'
                          )}
                        >
                          {value > 0 ? `+${formatReward(value)}` : '0'}
                        </dd>
                        <dt className="text-[13px] text-dark-100">{label}</dt>
                      </div>
                    ))}
                  </dl>
                </div>

                <div className="mt-auto space-y-3 pt-2">
                  <PrimaryButton
                    disabled={!canStake}
                    onClick={handleStake}
                    size="lg"
                    className={cn('w-full', !canStake && 'bg-none! bg-steel-850! text-dark-100 disabled:opacity-100')}
                  >
                    {stakeValidationMessage || stakeButtonLabel}
                  </PrimaryButton>
                  <div className="text-center text-[13px] text-dark-100">
                    Minimum {formatNum(formatUnits(minStake, decimals), 2)} {symbol}. No lock-up, unstake anytime.
                    {stakeFeeEth ? ` Staking fee: ${stakeFeeEth} ETH per stake.` : ''}
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-5 flex flex-1 flex-col gap-4">
                {isBoxesLoading ? (
                  <div className="space-y-2" aria-label="Loading positions">
                    {[0, 1].map(i => (
                      <div key={i} className="h-[76px] animate-pulse rounded-xl bg-steel-900" />
                    ))}
                  </div>
                ) : positions.length === 0 ? (
                  <div className="flex flex-1 flex-col items-center justify-center gap-4 py-10 text-center">
                    <div>
                      <div className="text-[16px] font-semibold text-white">No staked positions yet</div>
                      <div className="mt-1 text-[14px] text-dark-100">
                        Stake {symbol} to start earning {formatNum(apy, 2)}% APY.
                      </div>
                    </div>
                    <SecondaryButton onClick={() => setTab('stake')}>Stake {symbol}</SecondaryButton>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between gap-3 text-[13px]">
                      <span className="text-dark-100">
                        {selected.length > 0
                          ? `${selected.length} of ${positions.length} selected`
                          : 'Select positions to manage'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelected(allSelected ? [] : selectableIds)}
                        className="cursor-pointer rounded font-medium text-green-400 outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-white/40"
                      >
                        {allSelected ? 'Clear' : 'Select all'}
                      </button>
                    </div>
                    {selected.length >= maxBatch ? (
                      <div className="text-[13px] leading-relaxed text-yellow-400">
                        You can select up to {maxBatch} positions. Deselect one to choose another.
                      </div>
                    ) : null}

                    <div className="max-h-[360px] space-y-2 overflow-auto">
                      {positions.map(p => {
                        const id = p.positionId!;
                        const isSelected = selected.includes(id);
                        const disabledByLimit = selected.length >= maxBatch && !isSelected;
                        const stakedAtText = formatDateTimeUtil(new Date(p.stakedAt), { variant: 'compact' }) ?? '-';

                        return (
                          <button
                            key={id}
                            type="button"
                            role="checkbox"
                            aria-checked={isSelected}
                            disabled={disabledByLimit}
                            onClick={() => toggle(id)}
                            className={cn(
                              'flex w-full cursor-pointer items-center gap-4 rounded-xl border px-4 py-3.5 text-left outline-none transition-colors focus-visible:border-white/50 disabled:cursor-not-allowed disabled:opacity-50',
                              isSelected
                                ? 'border-primary/60 bg-primary/10'
                                : 'border-steel-750 bg-steel-900 enabled:hover:border-steel-600'
                            )}
                          >
                            <span
                              className={cn(
                                'flex size-5 shrink-0 items-center justify-center rounded-md border',
                                isSelected ? 'border-primary bg-primary text-slate-950' : 'border-steel-600'
                              )}
                            >
                              {isSelected ? <Check size={14} strokeWidth={3} /> : null}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-[16px] font-semibold text-white">
                                {formatNum(p.stakedAmount, DISPLAY_DECIMALS)} {symbol}
                              </span>
                              <span className="block text-[13px] text-dark-100">Since {stakedAtText}</span>
                            </span>
                            <span className="shrink-0 text-right">
                              <span className="block text-[16px] font-semibold text-green-400">
                                +{formatNum(p.estimatedReward, DISPLAY_DECIMALS)}
                              </span>
                              <span className="block text-[13px] text-dark-100">
                                {p.apy !== undefined ? `${formatNum(p.apy, 2)}% APY` : 'Reward'}
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {reserveShort ? (
                      <div className="flex flex-col justify-between gap-4 rounded-xl bg-yellow-500/10 p-4 sm:flex-row sm:items-center">
                        <div className="text-[13px] leading-relaxed text-yellow-400">
                          The reward pool can't cover these rewards right now, so Unstake, Harvest and Compound will
                          fail. You can wait until it is topped up, or withdraw just your deposit now — the accrued
                          reward is forfeited.
                        </div>
                        <SecondaryButton
                          disabled={isProcessing}
                          onClick={() => openAction('emergencyUnstake')}
                          className="w-full shrink-0 sm:w-auto"
                        >
                          Withdraw deposit only
                        </SecondaryButton>
                      </div>
                    ) : null}

                    <div className="mt-auto flex flex-col justify-between gap-4 border-t border-steel-750 pt-4 sm:flex-row sm:items-center">
                      <div className="min-w-0">
                        <div className="text-[13px] text-dark-100">You receive on unstake</div>
                        <div className="mt-0.5 truncate text-[18px] font-semibold text-white">
                          {selectedTotals[0] ? formatNum(selectedTotals[0].payout, DISPLAY_DECIMALS) : '0'} {symbol}
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2 sm:flex">
                        <SecondaryButton
                          disabled={selected.length === 0 || isProcessing}
                          onClick={() => openAction('harvest')}
                        >
                          Harvest
                        </SecondaryButton>
                        <SecondaryButton
                          disabled={selected.length === 0 || isProcessing}
                          onClick={() => openAction('compound')}
                        >
                          Compound
                        </SecondaryButton>
                        <PrimaryButton
                          disabled={selected.length === 0 || isProcessing}
                          onClick={() => openAction('unstake')}
                          className={cn(
                            'col-span-2',
                            selected.length === 0 && 'bg-none! bg-steel-850! text-dark-100 disabled:opacity-100'
                          )}
                        >
                          Unstake
                        </PrimaryButton>
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
