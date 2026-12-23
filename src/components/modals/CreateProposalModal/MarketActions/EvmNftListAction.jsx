import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { formatEther, parseEther } from 'viem';

import { sanitizeEthInput } from '@/utils/core.utils';
import { NftMarketApiProvider } from '@/services/api/nft-market';

const DURATIONS = [
  { label: '1 day', sec: 86400 },
  { label: '7 days', sec: 7 * 86400 },
  { label: '30 days', sec: 30 * 86400 },
  { label: '90 days', sec: 90 * 86400 },
];

const fmtEth = wei =>
  wei ? `${Number(formatEther(BigInt(wei))).toLocaleString(undefined, { maximumFractionDigits: 6 })} ETH` : '—';

/**
 * NFT_LIST proposal on a Robinhood vault: list one vault NFT at a fixed ETH price on OpenSea. If the
 * vote passes the vault itself becomes the seller (ERC-1271); the NFT stays in the vault until a
 * buyer fills the listing, then the ETH is booked to the vault.
 */
export default function EvmNftListAction({ vault, onDataChange, error }) {
  const [selectedId, setSelectedId] = useState(null);
  const [price, setPrice] = useState('');
  const [durationSec, setDurationSec] = useState(30 * 86400);

  const { data: nfts = [], isLoading } = useQuery({
    queryKey: ['nft-listable', vault?.id],
    queryFn: () => NftMarketApiProvider.getListableNfts(vault.id),
    enabled: !!vault?.id,
  });
  const selected = useMemo(() => nfts.find(n => n.id === selectedId) ?? null, [nfts, selectedId]);

  const { data: fees } = useQuery({
    queryKey: ['nft-fees', vault?.id, selected?.policyId],
    queryFn: () => NftMarketApiProvider.getTradeFees(vault.id, selected.policyId),
    enabled: !!selected,
  });

  const priceWei = useMemo(() => {
    try {
      return price && Number(price) > 0 ? parseEther(price) : null;
    } catch {
      return null;
    }
  }, [price]);

  const marketBps = (fees?.marketplaceFeeBps ?? 0) + (fees?.royaltyBps ?? 0);
  const toVaultWei = priceWei ? (priceWei * BigInt(10000 - marketBps)) / 10000n : null;
  const netWei = toVaultWei ? (toVaultWei * BigInt(10000 - (fees?.tradeFeeBps ?? 0))) / 10000n : null;

  useEffect(() => {
    onDataChange?.({
      evmNftList:
        selected && priceWei
          ? { nftContract: selected.policyId, tokenId: selected.assetId, priceWei: priceWei.toString(), durationSec }
          : null,
      isValid: !!selected && !!priceWei,
    });
  }, [selected, priceWei, durationSec, onDataChange]);

  if (isLoading) return <p className="text-dark-100 text-sm">Loading vault NFTs…</p>;
  if (!nfts.length) return <p className="text-dark-100 text-sm">The vault holds no NFTs that can be listed.</p>;

  return (
    <div className="space-y-4">
      <h3 className="text-lg font-medium">List an NFT on OpenSea</h3>
      <div className="grid gap-2">
        {nfts.map(n => (
          <button
            key={n.id}
            type="button"
            onClick={() => setSelectedId(n.id)}
            className={`flex items-center gap-3 text-left rounded-xl border px-4 py-3 ${n.id === selectedId ? 'border-orange-500 bg-steel-750' : 'border-steel-750 bg-steel-850'}`}
          >
            {n.image && <img src={n.image} alt="" className="h-10 w-10 rounded-lg object-cover" />}
            <span className="text-white break-all">{n.name || `${n.policyId.slice(0, 10)}… #${n.assetId}`}</span>
          </button>
        ))}
      </div>

      {selected && (
        <>
          <label className="block space-y-1">
            <span className="text-sm text-dark-100">Price (ETH, paid by the buyer)</span>
            <input
              type="text"
              inputMode="decimal"
              value={price}
              onChange={e => setPrice(sanitizeEthInput(e.target.value))}
              className="w-full rounded-lg bg-steel-850 border border-steel-750 px-3 py-2 text-white"
              placeholder="0.01"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            {DURATIONS.map(d => (
              <button
                key={d.sec}
                type="button"
                onClick={() => setDurationSec(d.sec)}
                className={`rounded-lg border px-3 py-1 text-sm ${d.sec === durationSec ? 'border-orange-500 text-white' : 'border-steel-750 text-dark-100'}`}
              >
                {d.label}
              </button>
            ))}
          </div>
          {priceWei && (
            <div className="text-sm text-dark-100 space-y-1">
              <div>
                OpenSea fee + royalties ({(marketBps / 100).toFixed(2)}%): {fmtEth((priceWei - toVaultWei).toString())}
              </div>
              <div>To the vault: {fmtEth(toVaultWei.toString())}</div>
              <div>
                After the L4VA trade fee ({((fees?.tradeFeeBps ?? 0) / 100).toFixed(2)}%):{' '}
                <span className="text-white">{fmtEth(netWei.toString())}</span>
              </div>
            </div>
          )}
          <p className="text-xs text-dark-100">
            The listing starts when the vote passes. The NFT stays in the vault until someone buys it; the ETH is then
            added to the vault. Unsold listings are withdrawn automatically at expiry.
          </p>
        </>
      )}
      {error && <p className="text-red-500 text-sm">{error}</p>}
    </div>
  );
}
