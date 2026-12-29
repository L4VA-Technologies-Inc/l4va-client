import { useCallback, useState, useMemo } from 'react';
import toast from 'react-hot-toast';
import { useWallet } from '@ada-anvil/weld/react';
import { useQueryClient } from '@tanstack/react-query';
import { formatUnits } from 'viem';
import { useAccount } from 'wagmi';

import Staking from '@/components/modals/CreateProposalModal/Staking';
import Distributing from '@/components/modals/CreateProposalModal/Distributing';
import { ConfirmModal } from '@/components/modals/CreateProposalModal/ConfirmModal';
import { ModalWrapper } from '@/components/shared/ModalWrapper';
import { LavaSteelInput } from '@/components/shared/LavaInput';
import { LavaSteelTextarea } from '@/components/shared/LavaTextarea';
import { LavaSteelSelect } from '@/components/shared/LavaSelect';
import PrimaryButton from '@/components/shared/PrimaryButton';
import SecondaryButton from '@/components/shared/SecondaryButton';
import Terminating from '@/components/modals/CreateProposalModal/Terminating.jsx';
import Burning from '@/components/modals/CreateProposalModal/Burning.jsx';
import Expansion from '@/components/modals/CreateProposalModal/Expansion.jsx';
import AcquireExpansion from '@/components/modals/CreateProposalModal/AcquireExpansion.jsx';
import LpMigration from '@/components/modals/CreateProposalModal/LpMigration';
import IndexReweight from '@/components/modals/CreateProposalModal/IndexReweight.jsx';
import { isIndexVault } from '@/components/vaults/index/indexVault.utils';
import {
  useCreateProposal,
  useGovernanceFees,
  useSubmitProposalFeePayment,
  useDeleteProposal,
  useVaultIndex,
} from '@/services/api/queries';
import { LavaIntervalPicker } from '@/components/shared/LavaIntervalPicker.js';
import {
  MIN_TIME_FOR_VOTING,
  MAX_TIME_FOR_VOTING,
  VAULT_STATUSES,
} from '@/components/vaults/constants/vaults.constants.js';
import { LavaDatePicker } from '@/components/shared/LavaDatePicker.jsx';
import { MarketActions } from '@/components/modals/CreateProposalModal/MarketActions/MarketActions.jsx';
import AssetWhitelistUpdate from '@/components/modals/CreateProposalModal/AssetWhitelistUpdate.jsx';
import { ChainType } from '@/utils/types';
import { useAuth } from '@/lib/auth/auth';
import { getWalletErrorMessage, isUserRejectedError } from '@/utils/walletErrors';
import { useEvmGovernanceFee } from '@/hooks/useEvmGovernanceFee';
import { formatDurationHuman } from '@/utils/core.utils';

const LP_OPTIONS = ['lp_vyfi_exit', 'lp_minswap_deposit'];

const cardanoExecutionOptions = [
  { value: 'marketplace_action', label: 'Market Actions' },
  { value: 'expansion', label: 'Vault Expansion' },
  { value: 'asset_whitelist_update', label: 'Update Asset Whitelist' },
  { value: 'acquire_expansion', label: 'Acquire Expansion' },
  { value: 'distribution', label: 'Distribution - Coming Soon', disabled: true },
  { value: 'staking', label: 'Staking - Coming Soon', disabled: true },
  { value: 'termination', label: 'Termination - Coming Soon', disabled: true },
  { value: 'burning', label: 'Burning - Coming Soon', disabled: true },
  { value: 'lp_vyfi_exit', label: 'Leave VyFi Pools' },
  { value: 'lp_minswap_deposit', label: 'Deposit into Minswap Pools' },
];

const evmExecutionOptions = [
  { value: 'marketplace_action', label: 'Market Actions (Swap)' },
  { value: 'expansion', label: 'Vault Expansion' },
  { value: 'acquire_expansion', label: 'Acquire Expansion' },
  { value: 'distribution', label: 'Distribution' },
  { value: 'termination', label: 'Termination' },
];

const initialProposalData = {
  isValid: true,
};

export const CreateProposalModal = ({ onClose, isOpen, vault }) => {
  const isEvmVault = vault?.chainType === ChainType.ROBINHOOD;
  const isIndex = isIndexVault(vault);
  // API minimum depends on holder count (small vaults can vote in 1 hour); fall back to the static bound.
  const minVotingMs = vault?.minVotingDurationMs ?? MIN_TIME_FOR_VOTING;
  // While an index vault's basket buy is trading the API refuses proposals; say why instead of
  // letting Create fail.
  const { data: indexOverview } = useVaultIndex(vault?.id, isEvmVault && isIndex && isOpen);
  const setupPending = isIndex ? (indexOverview?.setupPending ?? null) : null;
  // A running recurring expansion: it can be stopped, and no one-off acquire expansion can start
  // (every round reads the latest acquire-expansion terms).
  const seriesRunning = ['active', 'paused'].includes(vault?.expansionSchedule?.status);
  const isPlainExpansion = vault?.vaultStatus === VAULT_STATUSES.EXPANSION;
  const activeExecutionOptions = useMemo(() => {
    if (!isEvmVault) {
      // Cardano: a running (plain) expansion can be closed early by vote.
      return isPlainExpansion
        ? [{ value: 'cancel_expansion', label: 'Cancel Expansion' }, ...cardanoExecutionOptions]
        : cardanoExecutionOptions;
    }
    return isIndex
      ? [
          { value: 'index_reweight', label: 'Index Re-weight' },
          // Vault Expansion is disabled for index vaults for now; they grow via Acquire Expansion only.
          // Swaps too: an index vault trades only through re-weights (the API refuses swap proposals).
          ...evmExecutionOptions
            .filter(option => option.value !== 'expansion' && option.value !== 'marketplace_action')
            .map(option =>
              option.value === 'acquire_expansion' && seriesRunning
                ? { ...option, disabled: true, label: `${option.label} (recurring expansion running)` }
                : option
            ),
          ...(seriesRunning ? [{ value: 'stop_recurring_expansion', label: 'Stop Recurring Expansion' }] : []),
        ]
      : evmExecutionOptions;
  }, [isEvmVault, isIndex, seriesRunning, isPlainExpansion]);
  // Filter execution options based on vault status
  // During expansion or acquire_expansion, only Distribution is allowed (doesn't extract from vault),
  // plus Cancel Expansion, which only ends the running expansion early.
  const availableExecutionOptions = useMemo(() => {
    const isExpansion =
      vault.vaultStatus === VAULT_STATUSES.EXPANSION || vault.vaultStatus === VAULT_STATUSES.ACQUIRE_EXPANSION;

    if (isExpansion) {
      return activeExecutionOptions.map(option => {
        if (option.value === 'distribution' || option.value === 'cancel_expansion') {
          return option;
        }
        return {
          ...option,
          disabled: true,
          label: option.label + ' (Not available during expansion)',
        };
      });
    }

    return activeExecutionOptions;
  }, [vault.vaultStatus, activeExecutionOptions]);

  const [proposalTitle, setProposalTitle] = useState('');
  const [proposalDescription, setProposalDescription] = useState('');
  // Open on the option the vault is about to use, but never on one the current
  // status has disabled — during either expansion only Distribution is live.
  const [selectedOption, setSelectedOption] = useState(() => {
    const preferred = isIndex ? 'index_reweight' : 'marketplace_action';
    const isEnabled = value => availableExecutionOptions.some(option => option.value === value && !option.disabled);
    if (isEnabled(preferred)) return preferred;
    return availableExecutionOptions.find(option => !option.disabled)?.value ?? preferred;
  });
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [proposalData, setProposalData] = useState(initialProposalData);
  const [proposalStartDate, setProposalStartDate] = useState(null);
  const [proposalDuration, setProposalDuration] = useState(null);
  const [error, setError] = useState(false);
  const [status, setStatus] = useState('idle');

  const { user } = useAuth();
  const wallet = useWallet('handler', 'isConnected');
  const { isConnected: isEvmConnected } = useAccount();
  const queryClient = useQueryClient();
  const createProposalMutation = useCreateProposal();
  const submitProposalFeePayment = useSubmitProposalFeePayment();
  const deleteProposalMutation = useDeleteProposal();
  const { data: governanceFees } = useGovernanceFees();
  const { payFee: payEvmFee } = useEvmGovernanceFee();

  const isWalletConnected = isEvmVault ? isEvmConnected : wallet.isConnected;
  const connectWalletLabel = isEvmVault ? 'Robinhood wallet' : 'Cardano wallet';

  const refreshProposals = () => queryClient.invalidateQueries({ queryKey: ['governance-proposals', vault.id] });

  // Market action proposals are charged per NFT/item acted on (one fee unit per
  // marketplace action), matching the backend's per-item governance fee. Mirrors
  // the item-count logic used when building the marketplaceActions payload below.
  const marketplaceActionsCount = useMemo(() => {
    if (selectedOption !== 'marketplace_action') return 1;
    const marketActionType = proposalData.marketActionType || 'buy';
    switch (marketActionType) {
      case 'swap':
        return Math.max((proposalData.swapActions || []).length, 1);
      case 'update_list':
        return Math.max(
          (proposalData.updateListingAssets || []).filter(asset => asset.newPrice && Number(asset.newPrice) > 0).length,
          1
        );
      case 'sell':
      case 'buy_sell':
      case 'buy':
        return Math.max((proposalData.buyingSellingOptions || []).length, 1);
      case 'cancel_offer':
        return Math.max((proposalData.cancelOfferAssets || []).length, 1);
      case 'unlist':
        return Math.max((proposalData.unlistAssets || []).length, 1);
      default:
        return 1;
    }
  }, [selectedOption, proposalData]);

  // Get fee for current proposal type. Cardano fees are lovelace numbers; EVM
  // fees live in a separate `evm` block as wei decimal strings, so both are
  // normalised to BigInt here and formatted per chain at render time.
  const currentProposalFee = useMemo(() => {
    const fees = isEvmVault ? governanceFees?.data?.evm : governanceFees?.data;
    if (!fees) return 0n;
    const feeMap = {
      marketplace_action: fees.proposalFeeMarketplaceAction,
      distribution: fees.proposalFeeDistribution,
      expansion: fees.proposalFeeExpansion,
      acquire_expansion: fees.proposalFeeExpansion, // Use same fee as expansion
      asset_whitelist_update: fees.proposalFeeAssetWhitelistUpdate,
      index_reweight: fees.proposalFeeMarketplaceAction, // Same fee as market actions (backend mirrors this)
      stop_recurring_expansion: fees.proposalFeeExpansion, // Same fee as expansion (backend mirrors this)
      cancel_expansion: fees.proposalFeeExpansion, // Same fee as expansion (backend mirrors this)
      lp_vyfi_exit: fees.proposalFeeMarketplaceAction, // Same fee as market actions (backend mirrors this)
      lp_minswap_deposit: fees.proposalFeeMarketplaceAction,
      staking: fees.proposalFeeStaking,
      termination: fees.proposalFeeTermination,
      burning: fees.proposalFeeBurning,
    };
    // Per-item scaling is Cardano only: the EVM fee is a flat per-type transfer (backend mirrors this).
    const quantity = !isEvmVault && selectedOption === 'marketplace_action' ? marketplaceActionsCount : 1;
    return BigInt(feeMap[selectedOption] || 0) * BigInt(quantity);
  }, [governanceFees, selectedOption, isEvmVault, marketplaceActionsCount]);

  const handleCreateProposal = () => {
    if (!isWalletConnected) {
      toast.error(`Please connect your ${connectWalletLabel} first`);
      return;
    }

    // Validate voting duration constraints
    if (proposalDuration && (proposalDuration < minVotingMs || proposalDuration > MAX_TIME_FOR_VOTING)) {
      toast.error(
        `Voting duration must be between ${formatDurationHuman(minVotingMs)} and ${formatDurationHuman(
          MAX_TIME_FOR_VOTING
        )}. Please adjust the voting period.`,
        { duration: 5000 }
      );
      setError(true);
      return;
    }

    if (!isValidProposal()) {
      setError(false);
      setShowConfirmation(true);
    } else {
      setError(true);
    }
  };

  const isValidProposal = () => {
    const selected = availableExecutionOptions.find(option => option.value === selectedOption);
    return (
      !selected ||
      selected.disabled ||
      !proposalTitle.trim() ||
      proposalTitle.length > 200 ||
      !proposalDescription.trim() ||
      proposalDescription.length > 500 ||
      !proposalData.isValid ||
      !proposalStartDate ||
      !proposalDuration
    );
  };

  const handleConfirmCreate = async () => {
    setShowConfirmation(false);
    setStatus('creating');
    try {
      // Step 1: Check if wallet is connected
      if (!isWalletConnected) {
        toast.error(`Please connect your ${connectWalletLabel} first`);
        setStatus('idle');
        return;
      }

      // Step 2: Build proposal payload
      const proposalPayload = {
        title: proposalTitle,
        description: proposalDescription,
        type: LP_OPTIONS.includes(selectedOption) ? 'lp_migration' : selectedOption,
        startDate: proposalStartDate.toISOString(),
        duration: proposalDuration,
      };

      if (selectedOption === 'staking') {
        proposalPayload.fts = proposalData.fts || [];
        proposalPayload.nfts = proposalData.nfts || [];
      } else if (selectedOption === 'distribution') {
        if (isEvmVault) {
          proposalPayload.distributionAmount = proposalData.distributionAmount;
          proposalPayload.distributionAsset = proposalData.distributionAsset;
        } else {
          proposalPayload.distributionLovelaceAmount = proposalData.distributionLovelaceAmount;
        }
      } else if (selectedOption === 'expansion') {
        if (isEvmVault) {
          proposalPayload.expansionEvmAssets = proposalData.expansionEvmAssets || [];
        } else {
          proposalPayload.expansionPolicyIds = proposalData.expansionPolicyIds || [];
        }
        proposalPayload.expansionDuration = proposalData.expansionDuration;
        proposalPayload.expansionNoLimit = proposalData.expansionNoLimit || false;
        proposalPayload.expansionAssetMax = proposalData.expansionAssetMax;
        proposalPayload.expansionNoMax = proposalData.expansionNoMax || false;
        proposalPayload.expansionPriceType = proposalData.expansionPriceType || 'market';
        proposalPayload.expansionLimitPrice = proposalData.expansionLimitPrice;
      } else if (selectedOption === 'asset_whitelist_update') {
        proposalPayload.assetsWhitelist = proposalData.assetsWhitelist || [];
      } else if (selectedOption === 'acquire_expansion') {
        proposalPayload.acquireExpansionDuration = proposalData.acquireExpansionDuration;
        proposalPayload.acquireExpansionNoLimit = proposalData.acquireExpansionNoLimit || false;
        proposalPayload.acquireExpansionMaxAda = proposalData.acquireExpansionMaxAda;
        proposalPayload.acquireExpansionNoMax = proposalData.acquireExpansionNoMax || false;
        proposalPayload.acquireExpansionPriceType = proposalData.acquireExpansionPriceType || 'market';
        proposalPayload.acquireExpansionLimitPrice = proposalData.acquireExpansionLimitPrice;
        if (proposalData.acquireExpansionRecurring) {
          proposalPayload.acquireExpansionRecurring = proposalData.acquireExpansionRecurring;
        }
      } else if (selectedOption === 'index_reweight') {
        proposalPayload.indexReweight = proposalData.indexReweight;
      } else if (LP_OPTIONS.includes(selectedOption)) {
        proposalPayload.lpMigration = proposalData.lpMigration;
      } else if (selectedOption === 'termination') {
        proposalPayload.metadata = {
          proposalStart: proposalData.proposalStart || null,
          terminateAssets: proposalData.terminateAssets || [],
        };
      } else if (selectedOption === 'burning') {
        proposalPayload.metadata = {
          burnAssets: proposalData.burnAssets || [],
        };
      } else if (selectedOption === 'marketplace_action') {
        const marketActionType = proposalData.marketActionType || 'buy';

        // EVM: Uniswap swap proposal
        if (marketActionType === 'evm_swap') {
          proposalPayload.marketplaceActions = (proposalData.evmSwapActions || []).map(action => ({
            exec: 'SELL',
            inputAsset: action.inputAsset,
            expectedOutputAsset: action.outputAsset,
            amount: action.amount,
            humanAmount: action.humanAmount,
            market: 'Uniswap',
            assetId: '',
          }));
          // EVM: sell a vault NFT at a buyer's offer (Seaport)
        } else if (marketActionType === 'evm_nft_sell_offer') {
          const o = proposalData.evmNftSellOffer;
          proposalPayload.marketplaceActions = [
            { exec: 'NFT_SELL_OFFER', offerId: o?.id, nftContract: o?.nft_contract, tokenId: o?.token_id },
          ];
          // EVM: list a vault NFT at a fixed price on OpenSea
        } else if (marketActionType === 'evm_nft_list') {
          const l = proposalData.evmNftList || {};
          proposalPayload.marketplaceActions = [
            {
              exec: 'NFT_LIST',
              nftContract: l.nftContract,
              tokenId: l.tokenId,
              priceWei: l.priceWei,
              durationSec: l.durationSec,
            },
          ];
          // EVM: withdraw an active listing
        } else if (marketActionType === 'evm_nft_unlist') {
          const u = proposalData.evmNftUnlist || {};
          proposalPayload.marketplaceActions = [
            { exec: 'NFT_UNLIST', nftContract: u.nft_contract, tokenId: u.token_id },
          ];
          // EVM: buy a listed NFT (Seaport / OpenSea)
        } else if (marketActionType === 'evm_nft_buy') {
          const b = proposalData.evmNftBuy || {};
          proposalPayload.marketplaceActions = [
            {
              exec: 'NFT_BUY',
              nftContract: b.nftContract,
              tokenId: b.tokenId,
              maxPriceWei: b.maxPriceWei,
              ...(b.listingOrderHash ? { listingOrderHash: b.listingOrderHash } : {}),
              ...(b.listingOrder ? { listingOrder: b.listingOrder } : {}),
            },
          ];
          // EVM: close position proposal
        } else if (marketActionType === 'evm_close_position') {
          const a = proposalData.evmClosePositionAction || {};
          proposalPayload.marketplaceActions = [
            {
              exec: 'CLOSE_POSITION',
              assetId: a.positionAsset || '',
              positionId: a.positionId,
              positionAsset: a.positionAsset,
              underlyingAsset: a.underlyingAsset,
              positionAmount: a.positionAmount,
              market: 'Uniswap',
            },
          ];
        } else if (marketActionType === 'swap') {
          proposalPayload.marketplaceActions = (proposalData.swapActions || []).map(action => ({
            assetId: action.assetId,
            exec: 'SELL',
            quantity: action.quantity,
            slippage: action.slippage,
            useMarketPrice: action.useMarketPrice !== false, // Default to true
            customPriceAda: action.useMarketPrice ? undefined : parseFloat(action.customPriceAda),
            market: 'DexHunter',
          }));
        } else if (marketActionType === 'update_list') {
          proposalPayload.marketplaceActions = (proposalData.updateListingAssets || [])
            .filter(asset => asset.newPrice && Number(asset.newPrice) > 0)
            .map(asset => ({
              assetId: asset.id,
              exec: 'UPDATE_LISTING',
              newPrice: asset.newPrice,
              market: asset.market || 'WayUp',
            }));
        } else if (marketActionType === 'sell' || marketActionType === 'buy_sell') {
          proposalPayload.type = 'buy_sell';
          proposalPayload.metadata = proposalData;
        } else if (marketActionType === 'buy') {
          proposalPayload.marketplaceActions = (proposalData.buyingSellingOptions || [])
            .filter(opt => opt.assetId && opt.assetId.length >= 56 && opt.price && Number(opt.price) >= 5)
            .map(opt => ({
              assetId: opt.assetId,
              exec: opt.exec,
              price: opt.price,
              market: opt.market || 'WayUp',
              assetName: opt.assetName,
            }));
        } else if (marketActionType === 'cancel_offer') {
          proposalPayload.marketplaceActions = (proposalData.cancelOfferAssets || []).map(asset => ({
            assetId: asset.id,
            exec: 'CANCEL_OFFER',
            market: asset.listing_market || asset.market || 'WayUp',
          }));
        } else {
          proposalPayload.marketplaceActions = (proposalData.unlistAssets || []).map(asset => ({
            assetId: asset.id,
            exec: 'UNLIST',
            market: asset.market || 'WayUp',
          }));
        }
      }

      // Step 3: Create proposal
      const createResponse = await createProposalMutation.mutateAsync({
        vaultId: vault.id,
        proposalData: proposalPayload,
      });

      if (!createResponse?.data) {
        throw new Error('Failed to create proposal');
      }

      const { proposal, requiresPayment, presignedTx, evmPayment } = createResponse.data;

      // Step 4: Handle payment if required
      if (requiresPayment && (presignedTx || evmPayment)) {
        // Set once the EVM transfer is broadcast. From that moment the fee is
        // real money on chain, so a later failure must NOT delete the proposal
        // — the backend can still be retried against the same hash.
        let evmFeePaid = false;
        try {
          if (isEvmVault) {
            // EVM: the wallet sends the native transfer itself, then we hand
            // the backend the hash to verify.
            setStatus('signing');
            // The backend verifies the fee came from the proposal creator's
            // registered address, so pay from that exact account.
            const feeTxHash = await payEvmFee(evmPayment, user?.address);
            evmFeePaid = true;

            // The backend verifies against its own RPC, which can trail the
            // wallet's by a block or two. Retry a few times before treating a
            // paid fee as a failure.
            setStatus('submitting');
            let submitResponse;
            for (let attempt = 0; attempt < 3; attempt++) {
              if (attempt > 0) {
                await new Promise(resolve => setTimeout(resolve, 4000));
              }
              try {
                submitResponse = await submitProposalFeePayment.mutateAsync({
                  proposalId: proposal.id,
                  txHash: feeTxHash,
                });
                break;
              } catch (submitError) {
                if (attempt === 2) throw submitError;
                console.warn(`Fee confirmation attempt ${attempt + 1} failed, retrying`, submitError);
              }
            }

            if (!submitResponse?.data?.success) {
              throw new Error(submitResponse?.data?.message || 'Failed to confirm fee payment');
            }
          } else {
            if (!wallet.handler) {
              throw new Error('Cardano wallet is required to sign the proposal fee transaction');
            }

            // Sign fee transaction
            setStatus('signing');
            const signature = await wallet.handler.signTx(presignedTx, true);

            if (!signature) {
              throw new Error('Fee transaction signing was cancelled');
            }

            // Submit transaction with signatures to backend
            setStatus('submitting');
            const submitResponse = await submitProposalFeePayment.mutateAsync({
              proposalId: proposal.id,
              transaction: presignedTx,
              signatures: [signature],
            });

            if (!submitResponse?.data?.success) {
              throw new Error(submitResponse?.data?.message || 'Failed to submit fee transaction');
            }
          }
        } catch (feeError) {
          console.error('Fee transaction failed:', feeError);

          // Check if user declined to sign
          const userCancelled = isUserRejectedError(feeError);

          // The fee is already on chain — deleting the proposal here would
          // throw away something the user has paid for.
          if (evmFeePaid) {
            toast.error(
              'Your fee payment went through but the proposal could not be activated yet. ' +
                'The payment is recorded against the proposal — please contact support with the ' +
                'proposal title so it can be completed.',
              { duration: 12000 }
            );
            setStatus('idle');
            await refreshProposals();
            return;
          }

          let errorMsg = userCancelled
            ? 'Payment cancelled — the proposal was not created and you have not been charged.'
            : `${getWalletErrorMessage(feeError, 'Payment failed.')} The proposal was not created.`;

          // Always delete the unpaid proposal when payment fails
          try {
            await deleteProposalMutation.mutateAsync(proposal.id);
          } catch (deleteError) {
            console.error('Failed to delete unpaid proposal:', deleteError);
            errorMsg = userCancelled
              ? 'Payment cancelled. Your proposal was saved as unpaid and can be deleted from the Governance tab.'
              : `${getWalletErrorMessage(feeError, 'Payment failed.')} Your proposal was saved as unpaid and can be deleted from the Governance tab.`;
          }

          toast.error(errorMsg, { duration: 7000 });
          setStatus('idle');
          await refreshProposals();
          return;
        }
      }

      // Step 6: Success
      setStatus('success');
      await refreshProposals();
      toast.success('Proposal created successfully!');
      onClose();
    } catch (error) {
      console.error('Failed to create proposal:', error);

      // Extract error message from API response
      let errorMessage = 'Failed to create proposal. Please try again.';

      if (error?.response?.data?.message) {
        errorMessage = error.response.data.message;

        // Check if it's a swap amount too low error
        if (errorMessage.includes('Swap amount too low')) {
          // Already has helpful message with max amount suggestion
          toast.error(errorMessage, { duration: 8000 });
          return;
        }
        // Check if it's a pool not found error (genuinely no pool)
        else if (errorMessage.includes('No liquidity pool available')) {
          toast.error(`${errorMessage}\n\nThis token is not tradeable on DexHunter.`, {
            duration: 6000,
          });
          return;
        }
      } else if (error?.message) {
        errorMessage = error.message;
      }

      toast.error(errorMessage, { duration: 6000 });
    } finally {
      setStatus('idle');
    }
  };

  const handleDataChange = useCallback(data => {
    setProposalData(prev => ({ ...prev, ...data }));
  }, []);

  const handleChangeExecutionOption = value => {
    const option = availableExecutionOptions.find(opt => opt.value === value);
    if (option?.disabled) {
      return;
    }
    setProposalData(initialProposalData);
    setSelectedOption(value);
  };

  const renderFooter = () => {
    const isInvalid = isValidProposal() || !!setupPending;
    // ADA has 6 decimals, ETH 18 — formatUnits handles both without the
    // precision loss a Number division would introduce for wei.
    const formattedFee = formatUnits(currentProposalFee, isEvmVault ? 18 : 6);
    // The fee is always paid in the chain's native asset, so it is labelled by
    // chain rather than by the user's display-currency preference.
    const feeCurrencyLabel = isEvmVault ? 'ETH' : 'ADA';
    const showFeeBreakdown = !isEvmVault && selectedOption === 'marketplace_action' && marketplaceActionsCount > 1;
    const formattedPerUnitFee = showFeeBreakdown
      ? formatUnits(currentProposalFee / BigInt(marketplaceActionsCount), isEvmVault ? 18 : 6)
      : formattedFee;
    const isProcessing = status !== 'idle';

    const getButtonText = () => {
      switch (status) {
        case 'creating':
          return 'Creating Proposal...';
        case 'signing':
          return 'Signing...';
        case 'submitting':
          return 'Submitting...';
        case 'success':
          return 'Success!';
        default:
          return 'Create';
      }
    };

    return (
      <div className="flex justify-between items-center">
        <div className="text-sm">
          {currentProposalFee > 0n ? (
            <div className="flex flex-col">
              <span className="text-gray-400">New proposal</span>
              <span className="text-yellow-500 text-xs">
                Governance fee: {formattedFee} {feeCurrencyLabel}
                {showFeeBreakdown && ` (${marketplaceActionsCount} × ${formattedPerUnitFee} ${feeCurrencyLabel})`}
              </span>
            </div>
          ) : (
            <span className="text-gray-400">New proposal</span>
          )}
        </div>
        <div className="flex gap-2">
          <SecondaryButton onClick={onClose} size="sm" disabled={isProcessing}>
            Cancel
          </SecondaryButton>
          <PrimaryButton
            onClick={handleCreateProposal}
            size="sm"
            className="capitalize"
            disabled={isInvalid || isProcessing}
          >
            {getButtonText()}
          </PrimaryButton>
        </div>
      </div>
    );
  };

  return (
    <>
      <ModalWrapper
        size="3xl"
        isOpen={isOpen}
        onClose={onClose}
        title={`Create Proposal for ${vault.name}`}
        maxHeight="90vh"
        footer={renderFooter()}
      >
        <div className="space-y-6">
          <div className="space-y-4">
            <LavaSteelInput
              className="border border-red-600"
              label="Proposal Title*"
              placeholder="Enter proposal title"
              value={proposalTitle}
              onChange={value => setProposalTitle(value)}
              error={error && (!proposalTitle || proposalTitle.length > 200)}
              helperText={`${proposalTitle.length}/200 characters`}
              maxLength={200}
            />
            <LavaSteelTextarea
              label="Proposal Description*"
              placeholder="Enter proposal description"
              value={proposalDescription}
              onChange={value => setProposalDescription(value)}
              error={error && (!proposalDescription || proposalDescription.length > 500)}
              helperText={`${proposalDescription.length}/500 characters`}
              maxLength={500}
            />
            <h3 className="text-lg font-medium">Execution Options</h3>
            <LavaSteelSelect
              options={availableExecutionOptions}
              placeholder="Select execution type"
              value={selectedOption}
              onChange={handleChangeExecutionOption}
            />
            {setupPending && (
              <p className="text-sm text-amber-400">
                Proposals open once {setupPending} finishes, usually within a few minutes.
              </p>
            )}
            {!availableExecutionOptions.some(option => !option.disabled) && (
              <p className="text-sm text-red-400">
                No proposal type is available for this vault right now. Wait for the current expansion to finish.
              </p>
            )}
          </div>

          <div className="space-y-4">
            {selectedOption === 'staking' && (
              <Staking vaultId={vault?.id} onDataChange={handleDataChange} error={error} />
            )}
            {selectedOption === 'distribution' && (
              <Distributing
                isDisabled={availableExecutionOptions.find(opt => opt.value === 'distribution')?.disabled}
                vaultId={vault?.id}
                onDataChange={handleDataChange}
              />
            )}
            {selectedOption === 'termination' && (
              <Terminating
                vaultId={vault?.id}
                onClose={() => setSelectedOption('marketplace_action')}
                onDataChange={handleDataChange}
              />
            )}
            {selectedOption === 'burning' && (
              <Burning
                vaultId={vault?.id}
                onClose={() => setSelectedOption('marketplace_action')}
                onDataChange={handleDataChange}
                error={error}
              />
            )}
            {selectedOption === 'marketplace_action' && (
              <MarketActions
                vault={vault}
                vaultId={vault.id}
                assetsWhitelist={vault?.assetsWhitelist || []}
                onDataChange={handleDataChange}
                error={error}
                isEvmVault={isEvmVault}
              />
            )}
            {selectedOption === 'expansion' && (
              <Expansion vault={vault} onDataChange={handleDataChange} error={error} />
            )}
            {selectedOption === 'asset_whitelist_update' && (
              <AssetWhitelistUpdate vault={vault} onDataChange={handleDataChange} error={error} />
            )}
            {selectedOption === 'acquire_expansion' && (
              <AcquireExpansion vault={vault} onDataChange={handleDataChange} error={error} />
            )}
            {selectedOption === 'index_reweight' && (
              <IndexReweight vault={vault} onDataChange={handleDataChange} error={error} />
            )}
            {LP_OPTIONS.includes(selectedOption) && (
              <LpMigration
                key={selectedOption}
                mode={selectedOption === 'lp_vyfi_exit' ? 'exit' : 'deposit'}
                vault={vault}
                onDataChange={handleDataChange}
                error={error}
              />
            )}
            {selectedOption === 'cancel_expansion' && (
              <div className="p-4 bg-steel-700 rounded-lg space-y-1">
                <p className="text-sm text-gray-300">
                  If this passes, the vault&apos;s running expansion closes right after execution. New contributions
                  stop; assets contributed so far stay in the vault and their contributors receive VT as usual.
                </p>
                <p className="text-xs text-gray-400">
                  {vault?.expansionNoLimit
                    ? 'This expansion currently has no time limit.'
                    : 'Use this to close the expansion before its scheduled end.'}
                  {vault?.expansionNoMax ? ' It has no asset maximum.' : ''}
                </p>
              </div>
            )}
            {selectedOption === 'stop_recurring_expansion' && (
              <div className="p-4 bg-steel-700 rounded-lg space-y-1">
                <p className="text-sm text-gray-300">
                  If this passes, no new acquire-expansion rounds open for this vault. A round that is already open
                  finishes normally and its buyers get their VT.
                </p>
                {vault?.expansionSchedule && (
                  <p className="text-xs text-gray-400">
                    Rounds so far: {vault.expansionSchedule.roundsOpened}
                    {vault.expansionSchedule.maxRounds ? ` of ${vault.expansionSchedule.maxRounds}` : ''}.
                  </p>
                )}
              </div>
            )}

            <div className="mt-8">
              <h4 className="text-lg font-medium mb-1">Voting Period</h4>
              <p className="text-sm text-dark-100 mb-4">
                Voting stays open for {formatDurationHuman(minVotingMs)} to {formatDurationHuman(MAX_TIME_FOR_VOTING)}.
                Longer windows give holders across time zones a fair chance to take part.
              </p>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center text-sm">
                <div className="flex-1 relative">
                  <LavaDatePicker
                    label={'Start: *'}
                    value={proposalStartDate}
                    onChange={value => setProposalStartDate(new Date(value))}
                    error={error && !proposalStartDate}
                    variant={'steel'}
                  />
                </div>
                <div className="flex-1 relative">
                  <LavaIntervalPicker
                    margin={1}
                    label={'Duration:*'}
                    value={proposalDuration}
                    onChange={value => setProposalDuration(value)}
                    placeholder="Set Voting Period"
                    minMs={minVotingMs}
                    maxMs={MAX_TIME_FOR_VOTING}
                    error={error && !proposalDuration}
                    variant={'steel'}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </ModalWrapper>
      <ConfirmModal
        isOpen={showConfirmation}
        onClose={() => setShowConfirmation(false)}
        onConfirm={handleConfirmCreate}
      />
    </>
  );
};
