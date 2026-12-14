import { useState } from 'react';

import { ruleStatus, ruleText } from './aiGovernanceFormat';

/**
 * The vault's mandate: objectives, rules with their live values, limits and the
 * version history. Vault-agnostic: give it the mandate and the live numbers.
 */
export const AiStrategyCard = ({ mandate, versions = [], live }) => {
  const [showHistory, setShowHistory] = useState(false);
  if (!mandate) return <p className="mt-3 text-sm text-dark-100">No mandate set yet.</p>;
  const l = mandate.limits;

  return (
    <div className="mt-3 rounded-xl border border-steel-750 bg-steel-850 p-5 text-sm text-dark-100">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-white">{mandate.objectives}</div>
        <span className="text-xs">
          Mandate v{mandate.version} · AI {mandate.aiEnabled ? 'on' : 'off'}
        </span>
      </div>

      {mandate.rules.length > 0 && (
        <ul className="mt-4 flex flex-col gap-2">
          {mandate.rules.map(rule => {
            const s = live ? ruleStatus(rule, live) : null;
            return (
              <li
                key={rule.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-steel-900 px-3 py-2"
              >
                <span className="text-white">{ruleText(rule)}</span>
                {s && (
                  <span className={s.hit ? 'text-orange-300' : ''}>{s.hit ? `${s.text} · triggered` : s.text}</span>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <div className="mt-4 grid gap-1 sm:grid-cols-2">
        <div>One trade: at most {l.maxTradePct}% of NAV</div>
        <div>Between trades: at least {l.minGapHours} h</div>
        <div>USDCx kept for redeems: at least {l.minStablePct}% of NAV</div>
        <div>
          Fee range: {(l.minFeeBps / 100).toFixed(2)}% – {(l.maxFeeBps / 100).toFixed(2)}%
        </div>
        <div>
          {mandate.execution === 'auto'
            ? `Holders approved this mandate. Trades inside it run automatically after a ${mandate.vetoHours} h veto window (blocked if ${mandate.vetoPct}% of outside supply votes no). Mandate changes: ${mandate.votingHours} h vote, quorum ${mandate.quorumPct}%`
            : `Holders vote on every action for ${mandate.votingHours} h, quorum ${mandate.quorumPct}% of outside supply`}
        </div>
        <div>AI starts once outside holders own {l.minOutsideVtPct}% of supply</div>
      </div>
      <div className="mt-2">The AI may propose: {mandate.permittedActions.join(', ')}.</div>

      {versions.length > 1 && (
        <div className="mt-4">
          <button
            type="button"
            className="text-xs text-orange-300 hover:underline"
            onClick={() => setShowHistory(v => !v)}
          >
            {showHistory ? 'Hide' : 'Show'} mandate history ({versions.length} versions)
          </button>
          {showHistory && (
            <ul className="mt-2 flex flex-col gap-1 text-xs">
              {versions.map(v => (
                <li key={v.version}>
                  v{v.version} · {new Date(v.createdAt).toLocaleString()} · {v.rules.length} rule
                  {v.rules.length === 1 ? '' : 's'} · AI {v.aiEnabled ? 'on' : 'off'}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};
