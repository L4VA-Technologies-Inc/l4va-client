import React, { useState, useCallback } from 'react';
import { ChevronDown, ChevronUp, Copy, Search, Coins, Users, Wallet } from 'lucide-react';
import toast from 'react-hot-toast';

import { useVaultAcquiredAssets, useVaultLp } from '@/services/api/queries';
import { formatNumber, substringAddress, formatNum, formatLargeNumber } from '@/utils/core.utils';
import { Pagination } from '@/components/shared/Pagination.jsx';
import { LavaSearchInput, LavaSteelInput } from '@/components/shared/LavaInput.jsx';
import { useCurrency } from '@/hooks/useCurrency';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { clickableProps } from '@/utils/a11y';
import { useEvmSelfCancel } from '@/hooks/useEvmSelfCancel';
import { WithdrawContributionButton } from '@/components/vault-profile/EvmMyContributions';

const FALLBACK_IMAGE = '/assets/icons/ada.svg';
const ETH_IMAGE = '/assets/icons/eth.svg';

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

export const VaultAcquiredAssetsList = ({ vault }) => {
  const [expandedAsset, setExpandedAsset] = useState(null);
  const isMdUp = useMediaQuery('(min-width: 768px)');
  const { currencySymbol, pickByCurrency } = useCurrency();
  const isEth = vault?.chainType === 'robinhood';
  const { byAssetId, withdraw, pendingId } = useEvmSelfCancel(vault);
  const limit = 10;
  // EVM pools live on-chain (no Cardano market row): one side of the pool, in each currency.
  const { data: lp } = useVaultLp(vault?.id, isEth);
  const lpSideNative = lp?.reserveNative != null ? Number(lp.reserveNative) : null;
  const lpSide =
    lpSideNative != null && lp.prices
      ? {
          eth: lpSideNative,
          usd: lpSideNative * lp.prices.ethUsd,
          ada: lp.prices.adaUsd > 0 ? (lpSideNative * lp.prices.ethUsd) / lp.prices.adaUsd : 0,
        }
      : null;

  const [appliedFilters, setAppliedFilters] = useState({
    page: 1,
    limit,
    search: '',
    minQuantity: '',
    maxQuantity: '',
  });

  const { data, isLoading, error } = useVaultAcquiredAssets(
    vault?.id,
    appliedFilters.page,
    appliedFilters.limit,
    appliedFilters.search,
    appliedFilters.minQuantity ? Number(appliedFilters.minQuantity) : undefined,
    appliedFilters.maxQuantity ? Number(appliedFilters.maxQuantity) : undefined
  );

  const assets = data?.data?.items || [];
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

  const handleMinQuantityChange = useCallback(value => {
    setAppliedFilters(prev => ({ ...prev, minQuantity: value, page: 1 }));
  }, []);

  const handleMaxQuantityChange = useCallback(value => {
    setAppliedFilters(prev => ({ ...prev, maxQuantity: value, page: 1 }));
  }, []);

  const handlePageChange = page => {
    setAppliedFilters(prev => ({ ...prev, page }));
    setExpandedAsset(null);
  };

  const selectedTotalAcquired = pickByCurrency({
    ada: data?.data?.totalAcquired ?? 0,
    usd: data?.data?.totalAcquiredUsd ?? 0,
    eth: data?.data?.totalAcquiredEth ?? data?.data?.totalAcquired ?? 0,
  });

  return (
    <div className="flex flex-col gap-6">
      <div className="rounded-2xl border border-steel-800 backdrop-blur-md shadow-lg shadow-black/10">
        <div className="p-5 md:p-6 flex flex-col md:flex-row md:items-center justify-between gap-5 border-b border-steel-800/50">
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-2 text-steel-400">
              <Wallet className="w-4 h-4 text-orange-500" />
              <span className="text-[11px] text-white font-semibold uppercase tracking-wider">Total Acquired</span>
            </div>
            <div className="flex items-baseline gap-1 text-white">
              <span className="text-3xl md:text-2xl font-bold tracking-tight">
                {currencySymbol}
                {formatLargeNumber(selectedTotalAcquired)}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 justify-end">
            <StatBadge icon={Users} label="Holders" value={formatNumber(vault.tokenHolders || 0)} />
            <StatBadge
              icon={Coins}
              label="Liquidity"
              value={
                vault.vaultStatus === 'locked'
                  ? (() => {
                      const val = pickByCurrency(
                        lpSide ?? {
                          ada: data?.data?.totalAdaLiquidityAda,
                          usd: data?.data?.totalAdaLiquidityUsd,
                          eth: data?.data?.totalAdaLiquidityEth,
                        }
                      );
                      return val != null ? `${currencySymbol}${formatNum(2 * val)}` : 'N/A';
                    })()
                  : vault.projectedLpAdaAmount || vault.projectedLpUsdAmount
                    ? `${currencySymbol}${formatNum(
                        2 *
                          pickByCurrency({
                            ada: vault.projectedLpAdaAmount,
                            usd: vault.projectedLpUsdAmount,
                            eth: vault.projectedLpEthAmount,
                          })
                      )}`
                    : 'N/A'
              }
            />
          </div>
        </div>

        <div className="p-4 md:p-5 relative overflow-visible">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
            <LavaSearchInput
              name="search"
              placeholder="Search by wallet address"
              value={appliedFilters.search}
              onChange={handleSearch}
              className="!h-[50px] !pl-4 !rounded-xl !bg-steel-900/40 !border-steel-800 hover:!border-steel-700 focus:!border-primary-500/50 transition-all !text-sm !text-steel-200 placeholder:!text-steel-500 shadow-none font-medium"
            />

            <LavaSteelInput
              name="minQuantity"
              type="number"
              placeholder="Min Quantity"
              value={appliedFilters.minQuantity}
              onChange={handleMinQuantityChange}
              className="!h-[50px] !rounded-xl !bg-steel-900/40 !border-steel-800 hover:!border-steel-700 focus:!border-primary-500/50 transition-all !text-sm !text-steel-200 placeholder:!text-steel-500 shadow-none font-medium"
            />

            <LavaSteelInput
              name="maxQuantity"
              type="number"
              placeholder="Max Quantity"
              value={appliedFilters.maxQuantity}
              onChange={handleMaxQuantityChange}
              className="!h-[50px] !rounded-xl !bg-steel-900/40 !border-steel-800 hover:!border-steel-700 focus:!border-primary-500/50 transition-all !text-sm !text-steel-200 placeholder:!text-steel-500 shadow-none font-medium"
            />
          </div>
        </div>
      </div>

      {isLoading ? (
        <div className="flex flex-col items-center justify-center p-20 gap-4">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary"></div>
          <p className="text-dark-100 animate-pulse">Loading acquired assets...</p>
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
        <div className="flex w-full overflow-x-hidden md:overflow-x-auto rounded-2xl border border-steel-750">
          <table className="w-full table-fixed md:table-auto text-sm md:text-base">
            <thead>
              <tr className="text-dark-100 text-sm border-b border-steel-750">
                <th className="hidden md:table-cell px-4 py-3 text-left">Image</th>
                <th className="px-3 py-3 md:px-4 text-left">Name</th>
                <th className="px-3 py-3 md:px-4 text-left">Status</th>
                <th className="px-3 py-3 md:px-4 text-left">Quantity</th>
                <th className="px-3 py-3 md:px-4 w-[88px] md:w-auto"></th>
              </tr>
            </thead>
            <tbody>
              {assets.map((asset, index) => (
                <React.Fragment key={asset.id}>
                  <tr
                    className={`cursor-pointer transition-all duration-300 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-orange-500 ${
                      expandedAsset === index ? 'bg-steel-750' : 'bg-steel-850 hover:bg-steel-750'
                    }`}
                    {...clickableProps(() => setExpandedAsset(expandedAsset === index ? null : index))}
                    aria-expanded={expandedAsset === index}
                  >
                    <td className="hidden md:table-cell px-4 py-3">
                      <img
                        alt={asset.name || 'NFT'}
                        loading="lazy"
                        decoding="async"
                        className="w-12 h-12 rounded-lg object-cover"
                        src={asset.imageUrl || (isEth ? ETH_IMAGE : FALLBACK_IMAGE)}
                        onError={e => {
                          e.target.src = isEth ? ETH_IMAGE : FALLBACK_IMAGE;
                        }}
                      />
                    </td>
                    <td className="px-3 py-3 md:px-4 font-medium">{isEth ? 'ETH' : 'ADA'}</td>
                    <td className="px-3 py-3 md:px-4 capitalize truncate">{asset.status}</td>
                    <td className="px-3 py-3 md:px-4 truncate">{formatNum(asset.quantity, 6)}</td>
                    <td className="px-3 py-3 md:px-4">
                      <div className="flex items-center justify-end gap-2 md:gap-3">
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
                          {expandedAsset === index ? (
                            <ChevronUp className="transition-transform duration-200" size={24} />
                          ) : (
                            <ChevronDown className="transition-transform duration-200" size={24} />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                  {expandedAsset === index && (
                    <tr className="bg-steel-750">
                      <td colSpan={isMdUp ? 5 : 4} className="px-4 py-2">
                        <div className="grid grid-cols-2 gap-4 text-sm text-gray-400">
                          {!isEth && (
                            <div>
                              <p className="font-medium">Policy ID:</p>
                              <div className="flex items-center gap-2">
                                <p className="break-all">{substringAddress(asset.policyId)}</p>
                                <button
                                  aria-label="Copy policy ID"
                                  onClick={e => {
                                    e.stopPropagation();
                                    navigator.clipboard.writeText(asset.policyId).then(
                                      () => toast.success('Policy ID copied to clipboard'),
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
                          {!isEth && (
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
              ))}
            </tbody>
          </table>
        </div>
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
