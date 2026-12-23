import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { formatEther, maxUint256, parseEther } from 'viem';
import { useSignTypedData } from 'wagmi';
import { readContract } from 'wagmi/actions';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { sanitizeEthInput } from '@/utils/core.utils';
import { ModalWrapper } from '@/components/shared/ModalWrapper';
import { NftSaleFeeBreakdown, useNftTradeFees } from '@/components/shared/NftTradeFees';
import PrimaryButton from '@/components/shared/PrimaryButton';
import SecondaryButton from '@/components/shared/SecondaryButton';
import { useEvmTx } from '@/hooks/useEvmTx';
import { wagmiConfig } from '@/lib/evm/wagmi.config';
import {
  SEAPORT_ABI,
  SEAPORT_TYPES,
  WETH_ABI,
  buildOfferParameters,
  seaportDomain,
  toTypedMessage,
} from '@/lib/evm/seaport';
import { NftMarketApiProvider } from '@/services/api/nft-market';

const DURATIONS = [
  { days: 7, label: '7 days' },
  { days: 14, label: '14 days' },
  { days: 30, label: '30 days' },
];

const fmtEth = wei =>
  wei ? `${Number(formatEther(BigInt(wei))).toLocaleString(undefined, { maximumFractionDigits: 5 })} ETH` : '—';

const pct = v => (v === null || v === undefined ? '' : ` (${v >= 0 ? '+' : ''}${Number(v).toFixed(1)}% vs floor)`);

/**
 * Make an offer on an NFT held by a Robinhood vault. The offer is a Seaport 1.6 order signed by the
 * buyer: WETH stays in the buyer's wallet until VT holders vote to accept it. Steps: wrap ETH if
 * needed → approve WETH to Seaport → sign → submit.
 */
export const MakeNftOfferModal = ({ isOpen, onClose, vault, nftContract, tokenId, nftName }) => {
  const queryClient = useQueryClient();
  const { account, ensureChain, writeAndWait } = useEvmTx();
  const { signTypedDataAsync } = useSignTypedData();
  const [price, setPrice] = useState('');
  const [days, setDays] = useState(14);
  const [step, setStep] = useState('idle');

  const { data: config } = useQuery({
    queryKey: ['nft-market-config'],
    queryFn: () => NftMarketApiProvider.getConfig(),
    enabled: isOpen,
    staleTime: 600000,
  });
  const { data: market } = useQuery({
    queryKey: ['nft-market-price', nftContract, tokenId],
    queryFn: () => NftMarketApiProvider.getMarket(nftContract, tokenId),
    enabled: isOpen && !!nftContract,
  });
  const { data: fees } = useNftTradeFees(isOpen ? vault?.id : null, nftContract);
  const offersKey = ['nft-offers', vault?.id, nftContract, tokenId];
  const { data: offers = [] } = useQuery({
    queryKey: offersKey,
    queryFn: () => NftMarketApiProvider.listOffers(vault.id, { nftContract, tokenId }),
    enabled: isOpen && !!vault?.id,
  });

  const minDays = config ? Math.max(1, Math.ceil(config.minOfferLifetimeSec / 86400)) : 7;
  useEffect(() => {
    if (days < minDays) setDays(Math.max(minDays, 7));
  }, [minDays, days]);

  const priceWei = useMemo(() => {
    try {
      return price && Number(price) > 0 ? parseEther(price) : null;
    } catch {
      return null;
    }
  }, [price]);

  const floorDiff = useMemo(() => {
    if (!priceWei || !market?.floorWei || BigInt(market.floorWei) === 0n) return null;
    return Number(((priceWei - BigInt(market.floorWei)) * 10000n) / BigInt(market.floorWei)) / 100;
  }, [priceWei, market]);

  const busy = step !== 'idle';

  const submit = async () => {
    if (!priceWei || !config || !account) return;
    if (!config.adapter) {
      toast.error('NFT offers are not enabled yet');
      return;
    }
    try {
      await ensureChain(config.chainId);

      setStep('wrap');
      const balance = await readContract(wagmiConfig, {
        address: config.weth,
        abi: WETH_ABI,
        functionName: 'balanceOf',
        args: [account],
      });
      if (balance < priceWei) {
        await writeAndWait({
          address: config.weth,
          abi: WETH_ABI,
          functionName: 'deposit',
          args: [],
          value: priceWei - balance,
        });
      }

      setStep('approve');
      const allowance = await readContract(wagmiConfig, {
        address: config.weth,
        abi: WETH_ABI,
        functionName: 'allowance',
        args: [account, config.seaport],
      });
      // Seaport allowance is shared by all of the buyer's offers: add this offer on top instead of
      // overwriting it, or earlier offers would silently become unfillable.
      // An existing unlimited approval already covers it, and adding to it would overflow uint256.
      if (allowance < maxUint256 - priceWei) {
        await writeAndWait({
          address: config.weth,
          abi: WETH_ABI,
          functionName: 'approve',
          args: [config.seaport, allowance + priceWei],
        });
      }

      setStep('sign');
      const counter = await readContract(wagmiConfig, {
        address: config.seaport,
        abi: SEAPORT_ABI,
        functionName: 'getCounter',
        args: [account],
      });
      const parameters = buildOfferParameters({
        offerer: account,
        weth: config.weth,
        nft: nftContract,
        tokenId,
        priceWei: priceWei.toString(),
        durationSec: days * 86400,
        counter: counter.toString(),
      });
      const signature = await signTypedDataAsync({
        domain: seaportDomain(config.chainId, config.seaport),
        types: SEAPORT_TYPES,
        primaryType: 'OrderComponents',
        message: toTypedMessage(parameters),
      });

      setStep('submit');
      await NftMarketApiProvider.createOffer(vault.id, {
        nftContract,
        tokenId: String(tokenId),
        order: { parameters, signature },
      });
      toast.success('Offer submitted. Vault holders were notified.');
      queryClient.invalidateQueries({ queryKey: offersKey });
      setPrice('');
    } catch (err) {
      const msg = err?.response?.data?.message || err?.shortMessage || err?.message || 'Failed to make offer';
      toast.error(Array.isArray(msg) ? msg.join(', ') : msg);
    } finally {
      setStep('idle');
    }
  };

  const cancel = async offer => {
    try {
      await NftMarketApiProvider.cancelOffer(vault.id, offer.id);
      queryClient.invalidateQueries({ queryKey: offersKey });
      toast.success('Offer withdrawn');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to withdraw offer');
    }
  };

  const stepLabel = {
    idle: 'Make offer',
    wrap: 'Wrapping ETH…',
    approve: 'Approving WETH…',
    sign: 'Sign the offer…',
    submit: 'Submitting…',
  }[step];

  const footer = (
    <div className="flex flex-col md:flex-row gap-3 justify-end">
      <SecondaryButton className="w-full md:w-auto justify-center" onClick={onClose} disabled={busy}>
        Close
      </SecondaryButton>
      <PrimaryButton
        className="w-full md:w-auto justify-center"
        onClick={submit}
        disabled={busy || !priceWei || !account || !config?.adapter}
      >
        {stepLabel}
      </PrimaryButton>
    </div>
  );

  return (
    <ModalWrapper isOpen={isOpen} onClose={busy ? undefined : onClose} title="Make an offer" size="md" footer={footer}>
      <div className="flex flex-col gap-5 text-sm">
        <div>
          <p className="text-white font-semibold">{nftName || `#${tokenId}`}</p>
          <p className="text-dark-100 break-all">
            {nftContract} · #{tokenId}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-3 rounded-lg bg-steel-850 p-3">
          <div>
            <p className="text-dark-100 text-xs">Floor</p>
            <p className="text-white">{fmtEth(market?.floorWei)}</p>
          </div>
          <div>
            <p className="text-dark-100 text-xs">Last sale</p>
            <p className="text-white">{fmtEth(market?.lastSaleWei)}</p>
          </div>
          <div>
            <p className="text-dark-100 text-xs">Best OpenSea offer</p>
            <p className="text-white">{fmtEth(market?.bestOfferWei)}</p>
          </div>
        </div>

        <label className="flex flex-col gap-2">
          <span className="text-white/80">Your offer (WETH)</span>
          <input
            className="rounded-lg bg-steel-850 border border-steel-750 px-3 py-2 text-white outline-none focus:border-orange-500"
            inputMode="decimal"
            placeholder="0.00"
            value={price}
            onChange={e => setPrice(sanitizeEthInput(e.target.value))}
            disabled={busy}
          />
          {priceWei && <span className="text-dark-100">{pct(floorDiff)}</span>}
        </label>

        {priceWei && (
          <NftSaleFeeBreakdown
            className="rounded-lg bg-steel-850 p-3"
            priceWei={priceWei.toString()}
            sellerGrossWei={priceWei.toString()}
            tradeFeeBps={fees?.tradeFeeBps}
          />
        )}

        <div className="flex flex-col gap-2">
          <span className="text-white/80">Offer valid for</span>
          <div className="flex gap-2">
            {DURATIONS.filter(d => d.days >= minDays).map(d => (
              <button
                key={d.days}
                type="button"
                disabled={busy}
                onClick={() => setDays(d.days)}
                className={`rounded-lg px-3 py-1.5 border ${
                  days === d.days ? 'border-orange-500 text-white' : 'border-steel-750 text-dark-100'
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>

        <p className="text-dark-100">
          Your WETH stays in your wallet. If vault holders vote to accept, the sale executes on-chain and the NFT is
          sent to you. You can withdraw the offer at any time.
        </p>

        {offers.length > 0 && (
          <div className="flex flex-col gap-2">
            <p className="text-white/80">Offers on this NFT</p>
            {offers.map(o => (
              <div key={o.id} className="flex items-center justify-between rounded-lg bg-steel-850 px-3 py-2">
                <div>
                  <p className="text-white">
                    {fmtEth(o.seller_gross_wei ?? o.price_wei)}
                    <span className="text-dark-100">{pct(o.diffPctVsFloor)}</span>
                  </p>
                  <p className="text-xs text-dark-100">
                    {o.status} · until {new Date(o.expires_at).toLocaleDateString()}
                  </p>
                </div>
                {o.status === 'active' && account && o.buyer === account.toLowerCase() && (
                  <SecondaryButton onClick={() => cancel(o)}>Withdraw</SecondaryButton>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </ModalWrapper>
  );
};
