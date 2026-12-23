import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useRef, useState } from 'react';
import { Check } from 'lucide-react';

import { checkForm, defaultAmount, defaultWeights, stableShare, startValue, toBody, walletAda } from './vaultFormRules';
import { card, errText, input } from './styles';

import PrimaryButton from '@/components/shared/PrimaryButton';
import { assetInfo, money, regimeName } from '@/components/pilot/aiGovernanceFormat';
import { cn } from '@/lib/utils';
import { PilotApiProvider } from '@/services/api/pilot';

const REGIME_HINT = { 'risk-on': 'markets rise', neutral: 'no clear trend', 'risk-off': 'markets fall' };

const EMPTY = { name: '', ticker: '', assets: [], weights: {}, amounts: {}, usdcx: '1000', feePct: '1' };

const AssetIcon = ({ id }) => {
  const { image, symbol } = assetInfo({ id });
  return image ? (
    <img src={image} alt="" className="h-6 w-6 rounded-full" />
  ) : (
    <span aria-hidden="true" className="grid h-6 w-6 place-items-center rounded-full bg-steel-750 text-xs text-white">
      {symbol[0]}
    </span>
  );
};

const FieldError = ({ id, children }) =>
  children ? (
    <span id={id} className="text-xs text-red-300">
      {children}
    </span>
  ) : null;

/** Label, input, unit and error of one value. */
const Field = ({ id, label, hint, unit, error, ...props }) => (
  <div className="flex min-w-0 flex-col gap-1">
    <label htmlFor={id} className="text-sm text-white">
      {label}
    </label>
    <div className="relative">
      <input
        id={id}
        name={id}
        required
        autoComplete="off"
        className={cn(input, unit && 'pr-16')}
        aria-invalid={error ? true : undefined}
        aria-describedby={`${error ? `${id}-error` : ''} ${hint ? `${id}-hint` : ''}`.trim() || undefined}
        {...props}
      />
      {unit && (
        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-dark-100">
          {unit}
        </span>
      )}
    </div>
    <FieldError id={`${id}-error`}>{error}</FieldError>
    {hint && (
      <span id={`${id}-hint`} className="text-xs text-dark-100">
        {hint}
      </span>
    )}
  </div>
);

const Section = ({ title, hint, children }) => (
  <fieldset className="min-w-0">
    <legend className="font-semibold text-white">{title}</legend>
    {hint && <p className="mt-1 text-sm text-dark-100">{hint}</p>}
    <div className="mt-3">{children}</div>
  </fieldset>
);

/** Creates a basket vault: pick the assets, their target weights and the starting amounts. */
export const CreateVaultForm = ({ busy, onCreated }) => {
  const titleId = useId();
  const formRef = useRef(null);
  const queryClient = useQueryClient();
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState(null);
  const { data: options, error: loadError } = useQuery({
    queryKey: ['catalyst-pilot', 'admin', 'create-options'],
    queryFn: async () => (await PilotApiProvider.getCreateOptions()).data,
    refetchInterval: 60000,
  });

  if (!options) return <div className={card}>{loadError ? errText(loadError) : 'Loading the form…'}</div>;
  if (options.unavailable) {
    return (
      <div className={card}>
        <h2 className="text-lg font-semibold text-white">Create a vault</h2>
        <p className="mt-2 text-sm text-dark-100">Not available on this server. {options.unavailable}</p>
      </div>
    );
  }

  /** Changes values and clears the errors they may have fixed. */
  const change = (patch, ...fields) => {
    setForm(f => ({ ...f, ...patch }));
    setFailed(null);
    setErrors(e => Object.fromEntries(Object.entries(e).filter(([k]) => !fields.includes(k))));
  };
  const blur = field => () => {
    const message = checkForm(form, options)[field];
    if (message) setErrors(e => ({ ...e, [field]: message }));
  };

  const toggle = id => {
    // Kept in the order the API lists them, so the table does not jump.
    const assets = options.assets.map(a => a.id).filter(a => (a === id) !== form.assets.includes(a));
    change(
      {
        assets,
        // A new set of assets needs new shares: the old ones no longer add up.
        weights: defaultWeights(assets, options.regimes),
        amounts: { ...form.amounts, [id]: form.amounts[id] ?? String(defaultAmount(id)) },
      },
      'assets',
      `amount-${id}`,
      ...options.regimes.map(r => `w-${r}`)
    );
  };
  const setWeight = (regime, id, v) =>
    change({ weights: { ...form.weights, [regime]: { ...form.weights[regime], [id]: v } } }, `w-${regime}`);

  const submit = async e => {
    e.preventDefault();
    const found = checkForm(form, options);
    setErrors(found);
    if (Object.keys(found).length) {
      // After React has marked the fields.
      requestAnimationFrame(() => formRef.current?.querySelector('[aria-invalid="true"]')?.focus());
      return;
    }
    setSending(true);
    setFailed(null);
    try {
      await PilotApiProvider.createVault(toBody(form, options.regimes));
      setForm(EMPTY);
      await queryClient.invalidateQueries({ queryKey: ['catalyst-pilot', 'admin', 'creates'] });
      onCreated?.();
    } catch (err) {
      setFailed(errText(err));
    } finally {
      setSending(false);
    }
  };

  const { parts, total } = startValue(form, options);
  const ada = walletAda(form, options);
  const share = usd => (total > 0 && usd !== null ? ` · ${Math.round((usd / total) * 100)}%` : '');

  return (
    <form ref={formRef} noValidate aria-labelledby={titleId} onSubmit={submit} className={cn(card, 'space-y-8')}>
      <div>
        <h2 id={titleId} className="text-lg font-semibold text-white">
          Create a vault
        </h2>
        <p className="mt-1 text-sm text-dark-100">On the test network, with test gold, silver and USDCx.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          id="name"
          label="Vault name"
          placeholder="Gold and ADA"
          maxLength={40}
          value={form.name}
          error={errors.name}
          onChange={e => change({ name: e.target.value }, 'name')}
          onBlur={form.name ? blur('name') : undefined}
        />
        <Field
          id="ticker"
          label="Token ticker"
          hint="2 to 10 letters or digits"
          placeholder="GADA"
          maxLength={10}
          value={form.ticker}
          error={errors.ticker}
          onChange={e => change({ ticker: e.target.value.toUpperCase().trim() }, 'ticker')}
          onBlur={form.ticker ? blur('ticker') : undefined}
        />
      </div>

      <Section title="Assets" hint="USDCx is always part of the vault: buyers pay with it and get it back.">
        <div className="flex flex-wrap gap-3">
          {options.assets.map(a => {
            const on = form.assets.includes(a.id);
            return (
              <label
                key={a.id}
                className={cn(
                  'flex cursor-pointer items-center gap-2 rounded-lg border px-4 py-2.5 text-white transition-colors has-focus-visible:outline-2 has-focus-visible:outline-orange-500',
                  on ? 'border-orange-500 bg-orange-500/10' : 'border-steel-750 bg-steel-900 hover:border-steel-600'
                )}
              >
                <input
                  type="checkbox"
                  name="assets"
                  value={a.id}
                  checked={on}
                  aria-invalid={errors.assets ? true : undefined}
                  aria-describedby={errors.assets ? 'assets-error' : undefined}
                  onChange={() => toggle(a.id)}
                  className="sr-only"
                />
                <AssetIcon id={a.id} />
                {a.name}
                <Check aria-hidden="true" className={cn('h-4 w-4 text-orange-500', !on && 'invisible')} />
              </label>
            );
          })}
          <div className="flex items-center gap-2 rounded-lg border border-dashed border-steel-750 px-4 py-2.5 text-dark-100">
            USDCx, always included
          </div>
        </div>
        <div className="mt-2">
          <FieldError id="assets-error">{errors.assets}</FieldError>
        </div>
      </Section>

      {form.assets.length > 0 && (
        <>
          <Section
            title="Target mix"
            hint={`What the AI aims for in each market, in percent. At least ${options.minStablePct}% stays in USDCx.`}
          >
            <div className="overflow-x-auto">
              <table className="w-full min-w-[30rem] text-left text-sm text-white">
                <thead className="text-dark-100">
                  <tr>
                    <th scope="col" className="pb-2 pr-3 font-normal">
                      Market
                    </th>
                    {form.assets.map(a => (
                      <th key={a} scope="col" className="pb-2 pr-3 font-normal">
                        {assetInfo({ id: a }).symbol}
                      </th>
                    ))}
                    <th scope="col" className="pb-2 text-right font-normal">
                      USDCx
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {options.regimes.map(r => {
                    const error = errors[`w-${r}`];
                    const rest = stableShare(form.weights[r], form.assets);
                    return (
                      <tr key={r} className="border-t border-steel-750 align-top">
                        <th scope="row" className="py-3 pr-3 font-normal">
                          {regimeName(r)}
                          <div className="text-xs text-dark-100">{REGIME_HINT[r]}</div>
                          <FieldError id={`w-${r}-error`}>{error}</FieldError>
                        </th>
                        {form.assets.map(a => (
                          <td key={a} className="py-3 pr-3">
                            <input
                              name={`w-${r}-${a}`}
                              aria-label={`${assetInfo({ id: a }).symbol} percent, ${regimeName(r)}`}
                              aria-invalid={error ? true : undefined}
                              aria-describedby={error ? `w-${r}-error` : undefined}
                              className={cn(input, 'max-w-24')}
                              inputMode="numeric"
                              autoComplete="off"
                              required
                              value={form.weights[r]?.[a] ?? ''}
                              onChange={e => setWeight(r, a, e.target.value)}
                              onBlur={blur(`w-${r}`)}
                            />
                          </td>
                        ))}
                        <td
                          className={cn(
                            'py-5 text-right tabular-nums',
                            rest < options.minStablePct ? 'text-red-300' : 'text-dark-100'
                          )}
                        >
                          {rest}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Section>

          <Section
            title="Starting amounts"
            hint="What the vault holds on its first day. The project wallet pays for it."
          >
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {form.assets.map(a => {
                const o = options.assets.find(x => x.id === a);
                return (
                  <Field
                    key={a}
                    id={`amount-${a}`}
                    label={assetInfo({ id: a }).symbol}
                    unit={o.unit}
                    inputMode="numeric"
                    value={form.amounts[a] ?? ''}
                    error={errors[`amount-${a}`]}
                    hint={parts[a] === null ? 'No live price right now' : `≈ ${money(parts[a])}${share(parts[a])}`}
                    onChange={e => change({ amounts: { ...form.amounts, [a]: e.target.value.trim() } }, `amount-${a}`)}
                    onBlur={blur(`amount-${a}`)}
                  />
                );
              })}
              <Field
                id="amount-usdcx"
                label="USDCx"
                unit="USDCx"
                inputMode="numeric"
                value={form.usdcx}
                error={errors['amount-usdcx']}
                hint={`≈ ${money(Number(form.usdcx) || 0)}${share(Number(form.usdcx) || 0)}`}
                onChange={e => change({ usdcx: e.target.value.trim() }, 'amount-usdcx')}
                onBlur={blur('amount-usdcx')}
              />
            </div>
            <p className="mt-3 text-sm text-dark-100">
              Total <span className="text-white">{total === null ? 'unknown until prices load' : money(total)}</span>
            </p>
            {ada && (
              <p className={cn('mt-1 break-words text-sm', ada.enough ? 'text-dark-100' : 'text-yellow-200')}>
                {ada.enough
                  ? `Creating it takes ${ada.need} test ADA, contract cost included. The project wallet has ${ada.free}.`
                  : `The project wallet has ${ada.free} test ADA, this vault needs ${ada.need}. Top up ${options.wallet.address}`}
              </p>
            )}
          </Section>
        </>
      )}

      <div className="max-w-56">
        <Field
          id="fee"
          label="Fee on buying and redeeming"
          unit="%"
          inputMode="decimal"
          value={form.feePct}
          error={errors.fee}
          hint={`${options.limits.minFeePct}% to ${options.limits.maxFeePct}%`}
          onChange={e => change({ feePct: e.target.value.trim() }, 'fee')}
          onBlur={blur('fee')}
        />
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <PrimaryButton type="submit" disabled={sending || busy}>
          {sending ? 'Starting…' : 'Create vault'}
        </PrimaryButton>
        <p className="text-sm text-dark-100">
          {busy
            ? 'Another vault is being created. Wait until it is ready.'
            : 'Takes about 10 minutes. The AI stays off until you turn it on.'}
        </p>
      </div>
      <p role="alert" className="text-sm text-red-300 empty:hidden">
        {failed}
      </p>
    </form>
  );
};
