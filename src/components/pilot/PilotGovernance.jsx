import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { useState } from 'react';

import { PilotApiProvider } from '@/services/api/pilot';

const ACTION_LABEL = {
  pause: 'Pause buying and redeeming',
  unpause: 'Resume buying and redeeming',
  set_fee: a => `Set the fee to ${(a.feeBps / 100).toFixed(2)}%`,
};

const describe = action => {
  const l = ACTION_LABEL[action?.type];
  return typeof l === 'function' ? l(action) : (l ?? action?.type);
};

const pct = (part, total) => (Number(total) > 0 ? ((Number(part) / Number(total)) * 100).toFixed(1) : '0.0');

const STATUS_STYLE = {
  active: 'bg-orange-500/15 text-orange-300',
  executed: 'bg-green-500/15 text-green-300',
  passed: 'bg-green-500/15 text-green-300',
  rejected: 'bg-steel-750 text-dark-100',
  failed: 'bg-red-500/15 text-red-300',
};

const Proposal = ({ p }) => {
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const open = p.status === 'active' && new Date(p.voting_ends_at).getTime() > Date.now();

  const vote = async support => {
    setBusy(true);
    try {
      await PilotApiProvider.vote(p.id, support);
      toast.success('Vote recorded');
      await queryClient.invalidateQueries({ queryKey: ['catalyst-pilot', 'proposals'] });
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Vote failed (log in with a wallet that holds vault tokens)');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-steel-750 bg-steel-850 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="font-semibold text-white">{describe(p.action)}</div>
        <span className={`rounded-full px-2 py-0.5 text-xs ${STATUS_STYLE[p.status] ?? ''}`}>{p.status}</span>
      </div>
      <p className="mt-2 text-sm text-dark-100">{p.rationale}</p>
      <div className="mt-3 text-xs text-dark-100">
        {p.source === 'ai' ? 'Proposed by the vault AI' : 'Proposed by the admin'} · Yes{' '}
        {pct(p.yes_weight, p.supply_at_open)}% · No {pct(p.no_weight, p.supply_at_open)}% of supply ·{' '}
        {open ? `voting ends ${new Date(p.voting_ends_at).toLocaleString()}` : 'voting closed'}
      </div>
      {open && (
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => vote(true)}
            className="rounded-lg bg-orange-500 px-3 py-1.5 text-sm font-semibold text-white hover:bg-orange-600 disabled:opacity-50"
          >
            Vote yes
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => vote(false)}
            className="rounded-lg border border-steel-750 px-3 py-1.5 text-sm text-white hover:bg-steel-800 disabled:opacity-50"
          >
            Vote no
          </button>
        </div>
      )}
    </div>
  );
};

/** Mandate set for the vault + AI proposals that holders vote on (executed on chain when passed). */
export const PilotGovernance = () => {
  const { data: strategy } = useQuery({
    queryKey: ['catalyst-pilot', 'strategy'],
    queryFn: async () => (await PilotApiProvider.getStrategy()).data,
  });
  const { data: proposals = [] } = useQuery({
    queryKey: ['catalyst-pilot', 'proposals'],
    queryFn: async () => (await PilotApiProvider.getProposals()).data,
    refetchInterval: 30000,
  });

  return (
    <section className="mt-12">
      <h2 className="text-xl font-semibold text-white">AI strategy and governance</h2>
      {strategy ? (
        <div className="mt-3 rounded-xl border border-steel-750 bg-steel-850 p-5 text-sm text-dark-100">
          <div className="text-white">{strategy.objectives}</div>
          <div className="mt-2">
            The AI may propose: {strategy.permitted_actions.join(', ')} · fee between{' '}
            {(strategy.limits.minFeeBps / 100).toFixed(2)}% and {(strategy.limits.maxFeeBps / 100).toFixed(2)}% ·
            holders vote for {strategy.voting_hours} h, quorum {Number(strategy.quorum_pct)}% of supply.
          </div>
        </div>
      ) : (
        <p className="mt-3 text-sm text-dark-100">No strategy set yet.</p>
      )}
      <div className="mt-4 flex flex-col gap-3">
        {proposals.length === 0 ? (
          <p className="text-sm text-dark-100">No proposals yet.</p>
        ) : (
          proposals.map(p => <Proposal key={p.id} p={p} />)
        )}
      </div>
    </section>
  );
};
