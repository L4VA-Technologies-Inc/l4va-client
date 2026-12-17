import { CartesianGrid, Line, LineChart, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

import { money } from './aiGovernanceFormat';

const day = t => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

/**
 * Asset price over time with the vault's trades marked (buy = green, sell = red).
 * `trades`: [{ t, side, label }].
 */
export const AiPriceChart = ({ history = [], trades = [], title }) => {
  if (history.length < 2) {
    return (
      <div className="rounded-xl border border-steel-750 bg-steel-850 p-5 text-sm text-dark-100">
        {title}: collecting price history (one sample every 5 minutes).
      </div>
    );
  }
  const prices = history.map(p => p.price);
  const lo = Math.min(...prices);
  const hi = Math.max(...prices);
  const pad = (hi - lo) * 0.1 || hi * 0.01;
  const nearest = t => history.reduce((a, p) => (Math.abs(p.t - t) < Math.abs(a.t - t) ? p : a), history[0]);

  return (
    <div className="rounded-xl border border-steel-750 bg-steel-850 p-5">
      <div className="mb-3 text-sm text-dark-100">{title}</div>
      <ResponsiveContainer width="100%" height={220}>
        <LineChart data={history} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid stroke="#2a2f3a" vertical={false} />
          <XAxis
            dataKey="t"
            type="number"
            scale="time"
            domain={['dataMin', 'dataMax']}
            tickFormatter={day}
            stroke="#8b93a7"
            fontSize={12}
          />
          <YAxis
            domain={[lo - pad, hi + pad]}
            tickFormatter={v => `$${v.toFixed(2)}`}
            stroke="#8b93a7"
            fontSize={12}
            width={64}
          />
          <Tooltip
            labelFormatter={t => new Date(t).toLocaleString()}
            formatter={v => [money(v), 'Price']}
            contentStyle={{ background: '#151922', border: '1px solid #2a2f3a', color: '#fff' }}
          />
          <Line
            type="monotone"
            dataKey="price"
            stroke="#f97316"
            dot={false}
            strokeWidth={2}
            isAnimationActive={false}
          />
          {trades
            .filter(tr => tr.t >= history[0].t)
            .map(tr => (
              <ReferenceDot
                key={`${tr.t}-${tr.side}`}
                x={nearest(tr.t).t}
                y={nearest(tr.t).price}
                r={5}
                fill={tr.side === 'buy' ? '#22c55e' : '#ef4444'}
                stroke="none"
                label={{ value: tr.side === 'buy' ? 'Buy' : 'Sell', position: 'top', fill: '#fff', fontSize: 11 }}
              />
            ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
};
