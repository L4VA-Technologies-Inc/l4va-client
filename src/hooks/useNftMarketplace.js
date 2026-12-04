import { useVaultCreationFlags } from '@/services/api/queries';

/**
 * Robinhood NFT marketplace (offers on vault NFTs, NFT buy/sell proposals): behind the
 * `evm_nft_marketplace_enabled` system setting, on standard vaults with or without an acquire
 * phase. Index vaults never trade NFTs. Mirrors the API gate.
 */
export const useNftMarketplaceEnabled = vault => {
  const { data: flags } = useVaultCreationFlags();
  const enabled = flags?.data?.evm_nft_marketplace_enabled === true;
  const isRobinhood = vault?.chainType?.toLowerCase() === 'robinhood';
  return enabled && isRobinhood && vault?.vaultArchetype !== 'index_weighted';
};
