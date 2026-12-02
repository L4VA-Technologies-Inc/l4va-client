import { useVaultCreationFlags } from '@/services/api/queries';

/**
 * Robinhood NFT marketplace (offers on vault NFTs, NFT buy/sell proposals): behind the
 * `evm_nft_marketplace_enabled` system setting, and for now only on contribution-only vaults
 * (0% tokens for acquirers). Index vaults never trade NFTs. Mirrors the API gate.
 */
export const useNftMarketplaceEnabled = vault => {
  const { data: flags } = useVaultCreationFlags();
  const enabled = flags?.data?.evm_nft_marketplace_enabled === true;
  const isRobinhood = vault?.chainType?.toLowerCase() === 'robinhood';
  const isContributionOnly = Number(vault?.tokensForAcquires ?? 0) === 0;
  return enabled && isRobinhood && vault?.vaultArchetype !== 'index_weighted' && isContributionOnly;
};
