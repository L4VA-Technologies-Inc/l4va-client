import { useState } from 'react';
import toast from 'react-hot-toast';

import { ruleText } from './aiGovernanceFormat';

const ACTIONS = ['rebalance', 'pause', 'unpause', 'set_fee'];

const NEW_RULE = {
  band: { type: 'band', minStablePct: 20, maxStablePct: 40, targetStablePct: 30 },
  move: { type: 'move', windowHours: 168, changePct: -5, side: 'buy', tradePct: 10 },
  level: { type: 'level', below: 25, side: 'buy', tradePct: 10 },
};

const input =
  'w-full rounded-lg border border-steel-750 bg-steel-900 px-2 py-1.5 text-white outline-none focus:border-orange-500';

const Num = ({ label, value, onChange, step = 'any' }) => (
  <label className="flex flex-col gap-1 text-xs text-dark-100">
    {label}
    <input
      className={input}
      type="number"
      step={step}
      value={value ?? ''}
      onChange={e => onChange(e.target.value === '' ? undefined : Number(e.target.value))}
    />
  </label>
);

/** Basket regime: a target share of NAV per asset in each regime; the rest stays in USDCx. */
const WeightsEditor = ({ rule, set, assets }) => (
  <div className="col-span-full mt-1 flex flex-col gap-2">
    {(rule.regimes ?? []).map((r, i) => {
      const weights = r.targetWeights ?? {};
      const total = Object.values(weights).reduce((a, b) => a + (Number(b) || 0), 0);
      const update = (key, v) => {
        const next = { ...weights, [key]: v ?? 0 };
        const sum = Object.values(next).reduce((a, b) => a + (Number(b) || 0), 0);
        set({
          regimes: rule.regimes.map((x, j) => (j === i ? { ...x, targetWeights: next, targetAssetPct: sum } : x)),
        });
      };
      return (
        <div key={r.name} className="grid items-end gap-2 sm:grid-cols-4">
          <div className="text-xs text-white">
            {r.name} <span className="text-dark-100">(score ≥ {r.minScore})</span>
          </div>
          {assets.map(a => (
            <Num key={a.id} label={`${a.label} %`} value={weights[a.id]} onChange={v => update(a.id, v)} />
          ))}
          <div className={`text-xs ${total > 100 ? 'text-red-300' : 'text-dark-100'}`}>
            USDCx {Math.max(0, 100 - total)}%{total > 100 ? ' (over 100%)' : ''}
          </div>
        </div>
      );
    })}
  </div>
);

const RuleRow = ({ rule, onChange, onRemove, assetName, assets }) => {
  const set = patch => onChange({ ...rule, ...patch });
  return (
    <div className="rounded-lg border border-steel-750 bg-steel-900 p-3">
      <div className="mb-2 flex items-center justify-between gap-2 text-sm text-white">
        <span>{ruleText(rule)}</span>
        <button type="button" className="text-xs text-red-300 hover:underline" onClick={onRemove}>
          Remove
        </button>
      </div>
      <div className="grid gap-2 sm:grid-cols-4">
        <label className="flex flex-col gap-1 text-xs text-dark-100">
          Id
          <input className={input} value={rule.id} onChange={e => set({ id: e.target.value })} />
        </label>
        {rule.type === 'band' && (
          <>
            <Num label="Min USDCx %" value={rule.minStablePct} onChange={v => set({ minStablePct: v })} />
            <Num label="Target USDCx %" value={rule.targetStablePct} onChange={v => set({ targetStablePct: v })} />
            <Num label="Max USDCx %" value={rule.maxStablePct} onChange={v => set({ maxStablePct: v })} />
          </>
        )}
        {rule.type === 'regime' && (
          <>
            <Num label="Window, hours" value={rule.windowHours} step="1" onChange={v => set({ windowHours: v })} />
            <Num label="Deadband %" value={rule.deadbandPct} onChange={v => set({ deadbandPct: v })} />
            <Num label="Tolerance %" value={rule.tolerancePct} onChange={v => set({ tolerancePct: v })} />
            {assets && rule.regimes?.every(r => r.targetWeights) ? (
              <WeightsEditor rule={rule} set={set} assets={assets} />
            ) : (
              (rule.regimes ?? []).map((r, i) => (
                <Num
                  key={r.name}
                  label={`${r.name} (score ≥ ${r.minScore}) asset %`}
                  value={r.targetAssetPct}
                  onChange={v =>
                    set({ regimes: rule.regimes.map((x, j) => (j === i ? { ...x, targetAssetPct: v } : x)) })
                  }
                />
              ))
            )}
          </>
        )}
        {(rule.type === 'move' || rule.type === 'level') && (
          <>
            <label className="flex flex-col gap-1 text-xs text-dark-100">
              Side
              <select className={input} value={rule.side} onChange={e => set({ side: e.target.value })}>
                <option value="buy">Buy {assetName}</option>
                <option value="sell">Sell {assetName}</option>
              </select>
            </label>
            <Num label="Trade % of NAV" value={rule.tradePct} onChange={v => set({ tradePct: v })} />
          </>
        )}
        {rule.type === 'move' && (
          <>
            <Num label="Window, hours" value={rule.windowHours} step="1" onChange={v => set({ windowHours: v })} />
            <Num label="Change % (signed)" value={rule.changePct} onChange={v => set({ changePct: v })} />
          </>
        )}
        {rule.type === 'level' && (
          <>
            <Num label="Below, USD" value={rule.below} onChange={v => set({ below: v })} />
            <Num label="Above, USD" value={rule.above} onChange={v => set({ above: v })} />
          </>
        )}
      </div>
    </div>
  );
};

/**
 * Admin form for a new mandate version. Requests carry the admin service token,
 * which stays in this component's memory only.
 */
/** `assets` (basket vaults): the basket's assets; regime rules then edit a target weight per asset. */
export const AiMandateEditor = ({ mandate, onSave, onRunAi, assetName = 'the asset', assets = null }) => {
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState(() => ({
    objectives: mandate?.objectives ?? `Hold ${assetName} priced by Pyth; keep enough USDCx for redeems.`,
    rules: mandate?.rules ?? [],
    limits: { ...(mandate?.limits ?? {}) },
    permittedActions: mandate?.permittedActions ?? ['rebalance', 'pause', 'unpause', 'set_fee'],
    votingHours: mandate?.votingHours ?? 6,
    quorumPct: mandate?.quorumPct ?? 10,
    aiEnabled: mandate?.aiEnabled ?? false,
    execution: mandate?.execution ?? 'auto',
    vetoHours: mandate?.vetoHours ?? 2,
    vetoPct: mandate?.vetoPct ?? 10,
  }));
  const set = patch => setDraft(d => ({ ...d, ...patch }));
  const setLimit = (k, v) => setDraft(d => ({ ...d, limits: { ...d.limits, [k]: v } }));

  const addRule = type => {
    const n = draft.rules.filter(r => r.type === type).length + 1;
    set({ rules: [...draft.rules, { id: `${type}-${n}`, ...NEW_RULE[type] }] });
  };

  const run = async (fn, ok) => {
    if (!token) return toast.error('Enter the admin token');
    setBusy(true);
    try {
      const res = await fn();
      toast.success(ok(res));
    } catch (err) {
      toast.error(err?.response?.data?.message || err?.message || 'Request failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-6 rounded-xl border border-orange-500/40 bg-steel-850 p-5 text-sm">
      <h3 className="text-lg font-semibold text-white">Edit mandate (admin)</h3>
      <label className="mt-3 flex flex-col gap-1 text-xs text-dark-100">
        Admin token (not stored)
        <input className={input} type="password" value={token} onChange={e => setToken(e.target.value)} />
      </label>

      <label className="mt-3 flex flex-col gap-1 text-xs text-dark-100">
        Objectives
        <textarea
          className={`${input} min-h-20`}
          value={draft.objectives}
          onChange={e => set({ objectives: e.target.value })}
        />
      </label>

      <div className="mt-4 flex flex-col gap-2">
        {draft.rules.map((rule, i) => (
          <RuleRow
            assetName={assetName}
            assets={assets}
            key={i}
            rule={rule}
            onChange={r => set({ rules: draft.rules.map((x, j) => (j === i ? r : x)) })}
            onRemove={() => set({ rules: draft.rules.filter((_, j) => j !== i) })}
          />
        ))}
        {assets && (
          <p className="text-xs text-dark-100">
            Basket vault: the AI follows regime rules with a target weight per asset; band, move and level rules do not
            apply.
          </p>
        )}
        <div className={`flex gap-2 ${assets ? 'hidden' : ''}`}>
          {Object.keys(NEW_RULE).map(t => (
            <button
              key={t}
              type="button"
              onClick={() => addRule(t)}
              className="rounded-lg border border-steel-750 px-3 py-1 text-xs text-white hover:bg-steel-800"
            >
              + {t} rule
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 grid gap-2 sm:grid-cols-4">
        <Num label="Max trade % of NAV" value={draft.limits.maxTradePct} onChange={v => setLimit('maxTradePct', v)} />
        <Num label="Min gap, hours" value={draft.limits.minGapHours} onChange={v => setLimit('minGapHours', v)} />
        <Num label="USDCx reserve %" value={draft.limits.minStablePct} onChange={v => setLimit('minStablePct', v)} />
        <Num
          label="Rule cooldown, hours"
          value={draft.limits.ruleCooldownHours}
          onChange={v => setLimit('ruleCooldownHours', v)}
        />
        <Num
          label="Outside holders % to start"
          value={draft.limits.minOutsideVtPct}
          onChange={v => setLimit('minOutsideVtPct', v)}
        />
        <Num label="Min fee, bps" value={draft.limits.minFeeBps} step="1" onChange={v => setLimit('minFeeBps', v)} />
        <Num label="Max fee, bps" value={draft.limits.maxFeeBps} step="1" onChange={v => setLimit('maxFeeBps', v)} />
        <Num label="Voting hours" value={draft.votingHours} step="1" onChange={v => set({ votingHours: v })} />
        <Num label="Quorum %" value={draft.quorumPct} onChange={v => set({ quorumPct: v })} />
        <label className="flex flex-col gap-1 text-xs text-dark-100">
          Execution
          <select className={input} value={draft.execution} onChange={e => set({ execution: e.target.value })}>
            <option value="auto">auto: trades run after a veto window</option>
            <option value="vote">vote: holders vote on every trade</option>
          </select>
        </label>
        {draft.execution === 'auto' && (
          <>
            <Num label="Veto window, hours" value={draft.vetoHours} step="1" onChange={v => set({ vetoHours: v })} />
            <Num label="Veto threshold %" value={draft.vetoPct} onChange={v => set({ vetoPct: v })} />
          </>
        )}
      </div>
      <p className="mt-2 text-xs text-dark-100">
        With outside holders, saving opens a holder vote on this mandate; it applies only if the vote passes.
      </p>

      <div className="mt-4 flex flex-wrap gap-4 text-white">
        {ACTIONS.map(a => (
          <label key={a} className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={draft.permittedActions.includes(a)}
              onChange={e =>
                set({
                  permittedActions: e.target.checked
                    ? [...draft.permittedActions, a]
                    : draft.permittedActions.filter(x => x !== a),
                })
              }
            />
            {a}
          </label>
        ))}
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={draft.aiEnabled} onChange={e => set({ aiEnabled: e.target.checked })} />
          AI runs on schedule
        </label>
      </div>

      <div className="mt-5 flex gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            run(
              () => onSave(draft, token),
              r =>
                r?.data?.proposal
                  ? 'Mandate change submitted to a holder vote'
                  : `Mandate v${r?.data?.mandate?.version ?? ''} applied (no outside holders yet)`
            )
          }
          className="rounded-lg bg-orange-500 px-4 py-2 font-semibold text-white hover:bg-orange-600 disabled:opacity-50"
        >
          Propose mandate
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            run(
              () => onRunAi(token),
              r => `AI: ${r?.data?.outcome} – ${r?.data?.reason ?? ''}`
            )
          }
          className="rounded-lg border border-steel-750 px-4 py-2 text-white hover:bg-steel-800 disabled:opacity-50"
        >
          Run AI now
        </button>
      </div>
    </div>
  );
};
