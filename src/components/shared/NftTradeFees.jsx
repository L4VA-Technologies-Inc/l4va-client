import { useQuery } from '@tanstack/react-query';
import { formatEther } from 'viem';

import { NftMarketApiProvider } from '@/services/api/nft-market';

const fmtEth = wei => `${Number(formatEther(BigInt(wei))).toLocaleString(undefined, { maximumFractionDigits: 6 })} ETH`;
const fmtPct = bps => `${(Number(bps) / 100).toLocaleString(undefined, { maximumFractionDigits: 2 })}%`;
const pctOf = (bps, wei) => (BigInt(wei) * BigInt(bps)) / 10000n;

/** Trade fee of the vault and, for a collection, OpenSea fee and royalties (bps; null = unknown). */
export const useNftTradeFees = (vaultId, nftContract) =>
  useQuery({
    queryKey: ['nft-trade-fees', vaultId, nftContract?.toLowerCase() ?? null],
    queryFn: () => NftMarketApiProvider.getTradeFees(vaultId, nftContract),
    enabled: !!vaultId,
    staleTime: 300000,
  });

const Row = ({ label, value, strong }) => (
  <div className="flex justify-between gap-4">
    <span className={strong ? 'text-white' : 'text-dark-100'}>{label}</span>
    <span className={`whitespace-nowrap ${strong ? 'text-white font-semibold' : 'text-white/80'}`}>{value}</span>
  </div>
);

/**
 * What a sale at a known offer pays out: buyer price → OpenSea fee → creator royalty → L4VA trade
 * fee → what the vault keeps. `priceWei` is what the buyer pays, `sellerGrossWei` what reaches the
 * vault before our trade fee.
 */
export const NftSaleFeeBreakdown = ({
  priceWei,
  sellerGrossWei,
  marketplaceFeeWei,
  royaltyFeeWei,
  tradeFeeBps,
  className = '',
}) => {
  if (!priceWei || !sellerGrossWei) return null;
  const known = tradeFeeBps !== null && tradeFeeBps !== undefined;
  const tradeFee = known ? pctOf(tradeFeeBps, sellerGrossWei) : 0n;
  const otherFees = BigInt(priceWei) - BigInt(sellerGrossWei);
  const split = BigInt(marketplaceFeeWei || 0) + BigInt(royaltyFeeWei || 0);
  return (
    <div className={`flex flex-col gap-1 text-xs ${className}`}>
      <Row label="Buyer pays" value={fmtEth(priceWei)} />
      {BigInt(marketplaceFeeWei || 0) > 0n && <Row label="OpenSea fee" value={`− ${fmtEth(marketplaceFeeWei)}`} />}
      {BigInt(royaltyFeeWei || 0) > 0n && <Row label="Creator royalty" value={`− ${fmtEth(royaltyFeeWei)}`} />}
      {otherFees > split && <Row label="Other order fees" value={`− ${fmtEth(otherFees - split)}`} />}
      <Row
        label={known ? `L4VA trade fee (${fmtPct(tradeFeeBps)})` : 'L4VA trade fee'}
        value={known ? `− ${fmtEth(tradeFee)}` : '—'}
      />
      <Row label="Vault receives" value={fmtEth(BigInt(sellerGrossWei) - tradeFee)} strong />
    </div>
  );
};

/**
 * Fees on buying a listed NFT. OpenSea fee and royalties are inside the listing price; our trade
 * fee is taken from the bought position.
 */
export const NftBuyFeeBreakdown = ({
  listingPriceWei,
  marketplaceFeeWei,
  royaltyFeeWei,
  marketplaceFeeBps,
  royaltyBps,
  tradeFeeBps,
  className = '',
}) => {
  const hasWei = !!listingPriceWei;
  const fee = (wei, bps) => {
    if (hasWei && wei && BigInt(wei) > 0n) return fmtEth(wei);
    if (bps !== null && bps !== undefined) return bps > 0 ? fmtPct(bps) : 'none';
    return '—';
  };
  const known = tradeFeeBps !== null && tradeFeeBps !== undefined;
  return (
    <div className={`flex flex-col gap-1 text-xs ${className}`}>
      {hasWei && <Row label="Listing price" value={fmtEth(listingPriceWei)} />}
      <Row label="incl. OpenSea fee" value={fee(marketplaceFeeWei, marketplaceFeeBps)} />
      <Row label="incl. creator royalty" value={fee(royaltyFeeWei, royaltyBps)} />
      <Row
        label="L4VA trade fee"
        value={
          known
            ? hasWei
              ? `${fmtPct(tradeFeeBps)} (~${fmtEth(pctOf(tradeFeeBps, listingPriceWei))})`
              : fmtPct(tradeFeeBps)
            : '—'
        }
      />
    </div>
  );
};
