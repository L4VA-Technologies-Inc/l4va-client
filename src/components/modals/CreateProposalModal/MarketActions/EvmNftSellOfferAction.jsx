import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { formatEther } from 'viem';

import { NftSaleFeeBreakdown, useNftTradeFees } from '@/components/shared/NftTradeFees';
import { NftMarketApiProvider } from '@/services/api/nft-market';

const fmtEth = wei =>
  wei ? `${Number(formatEther(BigInt(wei))).toLocaleString(undefined, { maximumFractionDigits: 5 })} ETH` : '—';

/**
 * SELL proposal on a Robinhood vault: pick one active buyer offer on a vault NFT. If the vote passes,
 * the backend fills exactly this offer (Seaport) and the ETH lands in the vault.
 */
export default function EvmNftSellOfferAction({ vault, onDataChange, error }) {
  const [offerId, setOfferId] = useState(null);
  const { data: offers = [], isLoading } = useQuery({
    queryKey: ['nft-offers', vault?.id, 'active'],
    queryFn: () => NftMarketApiProvider.listOffers(vault.id, { status: 'active' }),
    enabled: !!vault?.id,
  });

  const { data: fees } = useNftTradeFees(vault?.id);
  const selected = useMemo(() => offers.find(o => o.id === offerId) ?? null, [offers, offerId]);

  useEffect(() => {
    onDataChange?.({ evmNftSellOffer: selected, isValid: !!selected });
  }, [selected, onDataChange]);

  if (isLoading) return <p className="text-dark-100 text-sm">Loading offers…</p>;
  if (!offers.length) {
    return (
      <p className="text-dark-100 text-sm">
        No active offers on this vault&apos;s NFTs yet. Buyers can make one with &quot;Make offer&quot; in the vault
        assets list.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-lg font-medium">Sell an NFT at an offer</h3>
      {offers.map(o => {
        const active = o.id === offerId;
        return (
          <button
            key={o.id}
            type="button"
            onClick={() => setOfferId(o.id)}
            className={`text-left rounded-xl border px-4 py-3 ${active ? 'border-orange-500 bg-steel-750' : 'border-steel-750 bg-steel-850'}`}
          >
            <div className="flex justify-between gap-4">
              <span className="text-white break-all">
                {o.nft_contract.slice(0, 8)}…#{o.token_id}
              </span>
              <span className="text-white font-semibold whitespace-nowrap">{fmtEth(o.seller_gross_wei)}</span>
            </div>
            <div className="mt-1 text-xs text-dark-100 flex flex-wrap gap-x-4">
              <span>Floor {fmtEth(o.market?.floorWei)}</span>
              <span>Best OpenSea offer {fmtEth(o.market?.bestOfferWei)}</span>
              {o.diffPctVsFloor !== null && o.diffPctVsFloor !== undefined && (
                <span>
                  {o.diffPctVsFloor >= 0 ? '+' : ''}
                  {Number(o.diffPctVsFloor).toFixed(1)}% vs floor
                </span>
              )}
              <span>Valid until {new Date(o.expires_at).toLocaleDateString()}</span>
              <span>{o.source === 'opensea' ? 'OpenSea' : 'L4VA'} offer</span>
            </div>
            {active && (
              <NftSaleFeeBreakdown
                className="mt-3 border-t border-steel-750 pt-3"
                priceWei={o.price_wei}
                sellerGrossWei={o.seller_gross_wei}
                marketplaceFeeWei={o.marketplaceFeeWei}
                royaltyFeeWei={o.royaltyFeeWei}
                tradeFeeBps={fees?.tradeFeeBps}
              />
            )}
          </button>
        );
      })}
      {error && <p className="text-red-500 text-sm">{error}</p>}
    </div>
  );
}
