import React from 'react';
import { useWallet } from '@ada-anvil/weld/react';
import toast from 'react-hot-toast';
import { formatUnits } from 'viem';

import PrimaryButton from '../shared/PrimaryButton';

import { evmClaimErrorMessage, useEvmRewardsClaim } from '@/hooks/useEvmRewardsClaim';
import { useEvmDistributorClaim } from '@/hooks/useRewardsClaims';
import { useRewardsWalletConnection } from '@/hooks/useRewardsWalletConnection';
import { RewardsApiProvider } from '@/services/api/rewards';

export const ClaimButton = ({ claimableAmount = 0, onSuccess = null, disabled = false }) => {
  const [status, setStatus] = React.useState('idle');
  const wallet = useWallet('handler', 'isConnected');
  const { isRobinHood, isEvmConnected, walletAddress } = useRewardsWalletConnection();
  // null while the distributor contract is not configured on the backend → old flow below
  const { data: evmClaim } = useEvmDistributorClaim(walletAddress, isRobinHood);
  const { claim: claimFromDistributor, status: distributorStatus } = useEvmRewardsClaim();

  // Robinhood: the wallet claims from L4VARewardsDistributor itself; the backend moves no funds.
  const handleDistributorClaim = async () => {
    const claimable = BigInt(evmClaim?.claimable ?? '0');
    if (!evmClaim?.active || claimable <= 0n) {
      toast.error('No rewards available to claim');
      return;
    }
    const amount = Number(formatUnits(claimable, evmClaim.tokenDecimals));

    try {
      toast.loading('Confirm the claim in your wallet...', { id: 'claim-tx' });
      const txHash = await claimFromDistributor(evmClaim);

      toast.success(`Successfully claimed ${amount.toLocaleString()} $L4VA!`, { id: 'claim-tx', duration: 7000 });
      if (onSuccess) {
        onSuccess({ success: true, txHash, claimedAmount: amount });
      }
    } catch (error) {
      toast.error(evmClaimErrorMessage(error), { id: 'claim-tx' });
    }
  };

  const handleEvmClaim = async () => {
    if (!isEvmConnected) {
      toast.error('Please connect your wallet');
      return;
    }

    if (evmClaim) {
      await handleDistributorClaim();
      return;
    }

    if (claimableAmount <= 0) {
      toast.error('No rewards available to claim');
      return;
    }

    try {
      setStatus('claiming');
      toast.loading('Claiming rewards...', { id: 'claim-tx' });

      const result = await RewardsApiProvider.claimEvmRewards({
        claimImmediate: true,
        claimVested: true,
      });

      if (!result?.success && !result?.txHash) {
        throw new Error(result?.error || 'Failed to claim rewards');
      }

      toast.success(`Successfully claimed ${result.claimedAmount ?? claimableAmount} $L4VA!`, {
        id: 'claim-tx',
        duration: 7000,
      });

      if (onSuccess) {
        onSuccess({
          success: true,
          txHash: result.txHash,
          claimedAmount: result.claimedAmount,
        });
      }
    } catch (error) {
      const message = error?.response?.data?.message || error?.message || 'Failed to process claim';
      toast.error(message, { id: 'claim-tx' });
    } finally {
      setStatus('idle');
    }
  };

  const handleCardanoClaim = async () => {
    if (!wallet.isConnected || !wallet.handler) {
      toast.error('Please connect your wallet');
      return;
    }

    if (claimableAmount <= 0) {
      toast.error('No rewards available to claim');
      return;
    }

    // Track reservationId outside try/catch so we can cancel on signing rejection
    let reservationId = null;

    try {
      setStatus('building');
      toast.loading('Preparing claim transaction...', { id: 'claim-tx' });

      const prepared = await RewardsApiProvider.prepareClaimTransaction({
        claimImmediate: true,
        claimVested: true,
      });

      if (!prepared?.reservationId || !prepared?.txCbor) {
        throw new Error('Invalid response from server: missing transaction data');
      }

      reservationId = prepared.reservationId;

      // ── Step 2: Ask user to sign via CIP-30 wallet ─────────────────────────
      setStatus('signing');
      toast.loading('Please confirm in your wallet...', { id: 'claim-tx' });

      let userWitness;
      try {
        userWitness = await wallet.handler.signTx(prepared.txCbor, true);
      } catch (signError) {
        console.error('Error during wallet signing:', signError);
        // User declined or closed the wallet popup — release the reservation immediately
        RewardsApiProvider.cancelClaimTransaction({ reservationId }).catch(() => {});
        reservationId = null;
        throw new Error('Transaction signing was cancelled');
      }

      if (!userWitness) {
        RewardsApiProvider.cancelClaimTransaction({ reservationId }).catch(() => {});
        reservationId = null;
        throw new Error('Transaction signing was cancelled');
      }

      // ── Step 3: Assemble + submit + confirm reservation ────────────────────
      setStatus('submitting');
      toast.loading('Submitting claim transaction...', { id: 'claim-tx' });

      const result = await RewardsApiProvider.submitClaimTransaction({
        reservationId: prepared.reservationId,
        txCbor: prepared.txCbor,
        userWitness,
      });

      if (!result?.success) {
        throw new Error(result?.error || 'Failed to submit claim transaction');
      }

      // Transaction confirmed — clear reservationId so error cleanup won't cancel it
      reservationId = null;

      toast.success(`Successfully claimed ${result.claimedAmount ?? claimableAmount} $L4VA!`, {
        id: 'claim-tx',
        duration: 7000,
      });

      if (onSuccess) {
        onSuccess({
          success: true,
          txHash: result.txHash,
          claimedAmount: result.claimedAmount,
        });
      }
    } catch (error) {
      // Best-effort cleanup: if reservation still exists, cancel it to prevent blocking future claims
      if (reservationId) {
        RewardsApiProvider.cancelClaimTransaction({ reservationId }).catch(() => {});
      }

      const message = error?.response?.data?.message || error?.message || 'Failed to process claim';
      toast.error(message, { id: 'claim-tx' });
    } finally {
      setStatus('idle');
    }
  };

  const handleClaim = async () => {
    if (isRobinHood) {
      await handleEvmClaim();
      return;
    }
    await handleCardanoClaim();
  };

  const activeStatus = distributorStatus !== 'idle' ? distributorStatus : status;
  const isPending = activeStatus !== 'idle';
  const isDisabled = disabled || isPending || claimableAmount <= 0;

  const idleLabel = `Claim ${claimableAmount > 0 ? Number(claimableAmount).toLocaleString() : '0'} $L4VA`;

  return (
    <PrimaryButton onClick={handleClaim} disabled={isDisabled}>
      {isPending ? activeStatus.charAt(0).toUpperCase() + activeStatus.slice(1) + '...' : idleLabel}
    </PrimaryButton>
  );
};
