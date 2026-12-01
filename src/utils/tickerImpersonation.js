// Mirrors l4va-api ticker-impersonation.ts (the API also checks the supported tokens list).
// Blocks Robinhood vault tickers/names that copy a stock token or a known token,
// e.g. "AIGLD" contains GLD — Uniswap/Blockaid flag such tokens as impersonators.
export const RESERVED_TICKERS = [
  'ETH',
  'WETH',
  'BTC',
  'WBTC',
  'USDC',
  'USDT',
  'DAI',
  'USDE',
  'PYUSD',
  'EURC',
  'SOL',
  'ADA',
  'BNB',
  'XRP',
  'DOGE',
  'LINK',
  'UNI',
  'ARB',
  'OP',
  'MATIC',
  'POL',
  'AVAX',
  'SHIB',
  'PEPE',
  'HOOD',
  'GLD',
  'SLV',
  'SPY',
  'QQQ',
  'VOO',
  'IWM',
  'TSLA',
  'NVDA',
  'AAPL',
  'MSFT',
  'AMZN',
  'GOOG',
  'GOOGL',
  'META',
  'NFLX',
  'AMD',
  'INTC',
  'PLTR',
  'COIN',
  'MSTR',
  'BABA',
  'DIS',
  'UBER',
  'SHOP',
  'PYPL',
  'SQ',
  'AVGO',
  'ORCL',
  'CRM',
  'JPM',
  'BAC',
  'V',
  'MA',
  'WMT',
  'KO',
  'PEP',
  'NKE',
  'SBUX',
  'BRK',
  'GME',
  'AMC',
  'RIVN',
  'LCID',
];

const RESERVED_NAME_WORDS = ['robinhood', 'token'];
const reserved = new Set(RESERVED_TICKERS);

// Blocking: only an exact match with another token's ticker.
export const tickerImpersonationReason = ticker => {
  const t = (ticker || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!t) return null;
  return reserved.has(t) ? `Ticker "${t}" is already used by another token` : null;
};

// Non-blocking warning: the ticker contains another token's ticker (e.g. MIXTAPE contains APE).
// `extraSymbols` = supported tokens list from the API.
export const tickerLookalikeWarning = (ticker, extraSymbols = []) => {
  const t = (ticker || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!t || reserved.has(t)) return null;
  const extra = extraSymbols.map(s =>
    (s || '')
      .trim()
      .replace(/on$/, '')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
  );
  if (extra.includes(t)) return null;
  const hit = [...RESERVED_TICKERS, ...extra].find(r => r.length >= 3 && t.includes(r));
  return hit
    ? `Ticker "${t}" contains "${hit}", the ticker of another token. Some wallets or Uniswap may flag it as a lookalike.`
    : null;
};

export const nameImpersonationReason = name => {
  const n = (name || '').toLowerCase();
  const word = RESERVED_NAME_WORDS.find(w => new RegExp(`\\b${w}\\b`).test(n));
  if (word) return `Vault name must not contain "${word}"`;
  const hit = n
    .toUpperCase()
    .split(/[^A-Z0-9]+/)
    .find(w => w.length >= 3 && reserved.has(w));
  return hit ? `Vault name must not contain "${hit}", the ticker of another token` : null;
};
