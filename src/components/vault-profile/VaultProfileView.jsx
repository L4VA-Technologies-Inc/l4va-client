import { Copy, EyeIcon, User, Share, BarChart3, Info, Pencil, Lock } from 'lucide-react';
import { useState, useRef, useEffect, lazy, Suspense } from 'react';
import { useNavigate, useRouter } from '@tanstack/react-router';
import toast from 'react-hot-toast';
import { useReadContract } from 'wagmi';

import { SwapComponent } from '../swap/Swap';
import { UniswapSwapPanel } from '../swap/UniswapSwapPanel';

import { HintTooltip } from '@/components/ui/HintTooltip';
import { useCurrency } from '@/hooks/useCurrency';
import { useVaultTotalSupply } from '@/hooks/useVaultTotalSupply';
import { VAULT_STATUSES, VAULT_TAGS_OPTIONS } from '@/components/vaults/constants/vaults.constants';
import PrimaryButton from '@/components/shared/PrimaryButton';
import { Chip } from '@/components/shared/Chip';
import { GoldenVerifiedBadge, OFFICIAL_PARTNER_BADGE_HINT } from '@/components/shared/GoldenVerifiedBadge';
import { ChainBadge } from '@/components/shared/ChainBadge';
import { VaultTypeBadge } from '@/components/vaults/index/VaultTypeBadge';
import { ChainType } from '@/utils/types';
import { VaultCountdown } from '@/components/vault-profile/VaultCountdown';
import { VaultTerminationRedeem } from '@/components/vault-profile/VaultTerminationRedeem';
import { EvmAllocationUnlockNotice } from '@/components/vault-profile/EvmAllocationUnlockNotice';
import { RecurringExpansionNotice } from '@/components/vault-profile/RecurringExpansionNotice';
import { reloadOnStaleChunk } from '@/utils/staleChunkReload';
const VaultContribution = lazy(() =>
  import('@/components/vault-profile/VaultContribution')
    .then(module => ({
      default: module.VaultContribution,
    }))
    .catch(error => {
      reloadOnStaleChunk(error);
      console.error('Failed to load VaultContribution:', error);
      return {
        default: () => (
          <div className="p-6 text-center">
            <div className="text-red-400 mb-2">⚠️ Failed to load contribution section</div>
            <div className="text-steel-400 text-sm">Please refresh the page to try again</div>
          </div>
        ),
      };
    })
);
const VaultStats = lazy(() =>
  import('@/components/vault-profile/VaultStats')
    .then(module => ({
      default: module.VaultStats,
    }))
    .catch(error => {
      reloadOnStaleChunk(error);
      console.error('Failed to load VaultStats:', error);
      return {
        default: () => (
          <div className="p-6 text-center">
            <div className="text-red-400 mb-2">⚠️ Failed to load stats section</div>
            <div className="text-steel-400 text-sm">Please refresh the page to try again</div>
          </div>
        ),
      };
    })
);
const VaultTabs = lazy(() =>
  import('@/components/vault-profile/VaultTabs')
    .then(module => ({
      default: module.VaultTabs,
    }))
    .catch(error => {
      reloadOnStaleChunk(error);
      console.error('Failed to load VaultTabs:', error);
      return {
        default: () => (
          <div className="p-6 text-center">
            <div className="text-red-400 mb-2">⚠️ Failed to load tabs section</div>
            <div className="text-steel-400 text-sm">Please refresh the page to try again</div>
          </div>
        ),
      };
    })
);
import { AiVaultPanel } from '@/components/vault-profile/AiVaultPanel';
import { isAiVault } from '@/components/vaults/index/indexVault.utils';
import { Spinner } from '@/components/Spinner';
import { VaultSkeleton } from '@/components/vault-profile/VaultSkeleton';
import { useAuth } from '@/lib/auth/auth';
import { useModalControls } from '@/lib/modals/modal.context';
import { useVaultStatusTracker } from '@/hooks/useVaultStatusTracker';
import {
  formatCompactNumber,
  formatNum,
  getCountdownName,
  getCountdownTime,
  substringAddress,
} from '@/utils/core.utils';
import { getAddressUrl, getPolicyUrl } from '@/utils/explorer.utils';
import { areAllAssetsAtMaxCapacity } from '@/utils/vaultContributionLimits';
import { useVaultAssets, useVaultLp } from '@/services/api/queries';
import L4vaIcon from '@/components/shared/L4vaIcon';
import { useViewVault } from '@/services/api/queries.js';

const ContributionSkeleton = () => (
  <div className="p-4 space-y-8">
    <div className="space-y-3">
      <div className="flex justify-between items-center">
        <VaultSkeleton className="h-4 w-24 bg-steel-800" />
        <VaultSkeleton className="h-3 w-32 bg-steel-800" />
      </div>

      <div className="relative h-2 w-full rounded-full bg-steel-900 overflow-hidden">
        <VaultSkeleton className="h-full w-full bg-steel-800" />
      </div>

      <div className="flex justify-end">
        <VaultSkeleton className="h-3 w-16 bg-steel-800" />
      </div>
    </div>

    <div className="space-y-3">
      <div className="flex justify-between items-center">
        <VaultSkeleton className="h-4 w-20 bg-steel-800" />
        <VaultSkeleton className="h-3 w-8 bg-steel-800" />
      </div>
      <div className="relative h-2 w-full rounded-full bg-steel-900 overflow-hidden">
        <VaultSkeleton className="h-full w-full bg-steel-800" />
      </div>
    </div>

    <div>
      <VaultSkeleton className="h-3 w-24 bg-steel-800" />
    </div>
  </div>
);

const StatsSkeleton = () => (
  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4 py-2">
    {[...Array(5)].map((_, idx) => (
      <div key={idx} className="flex flex-col items-center space-y-2">
        <VaultSkeleton className="h-3 w-20 bg-steel-800" />
        <VaultSkeleton className="h-6 w-24 bg-steel-700 rounded-md" />
      </div>
    ))}
  </div>
);

const PhaseTransitionInfo = () => (
  <div className="flex gap-2 p-3 rounded-lg bg-steel-900/50 border border-steel-850">
    <Info className="w-4 h-4 text-orange-500 flex-shrink-0 mt-0.5" />
    <div className="text-xs text-steel-300 space-y-1">
      <p className="font-medium text-steel-200">How vault phases work</p>
      <p>
        Phase transitions take time. After the countdown ends, distribution and processing happen on-chain. The next
        phase will become available once this is complete.
      </p>
    </div>
  </div>
);

const TabsSkeleton = () => (
  <div className="pt-4 space-y-6">
    <div className="flex gap-6 border-b border-steel-900 pb-0">
      {[...Array(5)].map((_, idx) => (
        <div key={idx} className="pb-3">
          <VaultSkeleton className="h-5 w-20 bg-steel-800" />
        </div>
      ))}
    </div>

    <div className="w-full">
      <VaultSkeleton className="h-12 w-full rounded-xl bg-steel-900" />
    </div>

    <div className="rounded-xl border border-steel-850 bg-steel-950 overflow-hidden">
      <div className="flex items-center justify-between p-4 bg-steel-900/30 border-b border-steel-850">
        <VaultSkeleton className="h-4 w-16 bg-steel-800" />
        <VaultSkeleton className="h-4 w-24 bg-steel-800" />
        <VaultSkeleton className="h-4 w-16 bg-steel-800" />
        <VaultSkeleton className="h-4 w-16 bg-steel-800" />
        <VaultSkeleton className="h-4 w-16 bg-steel-800" />
      </div>

      {[...Array(3)].map((_, idx) => (
        <div key={idx} className="flex items-center justify-between p-4 border-b border-steel-850/50 last:border-0">
          <div className="flex items-center gap-3 w-1/4">
            <VaultSkeleton className="h-10 w-10 rounded-lg bg-steel-800" />
            <VaultSkeleton className="h-4 w-20 bg-steel-700" />
          </div>
          <VaultSkeleton className="h-4 w-12 bg-steel-800" />
          <VaultSkeleton className="h-4 w-16 bg-steel-800" />
          <div className="flex items-center gap-4">
            <VaultSkeleton className="h-4 w-8 bg-steel-800" />
            <VaultSkeleton className="h-4 w-4 bg-steel-800" />
          </div>
        </div>
      ))}
    </div>
  </div>
);

// Same rule as l4va-api VaultsService (isAcquireWindowActive / isContributionWindowActive):
// 2 minutes, none for short (< 1 h, staging) windows.
const PHASE_CLOSE_BUFFER_MS = 2 * 60 * 1000;
const PHASE_CLOSE_BUFFER_MIN_WINDOW_MS = 60 * 60 * 1000;
const phaseCloseBufferMs = durationMs => (durationMs >= PHASE_CLOSE_BUFFER_MIN_WINDOW_MS ? PHASE_CLOSE_BUFFER_MS : 0);

// True once `timestamp` is in the past; re-renders exactly at that moment.
const useHasPassed = timestamp => {
  const [passed, setPassed] = useState(() => timestamp !== null && Date.now() >= timestamp);
  useEffect(() => {
    if (timestamp === null) {
      setPassed(false);
      return undefined;
    }
    const msLeft = timestamp - Date.now();
    setPassed(msLeft <= 0);
    if (msLeft <= 0) return undefined;
    // setTimeout overflows past ~24.8 days; re-arm on the next render in that case.
    const timer = setTimeout(() => setPassed(true), Math.min(msLeft, 2 ** 31 - 1));
    return () => clearTimeout(timer);
  }, [timestamp]);
  return passed;
};

export const VaultProfileView = ({ vault, activeTab: initialTab }) => {
  const router = useRouter();
  const navigate = useNavigate();

  const { isAuthenticated, user } = useAuth();
  const { openModal } = useModalControls();
  const { currency, currencySymbol, pickByCurrency } = useCurrency();

  const [activeTab, setActiveTab] = useState(initialTab || 'Assets');
  // The open contribution/acquire window. The backend flips the status a little later,
  // so between the timer hitting zero and that flip the actions must already be closed.
  const phaseWindow = (() => {
    if (!vault) return null;
    if (vault.vaultStatus === VAULT_STATUSES.CONTRIBUTION && vault.contributionPhaseStart) {
      const duration = Number(vault.contributionDuration || 0);
      return { end: new Date(vault.contributionPhaseStart).getTime() + duration, duration };
    }
    if (vault.vaultStatus === VAULT_STATUSES.ACQUIRE && vault.acquirePhaseStart) {
      const duration = Number(vault.acquireWindowDuration || 0);
      return { end: new Date(vault.acquirePhaseStart).getTime() + duration, duration };
    }
    return null;
  })();
  const phaseWindowEnd = phaseWindow ? phaseWindow.end : null;
  // Actions close a little before the window does, so a tx sent at the last moment still lands in time.
  const phaseActionsCloseAt = phaseWindow ? phaseWindow.end - phaseCloseBufferMs(phaseWindow.duration) : null;
  const isPhaseWindowEnded = useHasPassed(phaseWindowEnd);
  const arePhaseActionsClosed = useHasPassed(phaseActionsCloseAt);

  const [deferredReady, setDeferredReady] = useState(false);
  const [isMobileView, setIsMobileView] = useState(() => {
    if (typeof window === 'undefined') {
      return null;
    }
    return window.matchMedia('(max-width: 1023px)').matches;
  });

  useVaultStatusTracker(vault?.id);
  const viewVaultMutation = useViewVault();
  const viewedVaultsRef = useRef(new Set());

  useEffect(() => {
    if (vault?.id && !viewedVaultsRef.current.has(vault.id)) {
      viewVaultMutation.mutate(vault.id);
      viewedVaultsRef.current.add(vault.id);
    }
  }, [vault.id, viewVaultMutation]);

  useEffect(() => {
    if (!vault?.vaultImage || typeof document === 'undefined') return;

    const link = document.createElement('link');
    link.rel = 'preload';
    link.as = 'image';
    link.href = vault.vaultImage;

    document.head.appendChild(link);

    return () => {
      document.head.removeChild(link);
    };
  }, [vault?.vaultImage]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      setDeferredReady(true);
      return;
    }

    const idleCallback =
      window.requestIdleCallback || ((cb, timeout) => window.setTimeout(cb, timeout?.timeout || 300));
    const cancelIdle = window.cancelIdleCallback || window.clearTimeout;

    const handle = idleCallback(
      () => {
        setDeferredReady(true);
      },
      { timeout: 500 }
    );

    return () => cancelIdle(handle);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const mediaQuery = window.matchMedia('(max-width: 1023px)');
    const updateViewportMode = event => {
      setIsMobileView(event.matches);
    };

    setIsMobileView(mediaQuery.matches);

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', updateViewportMode);
      return () => mediaQuery.removeEventListener('change', updateViewportMode);
    }

    mediaQuery.addListener(updateViewportMode);
    return () => mediaQuery.removeListener(updateViewportMode);
  }, []);

  const { data: vaultAssetsData } = useVaultAssets(vault?.id);
  const contributedAssets = vaultAssetsData?.data?.items || [];

  const isRobinhoodVault = vault?.chainType === ChainType.ROBINHOOD;
  // 404 = the vault seeded no pool (0% LP), so there is nothing to swap against.
  const { data: evmLp, isError: evmLpMissing, isLoading: evmLpLoading } = useVaultLp(vault?.id, isRobinhoodVault);
  const { data: evmVaultTokenAddress } = useReadContract({
    address: vault?.contractAddress,
    abi: [
      {
        type: 'function',
        stateMutability: 'view',
        name: 'vaultToken',
        inputs: [],
        outputs: [{ type: 'address' }],
      },
    ],
    functionName: 'vaultToken',
    query: { enabled: isRobinhoodVault && !!vault?.contractAddress },
  });
  const { totalSupply } = useVaultTotalSupply(vault, evmVaultTokenAddress);

  const handleTabChange = tab => setActiveTab(tab);

  const isPhaseTransitioning = () => isPhaseWindowEnded;

  const renderActionButton = () => {
    const allAssetsAtMaxCapacity = areAllAssetsAtMaxCapacity(vault.assetsWhitelist, contributedAssets, vault);
    const isExpansion = vault.vaultStatus === VAULT_STATUSES.EXPANSION;

    // Check if vault is in an invalid status for contributions/expansions
    const isInvalidStatus =
      vault.vaultStatus !== VAULT_STATUSES.CONTRIBUTION &&
      vault.vaultStatus !== VAULT_STATUSES.EXPANSION &&
      vault.vaultStatus !== VAULT_STATUSES.ACQUIRE_EXPANSION;

    // Check if contribution phase is full
    const isContributionFull = vault.vaultStatus === VAULT_STATUSES.CONTRIBUTION && allAssetsAtMaxCapacity;

    // Check if expansion phase is full
    const isExpansionFull = isExpansion && allAssetsAtMaxCapacity;

    // Determine button text based on phase and capacity
    let buttonText = 'Contribute';
    if (isExpansion) {
      buttonText = allAssetsAtMaxCapacity ? 'Expansion Limit Reached' : 'Contribute';
    } else if (allAssetsAtMaxCapacity) {
      buttonText = 'Contribution Limit Reached';
    }

    const acquireAction = {
      text: 'Acquire',
      handleClick: () => openModal('AcquireModal', { vault }),
      available: vault.isAcquireWindowActive,
      disabled: arePhaseActionsClosed,
    };

    const buttonConfig = {
      // Acquire-only vaults never take contributions; Assets is the landing tab, so it must offer Acquire.
      Assets: vault.isAcquireOnly
        ? acquireAction
        : {
            text: buttonText,
            handleClick: () => openModal('ContributeModal', { vault, isExpansion }),
            available: vault.isContributionWindowActive && !allAssetsAtMaxCapacity,
            disabled: isInvalidStatus || isContributionFull || isExpansionFull || arePhaseActionsClosed,
          },
      Token: acquireAction,
      Governance: {
        text: 'Create Proposal',
        available:
          (vault.vaultStatus === VAULT_STATUSES.LOCKED ||
            vault.vaultStatus === VAULT_STATUSES.EXPANSION ||
            vault.vaultStatus === VAULT_STATUSES.ACQUIRE_EXPANSION) &&
          vault.canCreateProposal,
        handleClick: () => openModal('CreateProposalModal', { vault }),
      },
      Settings: null,
    };

    const config = buttonConfig[activeTab];

    if (!config) return null;

    return (
      <PrimaryButton
        disabled={!config.available || !isAuthenticated || config.disabled}
        className="uppercase"
        onClick={config.handleClick}
      >
        {config.text}
      </PrimaryButton>
    );
  };

  const handleCopyPolicyId = e => {
    e.preventDefault();
    navigator.clipboard.writeText(vault.policyId).then(
      () => toast.success('Policy ID copied to clipboard'),
      () => toast.error('Could not copy to clipboard')
    );
  };

  const handleCopyWalletAddress = e => {
    e.preventDefault();
    navigator.clipboard.writeText(vault.contractAddress).then(
      () => toast.success('Wallet address copied to clipboard'),
      () => toast.error('Could not copy to clipboard')
    );
  };

  const handleCopyVaultAddress = async e => {
    e.preventDefault();
    // VITE_WEB_LINK is not set on every environment (stage produced ".../vaults/undefined/vaults/<id>");
    // the current origin is always the right host for a shareable link.
    const origin = import.meta.env.VITE_WEB_LINK || window.location.origin;
    const link = `${origin.replace(/\/$/, '')}/vaults/${vault.id}?tab=${encodeURIComponent(activeTab)}`;

    const isMobile = /Android|iPhone|iPad|iPod|Opera Mini|IEMobile|WPDesktop/i.test(navigator.userAgent);

    try {
      if (isMobile && navigator.share) {
        await navigator.share({ url: link });
        toast.success('Link shared successfully');
      } else {
        await navigator.clipboard.writeText(link).then(
          () => toast.success('Link copied to clipboard'),
          () => toast.error('Could not copy to clipboard')
        );
      }
    } catch (err) {
      console.error('Error coy link:', err);
    }
  };

  const handleOwnerClick = ownerId => {
    if (ownerId) {
      router.navigate({
        to: '/profile/$id',
        params: { id: ownerId },
      });
    }
  };

  const formatVaultStatCurrency = (value, maximumFractionDigits = 2) => {
    if (value == null) return 'N/A';

    const numericValue = Number(value);
    if (Number.isNaN(numericValue)) return 'N/A';

    const sign = numericValue < 0 ? '-' : '';
    const absValue = Math.abs(numericValue);

    // ETH values can be much smaller than ADA/USD-denominated values.
    // Keep extra precision so non-zero values don't collapse to 0.
    if (currency === 'eth') {
      if (absValue > 0 && absValue < 0.000001) {
        return `${sign}${currencySymbol}< 0.000001`;
      }
      return `${sign}${currencySymbol}${formatNum(absValue, 6)}`;
    }

    // Below the shown precision (e.g. a $0.0000102 VT price), say so instead of rounding to 0.
    const smallest = 10 ** -maximumFractionDigits;
    if (absValue > 0 && absValue < smallest) {
      return `${sign}< ${currencySymbol}${smallest.toFixed(maximumFractionDigits)}`;
    }

    return `${sign}${currencySymbol}${formatNum(absValue, maximumFractionDigits)}`;
  };

  // A burned vault's VT is gone and its assets are distributed: price-based stats are meaningless.
  const isBurned = vault?.vaultStatus === VAULT_STATUSES.BURNED;

  // Calculate vault statistics - values computed on the backend in vault.vaultStats
  const computedVaultStats = {
    assetValue: vault.vaultStatus,
    ftGains: (() => {
      const val = pickByCurrency({
        ada: vault.vaultStats?.ftGainsAda,
        usd: vault.vaultStats?.ftGainsUsd,
        eth: vault.vaultStats?.ftGainsEth,
      });
      return formatVaultStatCurrency(val);
    })(),
    fdv: (() => {
      const val = pickByCurrency({
        ada: vault.vaultStats?.fdvAda,
        usd: vault.vaultStats?.fdvUsd,
        eth: vault.vaultStats?.fdvEth,
      });
      return formatVaultStatCurrency(val);
    })(),
    fdvTvl: (() => {
      const val = vault.vaultStats?.fdvTvl;
      if (val == null) return 'N/A';
      if (val < 0.01 && val > 0) return '< 0.01';
      return val.toFixed(2);
    })(),
    vtPrice: (() => {
      const val = pickByCurrency({
        ada: vault.vaultStats?.vtPriceAda,
        usd: vault.vaultStats?.vtPriceUsd,
        eth: vault.vaultStats?.vtPriceEth,
      });
      return formatVaultStatCurrency(val, 4);
    })(),
    tvl: (() => {
      const val = pickByCurrency({
        ada: vault.vaultStats?.tvlAda ?? vault.assetsPrices?.totalValueAda ?? vault.totalValueAda,
        usd: vault.vaultStats?.tvlUsd ?? vault.assetsPrices?.totalValueUsd ?? vault.totalValueUsd,
        eth: vault.vaultStats?.tvlEth ?? vault.assetsPrices?.totalValueEth ?? vault.totalValueEth,
      });
      // Like FDV / TVL, always show two decimals: 0 → 0.00.
      const numericValue = Number(val);
      if (val == null || Number.isNaN(numericValue)) return 'N/A';
      if (numericValue === 0) return `${currencySymbol}0.00`;
      if (currency === 'eth') return formatVaultStatCurrency(val);
      const sign = numericValue < 0 ? '-' : '';
      return `${sign}${currencySymbol}${Math.abs(numericValue).toLocaleString('en', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`;
    })(),
  };

  const vaultStats = isBurned
    ? { ...computedVaultStats, vtPrice: 'N/A', ftGains: 'N/A', fdv: 'N/A', fdvTvl: 'N/A', tvl: 'N/A' }
    : computedVaultStats;

  const showTokenDetails =
    [VAULT_STATUSES.LOCKED, VAULT_STATUSES.EXPANSION, VAULT_STATUSES.ACQUIRE_EXPANSION].includes(vault?.vaultStatus) &&
    Boolean(vault?.vaultTokenTicker || vault?.policyId);

  const renderVaultInfo = () => (
    <div className="flex justify-between items-start w-full mb-6">
      <div className="flex flex-col w-full">
        <div className="flex w-full flex-col items-start gap-3 mb-3 sm:flex-row sm:justify-between sm:items-start">
          <div className="flex flex-col min-w-0 gap-1">
            <div className="flex items-center gap-2 min-w-0">
              <h1 className="text-2xl font-bold break-words">{vault.name}</h1>
              {vault.isOfficialPartner && (
                <GoldenVerifiedBadge hint={OFFICIAL_PARTNER_BADGE_HINT} label="Official L4VA partner" />
              )}
            </div>
            {(vault.vaultTokenTicker || vault.ftTokenSupply) && (
              <div className="flex items-center gap-2 text-sm text-dark-100">
                {vault.vaultTokenTicker && <span className="font-medium text-white">${vault.vaultTokenTicker}</span>}
                {vault.ftTokenSupply ? (
                  <span>
                    Total Supply: <span className="text-white">{formatNum(totalSupply)}</span>
                  </span>
                ) : null}
              </div>
            )}
          </div>
          <div className="flex flex-wrap gap-2 items-center">
            {isAuthenticated && (
              <HintTooltip content="View owner profile">
                <button
                  aria-label="View owner profile"
                  onClick={() => handleOwnerClick(vault.owner.id)}
                  className="bg-steel-850 px-2 py-1 rounded-full text-sm capitalize flex items-center justify-center gap-1 hover:bg-steel-750 transition-colors h-7 min-w-[28px]"
                >
                  <User className="w-4 h-4 text-orange-500" />
                </button>
              </HintTooltip>
            )}
            {isAuthenticated && user?.id === vault.owner?.id && vault.vaultStatus === VAULT_STATUSES.PUBLISHED && (
              <HintTooltip content="Edit vault settings">
                <button
                  onClick={() => openModal('EditUpcomingVaultModal', { vault })}
                  aria-label="Edit vault settings"
                  className="bg-steel-850 px-2 py-1 rounded-full text-sm capitalize flex items-center justify-center gap-1 hover:bg-steel-750 transition-colors h-7 min-w-[28px]"
                >
                  <Pencil className="w-4 h-4 text-orange-500" />
                </button>
              </HintTooltip>
            )}
            {/* Statistic */}
            {showTokenDetails && (
              <HintTooltip content="View vault statistics">
                <button
                  aria-label="View vault statistics"
                  type="button"
                  onClick={() => navigate({ to: '/tokens/$id', params: { id: vault.id } })}
                  className="bg-steel-850 px-2 py-1 rounded-full text-sm capitalize flex items-center justify-center gap-1 hover:bg-steel-750 transition-colors h-7 min-w-[28px]"
                >
                  <BarChart3 className="w-4 h-4 text-orange-500" />
                </button>
              </HintTooltip>
            )}
            <VaultTypeBadge vault={vault} variant="icon" />
            {(vault.privacy === 'private' || vault.privacy === 'semi-private') && (
              <HintTooltip
                content={
                  vault.privacy === 'private'
                    ? 'Private vault · only whitelisted wallets can contribute and acquire'
                    : 'Semi-private vault · contributing or acquiring is limited to whitelisted wallets'
                }
              >
                <span className="bg-steel-850 px-2 py-1 rounded-full text-sm flex items-center justify-center gap-1 h-7 min-w-[28px]">
                  <Lock
                    className="w-4 h-4 text-orange-500"
                    aria-label={vault.privacy === 'private' ? 'Private vault' : 'Semi-private vault'}
                  />
                </span>
              </HintTooltip>
            )}
            <HintTooltip content="Total views">
              <span className="bg-steel-850 px-2 py-1 rounded-full text-sm capitalize flex items-center justify-center gap-1 h-7">
                <EyeIcon className="w-4 h-4 text-orange-500" />
                <span>{formatCompactNumber(vault.countView)}</span>
              </span>
            </HintTooltip>
            <HintTooltip content="Share vault link">
              <button
                aria-label="Share vault link"
                onClick={handleCopyVaultAddress}
                className="bg-steel-850 px-2 py-1 rounded-full text-sm capitalize flex items-center justify-center gap-1 hover:bg-steel-750 transition-colors h-7 min-w-[28px]"
              >
                <Share className="w-4 h-4 text-orange-500" />
              </button>
            </HintTooltip>
          </div>
        </div>

        <div className="space-y-2 mb-4">
          <div className="flex items-center gap-2 text-sm text-dark-100">
            <span className="font-medium">ID:</span>
            <span>{vault.id}</span>
          </div>

          {vault.contractAddress && (
            <div className="flex items-center gap-2 text-sm text-dark-100">
              <span className="font-medium">Wallet:</span>
              <a
                href={getAddressUrl(vault.contractAddress, vault.chainType)}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:underline hover:text-orange-500 transition-colors"
              >
                {substringAddress(vault.contractAddress)}
              </a>
              <button
                onClick={handleCopyWalletAddress}
                aria-label="Copy wallet address"
                className="inline-flex items-center gap-2 hover:text-orange-500 transition-colors"
              >
                <Copy size={16} className="hover:text-orange-500" />
              </button>
            </div>
          )}

          {vault.policyId && (
            <div className="flex items-center gap-2 text-sm text-dark-100">
              <span className="font-medium">Policy ID:</span>
              <a
                href={getPolicyUrl(vault.policyId)}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:underline hover:text-orange-500 transition-colors"
              >
                {substringAddress(vault.policyId)}
              </a>
              <button
                onClick={handleCopyPolicyId}
                aria-label="Copy policy ID"
                className="inline-flex items-center gap-2 hover:text-orange-500 transition-colors"
              >
                <Copy size={16} className="hover:text-orange-500" />
              </button>
            </div>
          )}
        </div>

        {vault.tags && vault.tags.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {vault.tags.map(tag => {
              const tagOption = VAULT_TAGS_OPTIONS.find(option => option.value === tag);
              const tagLabel = tagOption ? tagOption.label : tag;
              return <Chip key={tag} label={tagLabel} size="sm" className="bg-steel-850 text-white border-steel-750" />;
            })}
          </div>
        )}
      </div>
    </div>
  );

  const renderPublishedOverlay = () => {
    if (
      vault.vaultStatus === VAULT_STATUSES.PUBLISHED &&
      !(
        vault.contributionOpenWindowType === 'custom' &&
        new Date(vault.contributionOpenWindowTime).getTime() - Date.now() > 0
      ) &&
      !(
        vault.isAcquireOnly &&
        vault.acquireOpenWindowType === 'custom' &&
        new Date(vault.acquireOpenWindowTime).getTime() - Date.now() > 0
      )
    ) {
      return (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
          <div className="bg-steel-950 rounded-xl p-8 flex flex-col items-center space-y-4 max-w-md mx-4">
            <Spinner />
            <h3 className="text-xl font-semibold text-white">Registering on Blockchain</h3>
            <p className="text-sm text-gray-300 text-center">
              Your vault is being registered on the blockchain. This process may take a few moments.
            </p>
            <PrimaryButton onClick={() => navigate({ to: '/vaults' })}>Go back</PrimaryButton>
          </div>
        </div>
      );
    }

    return null;
  };

  const renderFailureBanner = () => {
    if (vault.vaultStatus !== VAULT_STATUSES.FAILED || !vault.failureReason) {
      return null;
    }

    const failureMessages = {
      asset_threshold_violation: 'Assets did not meet the required thresholds',
      acquire_threshold_not_met: 'Acquisition threshold was not met',
      no_contributions: 'No assets were contributed',
      no_confirmed_transactions: 'No confirmed transactions',
      manual_cancellation: 'Vault was manually cancelled',
    };

    return (
      <div className="bg-red-900/20 border border-red-500 rounded-xl p-4 mb-6">
        <p className="text-sm text-red-300">
          {failureMessages[vault.failureReason] || 'Vault did not meet requirements'}
        </p>
      </div>
    );
  };

  const activeLpTokenOut = (() => {
    if (!vault?.hasActiveLp) return null;

    const policyId = vault?.policyId || '';
    const assetName = vault?.assetVaultName || '';

    // Avoid duplicated token id when assetVaultName already includes policyId.
    if (assetName.startsWith(policyId)) {
      return assetName;
    }

    return `${policyId}${assetName}`;
  })();

  const vaultSwapToken = activeLpTokenOut || import.meta.env.VITE_SWAP_VLRM_TOKEN_ID;
  const swapInstanceKey = `${vault?.id || 'vault'}-${vaultSwapToken}`;

  // While terminating, redeem and swap share one card at the top of the left column.
  const isRedeemable = isRobinhoodVault && vault.vaultStatus === VAULT_STATUSES.TERMINATING;

  const renderSwapBlock = () => {
    if (isRobinhoodVault) {
      // Redeeming needs neither the pool nor its status, so that card never waits for them.
      const swapLoading = !evmVaultTokenAddress || evmLpLoading;
      if (swapLoading && !isRedeemable) return null;

      const ticker = vault.vaultTokenTicker || 'VT';
      const lpReady = !evmLpMissing && evmLp?.status === 'provided';
      const swapDisabledReason = isBurned
        ? `This vault was terminated and ${ticker} was burned, so it can't be swapped.`
        : lpReady
          ? null
          : Number(vault.liquidityPoolContribution) > 0 && !evmLp
            ? `The ${ticker} liquidity pool is created after the acquire window closes. Swaps open once it is seeded.`
            : evmLp?.status === 'pending'
              ? `The ${ticker} liquidity pool is being created. Swaps open once it is seeded.`
              : evmLp?.status === 'failed'
                ? `The ${ticker} liquidity pool could not be created, so swaps are unavailable for now.`
                : `${ticker} can't be swapped: there is no liquidity pool`;

      return (
        <div className={isRedeemable ? 'w-full' : 'bg-steel-950 rounded-xl p-4 lg:p-0 mx-auto w-full mt-4'}>
          <UniswapSwapPanel
            tokenAddress={evmVaultTokenAddress}
            tokenSymbol={vault.vaultTokenTicker || 'VT'}
            tokenImage={vault.vaultImage}
            key={isRedeemable ? 'redeem' : 'swap'}
            disabledReason={swapLoading ? null : swapDisabledReason}
            loading={swapLoading}
            redeemContent={
              isRedeemable ? <VaultTerminationRedeem vault={vault} vaultTokenAddress={evmVaultTokenAddress} /> : null
            }
          />
        </div>
      );
    }

    return (
      <div className="bg-steel-950 rounded-xl p-4 lg:p-0 mx-auto w-full mt-4">
        <SwapComponent
          key={swapInstanceKey}
          config={{
            defaultTokenOut: vaultSwapToken,
            style: { width: '100%' },
          }}
        />
      </div>
    );
  };

  return (
    <>
      {renderPublishedOverlay()}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="col-span-1 min-w-0 space-y-4 bg-steel-950 rounded-xl p-4">
          <div className="relative overflow-hidden rounded-lg">
            <ChainBadge
              chainType={vault.chainType}
              className="absolute top-3 right-3 z-10 bg-black/60 p-1.5 backdrop-blur-sm"
            />
            <div className="w-full" style={{ aspectRatio: '4 / 3' }}>
              {vault.vaultImage ? (
                <img
                  src={vault.vaultImage}
                  alt={vault.name}
                  loading="eager"
                  decoding="async"
                  className="object-cover w-full h-auto aspect-square rounded-lg"
                />
              ) : (
                <div className="w-full h-full bg-steel-850 flex items-center justify-center">
                  <L4vaIcon className="h-16 w-16 text-white" />
                </div>
              )}
            </div>
          </div>
          {isAiVault(vault) ? (
            <AiVaultPanel vault={vault} />
          ) : (
            <>
              <p className="mb-2 font-medium">{getCountdownName(vault)}</p>
              <div className="mb-6 space-y-2">
                <VaultCountdown
                  className="h-[65px]"
                  countdownValue={getCountdownTime(vault)}
                  color={vault.vaultStatus === 'locked' ? 'yellow' : 'red'}
                />
                {isPhaseTransitioning() && <PhaseTransitionInfo />}
                {isRobinhoodVault && <EvmAllocationUnlockNotice status={vault.evmV13} />}
                {isRobinhoodVault && <RecurringExpansionNotice vault={vault} />}
              </div>
              <div className="mb-6">{renderFailureBanner()}</div>
              {isRedeemable && <div className="mb-6">{renderSwapBlock()}</div>}
              {vault.vaultStatus !== 'locked' ? (
                deferredReady ? (
                  <Suspense fallback={<ContributionSkeleton />}>
                    <VaultContribution vault={vault} />
                  </Suspense>
                ) : (
                  <ContributionSkeleton />
                )
              ) : null}
              {isMobileView === false && !isRedeemable && renderSwapBlock()}
            </>
          )}
        </div>
        <div className="col-span-1 lg:col-span-2 min-w-0 space-y-6">
          <div className="bg-steel-950 rounded-xl p-4">
            {renderVaultInfo()}
            <div className="mb-6">
              <p className="text-sm">{vault.description || 'No description'}</p>
            </div>
            <div className="mb-6">
              {deferredReady ? (
                <Suspense fallback={<StatsSkeleton />}>
                  <VaultStats {...vaultStats} />
                </Suspense>
              ) : (
                <StatsSkeleton />
              )}
            </div>
            {!isBurned && !isAiVault(vault) && <div className="flex justify-center mb-6">{renderActionButton()}</div>}
            {deferredReady ? (
              <Suspense fallback={<TabsSkeleton />}>
                <VaultTabs activeTab={activeTab} vault={vault} onTabChange={handleTabChange} />
              </Suspense>
            ) : (
              <TabsSkeleton />
            )}
          </div>
          {isMobileView === true && !isAiVault(vault) && !isRedeemable && renderSwapBlock()}
        </div>
      </div>
    </>
  );
};
