import { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';

import { LavaSelect } from '@/components/shared/LavaSelect';
import { useVaultAssets } from '@/services/api/queries';

const ADA = { value: 'lovelace', label: 'ADA' };
const emptyPair = () => ({ tokenAUnit: '', tokenBUnit: '', maxAmountA: '', maxAmountB: '' });

const PairRows = ({ title, hint, rows, setRows, options, withCaps }) => {
  const update = (i, patch) => setRows(rows.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  return (
    <div className="p-4 bg-steel-700 rounded-lg space-y-3">
      <div>
        <p className="text-sm font-medium text-white">{title}</p>
        <p className="text-xs text-gray-400">{hint}</p>
      </div>
      {rows.map((row, i) => (
        <div key={i} className="space-y-2 border-b border-steel-600 pb-3 last:border-0">
          <div className="flex gap-2 items-end">
            <div className="flex-1">
              <LavaSelect
                label="Token A"
                options={options}
                value={row.tokenAUnit}
                onChange={v => update(i, { tokenAUnit: v })}
                showSearch
                noMargin
              />
            </div>
            <div className="flex-1">
              <LavaSelect
                label="Token B"
                options={options}
                value={row.tokenBUnit}
                onChange={v => update(i, { tokenBUnit: v })}
                showSearch
                noMargin
              />
            </div>
            <button
              type="button"
              className="p-2 text-gray-400 hover:text-red-400"
              onClick={() => setRows(rows.filter((_, idx) => idx !== i))}
              aria-label="Remove pair"
            >
              <Trash2 size={16} />
            </button>
          </div>
          {withCaps && (
            <div className="flex gap-2">
              {['maxAmountA', 'maxAmountB'].map(k => (
                <input
                  key={k}
                  className="flex-1 bg-steel-800 rounded px-3 py-2 text-sm text-white placeholder-gray-500"
                  inputMode="numeric"
                  placeholder={`${k === 'maxAmountA' ? 'Token A' : 'Token B'} cap, base units (empty = all)`}
                  value={row[k]}
                  onChange={e => update(i, { [k]: e.target.value.replace(/\D/g, '') })}
                />
              ))}
            </div>
          )}
        </div>
      ))}
      <button
        type="button"
        className="flex items-center gap-1 text-sm text-orange-400 hover:text-orange-300"
        onClick={() => setRows([...rows, emptyPair()])}
      >
        <Plus size={14} /> Add pool
      </button>
    </div>
  );
};

export default function LpMigration({ vault, mode, onDataChange, error }) {
  const isExit = mode === 'exit';
  const { data } = useVaultAssets(vault?.id, '', 1, 200, { type: 'ft' });
  const [removals, setRemovals] = useState([emptyPair()]);
  const [deposits, setDeposits] = useState([emptyPair()]);
  const [slippage, setSlippage] = useState('1');

  const options = useMemo(() => {
    const seen = new Map();
    for (const a of data?.data?.items || []) {
      const unit = `${a.policyId || a.policy_id || ''}${a.assetId || a.asset_id || ''}`.toLowerCase();
      if (unit.length >= 56 && !seen.has(unit)) seen.set(unit, { value: unit, label: a.name || unit.slice(0, 12) });
    }
    return [ADA, ...seen.values()];
  }, [data]);

  useEffect(() => {
    const adaCapped = r =>
      (r.tokenAUnit !== 'lovelace' || r.maxAmountA) && (r.tokenBUnit !== 'lovelace' || r.maxAmountB);
    const complete = r => r.tokenAUnit && r.tokenBUnit && r.tokenAUnit !== r.tokenBUnit && (isExit || adaCapped(r));
    const vyfiRemovals = !isExit
      ? []
      : removals.filter(complete).map(({ tokenAUnit, tokenBUnit }) => ({ tokenAUnit, tokenBUnit }));
    const minswapDeposits = isExit
      ? []
      : deposits.filter(complete).map(r => ({
          tokenAUnit: r.tokenAUnit,
          tokenBUnit: r.tokenBUnit,
          ...(r.maxAmountA ? { maxAmountA: r.maxAmountA } : {}),
          ...(r.maxAmountB ? { maxAmountB: r.maxAmountB } : {}),
        }));
    const pct = Number(slippage);
    const slippageOk = Number.isFinite(pct) && pct >= 0.1 && pct <= 20;
    onDataChange?.({
      lpMigration: { vyfiRemovals, minswapDeposits, slippageBps: Math.round(pct * 100) },
      isValid: slippageOk && vyfiRemovals.length + minswapDeposits.length > 0,
    });
  }, [isExit, removals, deposits, slippage, onDataChange]);

  return (
    <div className="space-y-4">
      <div className="p-4 bg-steel-700 rounded-lg">
        <p className="text-sm text-gray-300">
          {isExit
            ? 'If this passes, the vault’s LP tokens of the chosen VyFi pools move to its treasury wallet and all of that liquidity is removed. The returned tokens stay in the treasury for a later Minswap deposit proposal.'
            : 'If this passes, the chosen tokens move from the vault to its treasury wallet and are deposited into existing Minswap V2 pools at the current pool ratio. Whatever the ratio leaves over stays in the treasury.'}{' '}
          DEX orders are filled by the DEX, so execution can take a while.
        </p>
      </div>
      {isExit ? (
        <PairRows
          title="Leave VyFi pools"
          hint="Pick the two tokens of each VyFi pool the vault holds LP in."
          rows={removals}
          setRows={setRemovals}
          options={options}
        />
      ) : (
        <PairRows
          title="Deposit into Minswap V2 pools"
          hint="The pool must already exist. ADA needs a cap (in lovelace); for other tokens an empty cap offers the whole treasury balance."
          rows={deposits}
          setRows={setDeposits}
          options={options}
          withCaps
        />
      )}
      <div className="p-4 bg-steel-700 rounded-lg flex items-center gap-3">
        <label className="text-sm text-gray-300" htmlFor="lp-migration-slippage">
          Slippage tolerance, %
        </label>
        <input
          id="lp-migration-slippage"
          className="w-24 bg-steel-800 rounded px-3 py-2 text-sm text-white"
          inputMode="decimal"
          value={slippage}
          onChange={e => setSlippage(e.target.value.replace(/[^\d.]/g, ''))}
        />
      </div>
      {error && <p className="text-sm text-red-500">{error}</p>}
    </div>
  );
}
