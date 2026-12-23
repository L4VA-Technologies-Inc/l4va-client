import { useEffect, useMemo, useState } from 'react';
import { parseEther } from 'viem';

import { sanitizeEthInput } from '@/utils/core.utils';
import { NftBuyFeeBreakdown, useNftTradeFees } from '@/components/shared/NftTradeFees';

/**
 * BUY proposal on a Robinhood vault: an OpenSea listing (order hash or listing URL with it) and the
 * most ETH the vault may pay. At execution the backend fetches the listing fresh, checks the price
 * is still within the max and buys it; the NFT is held for the vault until a SELL vote.
 */
export default function EvmNftBuyAction({ vault, onDataChange, error }) {
  const [listing, setListing] = useState('');
  const [nftContract, setNftContract] = useState('');
  const [tokenId, setTokenId] = useState('');
  const [maxPrice, setMaxPrice] = useState('');

  const validContract = /^0x[0-9a-fA-F]{40}$/.test(nftContract.trim());
  const { data: fees } = useNftTradeFees(vault?.id, validContract ? nftContract.trim() : undefined);

  const parsed = useMemo(() => {
    const raw = listing.trim();
    let listingOrder = null;
    let listingOrderHash = null;
    if (raw.startsWith('{')) {
      try {
        const o = JSON.parse(raw);
        listingOrder = o?.parameters ? o : (o?.protocol_data ?? null);
      } catch {
        listingOrder = null;
      }
    } else {
      listingOrderHash = raw.match(/0x[0-9a-fA-F]{64}/)?.[0] ?? null;
    }
    let maxPriceWei = null;
    try {
      maxPriceWei = maxPrice && Number(maxPrice) > 0 ? parseEther(maxPrice).toString() : null;
    } catch {
      maxPriceWei = null;
    }
    return { listingOrder, listingOrderHash, maxPriceWei };
  }, [listing, maxPrice]);

  useEffect(() => {
    const ok =
      (parsed.listingOrder || parsed.listingOrderHash) &&
      parsed.maxPriceWei &&
      /^0x[0-9a-fA-F]{40}$/.test(nftContract.trim()) &&
      /^\d+$/.test(tokenId.trim());
    onDataChange?.({
      evmNftBuy: ok
        ? {
            nftContract: nftContract.trim(),
            tokenId: tokenId.trim(),
            maxPriceWei: parsed.maxPriceWei,
            listingOrderHash: parsed.listingOrderHash,
            listingOrder: parsed.listingOrder,
          }
        : null,
      isValid: !!ok,
    });
  }, [parsed, nftContract, tokenId, onDataChange]);

  const input =
    'rounded-lg bg-steel-850 border border-steel-750 px-3 py-2 text-white outline-none focus:border-orange-500 w-full';

  return (
    <div className="flex flex-col gap-4 text-sm">
      <h3 className="text-lg font-medium">Buy a listed NFT</h3>
      <label className="flex flex-col gap-2">
        <span className="text-white/80">OpenSea listing order hash (or signed Seaport listing JSON)</span>
        <textarea className={input} rows={3} value={listing} onChange={e => setListing(e.target.value)} />
      </label>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <label className="flex flex-col gap-2">
          <span className="text-white/80">NFT contract</span>
          <input className={input} value={nftContract} onChange={e => setNftContract(e.target.value)} />
        </label>
        <label className="flex flex-col gap-2">
          <span className="text-white/80">Token ID</span>
          <input className={input} value={tokenId} onChange={e => setTokenId(e.target.value)} />
        </label>
      </div>
      <label className="flex flex-col gap-2">
        <span className="text-white/80">Max price incl. marketplace fees (ETH)</span>
        <input
          className={input}
          inputMode="decimal"
          value={maxPrice}
          onChange={e => setMaxPrice(sanitizeEthInput(e.target.value))}
        />
      </label>
      <NftBuyFeeBreakdown
        className="rounded-lg bg-steel-850 p-3"
        marketplaceFeeBps={validContract ? fees?.marketplaceFeeBps : undefined}
        royaltyBps={validContract ? fees?.royaltyBps : undefined}
        tradeFeeBps={fees?.tradeFeeBps}
      />
      <p className="text-dark-100">
        The vault pays at most this amount; anything below it stays in the vault. If the listing is gone or more
        expensive at execution, the proposal fails and nothing is spent.
      </p>
      {error && <p className="text-red-500 text-sm">{error}</p>}
    </div>
  );
}
