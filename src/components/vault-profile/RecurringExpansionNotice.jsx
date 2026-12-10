import { Repeat } from 'lucide-react';
import { useEffect, useState } from 'react';

const formatIn = ms => {
  if (ms <= 0) return 'any moment now';
  const d = Math.floor(ms / 86400000);
  const h = Math.floor((ms % 86400000) / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  if (d > 0) return `in ${d}d ${h}h`;
  return h > 0 ? `in ${h}h ${m}m` : `in ${Math.max(m, 1)}m`;
};

const formatEvery = hours =>
  hours % 24 === 0 ? (hours === 24 ? 'every day' : `every ${hours / 24} days`) : `every ${hours} h`;

/**
 * Robinhood index vaults with a recurring acquire expansion: which round is open or when the next
 * one opens, the round's terms, and how many rounds are left. Renders nothing without a series.
 */
export const RecurringExpansionNotice = ({ vault }) => {
  const schedule = vault?.expansionSchedule;
  const running = schedule && ['active', 'paused'].includes(schedule.status);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!running) return undefined;
    const id = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(id);
  }, [running]);

  if (!running) return null;

  const roundOpen = vault.vaultStatus === 'acquire_expansion';
  const nextAt = schedule.nextRunAt ? new Date(schedule.nextRunAt).getTime() : null;
  const rounds = schedule.maxRounds
    ? `Round ${schedule.roundsOpened} of ${schedule.maxRounds}`
    : `Round ${schedule.roundsOpened}`;
  const maxEth = schedule.roundMaxWei ? Number(schedule.roundMaxWei) / 1e18 : null;
  const isLast = schedule.maxRounds && schedule.roundsOpened >= schedule.maxRounds;

  let next;
  if (schedule.status === 'paused') next = 'The series is paused.';
  else if (isLast) next = 'This is the last round.';
  else if (schedule.waitingReason) next = schedule.waitingReason;
  else if (nextAt) next = `Next round opens ${formatIn(nextAt - now)}.`;

  return (
    <div className="flex gap-2 p-3 rounded-lg bg-steel-850 border border-steel-750">
      <Repeat className="w-4 h-4 text-orange-500 flex-shrink-0 mt-0.5" />
      <div className="text-xs text-steel-300 space-y-1">
        <p className="font-medium text-steel-200">
          Recurring expansion · {rounds}
          {roundOpen ? ' · open now' : ''}
        </p>
        <p>
          New VT is sold {formatEvery(schedule.intervalHours)} at the vault&apos;s value per VT
          {maxEth ? `, up to ${maxEth.toLocaleString('en', { maximumFractionDigits: 6 })} ETH per round` : ''}. The ETH
          raised stays in the vault and is invested in the basket.
        </p>
        {next && <p className="text-steel-400">{next}</p>}
      </div>
    </div>
  );
};
