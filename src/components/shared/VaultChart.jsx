import { useEffect, useRef } from 'react';
import { CandlestickSeries, createChart } from 'lightweight-charts';

const transformDataToCandles = ohlcvData => {
  if (!ohlcvData || !Array.isArray(ohlcvData) || ohlcvData.length === 0) {
    return [];
  }

  const sorted = ohlcvData
    .map(point => ({
      time: Math.floor(Number(point.time)),
      open: +point.open,
      high: +point.high,
      low: +point.low,
      close: +point.close,
    }))
    .filter(c => c.time && !Number.isNaN(c.open))
    .sort((a, b) => a.time - b.time);

  // lightweight-charts requires strictly ascending unique times
  const out = [];
  for (const candle of sorted) {
    const prev = out[out.length - 1];
    if (prev && prev.time === candle.time) {
      prev.high = Math.max(prev.high, candle.high);
      prev.low = Math.min(prev.low, candle.low);
      prev.close = candle.close;
    } else {
      out.push({ ...candle });
    }
  }
  return out;
};

// Sub-cent tokens (e.g. $0.000312) collapse to "0.00" with the default 2-decimal scale, flattening
// the whole series onto one line. Derive precision from the data so the axis shows ~4 significant
// digits of the actual price movement.
const getPriceFormat = candles => {
  let min = Infinity;
  let max = -Infinity;
  for (const c of candles) {
    min = Math.min(min, c.low, c.open, c.close);
    max = Math.max(max, c.high, c.open, c.close);
  }
  const range = max - min;
  const ref = range > 0 ? range : Math.abs(max) || 1;
  const precision = Math.min(12, Math.max(2, Math.ceil(-Math.log10(ref)) + 3));
  return {
    type: 'custom',
    minMove: 10 ** -precision,
    formatter: price => {
      if (!Number.isFinite(price)) return '';
      const abs = Math.abs(price);
      if (abs >= 1) return price.toFixed(Math.min(precision, 4));
      return price.toFixed(precision).replace(/(\.\d*?[1-9])0+$/, '$1');
    },
  };
};

const ChartSkeleton = () => (
  <div className="w-full min-h-[260px] md:min-h-[320px] rounded-lg border border-steel-800/50 bg-steel-900/40">
    <div className="h-[260px] md:h-[320px] w-full animate-pulse bg-gradient-to-r from-steel-800/60 via-steel-900/60 to-steel-800/60" />
  </div>
);

const VaultChart = ({ ohlcvData, isLoading, isNotFound, emptyMessage, fill = false }) => {
  const chartContainerRef = useRef(null);

  useEffect(() => {
    if (!ohlcvData || !Array.isArray(ohlcvData) || ohlcvData.length === 0) {
      return;
    }

    let chart;
    const candles = transformDataToCandles(ohlcvData);

    if (candles.length === 0) {
      return;
    }

    chart = createChart(chartContainerRef.current, {
      autoSize: true,
      layout: { background: { color: 'transparent' }, textColor: '#94a3b8' },
      grid: { vertLines: { color: '#1e293b' }, horzLines: { color: '#1e293b' } },
      // Pin locale: by default the axis follows the browser language (e.g. "жовт.", "лист.").
      localization: { locale: 'en-US' },
      timeScale: { timeVisible: true, secondsVisible: false },
      rightPriceScale: { borderColor: '#1e293b', textColor: '#94a3b8' },
    });

    // This is the v5 way to add a candlestick series
    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: '#22c55e',
      downColor: '#ef4444',
      borderVisible: false,
      wickUpColor: '#22c55e',
      wickDownColor: '#ef4444',
      priceFormat: getPriceFormat(candles),
    });

    candleSeries.setData(candles);
    chart.timeScale().fitContent();

    // autoSize tracks the container (width and height) via its own ResizeObserver.
    return () => {
      if (chart) chart.remove();
    };
  }, [ohlcvData]);

  if (isLoading) {
    return <ChartSkeleton />;
  }

  if (isNotFound || !ohlcvData || !Array.isArray(ohlcvData) || ohlcvData.length === 0) {
    return (
      <div className="w-full min-h-[260px] md:min-h-[320px] rounded-lg border border-steel-800/50 bg-steel-900/40 flex items-center justify-center text-dark-100 text-sm">
        {emptyMessage || 'No chart data available for this vault yet'}
      </div>
    );
  }

  return (
    <div
      className={`w-full rounded-lg border border-steel-800/50 bg-steel-900/40 ${fill ? 'flex-1 flex flex-col' : ''}`}
    >
      <div
        ref={chartContainerRef}
        className={fill ? 'w-full flex-1 min-h-[320px] md:min-h-[440px]' : 'w-full h-[320px] md:h-[400px]'}
      />
    </div>
  );
};

export default VaultChart;
