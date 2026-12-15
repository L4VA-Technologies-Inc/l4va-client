import React, { useState, useCallback, useMemo } from 'react';
import { ChevronDown, ChevronUp, Copy, Search, Layers, Coins, Wallet, HandCoins } from 'lucide-react';
import toast from 'react-hot-toast';
import { useQuery } from '@tanstack/react-query';

import { Pagination } from '@/components/shared/Pagination';
import { useVaultAssets } from '@/services/api/queries';
import { substringAddress, formatAdaPrice, formatNumber, formatLargeNumber, formatNum } from '@/utils/core.utils';
import { VaultContributedAssetsCard } from '@/components/vault-profile/VaultContributedAssetsCard.jsx';
import { LavaSearchInput } from '@/components/shared/LavaInput.jsx';
import { LavaSelect, LavaMultiSelect } from '@/components/shared/LavaSelect';
import { TokenImage } from '@/components/shared/TokenImage.jsx';
import { useCurrency } from '@/hooks/useCurrency';
import { clickableProps } from '@/utils/a11y';
import { useEvmSelfCancel } from '@/hooks/useEvmSelfCancel';
import { WithdrawContributionButton } from '@/components/vault-profile/EvmMyContributions';
import { MakeNftOfferModal } from '@/components/modals/MakeNftOfferModal.jsx';
import { NftMarketApiProvider } from '@/services/api/nft-market';
import { useNftMarketplaceEnabled } from '@/hooks/useNftMarketplace';

const StatBadge = ({ icon: Icon, label, value }) => (
  <div className="flex items-center gap-3 px-4 py-3 rounded-xl border border-steel-800 w-full md:w-auto">
    <div className="p-2 rounded-lg bg-steel-800 text-primary-400">
      <Icon size={18} className="text-orange-500" />
    </div>
    <div className="flex flex-col">
      <span className="text-[11px] font-medium text-white uppercase tracking-wider leading-none mb-1">{label}</span>
      <span className="text-sm font-bold text-white leading-none">{value}</span>
    </div>
  </div>
);

const VaultContributedAssetsList = ({ vault }) => {
  const [expandedAsset, setExpandedAsset] = useState(null);
  const { currencySymbol, isAda } = useCurrency();
  const limit = 10;
  const isRobinhoodVault = vault?.chainType?.toLowerCase() === 'robinhood' || vault?.id === 'robinhood';
  const { byAssetId, withdraw, pendingId } = useEvmSelfCancel(vault);
  const policyLabel = isRobinhoodVault ? 'Contract' : 'Policy ID';
  // Robinhood NFT marketplace: anyone can offer on an NFT the vault holds once it is locked.
  const [offerAsset, setOfferAsset] = useState(null);
  const nftMarketplaceEnabled = useNftMarketplaceEnabled(vault);
  const canOffer = asset =>
    nftMarketplaceEnabled &&
    ['locked', 'govern'].includes(vault?.vaultStatus) &&
    String(asset?.type).toLowerCase() === 'nft' &&
    asset?.status !== 'distributed' &&
    asset?.status !== 'released';
  // NFTs the vault bought through a BUY proposal (held for it by the marketplace adapter).
  const { data: boughtNfts = [] } = useQuery({
    queryKey: ['bought-nfts', vault?.id],
    queryFn: () => NftMarketApiProvider.getBoughtNfts(vault.id),
    enabled: nftMarketplaceEnabled && !!vault?.id,
  });

  const [appliedFilters, setAppliedFilters] = useState({
    page: 1,
    limit,
    search: '',
    filter: {
      type: null,
      policyId: [],
    },
  });

  const { data, isLoading, error } = useVaultAssets(
    vault?.id,
    appliedFilters.search,
    appliedFilters.page,
    appliedFilters.limit,
    appliedFilters.filter
  );

  const assetTypeOptions = [
    { value: 'all', label: 'All Tokens' },
    { value: 'nft', label: 'NFTs Only' },
    { value: 'ft', label: 'FTs Only' },
  ];

  const policyOptions = useMemo(() => {
    if (!vault?.assetsWhitelist || !Array.isArray(vault.assetsWhitelist)) return [];
    return vault.assetsWhitelist.map(item => ({
      value: item.policyId,
      label: item.collectionName || item.policyId || 'Unknown',
    }));
  }, [vault?.assetsWhitelist]);

  const assets = data?.data?.items || [];
  const statistics = data?.data?.statistics;
  const pagination = data?.data
    ? {
        page: data.data.page,
        totalPages: data.data.totalPages,
        limit: data.data.limit,
        total: data.data.total || 0,
      }
    : null;

  const handleSearch = useCallback(searchText => {
    setAppliedFilters(prev => ({ ...prev, search: searchText, page: 1 }));
  }, []);

  const handleApplyFilters = useCallback(newFilterValues => {
    setAppliedFilters(prev => ({
      ...prev,
      page: 1,
      filter: { ...prev.filter, ...newFilterValues },
    }));
  }, []);

  const handlePageChange = page => {
    setAppliedFilters(prev => ({ ...prev, page }));
    setExpandedAsset(null);
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="rounded-2xl border border-steel-800 backdrop-blur-md shadow-lg shadow-black/10">
        <div className="p-5 md:p-6 flex flex-col md:flex-row md:items-center justify-between gap-2 border-b border-steel-800/50">
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-2 text-steel-400">
              <Wallet className="w-4 h-4 text-orange-500" />
              <span className="text-[11px] text-white font-semibold uppercase tracking-wider">Total Assets Value</span>
            </div>
            <div className="flex items-baseline gap-1 text-white">
              <span className="text-3xl md:text-2xl font-bold tracking-tight">
                {currencySymbol}
                {formatLargeNumber(isAda ? statistics?.totalAssetValueAda || 0 : statistics?.totalAssetValueUsd || 0)}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 justify-end">
            <StatBadge icon={HandCoins} label="Total NFTs" value={formatNumber(statistics?.totalNFTAssets || 0)} />
            <StatBadge icon={Coins} label="Total FTs" value={formatNumber(statistics?.totalFTAssets || 0)} />
            <StatBadge
              icon={Layers}
              label="Assets Avg"
              value={`${currencySymbol}${formatLargeNumber(
                isAda ? statistics?.assetsAvgAda || 0 : statistics?.assetsAvgUsd || 0
              )}`}
            />
          </div>
        </div>

        <div className="p-4 md:p-5 relative overflow-visible">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
            <LavaSearchInput
              name="name"
              placeholder="Search"
              value={appliedFilters.search}
              onChange={handleSearch}
              className="!h-[50px] !pl-4 !rounded-xl !bg-steel-900/40 !border-steel-800 hover:!border-steel-700 focus:!border-primary-500/50 transition-all !text-sm !text-steel-200 placeholder:!text-steel-500 shadow-none font-medium"
            />

            <LavaSelect
              options={assetTypeOptions}
              value={
                appliedFilters.filter.type === undefined || appliedFilters.filter.type === null
                  ? 'all'
                  : appliedFilters.filter.type
              }
              onChange={val => {
                const newValue = val === 'all' ? undefined : val;
                handleApplyFilters({ type: newValue });
              }}
              placeholder="Filter by Type"
              className="!h-[50px] !rounded-xl !bg-steel-900/40 !border-steel-800 !text-sm font-medium !text-steel-200"
              useOldStyle={false}
              noMargin={true}
            />

            <LavaMultiSelect
              options={policyOptions}
              value={appliedFilters.filter.policyId}
              onChange={val => handleApplyFilters({ policyId: val || [] })}
              placeholder="Filter by Collection"
              showSelectAll={true}
              selectAllLabel="All Collections"
              className="!h-[50px] !rounded-xl !bg-steel-900/40 !border-steel-800 !text-sm !text-steel-200 placeholder:!text-steel-500 font-medium"
            />
          </div>
        </div>
      </div>

      {isLoading ? (
        <div className="flex flex-col items-center justify-center p-20 gap-4">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary"></div>
          <p className="text-dark-100 animate-pulse">Loading vault assets...</p>
        </div>
      ) : error ? (
        <div className="text-center p-12 bg-red-500/10 rounded-2xl border border-red-500/20 text-red-500">
          {error.message}
        </div>
      ) : assets.length === 0 ? (
        <div className="flex flex-col items-center justify-center p-20 rounded-2xl border border-dashed border-steel-750 bg-steel-950/20">
          <Search className="w-12 h-12 text-steel-700 mb-4" />
          <p className="text-dark-100 text-lg">No assets found</p>
          <p className="text-dark-300 text-sm">Try adjusting your filters or search query</p>
        </div>
      ) : (
        <>
          <VaultContributedAssetsCard
            assets={assets}
            currencySymbol={currencySymbol}
            isAda={isAda}
            isRobinhoodVault={isRobinhoodVault}
            canOffer={canOffer}
            onMakeOffer={setOfferAsset}
          />
          <div className="md:block overflow-x-auto rounded-2xl border border-steel-750 hidden">
            <table className="w-full">
              <thead>
                <tr className="text-dark-100 text-sm border-b border-steel-750">
                  <th className="px-4 py-3 text-left">Image</th>
                  <th className="px-4 py-3 text-left">Name</th>
                  <th className="px-4 py-3 text-left">Type</th>
                  <th className="px-4 py-3 text-left">Status</th>
                  <th className="px-4 py-3 text-left">Origin</th>
                  <th className="px-4 py-3 text-left">Quantity</th>
                  <th className="px-4 py-3 text-left">Value</th>
                  <th className="px-4 py-3"></th>
                </tr>
              </thead>
              <tbody>
                {assets.map((asset, index) => {
                  const displayName =
                    asset?.name || (asset.assetId === 'lovelace' ? 'ADA' : substringAddress(asset.assetId));
                  const canWrapName = /\s/.test(displayName);
                  return (
                    <React.Fragment key={asset.id}>
                      <tr
                        className={`cursor-pointer transition-all duration-300 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-orange-500 ${
                          expandedAsset === index ? 'bg-steel-750' : 'bg-steel-850 hover:bg-steel-750'
                        }`}
                        {...clickableProps(() => setExpandedAsset(expandedAsset === index ? null : index))}
                        aria-expanded={expandedAsset === index}
                      >
                        <td className="px-4 py-3">
                          <TokenImage
                            asset={asset}
                            alt={asset.name || 'NFT'}
                            className="rounded-lg"
                            width={48}
                            height={48}
                            chainType={isRobinhoodVault ? 'robinhood' : 'cardano'}
                          />
                        </td>
                        <td
                          className="px-4 py-3 font-medium max-w-[180px]"
                          title={asset?.name || (asset.assetId === 'lovelace' ? 'ADA' : asset.assetId)}
                        >
                          <span className={canWrapName ? 'block break-words line-clamp-3' : 'block truncate'}>
                            {displayName}
                          </span>
                        </td>
                        <td className="px-4 py-3 uppercase">{asset.type}</td>
                        <td className="px-4 py-3 capitalize">{asset.status}</td>
                        <td className="px-4 py-3 capitalize">{asset.originType}</td>
                        <td className="px-4 py-3">{formatNum(asset.quantity, 6)}</td>
                        <td className="px-4 py-3">
                          {currencySymbol}
                          {formatAdaPrice(isAda ? asset.valueAda || 0 : asset.valueUsd || 0)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-3">
                            {canOffer(asset) && (
                              <button
                                type="button"
                                className="rounded-lg border border-orange-500 px-3 py-1 text-xs text-white hover:bg-orange-500/20"
                                onClick={e => {
                                  e.stopPropagation();
                                  setOfferAsset(asset);
                                }}
                              >
                                Make offer
                              </button>
                            )}
                            {byAssetId.has(asset.id) && (
                              <WithdrawContributionButton
                                contribution={byAssetId.get(asset.id)}
                                pendingId={pendingId}
                                onWithdraw={withdraw}
                              />
                            )}
                            <button
                              className="w-6 h-6 flex items-center justify-center text-gray-400 hover:text-white transition-colors"
                              type="button"
                            >
                              {expandedAsset === index ? <ChevronUp size={24} /> : <ChevronDown size={24} />}
                            </button>
                          </div>
                        </td>
                      </tr>
                      {expandedAsset === index && (
                        <tr className="bg-steel-750">
                          <td colSpan="8" className="px-4 py-2">
                            <div className="grid grid-cols-2 gap-4 text-sm text-gray-400">
                              <div>
                                <p className="font-medium">{policyLabel}:</p>
                                <div className="flex items-center gap-2">
                                  <p className="break-all">{substringAddress(asset.policyId)}</p>
                                  <button
                                    aria-label="Copy policy ID"
                                    onClick={e => {
                                      e.stopPropagation();
                                      navigator.clipboard.writeText(asset.policyId).then(
                                        () => toast.success(`${policyLabel} copied to clipboard`),
                                        () => toast.error('Could not copy to clipboard')
                                      );
                                    }}
                                    className="p-1 hover:bg-steel-850 rounded-md transition-colors"
                                  >
                                    <Copy className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>
                              {!isRobinhoodVault && (
                                <div>
                                  <p className="font-medium">Asset ID:</p>
                                  <div className="flex items-center gap-2">
                                    <p className="break-all">{substringAddress(asset.assetId)}</p>
                                    <button
                                      aria-label="Copy asset ID"
                                      onClick={e => {
                                        e.stopPropagation();
                                        navigator.clipboard.writeText(asset.assetId).then(
                                          () => toast.success('Asset ID copied to clipboard'),
                                          () => toast.error('Could not copy to clipboard')
                                        );
                                      }}
                                      className="p-1 hover:bg-steel-850 rounded-md transition-colors"
                                    >
                                      <Copy className="w-4 h-4" />
                                    </button>
                                  </div>
                                </div>
                              )}
                              <div>
                                <p className="font-medium">Added At:</p>
                                <p>{new Date(asset.addedAt).toLocaleDateString()}</p>
                              </div>
                              <div>
                                <p className="font-medium">Updated At:</p>
                                <p>{new Date(asset.updatedAt).toLocaleDateString()}</p>
                              </div>
                              {asset?.description && (
                                <div className="col-span-2">
                                  <p className="font-medium">Description:</p>
                                  <p>{asset.description}</p>
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {boughtNfts.length > 0 && (
        <div className="rounded-2xl border border-steel-750 p-4 flex flex-col gap-3">
          <p className="text-white font-medium">Bought NFTs</p>
          {boughtNfts.map(n => (
            <div key={n.positionId} className="flex items-center justify-between gap-3 text-sm">
              <span className="text-white break-all">
                {substringAddress(n.nftContract)} #{n.tokenId}
              </span>
              {['locked', 'govern'].includes(vault?.vaultStatus) && (
                <button
                  type="button"
                  className="rounded-lg border border-orange-500 px-3 py-1 text-xs text-white hover:bg-orange-500/20"
                  onClick={() => setOfferAsset({ policyId: n.nftContract, assetId: n.tokenId, name: null })}
                >
                  Make offer
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {offerAsset && (
        <MakeNftOfferModal
          isOpen
          onClose={() => setOfferAsset(null)}
          vault={vault}
          nftContract={offerAsset.policyId}
          tokenId={offerAsset.assetId}
          nftName={offerAsset.name}
        />
      )}

      {pagination && pagination.totalPages > 1 && (
        <div className="mt-2">
          <Pagination
            currentPage={pagination.page}
            totalPages={pagination.totalPages}
            onPageChange={handlePageChange}
            className="justify-center"
          />
        </div>
      )}
    </div>
  );
};

export default VaultContributedAssetsList;
