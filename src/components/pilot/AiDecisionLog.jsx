import { useState } from 'react';

import { OUTCOME_LABEL } from './aiGovernanceFormat';

/** Every AI run that did something or was asked to: what it decided and why. */
export const AiDecisionLog = ({ decisions = [] }) => {
  const [all, setAll] = useState(false);
  if (!decisions.length) return null;
  const shown = all ? decisions : decisions.slice(0, 5);

  return (
    <div className="mt-6">
      <h3 className="text-lg font-semibold text-white">AI decision log</h3>
      <ul className="mt-3 flex flex-col gap-2">
        {shown.map(d => {
          const fired = d.triggers?.triggers ?? [];
          return (
            <li key={d.id} className="rounded-lg border border-steel-750 bg-steel-850 px-4 py-3 text-sm text-dark-100">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-white">{OUTCOME_LABEL[d.outcome] ?? d.outcome}</span>
                <span className="text-xs">
                  {new Date(d.created_at).toLocaleString()} · mandate v{d.mandate_version} ·{' '}
                  {d.source === 'manual' ? 'manual run' : 'scheduled'}
                </span>
              </div>
              {fired.length > 0 && <div className="mt-1 text-xs">Triggered: {fired.map(t => t.reason).join('; ')}</div>}
              <p className="mt-1">{d.reason}</p>
            </li>
          );
        })}
      </ul>
      {decisions.length > 5 && (
        <button type="button" className="mt-2 text-xs text-orange-300 hover:underline" onClick={() => setAll(v => !v)}>
          {all ? 'Show fewer' : `Show all ${decisions.length}`}
        </button>
      )}
    </div>
  );
};
