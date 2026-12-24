import { useState } from 'react';

import { Disclosure } from './Disclosure';
import { OUTCOME_LABEL } from './aiGovernanceFormat';

const SHOWN = 3;

const when = t =>
  new Date(t).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

/** Every AI run that did something or was asked to: one line each, the reason on click. */
export const AiDecisionLog = ({ decisions = [] }) => {
  const [all, setAll] = useState(false);
  if (!decisions.length) return null;
  const shown = all ? decisions : decisions.slice(0, SHOWN);

  return (
    <div className="mt-6">
      <h3 className="text-lg font-semibold text-white">Recent AI decisions</h3>
      <div className="mt-3 divide-y divide-steel-750 overflow-hidden rounded-xl border border-steel-750 bg-steel-850">
        {shown.map(d => {
          const fired = d.triggers?.triggers ?? [];
          return (
            <Disclosure key={d.id} label={OUTCOME_LABEL[d.outcome] ?? d.outcome} aside={when(d.created_at)}>
              <p>{d.reason}</p>
              {fired.length > 0 && <p className="mt-2 text-xs">Rule: {fired.map(t => t.reason).join('; ')}</p>}
              <p className="mt-2 text-xs">
                {d.source === 'manual' ? 'Started by the team' : 'Automatic check'} · strategy version{' '}
                {d.mandate_version}
              </p>
            </Disclosure>
          );
        })}
      </div>
      {decisions.length > SHOWN && (
        <button type="button" className="mt-2 text-xs text-orange-500 hover:underline" onClick={() => setAll(v => !v)}>
          {all ? 'Show fewer' : `Show all ${decisions.length}`}
        </button>
      )}
    </div>
  );
};
