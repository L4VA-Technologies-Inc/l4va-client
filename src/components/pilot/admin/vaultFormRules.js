/** Logic of the create-vault form, without UI. The API checks everything again. */

/** Assets that rise with the market; the rest (metals) are the safe side. */
const RISK_ASSETS = ['ada'];

/** Starting target weights per regime: [risk assets together, safe assets together], percent. */
const DEFAULT_SPLIT = {
  'risk-on': { both: [50, 20], risk: 60, safe: 30 },
  neutral: { both: [30, 35], risk: 40, safe: 50 },
  'risk-off': { both: [10, 50], risk: 20, safe: 70 },
};

const DEFAULT_AMOUNT = { gold: 5, silver: 10, ada: 100 };

export const defaultAmount = id => DEFAULT_AMOUNT[id] ?? 1;

/** { 'risk-on': { gold: 20, ada: 50 }, ... } for the chosen assets. */
export const defaultWeights = (assets, regimes) => {
  const risk = assets.filter(a => RISK_ASSETS.includes(a));
  const safe = assets.filter(a => !RISK_ASSETS.includes(a));
  return Object.fromEntries(
    regimes.map(name => {
      const split = DEFAULT_SPLIT[name] ?? DEFAULT_SPLIT.neutral;
      const [r, s] = risk.length && safe.length ? split.both : [split.risk, split.safe];
      return [
        name,
        Object.fromEntries(
          assets.map(a => [
            a,
            String(RISK_ASSETS.includes(a) ? Math.floor(r / risk.length) : Math.floor(s / safe.length)),
          ])
        ),
      ];
    })
  );
};

/** What is left for USDCx in one regime, percent. */
export const stableShare = (weights, assets) => 100 - assets.reduce((n, a) => n + (Number(weights?.[a]) || 0), 0);

/** Starting value of the vault: { parts: { gold: usd | null }, total: usd | null }; null = no live price. */
export const startValue = (form, options) => {
  const parts = {};
  let total = Number(form.usdcx) || 0;
  for (const id of form.assets) {
    const price = options.assets.find(a => a.id === id)?.usdPerUnit;
    parts[id] = typeof price === 'number' ? (Number(form.amounts[id]) || 0) * price : null;
    total = parts[id] === null || total === null ? null : total + parts[id];
  }
  return { parts, total };
};

const isWhole = (v, min, max) => /^\d+$/.test(String(v ?? '').trim()) && Number(v) >= min && Number(v) <= max;

/** { fieldId: message } for everything that has to be fixed, in page order. */
export const checkForm = (form, options) => {
  const { limits, minStablePct, maxAssets, regimes } = options;
  const errors = {};
  const name = form.name.trim();
  if (name.length < 3 || name.length > 40) errors.name = 'Use 3 to 40 characters';
  else if (!/[a-z0-9].*[a-z0-9]/i.test(name)) errors.name = 'Use latin letters or digits';
  if (!/^[A-Z0-9]{2,10}$/.test(form.ticker)) errors.ticker = 'Use 2 to 10 letters or digits';
  if (form.assets.length < 1) errors.assets = 'Choose at least one asset';
  else if (form.assets.length > maxAssets) errors.assets = `Choose up to ${maxAssets} assets`;
  for (const r of regimes) {
    const bad = form.assets.find(a => !isWhole(form.weights[r]?.[a], 0, 100));
    if (bad) errors[`w-${r}`] = 'Use whole percents from 0 to 100';
    else if (form.assets.length && stableShare(form.weights[r], form.assets) < minStablePct)
      errors[`w-${r}`] = `Leave at least ${minStablePct}% for USDCx`;
  }
  for (const a of form.assets) {
    const min = a === 'ada' ? limits.minAda : 1;
    if (!isWhole(form.amounts[a], min, limits.maxAmount))
      errors[`amount-${a}`] = `A whole amount from ${min} to ${limits.maxAmount.toLocaleString('en-US')}`;
  }
  if (!isWhole(form.usdcx, limits.minUsdcx, limits.maxAmount))
    errors['amount-usdcx'] = `A whole amount from ${limits.minUsdcx} to ${limits.maxAmount.toLocaleString('en-US')}`;
  const fee = String(form.feePct).trim();
  if (!/^\d+(\.\d{1,2})?$/.test(fee) || Number(fee) < limits.minFeePct || Number(fee) > limits.maxFeePct)
    errors.fee = `From ${limits.minFeePct}% to ${limits.maxFeePct}%`;
  return errors;
};

/** ADA of the project wallet: { free, need, enough }; null when the API could not read it. */
export const walletAda = (form, { wallet }) => {
  if (typeof wallet?.adaFree !== 'number') return null;
  const need = wallet.adaPerVault + (form.assets.includes('ada') ? Number(form.amounts.ada) || 0 : 5);
  return { free: wallet.adaFree, need, enough: wallet.adaFree >= need };
};

/** Request body of POST admin/create. */
export const toBody = (form, regimes) => ({
  name: form.name.trim(),
  ticker: form.ticker,
  assets: form.assets,
  weights: Object.fromEntries(
    regimes.map(r => [r, Object.fromEntries(form.assets.map(a => [a, Number(form.weights[r][a])]))])
  ),
  feePct: Number(form.feePct),
  amounts: Object.fromEntries(form.assets.map(a => [a, Number(form.amounts[a])])),
  usdcx: Number(form.usdcx),
});
