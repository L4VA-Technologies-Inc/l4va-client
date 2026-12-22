import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { useState } from 'react';

import { AiDecisionLog } from './AiDecisionLog';
import { AiMandateEditor } from './AiMandateEditor';
import { AiPriceChart } from './AiPriceChart';
import { AiStrategyCard } from './AiStrategyCard';
import { STATUS_HINT, STATUS_STYLE, assetInfo, describeAction, money } from './aiGovernanceFormat';

import { useAiRegime } from '@/hooks/usePilotVault';
import { PilotApiProvider } from '@/services/api/pilot';

const pct = (part, total) => (Number(total) > 0 ? ((Number(part) / Number(total)) * 100).toFixed(1) : '0.0');

const txUrl = hash =>
  `https://${import.meta.env.VITE_CARDANO_NETWORK === 'mainnet' ? '' : 'preprod.'}cardanoscan.io/transaction/${hash}`;

/** "USDCx 52.0% -> 35.1% of NAV" for a rebalance, from the snapshot the proposal was made on. */
const rebalanceEffect = p => {
  const a = p.action;
  const s = p.inputs;
  if (a?.type !== 'rebalance' || !s?.navUsd || !a.estimatedUsd) return null;
  const before = (s.stableUsd / s.navUsd) * 100;
  const stableAfter = a.side === 'buy' ? s.stableUsd - a.estimatedUsd : s.stableUsd + a.estimatedUsd;
  const after = (stableAfter / s.navUsd) * 100;
  // Basket vaults: the traded asset's own price (the snapshot has one per asset).
  const price = a.assetKey ? s.assets?.find(x => x.key === a.assetKey)?.price : s.assetPrice;
  const at = price ? ` at ${money(price)}` : '';
  return `USDCx ${before.toFixed(1)}% → ${after.toFixed(1)}% of NAV${at}`;
};

const Proposal = ({ p, slug, assetLabel, holdsAda, assets }) => {
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const open = p.status === 'active' && new Date(p.voting_ends_at).getTime() > Date.now();
  const veto = p.mode === 'veto';
  const effect = rebalanceEffect(p);

  const vote = async support => {
    setBusy(true);
    try {
      await PilotApiProvider.vote(slug, p.id, support);
      toast.success('Vote recorded');
      await queryClient.invalidateQueries({ queryKey: ['catalyst-pilot', slug, 'proposals'] });
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Vote failed (log in with a wallet that holds vault tokens)');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-steel-750 bg-steel-850 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="font-semibold text-white">{describeAction(p.action, assetLabel, holdsAda, assets)}</div>
        <span className={`rounded-full px-2 py-0.5 text-xs ${STATUS_STYLE[p.status] ?? ''}`}>{p.status}</span>
      </div>
      {p.trigger?.reason && <div className="mt-2 text-xs text-orange-300">Rule triggered: {p.trigger.reason}</div>}
      <p className="mt-2 text-sm text-dark-100">{p.rationale}</p>
      {effect && <div className="mt-2 text-xs text-white">{effect}</div>}
      <div className="mt-3 text-xs text-dark-100">
        {p.source === 'ai' ? 'Proposed by the vault AI' : 'Proposed by the admin'}
        {p.mandate_version ? ` under mandate v${p.mandate_version}` : ''} · Yes {pct(p.yes_weight, p.supply_at_open)}% ·
        No {pct(p.no_weight, p.supply_at_open)}% of outside supply ·{' '}
        {veto
          ? open
            ? `runs automatically ${new Date(p.voting_ends_at).toLocaleString()} unless holders block it`
            : 'veto window closed'
          : open
            ? `voting ends ${new Date(p.voting_ends_at).toLocaleString()}`
            : 'voting closed'}
      </div>
      {STATUS_HINT[p.status] && (
        <div className="mt-2 text-xs text-dark-100">
          {STATUS_HINT[p.status]} {p.error ? `(${p.error})` : ''}
        </div>
      )}
      {p.execution_tx && (
        <a
          className="mt-2 inline-block text-xs text-orange-300 hover:underline"
          href={txUrl(p.execution_tx)}
          target="_blank"
          rel="noreferrer"
        >
          View transaction
        </a>
      )}
      {open && (
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => vote(true)}
            className="rounded-lg bg-orange-500 px-3 py-1.5 text-sm font-semibold text-white hover:bg-orange-600 disabled:opacity-50"
          >
            {veto ? 'Support' : 'Vote yes'}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => vote(false)}
            className="rounded-lg border border-steel-750 px-3 py-1.5 text-sm text-white hover:bg-steel-800 disabled:opacity-50"
          >
            {veto ? 'Block (veto)' : 'Vote no'}
          </button>
        </div>
      )}
    </div>
  );
};

/**
 * Vault AI governance: mandate + live rules, asset price chart with trades,
 * proposals to vote on, AI decision log; admin editor with ?admin=1.
 */
/**
 * `showProposals = false`: the regular vault page (/vaults/:id) lists and votes on the
 * proposals in its own Governance tab; this section then shows the strategy, chart and AI log.
 */
export const PilotGovernance = ({ vault, showProposals = true, className = 'mt-12' }) => {
  const queryClient = useQueryClient();
  const isAdmin = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('admin') === '1';

  const { data: mandate } = useQuery({
    queryKey: ['catalyst-pilot', vault.slug, 'mandate'],
    queryFn: async () => (await PilotApiProvider.getMandate(vault.slug)).data || null,
  });
  const { data: regime } = useAiRegime(vault.slug);
  const { data: versions = [] } = useQuery({
    queryKey: ['catalyst-pilot', vault.slug, 'mandate-versions'],
    queryFn: async () => (await PilotApiProvider.getMandateVersions(vault.slug)).data,
  });
  const { data: proposals = [] } = useQuery({
    queryKey: ['catalyst-pilot', vault.slug, 'proposals'],
    queryFn: async () => (await PilotApiProvider.getProposals(vault.slug)).data,
    refetchInterval: 30000,
  });
  const { data: decisions = [] } = useQuery({
    queryKey: ['catalyst-pilot', vault.slug, 'decisions'],
    queryFn: async () => (await PilotApiProvider.getDecisions(vault.slug, 30)).data,
    refetchInterval: 60000,
  });
  const { data: history = [] } = useQuery({
    queryKey: ['catalyst-pilot', vault.slug, 'price-history'],
    queryFn: async () => (await PilotApiProvider.getPriceHistory(vault.slug, 24 * 30)).data,
    refetchInterval: 300000,
  });

  const live =
    vault && vault.navUsd > 0
      ? {
          stablePct: (Number(vault.usdcxHeld) / 1e6 / vault.navUsd) * 100,
          price: vault.priceUsd,
          history,
        }
      : null;
  const trades = proposals
    .filter(p => p.status === 'executed' && p.action?.type === 'rebalance')
    // Basket vaults chart their first asset, so only its trades belong on the line.
    .filter(p => vault.kind !== 'basket' || p.action.assetKey === vault.assets[0]?.id)
    .map(p => ({ t: new Date(p.executed_at ?? p.created_at).getTime(), side: p.action.side }));

  const refresh = () =>
    Promise.all(
      ['mandate', 'mandate-versions', 'proposals', 'decisions', 'regime'].map(k =>
        queryClient.invalidateQueries({ queryKey: ['catalyst-pilot', vault.slug, k] })
      )
    );

  return (
    <section className={className}>
      <h2 className="text-xl font-semibold text-white">AI strategy</h2>
      <p className="mt-1 text-sm text-dark-100">
        The AI adjusts this vault as the market changes.{' '}
        {mandate?.execution === 'auto' && !(mandate.vetoHours > 0)
          ? 'Token holders approve its strategy.'
          : 'Token holders can stop any trade.'}
      </p>
      <AiStrategyCard
        mandate={mandate}
        versions={versions}
        live={live}
        regime={regime}
        chart={
          <AiPriceChart
            history={history}
            trades={trades}
            title={`${vault.kind === 'basket' ? assetInfo(vault.assets[0]).symbol : vault.assetLabel}, last 30 days`}
          />
        }
      />

      {showProposals && <h3 className="mt-6 text-lg font-semibold text-white">Proposals</h3>}
      <div className={`mt-3 flex flex-col gap-3 ${showProposals ? '' : 'hidden'}`}>
        {proposals.length === 0 ? (
          <p className="text-sm text-dark-100">No proposals yet.</p>
        ) : (
          proposals.map(p => (
            <Proposal
              key={p.id}
              p={p}
              slug={vault.slug}
              assetLabel={vault.assetLabel}
              holdsAda={vault.holdsAda}
              assets={vault.kind === 'basket' ? vault.assets : null}
            />
          ))
        )}
      </div>

      <AiDecisionLog decisions={decisions} />

      {isAdmin && (
        <AiMandateEditor
          assetName={vault.assetLabel}
          assets={vault.kind === 'basket' ? vault.assets : null}
          key={mandate?.version ?? 0}
          mandate={mandate}
          onSave={async (draft, token) => {
            const res = await PilotApiProvider.saveMandate(vault.slug, draft, token);
            await refresh();
            return res;
          }}
          onRunAi={async token => {
            const res = await PilotApiProvider.runAi(vault.slug, token);
            await refresh();
            return res;
          }}
        />
      )}
    </section>
  );
};
