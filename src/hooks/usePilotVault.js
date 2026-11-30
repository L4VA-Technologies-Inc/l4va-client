import { useCallback, useState } from 'react';
import { useWallet } from '@ada-anvil/weld/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';

import { PilotApiProvider } from '@/services/api/pilot';

export const USDCX_DECIMALS = 6;
export const VT_DECIMALS = 6;

/** "12.5" -> 12500000n for the given decimals; null when invalid. */
export const toBaseUnits = (value, decimals) => {
  const v = String(value ?? '').trim();
  if (!/^\d*(\.\d*)?$/.test(v) || v === '' || v === '.') return null;
  const [int, frac = ''] = v.split('.');
  if (frac.length > decimals) return null;
  return BigInt(int || '0') * BigInt(10) ** BigInt(decimals) + BigInt(frac.padEnd(decimals, '0') || '0');
};

export const fromBaseUnits = (value, decimals, digits = 2) => {
  const n = Number(value) / 10 ** decimals;
  return n.toLocaleString('en-US', { maximumFractionDigits: digits });
};

const errorText = err => err?.response?.data?.message || err?.message || 'Something went wrong';

export const usePilotVault = () =>
  useQuery({
    queryKey: ['catalyst-pilot', 'vault'],
    queryFn: async () => (await PilotApiProvider.getVault()).data,
    refetchInterval: 15000,
    retry: 1,
  });

/** Build -> sign in the wallet (partial) -> submit through the API. */
export const usePilotTrade = () => {
  const wallet = useWallet();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState('idle');

  const run = useCallback(
    async (kind, amount) => {
      if (!wallet?.isConnected) {
        toast.error('Connect a Cardano wallet first');
        return null;
      }
      try {
        setStatus('building');
        const address = await wallet.handler.getChangeAddressBech32();
        const build = kind === 'buy' ? PilotApiProvider.buildBuy : PilotApiProvider.buildRedeem;
        const { data: built } = await build({ address, amount: amount.toString() });

        setStatus('signing');
        const witness = await wallet.handler.signTx(built.txCbor, true);
        if (!witness) throw new Error('Signing was cancelled');

        setStatus('submitting');
        const { data } = await PilotApiProvider.submit({ txCbor: built.txCbor, witness });
        toast.success(kind === 'buy' ? 'Purchase submitted' : 'Redeem submitted');
        setTimeout(() => queryClient.invalidateQueries({ queryKey: ['catalyst-pilot', 'vault'] }), 20000);
        return { txHash: data.txHash, quote: built.quote };
      } catch (err) {
        toast.error(errorText(err));
        return null;
      } finally {
        setStatus('idle');
      }
    },
    [wallet, queryClient]
  );

  return {
    status,
    buy: amountUsdcx => run('buy', amountUsdcx),
    redeem: amountVt => run('redeem', amountVt),
  };
};
