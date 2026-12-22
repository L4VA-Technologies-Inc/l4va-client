import { ExternalLink } from 'lucide-react';
import { useMemo } from 'react';
import { formatUnits } from 'viem';

import { getTransactionUrl } from '@/utils/explorer.utils';
import { LazyImage } from '@/components/shared/LazyImage';
import { NftBuyFeeBreakdown, NftSaleFeeBreakdown, useNftTradeFees } from '@/components/shared/NftTradeFees';
import { formatAdaPrice } from '@/utils/core.utils';
import { useCurrency } from '@/hooks/useCurrency';
import { useIndexSupportedAssets, useVaultIndex } from '@/services/api/queries';

const ActionField = ({ label, value, children, className }) => (
  <div className="flex justify-between items-center">
    <div className="text-gray-400 text-sm">{label}</div>
    {children || <div className={`text-white text-sm ${className}`}>{value || 'N/A'}</div>}
  </div>
);

/** Truncate a 0x address for display. */
const shortAddr = addr => (addr ? `${addr.slice(0, 8)}\u2026${addr.slice(-6)}` : 'N/A');

const ZERO_ADDR = '0x0000000000000000000000000000000000000000';

const fmtEthWei = wei => {
  if (!wei) return 'N/A';
  try {
    return `${Number(formatUnits(BigInt(wei), 18)).toLocaleString(undefined, { maximumFractionDigits: 5 })} ETH`;
  } catch {
    return 'N/A';
  }
};

/** NFT_LIST / NFT_UNLIST: fixed-price OpenSea listing by the vault. */
const EvmNftListingFields = ({ action, tradeFeeBps }) => {
  const isList = action.exec === 'NFT_LIST';
  const days = action.durationSec ? Math.round(action.durationSec / 86400) : null;
  return (
    <>
      <ActionField label="Market" value="OpenSea (Seaport listing)" />
      <ActionField label="Type" value={isList ? 'List NFT at a fixed price' : 'Withdraw NFT listing'} />
      <ActionField label="NFT" value={`${shortAddr(action.nftContract)} #${action.tokenId ?? ''}`} />
      <ActionField label={isList ? 'Price' : 'Listed at'} value={fmtEthWei(action.priceWei)} />
      {isList && days != null && <ActionField label="Duration" value={`${days} day${days === 1 ? '' : 's'}`} />}
      {isList && action.market && <ActionField label="Floor (at proposal)" value={fmtEthWei(action.market.floorWei)} />}
      {isList && (
        <NftSaleFeeBreakdown
          priceWei={action.priceWei}
          sellerGrossWei={action.sellerGrossWei}
          marketplaceFeeWei={
            action.priceWei
              ? ((BigInt(action.priceWei) * BigInt(action.marketplaceFeeBps ?? 0)) / 10000n).toString()
              : null
          }
          royaltyFeeWei={
            action.priceWei ? ((BigInt(action.priceWei) * BigInt(action.royaltyBps ?? 0)) / 10000n).toString() : null
          }
          tradeFeeBps={tradeFeeBps}
        />
      )}
    </>
  );
};

/** Robinhood NFT marketplace action (Seaport): sell at a buyer's offer, or buy a listing. */
const EvmNftActionFields = ({ action, vaultId }) => {
  const isSell = action.exec === 'NFT_SELL_OFFER';
  // Proposals made before fees were snapshotted carry no tradeFeeBps: show the current one.
  const { data: fees } = useNftTradeFees(action.tradeFeeBps == null ? vaultId : null);
  const tradeFeeBps = action.tradeFeeBps ?? fees?.tradeFeeBps;
  const m = action.market;
  if (action.exec === 'NFT_LIST' || action.exec === 'NFT_UNLIST') {
    return <EvmNftListingFields action={action} tradeFeeBps={tradeFeeBps} />;
  }
  return (
    <>
      <ActionField label="Market" value="Seaport (OpenSea / L4VA offers)" />
      <ActionField label="Type" value={isSell ? 'Sell NFT at offer' : 'Buy NFT'} />
      <ActionField label="NFT" value={`${shortAddr(action.nftContract)} #${action.tokenId ?? ''}`} />
      {isSell ? (
        <>
          <ActionField label="Offer" value={fmtEthWei(action.priceWei)} />
        </>
      ) : (
        <>
          <ActionField label="Listing price" value={fmtEthWei(action.listingPriceWei)} />
          <ActionField label="Max price" value={fmtEthWei(action.maxPriceWei)} />
        </>
      )}
      {m && (
        <>
          <ActionField label="Floor (at proposal)" value={fmtEthWei(m.floorWei)} />
          <ActionField label="Best OpenSea offer (at proposal)" value={fmtEthWei(m.bestOfferWei)} />
        </>
      )}
      <div>
        {isSell ? (
          <NftSaleFeeBreakdown
            priceWei={action.priceWei}
            sellerGrossWei={action.sellerGrossWei}
            marketplaceFeeWei={action.marketplaceFeeWei}
            royaltyFeeWei={action.royaltyFeeWei}
            tradeFeeBps={tradeFeeBps}
          />
        ) : (
          <NftBuyFeeBreakdown
            listingPriceWei={action.listingPriceWei}
            marketplaceFeeWei={action.marketplaceFeeWei}
            royaltyFeeWei={action.royaltyFeeWei}
            tradeFeeBps={tradeFeeBps}
          />
        )}
      </div>
      {action.assetStatus && <ActionField label="Status" className="uppercase" value={action.assetStatus} />}
    </>
  );
};
const formatAmount = v => {
  const n = Number(v);
  if (!Number.isFinite(n)) return v ?? 'N/A';
  return n.toLocaleString(undefined, { maximumFractionDigits: n >= 1 ? 4 : 8 });
};

/**
 * Symbol / name / logo for every token the vault holds or may trade, keyed by lowercase address.
 * Same sources as the swap proposal form: the vault's index holdings + the supported-asset list.
 */
export const useTokenMeta = vaultId => {
  const { data: index } = useVaultIndex(vaultId, !!vaultId);
  const { data: supported } = useIndexSupportedAssets();
  return useMemo(() => {
    const map = new Map([[ZERO_ADDR, { symbol: 'ETH', name: 'Ether' }]]);
    const add = t => {
      const addr = t?.assetAddress?.toLowerCase();
      if (!addr) return;
      const prev = map.get(addr) || {};
      map.set(addr, {
        symbol: prev.symbol || t.symbol,
        name: prev.name || t.name,
        image: prev.image || t.image || t.logoUrl || t.logo,
      });
    };
    (index?.portfolio?.assets || []).forEach(add);
    (index?.config?.targets || []).forEach(add);
    (supported?.assets || []).forEach(add);
    return map;
  }, [index, supported]);
};

const TokenCell = ({ address, meta }) => {
  const t = meta.get((address || ZERO_ADDR).toLowerCase());
  if (!t?.symbol) {
    return (
      <span className="font-mono text-xs text-dark-100" title={address}>
        {shortAddr(address)}
      </span>
    );
  }
  return (
    <span className="flex min-w-0 items-center gap-2" title={address}>
      {t.image && (
        <img src={t.image} alt="" className="h-6 w-6 flex-shrink-0 rounded-full object-cover" loading="lazy" />
      )}
      <span className="min-w-0">
        <span className="block truncate font-medium">{t.symbol}</span>
        {t.name && t.name !== t.symbol && <span className="block truncate text-xs text-dark-100">{t.name}</span>}
      </span>
    </span>
  );
};

/** Compact table for EVM Uniswap swaps: one row per swap instead of a 5-line block each. */
/** Base units → readable amount ("0.000257"), or null when it cannot be read. */
const fromUnits = (raw, decimals) => {
  if (raw == null || raw === '') return null;
  try {
    return formatUnits(BigInt(raw), decimals ?? 18);
  } catch {
    return null;
  }
};

const EXECUTION_BADGE = {
  confirmed: { label: 'Done', cls: 'bg-green-500/15 text-green-400' },
  failed: { label: 'Failed', cls: 'bg-red-500/15 text-red-400' },
};
const executionBadge = status =>
  EXECUTION_BADGE[status] ?? { label: 'Pending', cls: 'bg-yellow-500/15 text-yellow-400' };

const EvmSwapTable = ({ actions, vaultId, chainType }) => {
  const meta = useTokenMeta(vaultId);
  const ran = actions.filter(a => a.execution);
  const hasExecution = ran.length > 0;

  // Total received per output token over the swaps that went through.
  const received = new Map();
  for (const a of ran) {
    if (a.execution.status !== 'confirmed') continue;
    const value = fromUnits(a.execution.amountOut, a.execution.assetOutDecimals);
    if (value === null) continue;
    const sym = a.execution.assetOutSymbol || 'ETH';
    received.set(sym, (received.get(sym) ?? 0) + Number(value));
  }
  const done = ran.filter(a => a.execution.status === 'confirmed').length;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-gray-400">Actions</div>
        <div className="text-sm text-white">{actions.length} token swap(s) · Uniswap (Robinhood Chain)</div>
      </div>
      {hasExecution && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-steel-900 px-3 py-2 text-sm">
          <span className="text-gray-400">
            {done} of {actions.length} executed
          </span>
          {received.size > 0 && (
            <span className="text-white">
              Received{' '}
              <span className="font-semibold tabular-nums">
                {[...received].map(([sym, v]) => `${formatAmount(v)} ${sym}`).join(' + ')}
              </span>
            </span>
          )}
        </div>
      )}
      <div className="max-h-[28rem] overflow-auto rounded-lg border border-steel-750">
        <table className="w-full text-sm">
          <thead className="sticky top-0 z-10 bg-steel-900 text-gray-400">
            <tr>
              <th className="w-10 px-3 py-2 text-left font-normal">#</th>
              <th className="px-3 py-2 text-left font-normal">Sell</th>
              <th className="px-3 py-2 text-right font-normal">Amount</th>
              <th className="px-3 py-2 text-left font-normal">For</th>
              {hasExecution && <th className="px-3 py-2 text-right font-normal">Received</th>}
              {hasExecution && <th className="px-3 py-2 text-right font-normal">Status</th>}
            </tr>
          </thead>
          <tbody>
            {actions.map((action, index) => {
              const sellSym = meta.get(String(action.inputAsset || '').toLowerCase())?.symbol;
              const ex = action.execution;
              const out = ex?.status === 'confirmed' ? fromUnits(ex.amountOut, ex.assetOutDecimals) : null;
              const badge = ex ? executionBadge(ex.status) : null;
              return (
                <tr key={index} className="border-t border-steel-750 text-white">
                  <td className="px-3 py-2 text-gray-500">{index + 1}</td>
                  <td className="px-3 py-2">
                    <TokenCell address={action.inputAsset} meta={meta} />
                  </td>
                  <td
                    className="whitespace-nowrap px-3 py-2 text-right tabular-nums"
                    title={String(action.humanAmount || action.amount || '')}
                  >
                    {formatAmount(action.humanAmount || action.amount)}
                    {sellSym && <span className="ml-1 text-dark-100">{sellSym}</span>}
                  </td>
                  <td className="px-3 py-2">
                    <TokenCell address={action.expectedOutputAsset} meta={meta} />
                  </td>
                  {hasExecution && (
                    <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">
                      {out !== null ? (
                        <>
                          {formatAmount(out)}
                          <span className="ml-1 text-dark-100">{ex.assetOutSymbol || 'ETH'}</span>
                        </>
                      ) : (
                        <span className="text-dark-100">—</span>
                      )}
                    </td>
                  )}
                  {hasExecution && (
                    <td className="px-3 py-2 text-right">
                      {badge ? (
                        ex.txHash ? (
                          <a
                            href={getTransactionUrl(ex.txHash, chainType)}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="View transaction"
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium transition-opacity hover:opacity-80 ${badge.cls}`}
                          >
                            {badge.label}
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        ) : (
                          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${badge.cls}`}>
                            {badge.label}
                          </span>
                        )
                      ) : (
                        <span className="text-xs text-dark-100">Not run</span>
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const MarketplaceActionsList = ({ actions, type = 'marketplace', chainType, vaultId }) => {
  const { currencyLabel } = useCurrency();

  if (!Array.isArray(actions) || actions.length === 0) return null;

  const isDexHunterSwap = actions[0]?.market === 'DexHunter' || actions[0]?.slippage !== undefined;
  const isEvmUniswapSwap = actions[0]?.market === 'Uniswap' && actions[0]?.inputAsset;
  const isEvmClosePosition = actions[0]?.exec === 'CLOSE_POSITION';
  const isEvmNftAction = ['NFT_SELL_OFFER', 'NFT_BUY', 'NFT_LIST', 'NFT_UNLIST'].includes(actions[0]?.exec);
  // Asset floor/dex prices are stored in the chain's native unit: ADA (Cardano) or ETH (Robinhood).
  const formatNativeAssetPrice = price =>
    chainType === 'robinhood'
      ? `${Number(price).toLocaleString(undefined, { maximumFractionDigits: 6 })} ETH`
      : `\u20B3${formatAdaPrice(price)}`;

  if (isEvmUniswapSwap) return <EvmSwapTable actions={actions} vaultId={vaultId} chainType={chainType} />;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-between">
        <div className="text-gray-400">Actions</div>
        <div className="text-white">{actions.length} action(s)</div>
      </div>
      <div className="space-y-4 pl-4 border-l border-steel-750">
        {actions.map((action, index) => (
          <div key={index} className="space-y-2">
            <div className="text-sm text-gray-500">Action {index + 1}</div>
            <div className="space-y-2">
              {isEvmNftAction ? (
                <EvmNftActionFields action={action} vaultId={vaultId} />
              ) : isEvmUniswapSwap ? (
                <>
                  <ActionField label="Market" value="Uniswap V3 (Robinhood Chain)" />
                  <ActionField label="Type" value="Token Swap" />
                  <ActionField label="Input Token" value={shortAddr(action.inputAsset)} />
                  <ActionField label="Output Token" value={shortAddr(action.expectedOutputAsset)} />
                  {(action.humanAmount || action.amount) && (
                    <ActionField label="Amount" value={action.humanAmount || action.amount} />
                  )}
                  {action.assetStatus && (
                    <ActionField label="Status" className="uppercase" value={action.assetStatus} />
                  )}
                </>
              ) : isEvmClosePosition ? (
                <>
                  <ActionField label="Market" value="Uniswap V3 (Robinhood Chain)" />
                  <ActionField label="Type" value="Close Position" />
                  {action.positionId && <ActionField label="Position ID" value={action.positionId} />}
                  {action.positionAsset && (
                    <ActionField label="Position Asset" value={shortAddr(action.positionAsset)} />
                  )}
                  {action.underlyingAsset && (
                    <ActionField label="Return To" value={shortAddr(action.underlyingAsset)} />
                  )}
                  {action.positionAmount && <ActionField label="Amount (raw)" value={action.positionAmount} />}
                  {action.assetStatus && (
                    <ActionField label="Status" className="uppercase" value={action.assetStatus} />
                  )}
                </>
              ) : isDexHunterSwap ? (
                <>
                  <ActionField label="Market" value={action.market || 'DexHunter'} />
                  <ActionField label="Type" value={`Swap to ${currencyLabel}`} />
                  {action.assetName && <ActionField label="Token" value={action.assetName} />}
                  {action.assetImg && (
                    <ActionField label="Token Image">
                      <LazyImage
                        src={action.assetImg}
                        alt={action.assetName || 'Token image'}
                        className="rounded-full"
                        width={32}
                        height={32}
                        fallbackSrc="/assets/icons/ada.svg"
                      />
                    </ActionField>
                  )}
                  {action.quantity && <ActionField label="Quantity" value={action.quantity.toLocaleString()} />}
                  {action.slippage !== undefined && (
                    <ActionField label="Slippage Tolerance" value={`${action.slippage}%`} />
                  )}
                  {action.useMarketPrice !== undefined && (
                    <ActionField
                      label="Price Mode"
                      value={action.useMarketPrice ? 'Market Price (at execution)' : 'Custom Price'}
                    />
                  )}
                  {!action.useMarketPrice && action.customPriceAda && (
                    <ActionField
                      label="Custom Price"
                      value={`\u20B3${formatAdaPrice(action.customPriceAda)} per token`}
                    />
                  )}
                  {action.estimatedOutput && (
                    <ActionField label="Estimated Output" value={`\u20B3${formatAdaPrice(action.estimatedOutput)}`} />
                  )}
                  {action.actualOutput && (
                    <ActionField label="Actual Output" value={`\u20B3${formatAdaPrice(action.actualOutput)}`} />
                  )}
                  {action.txHash && (
                    <ActionField label="Transaction">
                      <a
                        href={getTransactionUrl(action.txHash, chainType)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1 text-orange-500 hover:text-orange-400 transition-colors text-sm"
                      >
                        <span>View on Explorer</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </ActionField>
                  )}
                  {action.assetStatus && (
                    <ActionField label="Status" className="uppercase" value={action.assetStatus} />
                  )}
                </>
              ) : type === 'marketplace' ? (
                <>
                  <ActionField label="Exec" value={action.exec} />
                  <ActionField label="Market" value={action.market || 'WayUp'} />
                  {action.assetPrice && String(action.exec || '').toLowerCase() !== 'offer' && (
                    <ActionField label="Floor Price" value={`\u20B3${formatAdaPrice(action.assetPrice)}`} />
                  )}
                  {action.price && (
                    <ActionField
                      label={String(action.exec || '').toLowerCase() === 'offer' ? 'Offered Price' : 'Buying Max Price'}
                      value={`\u20B3${formatAdaPrice(action.price)}`}
                    />
                  )}
                  {action.listingPrice && (
                    <ActionField label="Listing Price" value={`\u20B3${formatAdaPrice(action.listingPrice)}`} />
                  )}
                  {action.newPrice && (
                    <ActionField label="New Price" value={`\u20B3${formatAdaPrice(action.newPrice)}`} />
                  )}
                  {action.assetName && <ActionField label="Asset Name" value={action.assetName} />}
                  {action.assetImg && (
                    <ActionField label="Asset Image">
                      <LazyImage
                        src={action.assetImg}
                        alt={action.assetName || 'Asset image'}
                        className="rounded-full"
                        width={32}
                        height={32}
                        fallbackSrc="/assets/icons/ada.svg"
                      />
                    </ActionField>
                  )}
                  {action.assetStatus && (
                    <ActionField label="Status" className="uppercase" value={action.assetStatus} />
                  )}
                  {action.wayupUrl && (
                    <ActionField label="Token URL">
                      <a
                        href={action.wayupUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1 text-orange-500 hover:text-orange-400 transition-colors text-sm"
                      >
                        <span>View on WayUp</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </ActionField>
                  )}
                </>
              ) : (
                <>
                  {action.assetName && <ActionField label="Asset Name" value={action.assetName} />}
                  {action.exec && <ActionField label="Exec" value={action.exec} />}
                  {action.quantity && <ActionField label="Quantity" value={action.quantity} />}
                  {action.sellType && <ActionField label="Sell Type" value={action.sellType} />}
                  {action.method && <ActionField label="Method" value={action.method} />}
                  {action.market && <ActionField label="Market" value={action.market} />}
                  {action.assetPrice && <ActionField label="Price" value={formatNativeAssetPrice(action.assetPrice)} />}
                  {action.assetStatus && (
                    <ActionField label="Status" className="uppercase" value={action.assetStatus} />
                  )}
                  {action.wayupUrl && (
                    <ActionField label="Token URL">
                      <a
                        href={action.wayupUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1 text-orange-500 hover:text-orange-400 transition-colors text-sm"
                      >
                        <span>View on WayUp</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </ActionField>
                  )}
                </>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
