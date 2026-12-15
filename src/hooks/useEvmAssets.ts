import { useCallback, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { erc20Abi, formatUnits } from 'viem';
import { useAccount } from 'wagmi';
import { readContracts } from 'wagmi/actions';

import { fetchTokenMetadata, fetchWalletTokens, searchTokens, type BlockscoutWalletToken } from '@/lib/evm/blockscout';
import type { GroupedPolicy } from '@/hooks/useAssets';
import { VaultsApiProvider } from '@/services/api/vaults';
import { robinhoodChain, wagmiConfig } from '@/lib/evm/wagmi.config';

/**
 * Reads `symbol()` and `name()` straight from an ERC-20 contract. Fallback for when
 * Blockscout does not answer (its domain sits behind a Cloudflare challenge), so a
 * pasted token still gets its ticker. Returns null when the contract has neither.
 */
const readErc20Metadata = async (address: string): Promise<{ symbol: string; name: string } | null> => {
  try {
    const [symbol, name] = await readContracts(wagmiConfig, {
      allowFailure: true,
      contracts: (['symbol', 'name'] as const).map(functionName => ({
        address: address as `0x${string}`,
        abi: erc20Abi,
        functionName,
        chainId: robinhoodChain.id,
      })),
    });
    const sym = symbol.status === 'success' ? String(symbol.result) : '';
    const nm = name.status === 'success' ? String(name.result) : '';
    return sym || nm ? { symbol: sym, name: nm } : null;
  } catch {
    return null;
  }
};

const isNftType = (type: string): boolean => type === 'ERC-721' || type === 'ERC-1155';

const toGroupedPolicy = (token: BlockscoutWalletToken, count: number): GroupedPolicy => ({
  policyId: token.address.toLowerCase(),
  name: token.symbol || token.name || '',
  assetName: token.symbol || token.name || '',
  count,
  collectionName: token.name || token.symbol || null,
  isVerified: token.isVerified,
  verificationPlatform: null,
  isLpToken: false,
  imageUrl: token.imageUrl,
});

const heldTokenCount = (token: BlockscoutWalletToken): number => {
  try {
    return isNftType(token.type)
      ? Math.max(1, Number(token.value))
      : Math.max(1, Math.floor(Number(formatUnits(BigInt(token.value), token.decimals ?? 18))));
  } catch {
    return 1;
  }
};

const mergePolicy = (existing: GroupedPolicy, incoming: GroupedPolicy): GroupedPolicy => {
  const shouldUpgradeVerification = incoming.isVerified && !existing.isVerified;
  const shouldUpgradeCount = (incoming.count || 0) > (existing.count || 0);
  const shouldUpgradeNames =
    (!existing.collectionName && !!incoming.collectionName) ||
    (!existing.name && !!incoming.name) ||
    (!existing.assetName && !!incoming.assetName) ||
    (!existing.imageUrl && !!incoming.imageUrl);

  if (!shouldUpgradeVerification && !shouldUpgradeCount && !shouldUpgradeNames) {
    return existing;
  }

  return {
    ...existing,
    ...incoming,
    count: Math.max(existing.count || 0, incoming.count || 0),
  };
};

const upsertPolicy = (byAddress: Map<string, GroupedPolicy>, incoming: GroupedPolicy): void => {
  const existing = byAddress.get(incoming.policyId);
  if (!existing) {
    byAddress.set(incoming.policyId, incoming);
    return;
  }

  byAddress.set(incoming.policyId, mergePolicy(existing, incoming));
};

/**
 * EVM counterpart to {@link useAssets}. Enumerates the connected wallet's tokens
 * via the Blockscout explorer (the wallet address comes from wagmi `useAccount`)
 * and exposes them through the SAME shape `useAssets` returns, so
 * `LavaWhitelistWithCaps` can consume either transparently.
 *
 * The EVM `policyId` is the token contract address. Verification is strict for
 * whitelist discovery: mainnet uses Blockscout admin/certified tokens, while
 * testnet falls back to smart-contract verification so dev flows still work.
 */
export const useEvmAssets = () => {
  const { address, isConnected } = useAccount();

  const {
    data: tokens,
    isLoading,
    isFetching,
  } = useQuery({
    queryKey: ['evm-wallet-tokens', address],
    queryFn: () => fetchWalletTokens(address as string),
    enabled: Boolean(address) && isConnected,
    staleTime: 1000 * 60, // 1 minute — wallet holdings change rarely mid-session
  });

  // Chain-wide verified token list (not scoped to the wallet) so creators can
  // whitelist popular assets they don't personally hold — mirrors what a wallet
  // holds with what's actually indexed on the chain, same as `getCollectionNames`
  // does for Cardano policies.
  const { data: chainTokens, isLoading: isLoadingChainTokens } = useQuery({
    queryKey: ['evm-chain-tokens'],
    queryFn: () => searchTokens(''),
    enabled: isConnected,
    staleTime: 1000 * 60 * 5,
  });

  // Collections verified in our own list (token_verifications): NFT collections
  // are rarely admin-verified on Blockscout, so this list overrides it.
  const { data: ourVerified } = useQuery({
    queryKey: ['evm-verified-collections'],
    queryFn: async (): Promise<{ policyId: string; collectionName: string | null }[]> => {
      try {
        return (await VaultsApiProvider.getEvmVerifiedCollections()) ?? [];
      } catch {
        return [];
      }
    },
    enabled: isConnected,
    staleTime: 1000 * 60 * 5,
  });

  const ourVerifiedSet = useMemo(() => new Set((ourVerified || []).map(c => c.policyId.toLowerCase())), [ourVerified]);

  const withOurVerification = useCallback(
    (policy: GroupedPolicy): GroupedPolicy =>
      !policy.isVerified && ourVerifiedSet.has(policy.policyId.toLowerCase())
        ? { ...policy, isVerified: true, verificationPlatform: 'manual' as GroupedPolicy['verificationPlatform'] }
        : policy,
    [ourVerifiedSet]
  );

  const heldPolicies = useMemo<GroupedPolicy[]>(() => {
    if (!tokens) return [];

    // Blockscout returns one row per token contract, but dedupe defensively.
    const byAddress = new Map<string, GroupedPolicy>();
    tokens.forEach(token => {
      const policyId = token.address.toLowerCase();
      if (!byAddress.has(policyId)) {
        byAddress.set(policyId, withOurVerification(toGroupedPolicy(token, heldTokenCount(token))));
      }
    });
    return Array.from(byAddress.values());
  }, [tokens, withOurVerification]);

  // Browse list: held tokens (with real balances) plus chain-wide tokens the
  // wallet doesn't hold (count 0, still selectable for the whitelist).
  const browsePolicies = useMemo<GroupedPolicy[]>(() => {
    const byAddress = new Map<string, GroupedPolicy>(heldPolicies.map(p => [p.policyId, p]));
    (chainTokens || []).forEach(token => {
      upsertPolicy(byAddress, toGroupedPolicy(token, 0));
    });
    (ourVerified || []).forEach(c => {
      const policyId = c.policyId.toLowerCase();
      const label = c.collectionName || '';
      upsertPolicy(byAddress, {
        policyId,
        name: label,
        assetName: label,
        count: 0,
        collectionName: c.collectionName,
        isVerified: true,
        verificationPlatform: 'manual' as GroupedPolicy['verificationPlatform'],
        isLpToken: false,
        imageUrl: null,
      });
    });
    return Array.from(byAddress.values());
  }, [heldPolicies, chainTokens, ourVerified]);

  const searchPolicies = useCallback(
    async (query: string): Promise<GroupedPolicy[]> => {
      if (!query) return [];
      const search = query.toLowerCase();
      const localMatches = browsePolicies.filter(
        p =>
          p.policyId.toLowerCase().includes(search) ||
          p.assetName.toLowerCase().includes(search) ||
          Boolean(p.collectionName && p.collectionName.toLowerCase().includes(search))
      );

      // Also search chain-wide, in case the query matches a token neither held
      // nor already present in the default chain-tokens listing.
      const byAddress = new Map(localMatches.map(p => [p.policyId, p]));
      try {
        const remoteMatches = await searchTokens(query);
        remoteMatches.forEach(token => {
          upsertPolicy(byAddress, withOurVerification(toGroupedPolicy(token, 0)));
        });
      } catch (error) {
        console.error('Error searching chain-wide tokens:', error);
      }

      return Array.from(byAddress.values());
    },
    [browsePolicies, withOurVerification]
  );

  // Unknown contract addresses (pasted manually) resolve to their real
  // verification status so they can still be whitelisted even when absent from
  // the wallet's holdings and the default chain-tokens listing.
  const lookupPolicies = useCallback(
    async (policyIds: string[]): Promise<GroupedPolicy[]> =>
      Promise.all(
        policyIds.map(async id => {
          const match = browsePolicies.find(p => p.policyId.toLowerCase() === id.toLowerCase());
          if (match) return match;

          const metadata = await fetchTokenMetadata(id);
          if (metadata?.symbol || metadata?.name) return withOurVerification(toGroupedPolicy(metadata, 0));

          const onChain = await readErc20Metadata(id);
          const label = onChain ? onChain.symbol || onChain.name : '';
          return {
            policyId: id,
            name: label,
            assetName: label,
            count: 1,
            collectionName: onChain ? onChain.name || onChain.symbol : null,
            isVerified: ourVerifiedSet.has(id.toLowerCase()),
            verificationPlatform: null,
            isLpToken: false,
            imageUrl: null,
          };
        })
      ),
    [browsePolicies, withOurVerification, ourVerifiedSet]
  );

  if (!isConnected) {
    return {
      data: { data: [] as GroupedPolicy[] },
      assets: [],
      allPolicies: [] as GroupedPolicy[],
      isBalanceLoaded: false,
      isLoading: false,
      hasMore: false,
      isLoadingMore: false,
      loadMore: () => {},
      searchPolicies: async () => [],
      lookupPolicies: async () => [],
    };
  }

  return {
    data: { data: browsePolicies },
    assets: [],
    allPolicies: browsePolicies,
    isBalanceLoaded: !isLoading,
    isLoading: isLoading || isFetching || isLoadingChainTokens,
    // Blockscout pagination is fully resolved in the query, so there is nothing
    // left to lazily page through in the dropdown.
    hasMore: false,
    isLoadingMore: false,
    loadMore: () => {},
    searchPolicies,
    lookupPolicies,
  };
};
