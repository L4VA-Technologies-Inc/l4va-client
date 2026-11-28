import { useMemo, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import {
  Wallet,
  Lock,
  ArrowLeft,
  Gift,
  Clock,
  XCircle,
  ChevronDown,
  CalendarClock,
  TrendingUp,
  ShieldCheck,
  Coins,
  Hourglass,
} from 'lucide-react';

import { getDemoVestingSummary } from './vestingDemoData';

import { useVestingSummary } from '@/hooks/useRewardsVesting';
import { useRewardsWalletConnection } from '@/hooks/useRewardsWalletConnection';
import { formatCompactNumber } from '@/utils/core.utils';
import { formatDate } from '@/utils/rewards/normalizers';

const DAY_MS = 24 * 60 * 60 * 1000;

const pct = (part, total) => (total > 0 ? (part / total) * 100 : 0);
const fmt = n => formatCompactNumber(Math.max(0, Number(n) || 0));
const fmtFull = n => Math.max(0, Number(n) || 0).toLocaleString(undefined, { maximumFractionDigits: 0 });

const SEGMENTS = {
  claimed: { label: 'Claimed', bar: 'bg-gray-500', dot: 'bg-gray-500', stroke: '#6b7280' },
  available: { label: 'Ready to claim', bar: 'bg-green-500', dot: 'bg-green-500', stroke: '#22c55e' },
  locked: { label: 'Locked', bar: 'bg-orange-400', dot: 'bg-orange-400', stroke: '#fb923c' },
  forfeited: { label: 'Forfeited', bar: 'bg-red-500/70', dot: 'bg-red-500/70', stroke: '#ef4444' },
};

/** Per-position numbers. Forfeited = vested part that can no longer unlock (position finished / cancelled). */
const derive = p => {
  const vested = Number(p.vestedAmount) || 0;
  const unlocked = Number(p.unlockedAmount ?? p.releasedAmount) || 0;
  const claimed = Number(p.claimedAmount) || 0;
  const finished = !p.isActive;
  const locked = finished ? 0 : Math.max(0, vested - unlocked);
  const forfeited = finished ? Math.max(0, vested - unlocked) : 0;
  const available = Math.max(0, unlocked - claimed);
  const start = new Date(p.startDate).getTime();
  const end = new Date(p.endDate).getTime();
  const now = Date.now();
  const daysLeft = p.isActive && end > now ? Math.ceil((end - now) / DAY_MS) : 0;
  const timeProgress = Math.min(100, Math.max(0, pct(now - start, end - start)));
  let status = 'active';
  if (p.isCancelled) status = 'cancelled';
  else if (finished && available === 0 && claimed > 0) status = 'claimed';
  else if (finished) status = 'finished';
  return {
    ...p,
    vested,
    unlocked,
    claimed,
    locked,
    forfeited,
    available,
    start,
    end,
    daysLeft,
    timeProgress,
    unlockRate: pct(unlocked, vested),
    status,
  };
};

const STATUS = {
  active: { label: 'Unlocking', className: 'bg-blue-500/10 text-blue-300 ring-blue-500/30', dot: 'bg-blue-400' },
  finished: {
    label: 'Fully unlocked',
    className: 'bg-green-500/10 text-green-300 ring-green-500/30',
    dot: 'bg-green-400',
  },
  claimed: { label: 'Claimed', className: 'bg-steel-700/40 text-steel-300 ring-steel-600', dot: 'bg-steel-400' },
  cancelled: { label: 'Cancelled', className: 'bg-red-500/10 text-red-300 ring-red-500/30', dot: 'bg-red-400' },
};

// ---------------------------------------------------------------------------
// Building blocks
// ---------------------------------------------------------------------------

const Panel = ({ className = '', children }) => (
  <section className={`bg-steel-850/90 backdrop-blur border border-steel-750 rounded-2xl ${className}`}>
    {children}
  </section>
);

const Donut = ({ parts, total, size = 176 }) => {
  const r = 70;
  const c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <svg viewBox="0 0 176 176" width={size} height={size} className="-rotate-90">
      <circle cx="88" cy="88" r={r} fill="none" stroke="#1f2329" strokeWidth="16" />
      {parts.map(p => {
        const len = (pct(p.value, total) / 100) * c;
        const el = (
          <circle
            key={p.key}
            cx="88"
            cy="88"
            r={r}
            fill="none"
            stroke={SEGMENTS[p.key].stroke}
            strokeWidth="16"
            strokeDasharray={`${Math.max(0, len - 2)} ${c}`}
            strokeDashoffset={-offset}
            strokeLinecap="butt"
            className="transition-all duration-700"
          >
            <title>{`${SEGMENTS[p.key].label}: ${fmtFull(p.value)} $L4VA`}</title>
          </circle>
        );
        offset += len;
        return el;
      })}
    </svg>
  );
};

const StackedBar = ({ p, height = 'h-2' }) => (
  <div className={`${height} w-full bg-steel-800 rounded-full overflow-hidden flex`}>
    {['claimed', 'available', 'locked', 'forfeited'].map(k =>
      p[k] > 0 ? (
        <div
          key={k}
          className={`${SEGMENTS[k].bar} h-full transition-all duration-500`}
          style={{ width: `${pct(p[k], p.vested)}%` }}
          title={`${SEGMENTS[k].label}: ${fmtFull(p[k])} $L4VA`}
        />
      ) : null
    )}
  </div>
);

const MiniStat = ({ icon: Icon, label, value, hint, accent = 'text-white' }) => (
  <div className="flex items-start gap-3 rounded-xl bg-steel-900/50 border border-steel-750 p-4">
    <div className="w-9 h-9 rounded-lg bg-steel-800 flex items-center justify-center shrink-0">
      <Icon className="w-4 h-4 text-steel-300" />
    </div>
    <div className="min-w-0">
      <div className="text-xs text-steel-400">{label}</div>
      <div className={`text-lg font-semibold ${accent}`}>{value}</div>
      {hint && <div className="text-xs text-steel-500 truncate">{hint}</div>}
    </div>
  </div>
);

/**
 * Projected unlock curve for the next N days: assumes each active position keeps unlocking linearly
 * (i.e. the user keeps holding their vault tokens, hold factor = 100%).
 */
const UnlockSchedule = ({ positions }) => {
  const active = positions.filter(p => p.status === 'active' && p.locked > 0);
  if (active.length === 0) return null;

  const now = Date.now();
  const horizonEnd = Math.max(...active.map(p => p.end));
  const days = Math.max(1, Math.ceil((horizonEnd - now) / DAY_MS));
  const points = [];
  for (let d = 0; d <= days; d++) {
    const t = now + d * DAY_MS;
    const unlocked = active.reduce((sum, p) => {
      const remainingMs = Math.max(1, p.end - now);
      const frac = Math.min(1, Math.max(0, (t - now) / remainingMs));
      return sum + p.locked * frac;
    }, 0);
    points.push({ t, unlocked });
  }
  const totalLocked = active.reduce((s, p) => s + p.locked, 0);

  const milestones = active
    .map(p => ({ i: Math.round((p.end - now) / DAY_MS), amount: p.locked, id: p.vestingId }))
    .filter(m => m.i > 0 && m.i <= days);

  return (
    <Panel className="p-6">
      <div className="flex flex-wrap items-end justify-between gap-2 mb-10">
        <div>
          <h2 className="text-lg font-semibold text-white flex items-center gap-2">
            <CalendarClock className="w-5 h-5 text-orange-400" /> Unlock schedule
          </h2>
          <p className="text-sm text-steel-400 mt-1">
            How your {fmt(totalLocked)} locked $L4VA unlocks if you keep holding your vault tokens
          </p>
        </div>
        <div className="text-right">
          <div className="text-xs text-steel-400">Fully unlocked</div>
          <div className="text-sm font-medium text-white">{formatDate(new Date(horizonEnd).toISOString())}</div>
        </div>
      </div>
      <ScheduleChart points={points} days={days} now={now} total={totalLocked} milestones={milestones} />
      <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-steel-400 mt-4">
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-0.5 bg-green-500 rounded" /> Total unlocked so far
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-orange-400" /> A position finishes vesting
        </span>
        <span className="text-steel-500">Hover the chart to see any day</span>
      </div>
    </Panel>
  );
};

/** Chart: SVG only draws shapes (stretched to fit); all text is HTML so it never distorts. */
const ScheduleChart = ({ points, days, now, total, milestones }) => {
  const [hover, setHover] = useState(null);
  const xp = i => (i / days) * 100; // % of width
  const yp = v => (1 - v / total) * 100; // % of height
  const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${xp(i).toFixed(2)},${yp(p.unlocked).toFixed(2)}`).join(' ');
  const area = `${line} L100,100 L0,100 Z`;
  const yTicks = [0, 0.25, 0.5, 0.75, 1];
  const xTicks = [...new Set([0, Math.round(days / 4), Math.round(days / 2), Math.round((3 * days) / 4), days])];
  const dateOf = i => formatDate(new Date(now + i * DAY_MS).toISOString(), 'MMM dd');

  const onMove = e => {
    const r = e.currentTarget.getBoundingClientRect();
    const i = Math.round(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * days);
    setHover(i);
  };
  const hp = hover !== null ? points[hover] : null;

  return (
    <div className="flex gap-3">
      {/* Y axis */}
      <div className="relative w-12 h-48 shrink-0 text-[11px] text-steel-500 tabular-nums">
        {yTicks.map(f => (
          <span key={f} className="absolute right-0 -translate-y-1/2" style={{ top: `${(1 - f) * 100}%` }}>
            {fmt(total * f)}
          </span>
        ))}
      </div>

      <div className="flex-1 min-w-0">
        <div className="relative h-48 cursor-crosshair" onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full overflow-visible"
          >
            <defs>
              <linearGradient id="vestFill" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="#22c55e" stopOpacity="0.3" />
                <stop offset="100%" stopColor="#22c55e" stopOpacity="0.02" />
              </linearGradient>
            </defs>
            {yTicks.map(f => (
              <line
                key={f}
                x1="0"
                x2="100"
                y1={(1 - f) * 100}
                y2={(1 - f) * 100}
                stroke="#2a2f36"
                strokeDasharray={f === 0 ? undefined : '3 4'}
                vectorEffect="non-scaling-stroke"
              />
            ))}
            <path d={area} fill="url(#vestFill)" />
            <path
              d={line}
              fill="none"
              stroke="#22c55e"
              strokeWidth="2.5"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
            {hp && (
              <line
                x1={xp(hover)}
                x2={xp(hover)}
                y1="0"
                y2="100"
                stroke="#9ca3af"
                strokeOpacity="0.5"
                vectorEffect="non-scaling-stroke"
              />
            )}
          </svg>

          {/* Milestone dots + labels (HTML so they stay round / crisp) */}
          {milestones.map(m => {
            const v = points[m.i]?.unlocked ?? total;
            return (
              <div
                key={m.id}
                className="absolute -translate-x-1/2 -translate-y-1/2 group"
                style={{ left: `${xp(m.i)}%`, top: `${yp(v)}%` }}
              >
                <span className="block w-3 h-3 rounded-full bg-orange-400 ring-4 ring-orange-400/20" />
                <span
                  className={`absolute bottom-full mb-2 whitespace-nowrap rounded-md bg-steel-900 border border-steel-700 px-2 py-0.5 text-[11px] text-orange-300 ${xp(m.i) > 92 ? 'right-0' : 'left-1/2 -translate-x-1/2'}`}
                >
                  {dateOf(m.i)}
                </span>
              </div>
            );
          })}

          {/* Hover point + tooltip */}
          {hp && (
            <>
              <span
                className="absolute w-2.5 h-2.5 rounded-full bg-green-400 ring-4 ring-green-400/25 -translate-x-1/2 -translate-y-1/2 pointer-events-none"
                style={{ left: `${xp(hover)}%`, top: `${yp(hp.unlocked)}%` }}
              />
              <div
                className="absolute top-0 pointer-events-none rounded-lg bg-steel-900/95 border border-steel-700 px-3 py-2 text-xs shadow-xl"
                style={
                  xp(hover) > 70
                    ? { right: `${100 - xp(hover)}%`, marginRight: 12 }
                    : { left: `${xp(hover)}%`, marginLeft: 12 }
                }
              >
                <div className="text-steel-400">{hover === 0 ? 'Today' : dateOf(hover)}</div>
                <div className="text-white font-semibold tabular-nums">+{fmtFull(hp.unlocked)} $L4VA</div>
                <div className="text-steel-500">{pct(hp.unlocked, total).toFixed(0)}% of locked</div>
              </div>
            </>
          )}
        </div>

        {/* X axis */}
        <div className="relative h-5 mt-2 text-[11px] text-steel-500">
          {xTicks.map(i => (
            <span
              key={i}
              className={`absolute whitespace-nowrap ${
                i === 0 ? '' : i === days ? '-translate-x-full' : '-translate-x-1/2'
              }`}
              style={{ left: `${xp(i)}%` }}
            >
              {i === 0 ? 'Today' : dateOf(i)}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
};

const PositionRow = ({ p, index }) => {
  const [open, setOpen] = useState(false);
  const s = STATUS[p.status];
  return (
    <div className="rounded-xl border border-steel-750 bg-steel-900/40 hover:border-steel-600 transition-colors">
      <button onClick={() => setOpen(o => !o)} className="w-full text-left p-4" aria-expanded={open}>
        <div className="grid grid-cols-12 items-center gap-3">
          <div className="col-span-12 md:col-span-4 flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-steel-800 flex items-center justify-center text-sm font-semibold text-steel-300 shrink-0">
              #{index}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-base font-semibold text-white">{fmt(p.vested)} $L4VA</span>
                <span
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] ring-1 ${s.className}`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${s.dot} ${p.status === 'active' ? 'animate-pulse' : ''}`}
                  />
                  {s.label}
                </span>
              </div>
              <div className="text-xs text-steel-500 mt-0.5">
                {formatDate(p.startDate, 'MMM dd')} – {formatDate(p.endDate, 'MMM dd, yyyy')}
              </div>
            </div>
          </div>

          <div className="col-span-9 md:col-span-5">
            <StackedBar p={p} />
            <div className="flex justify-between text-[11px] text-steel-500 mt-1.5">
              <span>{p.unlockRate.toFixed(0)}% unlocked</span>
              {p.status === 'active' ? <span>{p.timeProgress.toFixed(0)}% of time elapsed</span> : <span>final</span>}
            </div>
          </div>

          <div className="col-span-3 md:col-span-3 flex items-center justify-end gap-3">
            <div className="text-right">
              {p.available > 0 ? (
                <>
                  <div className="text-sm font-semibold text-green-400">{fmt(p.available)}</div>
                  <div className="text-[11px] text-steel-500">to claim</div>
                </>
              ) : p.status === 'active' ? (
                <>
                  <div className="text-sm font-semibold text-blue-300">{p.daysLeft}d</div>
                  <div className="text-[11px] text-steel-500">left</div>
                </>
              ) : (
                <div className="text-[11px] text-steel-500">—</div>
              )}
            </div>
            <ChevronDown className={`w-4 h-4 text-steel-500 transition-transform ${open ? 'rotate-180' : ''}`} />
          </div>
        </div>
      </button>

      {open && (
        <div className="px-4 pb-4">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 rounded-lg bg-steel-900/60 border border-steel-750 p-3 text-sm">
            {[
              ['Vested', p.vested, 'text-white'],
              ['Unlocked', p.unlocked, 'text-white'],
              ['Claimed', p.claimed, 'text-steel-300'],
              ['Ready to claim', p.available, 'text-green-400'],
              p.status === 'active'
                ? ['Still locked', p.locked, 'text-orange-400']
                : ['Forfeited', p.forfeited, 'text-red-400'],
            ].map(([label, v, cls]) => (
              <div key={label}>
                <div className="text-[11px] text-steel-500">{label}</div>
                <div className={`font-medium ${cls}`}>{fmtFull(v)}</div>
              </div>
            ))}
          </div>
          {p.status === 'active' && p.nextRelease?.amount > 0 && (
            <p className="mt-3 text-xs text-steel-400 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" /> About {fmtFull(p.nextRelease.amount)} $L4VA unlocks per day while you
              keep holding. Vesting length: {p.vestingDuration} days.
            </p>
          )}
          {p.status === 'cancelled' && (
            <p className="mt-3 text-xs text-red-300/90 flex items-center gap-1.5">
              <XCircle className="w-3.5 h-3.5" /> Cancelled: your vault token balance fell below 50% of the required
              amount. What already unlocked stays claimable.
            </p>
          )}
          {p.status === 'finished' && p.forfeited > 0 && (
            <p className="mt-3 text-xs text-steel-400">
              {fmtFull(p.forfeited)} $L4VA didn&apos;t unlock because your vault token balance dropped during vesting.
            </p>
          )}
        </div>
      )}
    </div>
  );
};

const HowItWorks = ({ defaultOpen = false }) => {
  const [open, setOpen] = useState(defaultOpen);
  const steps = [
    {
      icon: Coins,
      title: 'Earn',
      text: "Part of each epoch's reward goes into vesting instead of being paid out right away.",
    },
    {
      icon: Hourglass,
      title: 'Unlock over time',
      text: 'The vested amount unlocks in steps over the vesting period. Unlocked L4VA never goes back down.',
    },
    {
      icon: ShieldCheck,
      title: 'Keep holding',
      text: 'Each step is scaled by your hold factor: how much of your vault tokens you still hold. Hold all → 100% unlocks.',
    },
    {
      icon: Gift,
      title: 'Claim anytime',
      text: 'Claim unlocked L4VA from Rewards whenever you want. Below a 50% hold factor at the end, a position is cancelled.',
    },
  ];
  return (
    <Panel>
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between p-6"
        aria-expanded={open}
      >
        <h2 className="text-lg font-semibold text-white">How vesting works</h2>
        <ChevronDown className={`w-5 h-5 text-steel-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 px-6 pb-6">
          {steps.map((s, i) => (
            <div key={s.title} className="relative rounded-xl bg-steel-900/50 border border-steel-750 p-4">
              <div className="flex items-center gap-2 mb-2">
                <span className="w-6 h-6 rounded-full bg-orange-500/15 text-orange-400 text-xs font-semibold flex items-center justify-center">
                  {i + 1}
                </span>
                <s.icon className="w-4 h-4 text-steel-300" />
                <span className="text-sm font-medium text-white">{s.title}</span>
              </div>
              <p className="text-xs leading-relaxed text-steel-400">{s.text}</p>
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
};

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

const isDemo = () => import.meta.env.DEV && new URLSearchParams(window.location.search).has('demo');

export const VestingPage = () => {
  const navigate = useNavigate();
  const demo = isDemo();
  const { walletAddress, isWalletConnected, isRobinHood } = useRewardsWalletConnection();
  const [filter, setFilter] = useState('all');

  const { data: liveSummary, isLoading: liveLoading } = useVestingSummary(demo ? '' : walletAddress);
  const summary = demo ? getDemoVestingSummary() : liveSummary;
  const isLoading = demo ? false : liveLoading;

  const positions = useMemo(
    () =>
      (summary?.positions || [])
        .map(derive)
        .sort((a, b) => a.start - b.start)
        .map((p, i) => ({ ...p, index: i + 1 })),
    [summary]
  );

  const totals = useMemo(() => {
    const t = positions.reduce(
      (acc, p) => {
        for (const k of ['vested', 'unlocked', 'claimed', 'locked', 'forfeited', 'available']) acc[k] += p[k];
        if (p.status === 'active') acc.dailyRelease += Number(p.nextRelease?.amount) || 0;
        return acc;
      },
      { vested: 0, unlocked: 0, claimed: 0, locked: 0, forfeited: 0, available: 0, dailyRelease: 0 }
    );
    const activeEnds = positions.filter(p => p.status === 'active').map(p => p.end);
    return { ...t, lastEnd: activeEnds.length ? Math.max(...activeEnds) : null };
  }, [positions]);

  const activeCount = positions.filter(p => p.status === 'active').length;
  const visible = positions
    .filter(p => (filter === 'all' ? true : filter === 'active' ? p.status === 'active' : p.status !== 'active'))
    .sort((a, b) => b.start - a.start);

  const header = (
    <div className="mb-2">
      <button
        onClick={() => navigate({ to: '/rewards' })}
        className="flex items-center gap-2 text-steel-300 hover:text-orange-500 transition-colors mb-4 text-sm"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Rewards Overview</span>
      </button>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold text-white mb-1">Vesting</h1>
          <p className="text-steel-400">See what&apos;s unlocked, what you can claim, and when the rest arrives</p>
        </div>
        {demo && (
          <span className="px-2.5 py-1 rounded-full text-xs bg-orange-500/15 text-orange-300 ring-1 ring-orange-500/30">
            Demo data (dev only)
          </span>
        )}
      </div>
    </div>
  );

  if (!demo && !isWalletConnected) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="max-w-5xl mx-auto space-y-6">
          {header}
          <Panel className="p-12 text-center">
            <Wallet className="w-14 h-14 text-steel-600 mx-auto mb-4" />
            <h2 className="text-xl font-semibold text-white mb-2">
              {isRobinHood ? 'Connect Your Robinhood Wallet' : 'Connect Your Wallet'}
            </h2>
            <p className="text-steel-400">Connect a wallet to see your vesting positions.</p>
          </Panel>
          <HowItWorks defaultOpen />
        </div>
      </div>
    );
  }

  const hasData = totals.vested > 0;
  const donutParts = ['claimed', 'available', 'locked', 'forfeited']
    .map(key => ({ key, value: totals[key] }))
    .filter(p => p.value > 0);

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="max-w-5xl mx-auto space-y-6">
        {header}

        {isLoading ? (
          <div className="space-y-4">
            <div className="h-64 bg-steel-850 border border-steel-750 rounded-2xl animate-pulse" />
            <div className="h-40 bg-steel-850 border border-steel-750 rounded-2xl animate-pulse" />
          </div>
        ) : !hasData ? (
          <>
            <Panel className="p-12 text-center">
              <Lock className="w-14 h-14 text-steel-600 mx-auto mb-4" />
              <h2 className="text-xl font-semibold text-white mb-2">No vesting positions yet</h2>
              <p className="text-steel-400 mb-6">Earn rewards in an epoch and the vested part will show up here.</p>
              <button
                onClick={() => navigate({ to: '/rewards' })}
                className="px-4 py-2 rounded-lg bg-orange-500 hover:bg-orange-400 text-black text-sm font-medium"
              >
                See how to earn rewards
              </button>
            </Panel>
            <HowItWorks defaultOpen />
          </>
        ) : (
          <>
            {/* Hero */}
            <Panel className="p-6 md:p-8 overflow-hidden relative">
              <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-green-500/10 blur-3xl pointer-events-none" />
              <div className="relative grid grid-cols-1 md:grid-cols-5 gap-8 items-center">
                <div className="md:col-span-3 space-y-5">
                  <div>
                    <div className="text-sm text-steel-400 mb-1">Ready to claim</div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-5xl font-bold text-green-400 tracking-tight">{fmt(totals.available)}</span>
                      <span className="text-lg text-steel-400">$L4VA</span>
                    </div>
                    <div className="text-sm text-steel-500 mt-1">
                      {fmtFull(totals.available)} of {fmtFull(totals.vested)} vested
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <button
                      onClick={() => navigate({ to: '/rewards' })}
                      disabled={totals.available <= 0}
                      className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-green-500 to-green-400 text-black font-semibold text-sm shadow-lg shadow-green-500/20 hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed disabled:shadow-none"
                    >
                      {totals.available > 0 ? 'Claim on Rewards page' : 'Nothing to claim yet'}
                    </button>
                    {activeCount > 0 && totals.dailyRelease > 0 && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-steel-900/60 border border-steel-750 text-sm text-steel-300">
                        <TrendingUp className="w-4 h-4 text-green-400" />+{fmt(totals.dailyRelease)} / day
                      </span>
                    )}
                  </div>
                </div>

                <div className="md:col-span-2 flex items-center gap-5 justify-center md:justify-end">
                  <div className="relative">
                    <Donut parts={donutParts} total={totals.vested} size={168} />
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <div className="text-2xl font-bold text-white">
                        {pct(totals.unlocked, totals.vested).toFixed(0)}%
                      </div>
                      <div className="text-[11px] text-steel-400">unlocked</div>
                    </div>
                  </div>
                  <ul className="space-y-2 text-sm">
                    {donutParts.map(p => (
                      <li key={p.key} className="flex items-center gap-2">
                        <span className={`w-2.5 h-2.5 rounded-full ${SEGMENTS[p.key].dot}`} />
                        <span className="text-steel-400">{SEGMENTS[p.key].label}</span>
                        <span className="text-white font-medium ml-auto pl-2">{fmt(p.value)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </Panel>

            {/* Stats */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <MiniStat
                icon={Coins}
                label="Total vested"
                value={`${fmt(totals.vested)}`}
                hint={`${positions.length} ${positions.length === 1 ? 'position' : 'positions'}`}
              />
              <MiniStat
                icon={Gift}
                label="Already claimed"
                value={fmt(totals.claimed)}
                hint={`${pct(totals.claimed, totals.vested).toFixed(0)}% of vested`}
              />
              <MiniStat
                icon={Lock}
                label="Still locked"
                value={fmt(totals.locked)}
                accent="text-orange-400"
                hint={totals.lastEnd ? `until ${formatDate(new Date(totals.lastEnd).toISOString())}` : 'nothing left'}
              />
              <MiniStat
                icon={totals.forfeited > 0 ? XCircle : ShieldCheck}
                label={totals.forfeited > 0 ? 'Forfeited' : 'Forfeited'}
                value={fmt(totals.forfeited)}
                accent={totals.forfeited > 0 ? 'text-red-400' : 'text-white'}
                hint={totals.forfeited > 0 ? 'from selling vault tokens' : 'you kept holding 👍'}
              />
            </div>

            <UnlockSchedule positions={positions} />

            {/* Positions */}
            <Panel className="p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                <h2 className="text-lg font-semibold text-white">Positions</h2>
                <div className="flex p-1 rounded-xl bg-steel-900/70 border border-steel-750 text-sm">
                  {[
                    ['all', 'All', positions.length],
                    ['active', 'Unlocking', activeCount],
                    ['finished', 'Finished', positions.length - activeCount],
                  ].map(([key, label, n]) => (
                    <button
                      key={key}
                      onClick={() => setFilter(key)}
                      className={`px-3 py-1.5 rounded-lg transition-colors ${
                        filter === key ? 'bg-steel-700 text-white shadow' : 'text-steel-400 hover:text-white'
                      }`}
                    >
                      {label} <span className="text-steel-500">{n}</span>
                    </button>
                  ))}
                </div>
              </div>
              {visible.length === 0 ? (
                <div className="text-center py-8 text-steel-500 text-sm">No positions in this view</div>
              ) : (
                <div className="space-y-2">
                  {visible.map(p => (
                    <PositionRow key={p.vestingId} p={p} index={p.index} />
                  ))}
                </div>
              )}
            </Panel>

            <HowItWorks />
          </>
        )}
      </div>
    </div>
  );
};
