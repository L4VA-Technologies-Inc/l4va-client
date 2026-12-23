import { useReadContract } from 'wagmi';
import { erc20Abi, formatUnits } from 'viem';

const PRE_LOCK_STATUSES = ['draft', 'created', 'published', 'contribution', 'acquire'];

/**
 * VT supply to show for a vault. On Robinhood the live on-chain supply once the vault locks
 * (expansions and the LP share mint VT beyond the configured amount); before that, and on
 * Cardano, the configured supply.
 */
export const useVaultTotalSupply = (vault, vaultTokenAddress) => {
  const isRobinhood = vault?.chainType === 'robinhood';
  const isPreLock = PRE_LOCK_STATUSES.includes(vault?.vaultStatus);
  const { data } = useReadContract({
    address: vaultTokenAddress,
    abi: erc20Abi,
    functionName: 'totalSupply',
    query: { enabled: isRobinhood && !isPreLock && !!vaultTokenAddress },
  });
  const totalSupply = !isPreLock && data !== undefined ? Number(formatUnits(data, 18)) : vault?.ftTokenSupply;
  return { totalSupply, isPreLock };
};
