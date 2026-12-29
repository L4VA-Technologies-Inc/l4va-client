import { CheckCircle, XCircle, Ellipsis, Download, Copy, Share } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useWallet } from '@ada-anvil/weld/react';
import { useRouter } from '@tanstack/react-router';
import toast from 'react-hot-toast';

import PrimaryButton from '../shared/PrimaryButton';
import SecondaryButton from '../shared/SecondaryButton';

import { ProposalField } from './ProposalInfo/ProposalField';
import { ProposalListField } from './ProposalInfo/ProposalListField';
import { MarketplaceActionsList } from './ProposalInfo/MarketplaceActionsList';
import { AssetWhitelistUpdateList } from './ProposalInfo/AssetWhitelistUpdateList';
import { IndexReweightSummary } from './ProposalInfo/IndexReweightSummary';
import { EvmDistributionStatus } from './ProposalInfo/EvmDistributionStatus';
import { AssetsList } from './ProposalInfo/AssetsList';
import { VoteButton } from './ProposalInfo/VoteButton';
import { VoteStateBanner } from './ProposalInfo/VoteStateBanner';
import { VoteResultBar } from './ProposalInfo/VoteResultBar';
import { ProposalTypeBadge } from './ProposalInfo/ProposalTypeBadge';
import { ProposalStatusTimeline } from './ProposalInfo/ProposalStatusTimeline';
import { TerminationTimeline } from './TerminationActivityCard';
import { ProposalEndDate } from './ProposalEndDate';
import { VaultSkeleton } from './VaultSkeleton';

import { HintTooltip } from '@/components/ui/HintTooltip';
import { formatDateWithTime, formatDateTime } from '@/utils/core.utils';
import { ChainType, ProposalTypeLabels } from '@/utils/types';
import { ProposalOutcome } from '@/components/modals/CreateProposalModal/ProposalOutcome.jsx';
import {
  buildCardanoTerminationSteps,
  buildEvmTerminationSteps,
  TERMINATION_OUTCOME_SUMMARY,
} from '@/components/modals/CreateProposalModal/terminationOutcome.js';
import {
  buildCardanoOutcome,
  buildEvmOutcome,
} from '@/components/modals/CreateProposalModal/acquireExpansionOutcome.js';
import { buildExpansionOutcome } from '@/components/modals/CreateProposalModal/expansionOutcome.js';
import {
  useBuildVoteFeePayment,
  useBuildVoteFeeTransaction,
  useGovernanceFees,
  useGovernanceProposal,
  useVoteOnProposal,
  useVaultActivity,
} from '@/services/api/queries.js';
import { useAuth } from '@/lib/auth/auth';
import { useModalControls } from '@/lib/modals/modal.context';
import { useRefetchWhenProposalStatusMayChange } from '@/hooks/useRefetchWhenProposalStatusMayChange';
import { getInProgressMessage, getSuccessMessage, getTerminationStatusMessage } from '@/constants/proposalMessages';
import { useCurrency } from '@/hooks/useCurrency';
import { useRewardsWalletConnection } from '@/hooks/useRewardsWalletConnection';
import { useEvmGovernanceFee } from '@/hooks/useEvmGovernanceFee';

const VOTE_LABELS = { yes: 'Yes', no: 'No', abstain: 'Abstain' };

const ProposalInfoSkeleton = () => (
  <div>
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div className="col-span-1 md:col-span-2 md:row-span-3 bg-steel-950 border border-steel-750 rounded-lg p-6 space-y-8">
        {/* Countdown skeleton */}
        <div className="space-y-2">
          <VaultSkeleton className="h-5 w-48 bg-steel-800" />
        </div>

        {/* Main content skeleton */}
        <div className="flex w-full justify-between gap-8 bg-steel-850 rounded-lg p-6 sm:flex-row flex-col">
          <div className="w-full space-y-4">
            <div className="flex justify-between items-start">
              <VaultSkeleton className="h-4 w-24 bg-steel-800" />
              <VaultSkeleton className="h-4 w-32 bg-steel-700" />
            </div>
            <div className="space-y-2">
              <VaultSkeleton className="h-4 w-32 bg-steel-800" />
              <VaultSkeleton className="h-16 w-full bg-steel-700" />
            </div>
          </div>
          <div className="w-full space-y-3">
            {[...Array(4)].map((_, idx) => (
              <div key={idx} className="flex justify-between">
                <VaultSkeleton className="h-4 w-24 bg-steel-800" />
                <VaultSkeleton className="h-4 w-32 bg-steel-700" />
              </div>
            ))}
          </div>
        </div>

        {/* Voting buttons skeleton */}
        <div className="space-y-4">
          {[...Array(3)].map((_, idx) => (
            <VaultSkeleton key={idx} className="h-12 w-full bg-steel-850 rounded-lg" />
          ))}
          <div className="flex justify-center mt-4">
            <VaultSkeleton className="h-10 w-60 bg-steel-800 rounded-lg" />
          </div>
        </div>
      </div>

      {/* Votes section skeleton */}
      <div className="bg-steel-950 border border-steel-750 rounded-lg p-6">
        <div className="flex justify-between items-center mb-4">
          <div className="flex items-center gap-3">
            <VaultSkeleton className="h-6 w-16 bg-steel-800" />
            <VaultSkeleton className="h-6 w-8 bg-steel-700" />
          </div>
        </div>
        <div className="space-y-2">
          {[...Array(3)].map((_, idx) => (
            <div key={idx} className="flex items-center justify-between gap-2">
              <VaultSkeleton className="h-4 w-24 bg-steel-800" />
              <VaultSkeleton className="h-4 w-12 bg-steel-700" />
            </div>
          ))}
        </div>
      </div>

      {/* Information section skeleton */}
      <div className="bg-steel-950 border border-steel-750 rounded-lg p-6 space-y-6">
        <div className="space-y-3">
          <VaultSkeleton className="h-6 w-24 bg-steel-800" />
          {[...Array(5)].map((_, idx) => (
            <div key={idx} className="flex justify-between">
              <VaultSkeleton className="h-4 w-20 bg-steel-800" />
              <VaultSkeleton className="h-4 w-32 bg-steel-700" />
            </div>
          ))}
        </div>
        <div className="space-y-2">
          <VaultSkeleton className="h-6 w-20 bg-steel-800" />
          <VaultSkeleton className="h-8 w-full bg-steel-700 rounded" />
        </div>
      </div>
    </div>
  </div>
);

export const ProposalInfo = ({ proposalId, initialVote }) => {
  const { currencyLabel } = useCurrency();
  const { user } = useAuth();
  const { walletAddress, isWalletConnected } = useRewardsWalletConnection();
  const { openModal } = useModalControls();
  const router = useRouter();

  const { data: response, refetch } = useGovernanceProposal(proposalId);

  const proposalInfo = response?.data?.proposal;

  // Termination proposals show the same wind-down timeline as the vault's Activity tab.
  const isTermination = proposalInfo?.proposalType === 'termination';
  const { data: governanceActivity } = useVaultActivity(isTermination ? proposalInfo?.vaultId : undefined, {
    page: 1,
    limit: 50,
    sortOrder: 'DESC',
    filter: 'governance',
  });
  const terminationActivity = (governanceActivity?.data?.items || governanceActivity?.items || []).find(
    a => a.activityType === 'termination' && a.proposal?.id === proposalInfo?.id
  );

  useRefetchWhenProposalStatusMayChange(proposalInfo, refetch);
  const proposalBurnAssetsInfo = response?.data?.burnAssets;
  const proposalDistributionInfo = response?.data?.distributionInfo;
  const proposalDistributionStatus = response?.data?.distributionStatus;
  // V13 Robinhood vaults: payouts open after a safety window and can be stopped before that.
  const evmDistributionTiming = response?.data?.evmDistributionTiming;
  // EVM distributions: what is being paid out, and the payouts sent so far.
  const evmDistribution = response?.data?.evmDistribution;
  const proposalFungibleTokensInfo = response?.data?.fungibleTokens;
  const proposalNonFungibleTokensInfo = response?.data?.nonFungibleTokens;
  const marketplaceActionsInfo = response?.data?.marketplaceActions;
  // Robinhood market actions are Uniswap swaps: symbols come from the vault's tokens, not `assetName`.
  const [canVote, setCanVote] = useState(response?.data?.canVote);
  const votes = response?.data?.votes || [];
  const totalVotes = response?.data?.votes?.length;
  const proposer = response?.data?.proposer;
  const [selectedVote, setSelectedVote] = useState(response?.data?.selectedVote ?? initialVote);
  // The vote actually recorded. `selectedVote` is also the option picked before confirming,
  // so the "You voted" state must not read it or it shows as soon as an option is clicked.
  const [castVote, setCastVote] = useState(response?.data?.selectedVote);

  const getTerminationProgress = status => {
    const statuses = [
      'initiated',
      'nft_burning',
      'nft_burned',
      'lp_removal_pending',
      'lp_removal_awaiting',
      'lp_return_received',
      'vt_burned',
      'ada_in_treasury',
      'claims_created',
      'claims_processing',
      'claims_complete',
      'vault_burned',
      'treasury_cleaned',
    ];
    const currentIndex = statuses.indexOf(status);
    return currentIndex >= 0 ? Math.round(((currentIndex + 1) / statuses.length) * 100) : 0;
  };

  const handleOwnerProposalClick = id => {
    router.navigate({
      to: '/profile/$id',
      params: { id },
    });
  };

  const informationItems = [
    {
      label: 'Proposer',
      value: proposer?.address
        ? `${proposer.address.substring(0, 6)}...${proposer.address.substring(proposer.address.length - 6)}`
        : 'N/A',
      onClick: () => proposer && handleOwnerProposalClick(proposer?.id),
    },
    ...(proposalInfo?.ipfsHash ? [{ label: 'IPFS', value: proposalInfo.ipfsHash }] : []),
    { label: 'Voting system', value: proposalInfo?.votingSystem ?? 'Single choice' },
    { label: 'Start at', value: proposalInfo?.startDate ? formatDateWithTime(proposalInfo.startDate) : 'N/A' },
    { label: 'End at', value: proposalInfo?.endDate ? formatDateWithTime(proposalInfo.endDate) : 'N/A' },
    ...(proposalInfo?.status === 'executed'
      ? [
          {
            label: 'Executed',
            value: proposalInfo?.executionDate ? formatDateWithTime(proposalInfo.executionDate) : 'Yes',
          },
        ]
      : []),
  ];

  const getProposalData = () => {
    const executionOptions = {
      label: 'Execution Options',
      value: ProposalTypeLabels[proposalInfo?.proposalType] || 'N/A',
    };

    switch (proposalInfo?.proposalType) {
      case 'staking': {
        const stakingItems = [executionOptions];
        if (proposalFungibleTokensInfo?.length > 0) {
          stakingItems.push({
            label: 'Fungible Tokens',
            value: proposalFungibleTokensInfo,
            type: 'fungible_tokens_list',
          });
        }
        if (proposalNonFungibleTokensInfo?.length > 0) {
          stakingItems.push({
            label: 'Non Fungible Tokens',
            value: proposalNonFungibleTokensInfo,
            type: 'non_fungible_tokens_list',
          });
        }
        return stakingItems;
      }

      case 'distribution': {
        const distributionItems = [executionOptions];

        if (proposalDistributionInfo) {
          distributionItems.push({
            label: 'Total Amount',
            value: `${proposalDistributionInfo.totalAdaAmount?.toLocaleString()} ${currencyLabel}`,
          });
          distributionItems.push({
            label: 'Eligible Recipients',
            value: `${proposalDistributionInfo.eligibleHolders} of ${proposalDistributionInfo.totalHolders} holders`,
          });
          if (proposalDistributionInfo.skippedHolders > 0) {
            distributionItems.push({
              label: 'Skipped Recipients',
              value: `${proposalDistributionInfo.skippedHolders} (below min ${proposalDistributionInfo.minAdaPerRecipient} ${currencyLabel})`,
            });
          }
        }

        // EVM distributions: amount, payouts and timing live in <EvmDistributionStatus /> only.

        if (proposalDistributionStatus) {
          distributionItems.push({
            label: 'Batches',
            value: `${proposalDistributionStatus.completedBatches}/${proposalDistributionStatus.totalBatches} completed`,
          });
          if (proposalDistributionStatus.totalDistributed) {
            const distributedAda = parseInt(proposalDistributionStatus.totalDistributed) / 1000000;
            distributionItems.push({
              label: 'Distributed',
              value: `${distributedAda.toLocaleString()} ${currencyLabel}`,
            });
          }
        }

        return distributionItems;
      }

      case 'termination':
        return [executionOptions, { type: 'termination_notice' }];

      case 'burning':
        return proposalBurnAssetsInfo?.length > 0
          ? [executionOptions, { label: 'Burn Assets', value: proposalBurnAssetsInfo, type: 'burn_assets_list' }]
          : [];

      case 'buy_sell':
        return marketplaceActionsInfo.length > 0
          ? [executionOptions, { label: 'Actions', value: marketplaceActionsInfo, type: 'buy_sell_list' }]
          : [];

      case 'marketplace_action':
        return marketplaceActionsInfo.length > 0
          ? [executionOptions, { label: 'Actions', value: marketplaceActionsInfo, type: 'marketplace_actions_list' }]
          : [];

      case 'expansion': {
        const expansionItems = [executionOptions];
        const expansionConfig = proposalInfo?.metadata?.expansion;

        if (expansionConfig) {
          // Whitelisted Collections - show as expandable list
          if (expansionConfig.policyIds && expansionConfig.policyIds.length > 0) {
            expansionItems.push({
              label: 'Whitelisted Collections',
              value: {
                policyIds: expansionConfig.policyIds,
                labels: expansionConfig.labels || [],
              },
              type: 'expansion_policy_list',
            });
          }

          // Duration
          if (expansionConfig.noLimit) {
            expansionItems.push({
              label: 'Duration',
              value: 'No time limit',
            });
          } else if (expansionConfig.duration) {
            const days = Math.floor(expansionConfig.duration / (24 * 60 * 60 * 1000));
            const hours = Math.floor((expansionConfig.duration % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000));
            expansionItems.push({
              label: 'Duration',
              value: days > 0 ? `${days} day${days > 1 ? 's' : ''}` : `${hours} hour${hours > 1 ? 's' : ''}`,
            });
          }

          // Asset Max / Progress
          if (expansionConfig.noMax) {
            expansionItems.push({
              label: 'Asset Limit',
              value: 'No limit',
            });
          } else if (expansionConfig.assetMax) {
            const currentCount = expansionConfig.currentAssetCount || 0;
            const progressPercent = (currentCount / expansionConfig.assetMax) * 100;
            expansionItems.push({
              label: 'Asset Limit',
              value: `${currentCount} / ${expansionConfig.assetMax} assets (${progressPercent.toFixed(1)}%)`,
            });
          }

          // Pricing Method
          if (expansionConfig.priceType === 'limit' && expansionConfig.limitPrice) {
            expansionItems.push({
              label: 'Pricing Method',
              value: `Fixed: ${expansionConfig.limitPrice} VT per asset`,
            });
          } else if (expansionConfig.priceType === 'market') {
            expansionItems.push({
              label: 'Pricing Method',
              value: 'Market (current VT price)',
            });
          }
        }

        return expansionItems;
      }

      case 'asset_whitelist_update': {
        const whitelistItems = proposalInfo?.metadata?.assetsWhitelist ?? [];

        return whitelistItems.length > 0
          ? [
              executionOptions,
              {
                label: 'Policies to add',
                value: whitelistItems,
                type: 'asset_whitelist_update_list',
              },
            ]
          : [executionOptions];
      }

      case 'acquire_expansion': {
        const acquireExpansionItems = [executionOptions];
        const acquireExpansionConfig = proposalInfo?.metadata?.acquireExpansion;
        // Amounts are in the vault's native coin (maxAda is stored × 1e6 for both chains),
        // not the user's display currency.
        const isEvm = proposalInfo?.vault?.chainType === ChainType.ROBINHOOD;
        const nativeLabel = isEvm ? 'ETH' : 'ADA';
        const nativeSymbol = isEvm ? 'ETH' : '₳';

        if (acquireExpansionConfig) {
          // Duration
          if (acquireExpansionConfig.noLimit) {
            acquireExpansionItems.push({
              label: 'Duration',
              value: 'No time limit',
            });
          } else if (acquireExpansionConfig.duration) {
            const days = Math.floor(acquireExpansionConfig.duration / (24 * 60 * 60 * 1000));
            const hours = Math.floor((acquireExpansionConfig.duration % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000));
            acquireExpansionItems.push({
              label: 'Duration',
              value: days > 0 ? `${days} day${days > 1 ? 's' : ''}` : `${hours} hour${hours > 1 ? 's' : ''}`,
            });
          }

          // Max ADA / Progress
          if (acquireExpansionConfig.noMax) {
            acquireExpansionItems.push({
              label: `${nativeLabel} Limit`,
              // Robinhood: "No Max" removes only the ETH maximum. One expansion can still mint at most
              // a set share of the VT supply, which limits the ETH it can take.
              value: isEvm ? 'No ETH maximum (the vault token cap per expansion still applies)' : 'No limit',
            });
          } else if (acquireExpansionConfig.maxAda) {
            const maxAdaAmount = acquireExpansionConfig.maxAda / 1000000; // stored × 1e6 → ADA / ETH
            // `currentAdaRaised` is only tracked for Cardano; on Robinhood show the cap alone
            // rather than a progress that always reads 0.
            if (isEvm) {
              acquireExpansionItems.push({
                label: `${nativeLabel} Limit`,
                value: `${maxAdaAmount.toLocaleString(undefined, { maximumFractionDigits: 6 })} ${nativeSymbol}`,
              });
            } else {
              const currentAdaRaised = (acquireExpansionConfig.currentAdaRaised || 0) / 1000000;
              const progressPercent = (currentAdaRaised / maxAdaAmount) * 100;
              acquireExpansionItems.push({
                label: `${nativeLabel} Limit`,
                value: `${currentAdaRaised.toLocaleString()} / ${maxAdaAmount.toLocaleString()} ₳ (${progressPercent.toFixed(1)}%)`,
              });
            }
          }

          // Pricing Method
          if (acquireExpansionConfig.priceType === 'limit' && acquireExpansionConfig.limitPrice) {
            acquireExpansionItems.push({
              label: 'Pricing Method',
              value: `Fixed: ${acquireExpansionConfig.limitPrice} VT per 1 ${nativeSymbol}`,
            });
          } else if (acquireExpansionConfig.priceType === 'market') {
            const marketPriceDisplay = acquireExpansionConfig.marketPriceSnapshot
              ? ` (${acquireExpansionConfig.marketPriceSnapshot.toFixed(6)} VT/${nativeSymbol} at proposal creation)`
              : '';
            acquireExpansionItems.push({
              label: 'Pricing Method',
              value: `Market (current LP price)${marketPriceDisplay}`,
            });
          } else if (acquireExpansionConfig.priceType === 'nav') {
            acquireExpansionItems.push({
              label: 'Pricing Method',
              value: 'NAV: vault value per VT at close',
            });
          }

          const recurringCfg = acquireExpansionConfig.recurring;
          if (recurringCfg) {
            const every =
              recurringCfg.intervalHours % 24 === 0
                ? `${recurringCfg.intervalHours / 24} day${recurringCfg.intervalHours === 24 ? '' : 's'}`
                : `${recurringCfg.intervalHours} h`;
            acquireExpansionItems.push({
              label: 'Repeats',
              value: `Every ${every}, ${recurringCfg.maxRounds ? `${recurringCfg.maxRounds} rounds` : 'until stopped'}`,
            });
          }
        }

        return acquireExpansionItems;
      }

      case 'cancel_expansion':
      case 'stop_recurring_expansion':
        return [executionOptions];

      case 'lp_migration': {
        const cfg = proposalInfo?.metadata?.lpMigration || {};
        const st = proposalInfo?.metadata?.lpMigrationState;
        const short = u => (u === 'lovelace' ? 'ADA' : `${u.slice(0, 8)}…${u.slice(-6)}`);
        const pairs = list =>
          (list || []).map(p => `${short(p.tokenAUnit)} / ${short(p.tokenBUnit)}`).join(', ') || '—';
        const stepLabels = {
          extract: 'Moving tokens to the treasury',
          remove: 'Waiting for VyFi to remove liquidity',
          deposit: 'Waiting for Minswap to add liquidity',
          sync: 'Updating vault assets',
          done: 'Done',
        };
        const items = [
          executionOptions,
          cfg.vyfiRemovals?.length
            ? { label: 'Leave VyFi pools', value: pairs(cfg.vyfiRemovals) }
            : { label: 'Deposit into Minswap', value: pairs(cfg.minswapDeposits) },
          { label: 'Slippage', value: `${(cfg.slippageBps ?? 100) / 100}%` },
        ];
        if (st) {
          items.push({ label: 'Progress', value: stepLabels[st.step] || st.step });
          if (st.lastError && st.step !== 'done') items.push({ label: 'Last status', value: st.lastError });
        }
        return items;
      }

      case 'index_reweight': {
        const reweight = proposalInfo?.metadata?.indexReweight;
        return reweight
          ? [executionOptions, { label: 'New weights', value: reweight, type: 'index_reweight' }]
          : [executionOptions];
      }

      default:
        return [];
    }
  };

  const voteOnProposal = useVoteOnProposal(proposalInfo?.vaultId);

  const isEvmVault = proposalInfo?.vault?.chainType === ChainType.ROBINHOOD;
  const { data: governanceFees } = useGovernanceFees();
  const { payFee: payEvmFee } = useEvmGovernanceFee();
  const buildVoteFeePayment = useBuildVoteFeePayment();
  const buildVoteFeeTransaction = useBuildVoteFeeTransaction();
  const wallet = useWallet('handler');

  // Wei string (EVM) or lovelace number (Cardano); 0 by default, which keeps
  // voting free and this whole path inert.
  const votingFee = BigInt((isEvmVault ? governanceFees?.data?.evm?.votingFee : governanceFees?.data?.votingFee) || 0);

  /**
   * Pay the voting fee, returning the proof fields to merge into the vote
   * request. Returns an empty object when no fee applies.
   *
   * Throws if payment fails, so the caller never records an unpaid vote.
   */
  const payVotingFee = async proposalId => {
    if (votingFee <= 0n) return {};

    if (isEvmVault) {
      const { data } = await buildVoteFeePayment.mutateAsync({ proposalId });
      const payment = data?.payment;
      if (!payment) return {};
      const feeTxHash = await payEvmFee(payment, walletAddress || user?.address);
      return { feeTxHash };
    }

    if (!wallet.handler) {
      throw new Error('Cardano wallet is required to pay the voting fee');
    }
    const { data } = await buildVoteFeeTransaction.mutateAsync({
      proposalId,
      data: { userAddress: walletAddress || user?.address },
    });
    const presignedTx = data?.presignedTx;
    if (!presignedTx) return {};

    const signature = await wallet.handler.signTx(presignedTx, true);
    if (!signature) {
      throw new Error('Voting fee signing was cancelled');
    }
    return { feeTransaction: presignedTx, feeSignatures: [signature] };
  };

  // `canVote: false` collapses three very different situations. Separating them
  // is what lets the UI say why an option is unavailable instead of going dead.
  const voteState = useMemo(() => {
    if (castVote) return 'voted';
    if (canVote) return 'open';
    if (!user || !isWalletConnected) return 'signed-out';
    return 'no-power';
  }, [castVote, canVote, user, isWalletConnected]);

  const handleVote = async (proposalId, voteType) => {
    const activeVoterAddress = walletAddress || user?.address;

    if (!user || !isWalletConnected || !activeVoterAddress) {
      openModal('LoginModal');
      return;
    }

    openModal('VoteConfirmModal', {
      voteType,
      proposalTitle: proposalInfo?.title,
      votingFee,
      isEvmVault,
      // Errors deliberately propagate: VoteConfirmModal keeps itself open and
      // renders the failure next to the action, instead of closing into a
      // detached toast while a wallet prompt is still on screen.
      onConfirm: async () => {
        // Pay the voting fee first, when one is configured. Zero fee — the
        // default — skips this entirely and votes exactly as before.
        const feeProof = await payVotingFee(proposalId);

        await voteOnProposal.mutateAsync({
          proposalId,
          voteData: {
            vote: voteType.toLowerCase(),
            voterAddress: activeVoterAddress,
            ...feeProof,
          },
        });
        setCanVote(false);
        setSelectedVote(voteType);
        setCastVote(voteType);
        toast.success('Your vote has been recorded successfully');
        await refetch();
      },
    });
  };

  const handleExportVotes = () => {
    try {
      if (!votes || votes.length === 0) {
        toast.error('No votes to export');
        return;
      }

      toast.loading('Preparing CSV...', { id: 'download' });

      const headers = ['Vote', 'Wallet Address', 'Voting Weight (VT)', 'Timestamp'];

      const rows = votes.map(vote => {
        return [
          vote.vote || 'N/A',
          vote.voterAddress || 'N/A',
          vote.voteWeight || 'N/A',
          vote.timestamp ? formatDateTime(vote.timestamp) : vote.createdAt ? formatDateTime(vote.createdAt) : 'N/A',
        ];
      });

      const csvContent =
        'data:text/csv;charset=utf-8,' +
        [headers, ...rows].map(row => row.map(value => `"${String(value).replace(/"/g, '""')}"`).join(',')).join('\n');

      const encodedUri = encodeURI(csvContent);
      const link = document.createElement('a');
      link.setAttribute('href', encodedUri);
      link.setAttribute('download', `proposal_${proposalInfo?.id || 'votes'}_votes.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      toast.success('CSV downloaded successfully', { id: 'download' });
    } catch (err) {
      console.error(err);
      toast.error('Failed to export CSV', { id: 'download' });
    }
  };

  useEffect(() => {
    if (response?.data?.canVote !== undefined) {
      setCanVote(response.data.canVote);
    }
    if (response?.data?.selectedVote !== undefined) {
      setSelectedVote(response.data.selectedVote ?? initialVote);
      setCastVote(response.data.selectedVote);
    }
  }, [response?.data?.canVote, response?.data?.selectedVote, initialVote]);

  if (!proposalInfo) {
    return <ProposalInfoSkeleton />;
  }

  // Same "What happens if this passes" block as in the create modal, shown for every status.
  const acquireExpansionCfg = proposalInfo?.metadata?.acquireExpansion;
  // Dilution is measured against the supply before the raise, so only while the vote is open:
  // once an expansion has run, the supply already includes the new VT.
  const outcomeSupply = ['active', 'upcoming'].includes(proposalInfo.status)
    ? Number(proposalInfo?.vault?.ftTokenSupply) || 0
    : 0;
  const isEvmProposalVault = proposalInfo?.vault?.chainType === ChainType.ROBINHOOD;
  const expansionCfg = proposalInfo?.metadata?.expansion;
  const expansionOutcome =
    proposalInfo.proposalType === 'acquire_expansion' && acquireExpansionCfg
      ? isEvmProposalVault
        ? buildEvmOutcome({
            duration: acquireExpansionCfg.noLimit ? null : acquireExpansionCfg.duration,
            maxEth: (Number(acquireExpansionCfg.maxAda) || 0) / 1e6,
            noMax: !!acquireExpansionCfg.noMax,
            price: Number(acquireExpansionCfg.limitPrice) || 0,
            supply: outcomeSupply,
            ticker: proposalInfo?.vault?.vault_token_ticker,
            isIndex: proposalInfo?.vault?.vaultArchetype === 'index_weighted',
            nav: acquireExpansionCfg.priceType === 'nav',
            recurring: acquireExpansionCfg.recurring ?? null,
          })
        : buildCardanoOutcome({
            duration: acquireExpansionCfg.noLimit ? null : acquireExpansionCfg.duration,
            maxAda: (Number(acquireExpansionCfg.maxAda) || 0) / 1e6,
            noMax: !!acquireExpansionCfg.noMax,
            priceType: acquireExpansionCfg.priceType,
            price: Number(acquireExpansionCfg.limitPrice) || 0,
            supply: outcomeSupply,
            ticker: proposalInfo?.vault?.vault_token_ticker,
          })
      : proposalInfo.proposalType === 'expansion' && expansionCfg
        ? buildExpansionOutcome({
            assetNames: expansionCfg.evmAssets?.length
              ? expansionCfg.evmAssets.map(a => a.label || a.contractAddress)
              : (expansionCfg.policyIds || []).map((id, i) => expansionCfg.labels?.[i] || id),
            duration: expansionCfg.noLimit ? null : expansionCfg.duration,
            assetMax: Number(expansionCfg.assetMax) || 0,
            noMax: !!expansionCfg.noMax,
            priceType: expansionCfg.priceType,
            limitPrice: Number(expansionCfg.limitPrice) || 0,
            ticker: proposalInfo?.vault?.vault_token_ticker,
            isEvm: isEvmProposalVault,
            supply: outcomeSupply,
          })
        : null;
  const handleShareProposalLink = async e => {
    e.preventDefault();
    // Same origin fallback as the vault share link: VITE_WEB_LINK is not set on every environment.
    const origin = import.meta.env.VITE_WEB_LINK || window.location.origin;
    const link = `${origin.replace(/\/$/, '')}/proposals/${proposalId}`;

    const isMobile = /Android|iPhone|iPad|iPod|Opera Mini|IEMobile|WPDesktop/i.test(navigator.userAgent);

    try {
      if (isMobile && navigator.share) {
        await navigator.share({ title: proposalInfo?.title, url: link });
        toast.success('Link shared successfully');
      } else {
        await navigator.clipboard.writeText(link).then(
          () => toast.success('Link copied to clipboard'),
          () => toast.error('Could not copy to clipboard')
        );
      }
    } catch (err) {
      console.error('Error sharing proposal link:', err);
    }
  };

  // One page: voting, the tally and the details are shown together.
  const showVotePanel = true;
  const showResultsPanel = true;
  // A list of Uniswap swaps needs the full card width, so title/description stack above it.
  const hasEvmSwapTable =
    proposalInfo?.vault?.chainType === ChainType.ROBINHOOD &&
    Array.isArray(marketplaceActionsInfo) &&
    marketplaceActionsInfo.some(a => a?.market === 'Uniswap' && a?.inputAsset);

  return (
    <div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="col-span-1 md:col-span-2 md:row-span-3 bg-steel-950 border border-steel-750 rounded-lg p-6 flex flex-col gap-8">
          <div className="order-1 space-y-2">
            <div className="text-dark-100 text-md mb-3 flex flex-wrap items-center gap-3">
              <ProposalTypeBadge type={proposalInfo?.proposalType} compact />
              <ProposalEndDate
                startDate={proposalInfo?.startDate}
                endDate={proposalInfo?.endDate}
                proposalStatus={proposalInfo.status}
              />
              <HintTooltip content="Share proposal link" className="ml-auto">
                <button
                  type="button"
                  aria-label="Share proposal link"
                  onClick={handleShareProposalLink}
                  className="bg-steel-850 px-2 py-1 rounded-full text-sm flex items-center justify-center gap-1 hover:bg-steel-750 transition-colors h-7 min-w-[28px]"
                >
                  <Share className="w-4 h-4 text-orange-500" />
                </button>
              </HintTooltip>
            </div>
            {proposalInfo?.status !== 'active' && (
              <>
                <h2 className="text-2xl font-semibold tracking-tight text-white break-words">{proposalInfo?.title}</h2>
                {proposalInfo?.description && proposalInfo.description !== proposalInfo.title && (
                  <p className="text-gray-400 break-words whitespace-pre-line">{proposalInfo.description}</p>
                )}
              </>
            )}
          </div>

          <div
            className={`order-3 flex w-full justify-between gap-8 bg-steel-850 rounded-lg p-6 flex-col ${
              hasEvmSwapTable ? '' : 'sm:flex-row'
            } ${showResultsPanel ? '' : 'hidden'}`}
          >
            <div className="w-full">
              <p className="text-xs font-medium uppercase tracking-wider text-dark-100 mb-3">Details</p>
              <div className="space-y-3">
                {proposalInfo &&
                  (() => {
                    const proposalData = getProposalData();
                    if (proposalData.length === 0) {
                      return informationItems.map((item, index) => (
                        <ProposalField key={index} label={item.label} value={item.value} onClick={item.onClick} />
                      ));
                    }

                    return proposalData.map((item, index) => {
                      if (item.type === 'list') {
                        return <ProposalListField key={index} label={item.label} value={item.value} />;
                      }

                      if (item.type === 'marketplace_actions_list') {
                        return (
                          <MarketplaceActionsList
                            key={index}
                            actions={item.value}
                            type="marketplace"
                            chainType={proposalInfo?.vault?.chainType}
                            vaultId={proposalInfo?.vaultId}
                          />
                        );
                      }

                      if (item.type === 'buy_sell_list') {
                        return (
                          <MarketplaceActionsList
                            key={index}
                            actions={item.value}
                            type="buy_sell"
                            chainType={proposalInfo?.vault?.chainType}
                            vaultId={proposalInfo?.vaultId}
                          />
                        );
                      }

                      if (item.type === 'distribution_assets_list') {
                        return <AssetsList key={index} assets={item.value} title="Distribution Assets" />;
                      }

                      if (item.type === 'burn_assets_list') {
                        return <AssetsList key={index} assets={item.value} title="Burn Assets" />;
                      }

                      if (item.type === 'fungible_tokens_list') {
                        return <AssetsList key={index} assets={item.value} title="Fungible Tokens" />;
                      }

                      if (item.type === 'non_fungible_tokens_list') {
                        return <AssetsList key={index} assets={item.value} title="Non Fungible Tokens" />;
                      }

                      if (item.type === 'expansion_policy_list') {
                        const { policyIds, labels } = item.value;
                        return (
                          <div key={index} className="space-y-2">
                            <h3 className="text-sm font-medium text-gray-400">{item.label}</h3>
                            <div className="bg-steel-900 rounded-lg p-4 space-y-3">
                              {policyIds.map((policyId, idx) => {
                                const label = labels && labels[idx] ? labels[idx] : null;
                                return (
                                  <div
                                    key={idx}
                                    className="p-3 bg-steel-850 rounded hover:bg-steel-800 transition-colors space-y-2"
                                  >
                                    {label && <div className="text-sm text-white font-medium">{label}</div>}
                                    <div className="flex items-center gap-2">
                                      <span className="text-xs font-mono text-gray-400 break-all flex-1">
                                        {policyId}
                                      </span>
                                      <button
                                        onClick={e => {
                                          e.stopPropagation();
                                          navigator.clipboard
                                            .writeText(policyId)
                                            .then(() => {
                                              toast.success('Policy ID copied to clipboard');
                                            })
                                            .catch(err => {
                                              console.error('Failed to copy:', err);
                                              toast.error('Failed to copy to clipboard');
                                            });
                                        }}
                                        className="p-1 hover:bg-steel-700 rounded-md transition-colors flex-shrink-0"
                                        type="button"
                                        title="Copy Policy ID"
                                      >
                                        <Copy className="w-4 h-4 text-gray-400 hover:text-white" />
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      }

                      if (item.type === 'index_reweight') {
                        return <IndexReweightSummary key={index} reweight={item.value} label={item.label} />;
                      }

                      if (item.type === 'asset_whitelist_update_list') {
                        return <AssetWhitelistUpdateList key={index} assets={item.value} label={item.label} />;
                      }

                      return <ProposalField key={index} label={item.label} value={item.value} />;
                    });
                  })()}
              </div>
            </div>
          </div>
          {expansionOutcome && (
            <div className={`order-4 ${showResultsPanel ? '' : 'hidden'}`}>
              <ProposalOutcome
                defaultCollapsed
                storageKey={proposalInfo.proposalType === 'expansion' ? 'expansion' : 'acquire-expansion'}
                title={
                  ['active', 'upcoming'].includes(proposalInfo.status)
                    ? 'What happens if this passes'
                    : 'What this proposal does'
                }
                summary={expansionOutcome.summary}
                steps={expansionOutcome.steps}
              />
            </div>
          )}
          {/* Before the vote is decided, say what a passed termination will do. Afterwards the timeline shows it. */}
          {isTermination && (proposalInfo.status === 'active' || proposalInfo.status === 'upcoming') && (
            <div className="order-4">
              <ProposalOutcome
                defaultCollapsed
                storageKey="proposal-page-termination"
                summary={TERMINATION_OUTCOME_SUMMARY}
                steps={
                  proposalInfo?.vault?.chainType === ChainType.ROBINHOOD
                    ? buildEvmTerminationSteps()
                    : buildCardanoTerminationSteps()
                }
              />
            </div>
          )}
          <div className={`order-2 space-y-4 ${showVotePanel ? '' : 'hidden'}`}>
            {terminationActivity && proposalInfo.status !== 'active' ? (
              <TerminationTimeline
                activity={terminationActivity}
                chainType={proposalInfo?.vault?.chainType}
                heading="What happened"
              />
            ) : proposalInfo?.executionError?.errorCode === 'WAITING_FOR_VAULT_STATE' ? (
              // Passed, and runs on its own once the vault is ready (e.g. an expansion still running).
              <ProposalStatusTimeline
                outcome={{
                  tone: 'orange',
                  title: 'Waiting to run',
                  pill: 'Passed',
                  text: proposalInfo.executionError.userFriendlyMessage || proposalInfo.executionError.message,
                }}
              />
            ) : proposalInfo?.executionError ? (
              <ProposalStatusTimeline
                outcome={{
                  tone: 'rose',
                  title: 'Execution',
                  pill: 'Failed',
                  mono: true,
                  text: proposalInfo.executionError.userFriendlyMessage || proposalInfo.executionError.message,
                  date: proposalInfo.executionError.timestamp,
                }}
              />
            ) : proposalInfo.status === 'active' ? (
              <>
                <div className="space-y-1">
                  <h2 className="text-xl font-semibold tracking-tight text-white">{proposalInfo?.title}</h2>
                  <p className="text-sm text-gray-400">
                    Pick an option, then confirm below. You can vote once, and only while the window is open.
                  </p>
                </div>

                <VoteStateBanner
                  state={voteState}
                  selectedVote={castVote}
                  tokenTicker={proposalInfo?.vault?.vault_token_ticker}
                  snapshotDate={proposalInfo?.createdAt ? formatDateWithTime(proposalInfo.createdAt) : null}
                  onConnect={() => openModal('LoginModal')}
                />

                <div aria-label="Vote options" className="space-y-4" role="radiogroup">
                  <VoteButton
                    voteType="yes"
                    icon={CheckCircle}
                    label="Yes, pass this Proposal"
                    canVote={canVote}
                    isSelected={selectedVote === 'yes'}
                    onClick={() => setSelectedVote('yes')}
                  />
                  <VoteButton
                    voteType="no"
                    icon={XCircle}
                    label="No, do not pass this Proposal"
                    canVote={canVote}
                    isSelected={selectedVote === 'no'}
                    onClick={() => setSelectedVote('no')}
                  />
                  {proposalInfo?.abstain && (
                    <VoteButton
                      voteType="abstain"
                      icon={Ellipsis}
                      label="Do nothing"
                      canVote={canVote}
                      isSelected={selectedVote === 'abstain'}
                      onClick={() => setSelectedVote('abstain')}
                    />
                  )}
                </div>

                {canVote && (
                  <div className="flex flex-col items-center gap-2">
                    <PrimaryButton
                      className="w-full sm:w-60"
                      disabled={!selectedVote}
                      onClick={() => (selectedVote ? handleVote(proposalInfo.id, selectedVote) : null)}
                    >
                      {selectedVote ? `Vote ${VOTE_LABELS[selectedVote] ?? selectedVote}` : 'Vote'}
                    </PrimaryButton>
                    {!selectedVote && <span className="text-xs text-gray-500">Select an option above to continue</span>}
                  </div>
                )}
              </>
            ) : proposalInfo.status === 'upcoming' ? (
              <div className="text-center py-8 space-y-4">
                <div className="text-gray-300">Voting for this proposal has not yet started.</div>
                <div className="text-sm text-gray-500">
                  Voting buttons will appear here once the voting period begins.
                </div>
              </div>
            ) : proposalInfo.status === 'passed' ? (
              <div className="bg-green-500/10 border border-green-500/30 rounded-lg p-6 text-center space-y-3">
                <div className="flex items-center justify-center space-x-2">
                  <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-green-500"></div>
                  <h3 className="text-lg font-semibold text-green-500">Execution in Progress</h3>
                </div>
                {proposalInfo?.proposalType === 'termination' && proposalInfo?.vault?.terminationMetadata?.status ? (
                  <div className="space-y-3">
                    <div className="w-full bg-steel-800 rounded-full h-2">
                      <div
                        className="bg-green-500 h-2 rounded-full transition-all duration-500"
                        style={{
                          width: `${getTerminationProgress(proposalInfo.vault.terminationMetadata.status)}%`,
                        }}
                      />
                    </div>
                    <div className="text-gray-300 font-medium">
                      {getTerminationStatusMessage(proposalInfo.vault.terminationMetadata.status)}
                    </div>
                    {proposalInfo.vault.terminationMetadata.status === 'claims_created' ||
                    proposalInfo.vault.terminationMetadata.status === 'claims_processing' ? (
                      <div className="text-sm text-yellow-400 bg-yellow-500/10 border border-yellow-500/30 rounded p-3">
                        VT holders can now claim their share of assets and {currencyLabel}. Check the Claims tab to
                        process your claim.
                      </div>
                    ) : (
                      <div className="text-sm text-gray-400">
                        The termination process is running automatically. Please check back for updates.
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="text-gray-300">{getInProgressMessage(proposalInfo?.proposalType)}</div>
                    <div className="text-sm text-gray-400">
                      This proposal has been approved and is currently being executed on the blockchain. Please check
                      back shortly for the final status.
                    </div>
                  </>
                )}
              </div>
            ) : proposalInfo.status === 'executed' && evmDistribution ? (
              <EvmDistributionStatus
                distribution={evmDistribution}
                timing={evmDistributionTiming}
                chainType={proposalInfo?.vault?.chainType}
              />
            ) : proposalInfo.status === 'executed' ? (
              <ProposalStatusTimeline
                outcome={{
                  tone: 'emerald',
                  title: 'Outcome',
                  pill: 'Executed',
                  text: getSuccessMessage(proposalInfo?.proposalType, proposalInfo?.vault),
                }}
              />
            ) : proposalInfo?.status === 'rejected' ? (
              <ProposalStatusTimeline
                outcome={{
                  tone: 'rose',
                  title: 'Outcome',
                  pill: 'Rejected',
                  text: (() => {
                    const totals = response?.data?.totals;
                    const yesVotes = totals?.yes ? parseFloat(totals.yes) : 0;
                    const noVotes = totals?.no ? parseFloat(totals.no) : 0;
                    const abstainVotes = totals?.abstain ? parseFloat(totals.abstain) : 0;
                    if (yesVotes + noVotes + abstainVotes === 0) {
                      return 'No votes were cast during the voting period, so the proposal was rejected automatically.';
                    }
                    if (noVotes > yesVotes) {
                      return 'The majority voted against this proposal. See the results below.';
                    }
                    return 'The proposal did not meet the requirements to pass. See the results below.';
                  })(),
                }}
              />
            ) : null}
          </div>
        </div>

        <div className={`bg-steel-950 border border-steel-750 rounded-lg p-6 ${showResultsPanel ? '' : 'hidden'}`}>
          <div className="flex justify-between items-center mb-4">
            <div className="flex items-center gap-3">
              <h3 className="text-1xl font-bold">Votes</h3>
              <h3 className="text-orange-500 text-1xl font-bold">{totalVotes}</h3>
            </div>
            {votes.length > 0 && (
              <SecondaryButton className="text-sm py-1.5 px-3" onClick={handleExportVotes}>
                <Download className="w-4 h-4" />
                Export CSV
              </SecondaryButton>
            )}
          </div>
          <div className="space-y-2">
            {votes.length ? (
              votes.map((vote, index) => (
                <div key={index} className="flex items-center justify-between gap-2">
                  <div className="font-mono text-sm text-gray-400">{`${vote.voterAddress?.substring(0, 6)}...${vote.voterAddress?.substring(vote.voterAddress.length - 6)}`}</div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase ${
                      vote.vote === 'yes'
                        ? 'bg-emerald-500/15 text-emerald-500'
                        : vote.vote === 'no'
                          ? 'bg-rose-500/15 text-rose-500'
                          : 'bg-steel-750 text-dark-100'
                    }`}
                  >
                    {vote.vote}
                  </span>
                </div>
              ))
            ) : (
              <div className="text-center">No votes</div>
            )}
          </div>
        </div>
        <div
          className={`bg-steel-950 border border-steel-750 rounded-lg p-6 space-y-6 ${
            showResultsPanel ? '' : 'hidden'
          }`}
        >
          <div className="space-y-3">
            <h3 className="text-1xl font-bold">Results</h3>
            <VoteResultBar votes={proposalInfo.votes} hasAbstain={proposalInfo?.abstain} />
            <p className="text-xs text-dark-100">
              Voting power snapshot:{' '}
              {proposalInfo?.createdAt ? formatDateWithTime(proposalInfo.createdAt) : 'proposal creation'}
            </p>
          </div>
          <div className="space-y-3 border-t border-steel-750 pt-6">
            <h3 className="text-1xl font-bold">Information</h3>
            {informationItems.map((item, index) => (
              <div key={index} className="flex justify-between gap-4 text-sm">
                <div className="shrink-0 text-gray-400">{item.label}</div>
                <div
                  className={`text-right text-white ${item.onClick ? 'cursor-pointer hover:text-orange-500' : ''}`}
                  onClick={item.onClick}
                >
                  {item.value}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
