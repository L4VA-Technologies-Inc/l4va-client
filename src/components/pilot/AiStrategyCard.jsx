import { ArrowDown, ArrowUp, Minus } from 'lucide-react';

import { Disclosure } from './Disclosure';
import { regimeName, ruleStatus, ruleText, signalName, signedPct, weightsText } from './aiGovernanceFormat';

import { cn } from '@/lib/utils';

const ACTION_NAME = { rebalance: 'trade', pause: 'pause', unpause: 'resume', set_fee: 'change the fee' };

const sortedRegimes = rule => [...(rule?.regimes ?? [])].sort((a, b) => b.minScore - a.minScore);

const Signal = ({ signal, top, bottom }) => {
  const Icon = signal.changePct > 0 ? ArrowUp : signal.changePct < 0 ? ArrowDown : Minus;
  const says = signal.vote > 0 ? top : signal.vote < 0 ? bottom : null;
  return (
    <li className="rounded-lg bg-steel-900 px-4 py-3">
      <p className="text-xs text-dark-100">{signalName(signal.label)}</p>
      <p className="mt-1 flex items-center gap-1 text-lg font-semibold tabular-nums text-white">
        <Icon className="h-4 w-4 text-dark-100" aria-hidden="true" />
        {signedPct(signal.changePct)}
      </p>
      <p className={cn('mt-1 text-xs', says ? 'text-white' : 'text-dark-100')}>
        {says ? `Points to ${regimeName(says)}` : 'Little change'}
      </p>
    </li>
  );
};

const Fact = ({ value, label }) => (
  <div>
    <dt className="text-xs text-dark-100">{label}</dt>
    <dd className="mt-0.5 font-medium text-white">{value}</dd>
  </div>
);

const Limit = ({ label, value }) => (
  <div className="flex justify-between gap-4 border-b border-steel-750 py-2 last:border-0">
    <dt>{label}</dt>
    <dd className="text-right text-white">{value}</dd>
  </div>
);

/**
 * The AI strategy in one look: what the market signals say now, the mix the vault aims for and the
 * main safeguards. How it works, every limit and the original mandate text are one click away.
 */
export const AiStrategyCard = ({ mandate, versions = [], live, regime, chart, assets }) => {
  if (!mandate) return <p className="mt-3 text-sm text-dark-100">No strategy set yet.</p>;
  const l = mandate.limits;
  const auto = mandate.execution === 'auto';
  // A zero veto window (test vaults) gives holders no chance to block a trade.
  const noVeto = auto && !(mandate.vetoHours > 0);
  const rule = mandate.rules.find(r => r.type === 'regime');
  const regimes = sortedRegimes(rule);
  const days = rule ? Math.round(rule.windowHours / 24) : 0;
  const only = assets?.length === 1 ? assets[0].id : null;
  const mix = r => {
    if (r.targetWeights) return weightsText(r.targetWeights);
    return only ? weightsText({ [only]: r.targetAssetPct }) : `${r.targetAssetPct}% in the asset`;
  };

  return (
    <div className="mt-3 overflow-hidden rounded-xl border border-steel-750 bg-steel-850">
      <div className="space-y-5 p-5">
        {rule && regime && !regime.missing && (
          <>
            <div>
              <p className="text-xs text-dark-100">Market now</p>
              <p className="mt-1 text-2xl font-semibold text-white">{regimeName(regime.name)}</p>
              <p className="mt-1 text-sm text-dark-100">
                Target mix: <span className="text-white">{mix(regime)}</span>
              </p>
            </div>
            <div>
              <p className="mb-2 text-xs text-dark-100">Change over {days} days</p>
              <ul className="grid gap-2 sm:grid-cols-3">
                {regime.signals.map(s => (
                  <Signal key={s.label} signal={s} top={regimes[0]?.name} bottom={regimes.at(-1)?.name} />
                ))}
              </ul>
            </div>
          </>
        )}
        {rule && regime?.missing && (
          <p className="text-sm text-dark-100">
            Some market data is missing right now, so the AI will not trade until it is back.
          </p>
        )}
        {!rule && (
          <ul className="space-y-2 text-sm">
            {mandate.rules.map(r => {
              const s = live ? ruleStatus(r, live) : null;
              return (
                <li key={r.id} className="flex flex-wrap justify-between gap-2 rounded-lg bg-steel-900 px-4 py-3">
                  <span className="text-white">{ruleText(r)}</span>
                  {s && <span className={s.hit ? 'text-orange-500' : 'text-dark-100'}>{s.text}</span>}
                </li>
              );
            })}
          </ul>
        )}

        <dl className="grid grid-cols-1 gap-3 border-t border-steel-750 pt-4 text-sm sm:grid-cols-3">
          <Fact
            label="Holders' say"
            value={
              noVeto
                ? 'Set the strategy'
                : auto
                  ? `${mandate.vetoHours} h to block a trade`
                  : `${mandate.votingHours} h vote on every trade`
            }
          />
          <Fact label="Largest trade" value={`${l.maxTradePct}% of the vault`} />
          <Fact label="Kept in USDCx" value={`At least ${l.minStablePct}%`} />
        </dl>
      </div>

      <div className="divide-y divide-steel-750 border-t border-steel-750">
        <Disclosure label="How it works">
          <ol className="list-decimal space-y-2 pl-5">
            {rule ? (
              <>
                <li>
                  Fixed rules read {regime?.signals?.length ? 'the signals above' : 'market signals'} from Pyth and pick
                  the market mood. A move under {rule.deadbandPct}% does not count.
                </li>
                <li>Each mood has a target mix. If the vault is more than {rule.tolerancePct}% off, a trade is due.</li>
              </>
            ) : (
              <li>Fixed rules watch Pyth prices and the vault&apos;s USDCx share. When one is met, a trade is due.</li>
            )}
            <li>The AI checks that trade, chooses its size within the limits, or turns it down, and explains why.</li>
            <li>
              {noVeto
                ? 'Holders approved this strategy, so trades within it run right away.'
                : auto
                  ? `Holders have ${mandate.vetoHours} h to block it. If ${mandate.vetoPct}% of outside tokens say no, it does not run.`
                  : `Holders vote for ${mandate.votingHours} h. At least ${mandate.quorumPct}% of outside tokens must take part.`}
            </li>
            <li>The trade runs on chain, where the contract checks its price against Pyth.</li>
          </ol>
          {regimes.length > 0 && (
            <dl className="mt-4 rounded-lg bg-steel-900 px-4 py-2">
              {regimes.map(r => (
                <div
                  key={r.name}
                  className="flex flex-wrap justify-between gap-x-4 border-b border-steel-750 py-2 last:border-0"
                >
                  <dt className={r.name === regime?.name ? 'font-medium text-white' : ''}>
                    {regimeName(r.name)}
                    {r.name === regime?.name && ' (now)'}
                  </dt>
                  <dd className="text-white">{mix(r)}</dd>
                </div>
              ))}
            </dl>
          )}
        </Disclosure>

        <Disclosure label="All limits">
          <dl>
            <Limit label="Time between trades" value={`At least ${l.minGapHours} h`} />
            <Limit label="Same rule again" value={`After ${l.ruleCooldownHours} h`} />
            <Limit
              label="Buy and redeem fee"
              value={`${(l.minFeeBps / 100).toFixed(2)}% – ${(l.maxFeeBps / 100).toFixed(2)}%`}
            />
            <Limit label="Outside holders needed for the AI to start" value={`${l.minOutsideVtPct}% of tokens`} />
            <Limit
              label="Changing this strategy"
              value={`${mandate.votingHours} h vote, ${mandate.quorumPct}% must take part`}
            />
            <Limit label="The AI may" value={mandate.permittedActions.map(a => ACTION_NAME[a] ?? a).join(', ')} />
            <Limit
              label="Automatic checks"
              value={mandate.aiEnabled ? 'On, every 15 min' : 'Off, started by the team'}
            />
          </dl>
        </Disclosure>

        {chart && <Disclosure label="Price chart">{chart}</Disclosure>}

        <Disclosure label="Full mandate" aside={`Version ${mandate.version}`}>
          <p>{mandate.objectives}</p>
          {versions.length > 1 && (
            <ul className="mt-3 space-y-1 text-xs">
              {versions.map(v => (
                <li key={v.version}>
                  Version {v.version} · {new Date(v.createdAt).toLocaleString()}
                </li>
              ))}
            </ul>
          )}
        </Disclosure>
      </div>
    </div>
  );
};
