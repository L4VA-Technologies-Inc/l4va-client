import { useCallback, useState } from 'react';
import { useWallet } from '@ada-anvil/weld/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';

import { useAuth } from '@/lib/auth/auth';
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

/** { view, create } of the signed-in wallet on the vault admin page. Only decides what is shown: the API checks again. */
export const usePilotAdminAccess = () => {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['catalyst-pilot', 'admin', 'access', user?.id],
    queryFn: async () => (await PilotApiProvider.getAdminAccess()).data,
    enabled: !!user?.id,
    staleTime: 60000,
    retry: 1,
  });
};

/** Vaults created from the form, newest first; polls while one is being created. */
export const usePilotCreates = () =>
  useQuery({
    queryKey: ['catalyst-pilot', 'admin', 'creates'],
    queryFn: async () => (await PilotApiProvider.listCreates()).data,
    refetchInterval: q => (q.state.data?.some(d => d.status === 'running') ? 5000 : false),
  });

export const usePilotVaults = () =>
  useQuery({
    queryKey: ['catalyst-pilot', 'vaults'],
    queryFn: async () => (await PilotApiProvider.listVaults()).data,
    staleTime: 60000,
  });

export const usePilotVault = slug =>
  useQuery({
    queryKey: ['catalyst-pilot', slug, 'vault'],
    queryFn: async () => (await PilotApiProvider.getVault(slug)).data,
    enabled: !!slug,
    refetchInterval: 15000,
    retry: 1,
  });

/** What the AI's rules say right now (regime, signals, target weights); null without a regime rule. */
export const useAiRegime = slug =>
  useQuery({
    queryKey: ['catalyst-pilot', slug, 'regime'],
    queryFn: async () => (await PilotApiProvider.getRegime(slug)).data?.regime ?? null,
    enabled: !!slug,
    refetchInterval: 60000,
    retry: 1,
  });

/** Mandate in force (rules, limits, voting), or null when none is set. */
export const useAiMandate = slug =>
  useQuery({
    queryKey: ['catalyst-pilot', slug, 'mandate'],
    queryFn: async () => (await PilotApiProvider.getMandate(slug)).data || null,
    enabled: !!slug,
  });

const POLL_MS = 6000;

const BUILD = {
  buy: PilotApiProvider.buildBuy,
  redeem: PilotApiProvider.buildRedeem,
  redeemInKind: PilotApiProvider.buildRedeemInKind,
};

/** The vault was spent by another tx between build and submit (API 409 or node rejection). */
const isStale = err =>
  err?.response?.status === 409 ||
  /BadInputsUTxO|UnknownInputs|ConflictingInputs|already been spent/i.test(String(err?.info ?? err?.message ?? err));

/**
 * Catalyst counts fees of txs the user's own wallet signs, pays and submits. The API only
 * attaches the witness and checks the vault state; the wallet broadcasts. Wallets without
 * submitTx fall back to the API relay.
 */
const submitFromWallet = async (wallet, slug, txCbor, witness) => {
  if (typeof wallet.handler?.submitTx !== 'function') {
    return (await PilotApiProvider.submit(slug, { txCbor, witness })).data;
  }
  const { data } = await PilotApiProvider.assemble(slug, { txCbor, witness });
  await wallet.handler.submitTx(data.txCbor);
  return { txHash: data.txHash };
};
const sleep = ms => new Promise(r => setTimeout(r, ms));

/**
 * Build -> sign in the wallet (partial) -> submit through the API -> wait for the chain.
 * A tx only counts once it is in a block: it can expire unseen when its short price window
 * passes, and then the user is told nothing was charged and can retry with a fresh price.
 */
export const usePilotTrade = slug => {
  const wallet = useWallet();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState('idle');
  // { kind, amount, txHash, validToMs, state: 'pending' | 'confirmed' | 'expired' }
  const [tx, setTx] = useState(null);
  /** While signing: when the built transaction stops being valid (ms). */
  const [signBy, setSignBy] = useState(null);

  const run = useCallback(
    async (kind, amount) => {
      if (!wallet?.isConnected) {
        toast.error('Connect a Cardano wallet first');
        return null;
      }
      try {
        setTx(null);
        const address = await wallet.handler.getChangeAddressBech32();
        const build = BUILD[kind];
        // The vault is one treasury UTxO: if another trade lands between build and submit,
        // the API answers 409 and we rebuild on the new state (one fresh signature, once).
        let built;
        let data;
        for (let attempt = 0; ; attempt++) {
          setStatus('building');
          ({ data: built } = await build(slug, { address, amount: amount.toString() }));

          setSignBy(built.validToMs - 3000);
          setStatus('signing');
          const witness = await wallet.handler.signTx(built.txCbor, true);
          if (!witness) throw new Error('Signing was cancelled');
          if (Date.now() > built.validToMs - 3000) {
            throw new Error('The transaction expired while signing. Nothing was charged, please try again.');
          }

          setStatus('submitting');
          try {
            data = await submitFromWallet(wallet, slug, built.txCbor, witness);
            break;
          } catch (err) {
            if (!isStale(err) || attempt >= 1) throw err;
            toast('Another trade just went through. Please sign the refreshed transaction.');
          }
        }
        const current = { kind, amount, txHash: data.txHash, validToMs: built.validToMs, state: 'pending' };
        setTx(current);

        setStatus('confirming');
        for (;;) {
          await sleep(POLL_MS);
          let state;
          try {
            state = (await PilotApiProvider.txStatus(data.txHash, built.validToMs)).data.status;
          } catch {
            continue; // transient lookup error: keep waiting
          }
          if (state === 'pending') continue;
          setTx({ ...current, state });
          if (state === 'confirmed') {
            toast.success(kind === 'buy' ? 'Purchase confirmed' : 'Redeem confirmed');
            queryClient.invalidateQueries({ queryKey: ['catalyst-pilot', slug, 'vault'] });
          }
          return { txHash: data.txHash, quote: built.quote, state };
        }
      } catch (err) {
        toast.error(errorText(err));
        return null;
      } finally {
        setStatus('idle');
      }
    },
    [wallet, queryClient, slug]
  );

  return {
    status,
    tx,
    signBy,
    /** Drop the last result, e.g. when the user edits the form. */
    clearTx: () => setTx(null),
    buy: amountUsdcx => run('buy', amountUsdcx),
    redeem: amountVt => run('redeem', amountVt),
    redeemInKind: amountVt => run('redeemInKind', amountVt),
    retry: () => tx && run(tx.kind, tx.amount),
  };
};
