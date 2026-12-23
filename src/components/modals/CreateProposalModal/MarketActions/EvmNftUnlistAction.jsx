import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { formatEther } from 'viem';

import { NftMarketApiProvider } from '@/services/api/nft-market';

const fmtEth = wei =>
  wei ? `${Number(formatEther(BigInt(wei))).toLocaleString(undefined, { maximumFractionDigits: 6 })} ETH` : '—';

/** NFT_UNLIST proposal: withdraw an active OpenSea listing; the NFT goes back to vault custody. */
export default function EvmNftUnlistAction({ vault, onDataChange, error }) {
  const [listingId, setListingId] = useState(null);
  const { data: listings = [], isLoading } = useQuery({
    queryKey: ['nft-listings', vault?.id, 'active'],
    queryFn: () => NftMarketApiProvider.getListings(vault.id, 'active'),
    enabled: !!vault?.id,
  });
  const selected = useMemo(() => listings.find(l => l.id === listingId) ?? null, [listings, listingId]);

  useEffect(() => {
    onDataChange?.({ evmNftUnlist: selected, isValid: !!selected });
  }, [selected, onDataChange]);

  if (isLoading) return <p className="text-dark-100 text-sm">Loading listings…</p>;
  if (!listings.length) return <p className="text-dark-100 text-sm">The vault has no active listings.</p>;

  return (
    <div className="space-y-3">
      <h3 className="text-lg font-medium">Withdraw a listing</h3>
      {listings.map(l => (
        <button
          key={l.id}
          type="button"
          onClick={() => setListingId(l.id)}
          className={`w-full text-left rounded-xl border px-4 py-3 ${l.id === listingId ? 'border-orange-500 bg-steel-750' : 'border-steel-750 bg-steel-850'}`}
        >
          <div className="flex justify-between gap-3">
            <span className="text-white break-all">
              {l.nft_contract.slice(0, 10)}… #{l.token_id}
            </span>
            <span className="text-white font-semibold whitespace-nowrap">{fmtEth(l.price_wei)}</span>
          </div>
          <div className="mt-1 text-xs text-dark-100">Expires {new Date(l.expires_at).toLocaleString()}</div>
        </button>
      ))}
      {error && <p className="text-red-500 text-sm">{error}</p>}
    </div>
  );
}
