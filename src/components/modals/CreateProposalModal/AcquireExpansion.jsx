import { useEffect, useState } from 'react';

import { getFieldBounds, useVaultSpec } from '@/components/vaults/constants/vaultSpecBounds';
import { LavaSteelSelect } from '@/components/shared/LavaSelect';
import { LavaIntervalPicker } from '@/components/shared/LavaIntervalPicker';
import { LavaSteelInput } from '@/components/shared/LavaInput';
import { LavaCheckbox } from '@/components/shared/LavaCheckbox';
import { HoverHelp } from '@/components/shared/HoverHelp';
import { ProposalOutcome } from '@/components/modals/CreateProposalModal/ProposalOutcome.jsx';
import { isIndexVault } from '@/components/vaults/index/indexVault.utils';
import { buildEvmOutcome } from '@/components/modals/CreateProposalModal/acquireExpansionOutcome.js';
import { MIN_EXPANSION_DURATION_MS } from '@/components/vaults/constants/vaults.constants';
import { ChainType } from '@/utils/types';
import { useNativePrices } from '@/services/api/queries';

export default function AcquireExpansion({ onDataChange, error, vault }) {
  const isEvmVault = vault?.chainType === ChainType.ROBINHOOD;
  // Amounts here are in the vault's native coin, not the user's display currency.
  const currencyLabel = isEvmVault ? 'ETH' : 'ADA';
  const exampleContributionAmount = isEvmVault ? 1 : 100;
  // Robinhood: the expansion window matches the acquire window (max 7 days) and is capped at 100,000 ETH.
  const maxAmount = isEvmVault ? 100000 : 1000000000;
  // Max VT minted per 1 native coin; the API enforces the same caps.
  const maxLimitPrice = isEvmVault ? 1000000000 : 1000000;
  // Same max as the acquire window, from the API vault spec for the vault's own chain.
  useVaultSpec(isEvmVault ? 'robinhood' : 'cardano');
  const maxDurationMs = isEvmVault ? getFieldBounds('acquireWindowDuration', 'robinhood').max : undefined;
  // On Robinhood the "limit" price is a fixed OTC-style price, not a limit order.
  const priceLabel = isEvmVault ? 'Fixed Price' : 'Limit Price';
  const [duration, setDuration] = useState(null);
  const [noLimit, setNoLimit] = useState(false); // eslint-disable-line no-unused-vars -- "No Limit" toggle is commented out below
  const [maxAda, setMaxAda] = useState('');
  const [noMax, setNoMax] = useState(false);
  // NAV pricing (index value per VT, set at close) is for Robinhood index vaults; it is the default there.
  const isNavVault = isEvmVault && isIndexVault(vault);
  // Market price is not supported for Robinhood acquire expansion yet (the API rejects it).
  const [priceType, setPriceType] = useState(isNavVault ? 'nav' : isEvmVault ? 'limit' : 'market');
  // Recurring rounds (NAV only): the same window repeats every `intervalHours`.
  const [recurring, setRecurring] = useState(false);
  const [intervalHours, setIntervalHours] = useState(24);
  const [maxRounds, setMaxRounds] = useState('');
  const isRecurring = isNavVault && priceType === 'nav' && recurring;
  // NAV pricing needs a maximum per round (the API refuses "No Max").
  useEffect(() => {
    if (priceType === 'nav') setNoMax(false);
  }, [priceType]);
  const [limitPrice, setLimitPrice] = useState('');
  // USD is only an input aid on Robinhood: it converts on entry, and the proposal always stores ETH.
  const { data: nativePrices } = useNativePrices();
  const ethUsd = isEvmVault ? Number(nativePrices?.data?.ethUsd) || 0 : 0;
  const [isUsdInput, setIsUsdInput] = useState(false);
  const usdMode = isUsdInput && ethUsd > 0;
  const [maxUsd, setMaxUsd] = useState('');
  // Price can be typed as "VT per 1 ETH/USD" or, flipped, as "1 VT = X ETH/USD". limitPrice always holds VT per 1 native coin.
  const [pricePerVt, setPricePerVt] = useState(true);
  const [priceInput, setPriceInput] = useState('');
  const priceDerived = usdMode || pricePerVt;
  const toVtPerNative = (value, usd, perVt) => {
    const v = parseFloat(value);
    if (!(v > 0)) return '';
    const rate = usd ? ethUsd : 1;
    const out = perVt ? rate / v : v * rate;
    return out > 0 && Number.isFinite(out) ? String(+out.toFixed(6)) : '';
  };
  const fromVtPerNative = (value, usd, perVt) => {
    const p = parseFloat(value);
    if (!(p > 0)) return '';
    const rate = usd ? ethUsd : 1;
    return String(+(perVt ? rate / p : p / rate).toPrecision(6));
  };

  const onMaxUsdChange = value => {
    setMaxUsd(value);
    const usd = parseFloat(value);
    setMaxAda(usd > 0 ? String(Math.floor((usd / ethUsd) * 1e6) / 1e6 || '') : '');
  };
  const onPriceInputChange = value => {
    setPriceInput(value);
    setLimitPrice(toVtPerNative(value, usdMode, pricePerVt));
  };
  const toggleUsdInput = () => {
    if (!usdMode) {
      const eth = parseFloat(maxAda);
      setMaxUsd(eth > 0 ? (eth * ethUsd).toFixed(2) : '');
    }
    setPriceInput(fromVtPerNative(limitPrice, !usdMode, pricePerVt));
    setIsUsdInput(!usdMode);
  };
  const togglePriceDirection = () => {
    setPriceInput(fromVtPerNative(limitPrice, usdMode, !pricePerVt));
    setPricePerVt(!pricePerVt);
  };
  const inputLabel = usdMode ? 'USD' : currencyLabel;
  const unitSwitch =
    ethUsd > 0 ? (
      <div
        role="group"
        aria-label="Input currency"
        className="flex rounded-md border border-steel-750 bg-steel-800 p-0.5 text-xs"
      >
        {['ETH', 'USD'].map(unit => {
          const active = (unit === 'USD') === usdMode;
          return (
            <button
              key={unit}
              type="button"
              aria-pressed={active}
              onClick={active ? undefined : toggleUsdInput}
              className={`rounded px-1.5 py-0.5 transition-colors ${active ? 'bg-steel-600 text-white' : 'text-gray-400 hover:text-white'}`}
            >
              {unit}
            </button>
          );
        })}
      </div>
    ) : null;
  const usdRateNote = usdMode
    ? ` Converted at today's rate (1 ETH = $${ethUsd.toLocaleString('en', { maximumFractionDigits: 2 })}). The proposal stores ETH, so the USD value will change with the price.`
    : '';

  const evmOutcome = buildEvmOutcome({
    duration,
    maxEth: parseFloat(maxAda) || 0,
    noMax,
    price: priceType === 'limit' ? parseFloat(limitPrice) || 0 : 0,
    supply: Number(vault?.ftTokenSupply) || 0,
    ticker: vault?.vaultTokenTicker,
    isIndex: isIndexVault(vault),
    nav: priceType === 'nav',
    recurring: isRecurring ? { intervalHours, maxRounds: parseInt(maxRounds, 10) || null } : null,
  });

  // V13 Robinhood vaults: one expansion can mint at most `maxExpansionBps` of the VT supply. "No Max"
  // only removes the ETH maximum; this cap still applies, so show it and what it means in ETH.
  const vtCapNow = isEvmVault ? Number(vault?.evmExpansionVtCapNow) || 0 : 0;
  const vtCapPct = (Number(vault?.evmMaxExpansionBps) || 0) / 100;
  const fixedPriceNum = priceType === 'limit' ? parseFloat(limitPrice) || 0 : 0;
  const vtCapEth = vtCapNow > 0 && fixedPriceNum > 0 ? vtCapNow / fixedPriceNum : 0;
  const maxEthNum = parseFloat(maxAda) || 0;
  const maxOverVtCap = vtCapEth > 0 && !noMax && maxEthNum > 0 && maxEthNum * fixedPriceNum > vtCapNow;
  // Robinhood: the ETH maximum defaults to the most the VT cap allows at the entered price, and
  // follows the price until the user types their own (lower) maximum.
  const [maxTouched, setMaxTouched] = useState(false);
  useEffect(() => {
    if (!isEvmVault || maxTouched || !(vtCapEth > 0)) return;
    // Rounded down so it never goes over the cap.
    const eth = Math.floor(vtCapEth * 1e6) / 1e6;
    setMaxAda(String(eth));
    setMaxUsd(ethUsd > 0 ? (eth * ethUsd).toFixed(2) : '');
  }, [isEvmVault, maxTouched, vtCapEth, ethUsd]);

  const priceTypeOptions = [
    ...(isNavVault ? [{ value: 'nav', label: 'NAV Price (index value per VT)' }] : []),
    { value: 'market', label: isEvmVault ? 'Market Price - Coming Soon' : 'Market Price', disabled: isEvmVault },
    { value: 'limit', label: priceLabel },
  ];

  useEffect(() => {
    // Cannot have both noLimit and noMax true - at least one limit must be set
    const hasAtLeastOneLimit = !(noLimit && noMax);

    const maxAdaNum = parseFloat(maxAda) || 0;
    const limitPriceNum = parseFloat(limitPrice) || 0;
    const MAX_ADA_LIMIT = maxAmount;
    const MAX_LIMIT_PRICE = maxLimitPrice;

    // Calculate minimum limit price based on vault decimals to prevent on-chain multiplier = 0
    // multiplier = floor(limitPrice * 10^decimals / 10^6) >= 1  =>  limitPrice >= 10^(6 - decimals)
    const decimals = vault?.ftTokenDecimals || 6;
    const minLimitPrice = Math.pow(10, 6 - decimals);

    const isValid =
      (noLimit || (duration > 0 && (!maxDurationMs || duration <= maxDurationMs))) &&
      (noMax || (maxAda && maxAdaNum > 0 && maxAdaNum <= MAX_ADA_LIMIT)) &&
      // NAV rounds are sized at close, so each needs an ETH maximum that fits the expansion cap.
      !(priceType === 'nav' && noMax) &&
      hasAtLeastOneLimit &&
      priceType &&
      (priceType === 'market' ||
        priceType === 'nav' ||
        (limitPrice && limitPriceNum >= minLimitPrice && limitPriceNum <= MAX_LIMIT_PRICE)) &&
      // The API refuses a fixed-price maximum that would mint more VT than one expansion may.
      !maxOverVtCap &&
      (!isRecurring ||
        (intervalHours >= 24 &&
          intervalHours <= 720 &&
          intervalHours * 3600000 >= (duration || 0) &&
          (maxRounds === '' || (parseInt(maxRounds, 10) >= 2 && parseInt(maxRounds, 10) <= 365))));

    // Convert ADA to lovelace for backend (1 ADA = 1,000,000 lovelace)
    const maxAdaLovelace = noMax ? null : Math.floor(Math.min(maxAdaNum, MAX_ADA_LIMIT) * 1000000) || null;

    onDataChange?.({
      acquireExpansionDuration: noLimit ? null : duration,
      acquireExpansionNoLimit: noLimit,
      acquireExpansionMaxAda: maxAdaLovelace,
      acquireExpansionNoMax: noMax,
      acquireExpansionPriceType: priceType,
      acquireExpansionLimitPrice: priceType === 'limit' ? Math.min(limitPriceNum, MAX_LIMIT_PRICE) : null,
      acquireExpansionRecurring: isRecurring
        ? { intervalHours, maxRounds: maxRounds === '' ? null : parseInt(maxRounds, 10) }
        : null,
      isValid,
    });
  }, [
    duration,
    noLimit,
    maxAda,
    noMax,
    priceType,
    limitPrice,
    onDataChange,
    vault?.ftTokenDecimals,
    maxAmount,
    maxLimitPrice,
    maxDurationMs,
    isRecurring,
    intervalHours,
    maxRounds,
    maxOverVtCap,
  ]);

  return (
    <div className="space-y-6">
      <div className="space-y-6">
        <h3 className="text-lg font-medium text-white">Acquire Expansion Configuration</h3>

        <div className="p-4 bg-steel-700 rounded-lg">
          <p className="text-sm text-gray-300">
            <strong>Acquire Expansion</strong> allows the vault to reopen for new {currencyLabel} contributions in
            exchange for newly minted vault tokens. Users send {currencyLabel} and receive VT based on the pricing model
            selected below.
          </p>
        </div>

        {/* Duration */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="flex items-center gap-1.5 text-sm font-medium text-gray-300">
              Expansion Duration*
              <HoverHelp hint={`How long the vault will accept new ${currencyLabel} contributions`} />
            </label>
            {/* "No Limit" disabled for now: every expansion proposal must have an end time.
            <LavaCheckbox
              name="acquireExpansionNoLimit"
              checked={noLimit}
              onChange={e => setNoLimit(e.target.checked)}
              description="No Limit"
              disabled={noMax}
            /> */}
          </div>
          {!noLimit ? (
            <>
              <LavaIntervalPicker
                variant={'steel'}
                value={duration}
                onChange={setDuration}
                placeholder="DD:HH:MM"
                error={error && !duration}
                minMs={MIN_EXPANSION_DURATION_MS}
                maxMs={maxDurationMs}
              />
            </>
          ) : (
            <div className="p-3 bg-steel-700 rounded-lg">
              <p className="text-sm text-gray-300">
                Vault will remain open until closed by governance action or max {currencyLabel} is reached
              </p>
            </div>
          )}
          {noLimit && noMax && (
            <p className="text-red-500 text-sm mt-2">
              At least one limit (Duration or Maximum {currencyLabel}) must be set
            </p>
          )}
        </div>

        {/* Max acquire amount */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="flex items-center gap-1.5 text-sm font-medium text-gray-300">
              Maximum {inputLabel}*
              <HoverHelp
                hint={`Total ${currencyLabel} that can be raised during this expansion window (max: ${maxAmount.toLocaleString()} ${currencyLabel}).${
                  isEvmVault
                    ? ' The window closes early once this is reached (not before 24 hours after it opens). It must fit under the vault token cap shown below.'
                    : ''
                }${usdRateNote}`}
              />
            </label>
            {/* Robinhood: no "No Max". One expansion can mint only a share of the VT supply, so there is
                always a limit; the proposal states it in ETH and the window closes early at it. */}
            {!isEvmVault && (
              <LavaCheckbox
                name="acquireExpansionNoMax"
                checked={noMax}
                onChange={e => setNoMax(e.target.checked)}
                description="No Max"
                disabled={noLimit || priceType === 'nav'}
              />
            )}
          </div>
          {!noMax ? (
            <>
              <LavaSteelInput
                type="number"
                min="1"
                max={String(maxAmount)}
                step={isEvmVault ? 'any' : '1'}
                value={usdMode ? maxUsd : maxAda}
                onChange={value => {
                  setMaxTouched(true);
                  if (usdMode) return onMaxUsdChange(value);
                  const numValue = parseFloat(value);
                  if (numValue > maxAmount) {
                    setMaxAda(String(maxAmount));
                  } else {
                    setMaxAda(value);
                  }
                }}
                placeholder={`Enter maximum ${inputLabel} (e.g., 10000)`}
                error={error && !maxAda}
                endAdornment={unitSwitch}
              />
              {/* Shown only after the user changed the default maximum: resets it. */}
              {vtCapEth > 0 && maxTouched && (
                <button
                  type="button"
                  className="text-xs text-blue-400 hover:text-blue-300 mt-1"
                  onClick={() => setMaxTouched(false)}
                >
                  Use max (≈ {+vtCapEth.toPrecision(4)} {currencyLabel})
                </button>
              )}
              {usdMode && parseFloat(maxUsd) > 0 && (
                <p className="text-xs text-gray-400 mt-1">
                  {maxAda ? `≈ ${maxAda} ETH` : 'Too small: this is less than 0.000001 ETH.'}
                </p>
              )}
              {maxAda && parseFloat(maxAda) > 1000000 && (
                <p className="text-xs text-yellow-400 mt-1">
                  Large limit set ({parseFloat(maxAda).toLocaleString()} {currencyLabel}). Consider if this is
                  intentional.
                </p>
              )}
            </>
          ) : (
            <div className="p-3 bg-steel-700 rounded-lg">
              <p className="text-sm text-gray-300">
                {vtCapNow > 0
                  ? `No ${currencyLabel} maximum. The vault token cap (see VT Price below) still limits how much ${currencyLabel} this expansion can take.`
                  : `Unlimited ${currencyLabel} can be accepted until duration ends or governance closes the vault`}
              </p>
            </div>
          )}
        </div>

        {/* Price Type */}
        <div>
          <label className="block text-sm font-medium text-gray-300 mb-2">VT Price*</label>
          <LavaSteelSelect options={priceTypeOptions} value={priceType} onChange={setPriceType} />

          {priceType === 'limit' && (
            <div className="mt-3">
              <div className="flex items-center justify-between mb-2">
                <label className="flex items-center gap-1.5 text-sm font-medium text-gray-300">
                  {priceLabel} ({pricePerVt ? `${inputLabel} per 1 VT` : `VT per 1 ${inputLabel}`})
                  <HoverHelp
                    hint={`Fixed amount of vault tokens contributors will receive per 1 ${currencyLabel} (max: 1,000,000 VT).${usdRateNote}${
                      isEvmVault
                        ? ' On Robinhood, contributors receive these tokens 24 hours after the expansion closes (safety review), and one expansion can issue only a limited share of the token supply, fixed when the vault was created.'
                        : ''
                    }`}
                  />
                </label>
                <button
                  type="button"
                  onClick={togglePriceDirection}
                  title="Flip price direction"
                  className="flex items-center gap-1 rounded-md border border-steel-750 bg-steel-800 px-2 py-0.5 text-xs text-gray-300 hover:text-white"
                >
                  ⇄ {pricePerVt ? `VT per 1 ${inputLabel}` : `${inputLabel} per 1 VT`}
                </button>
              </div>
              <LavaSteelInput
                type="number"
                step={priceDerived ? 'any' : Math.pow(10, 6 - (vault?.ftTokenDecimals || 6))}
                min={priceDerived ? 0 : Math.pow(10, 6 - (vault?.ftTokenDecimals || 6))}
                max={priceDerived ? undefined : String(maxLimitPrice)}
                value={priceDerived ? priceInput : limitPrice}
                onChange={value => {
                  if (priceDerived) return onPriceInputChange(value);
                  const numValue = parseFloat(value);
                  if (numValue > maxLimitPrice) {
                    setLimitPrice(String(maxLimitPrice));
                  } else {
                    setLimitPrice(value);
                  }
                }}
                placeholder={pricePerVt ? `Enter price of 1 VT in ${inputLabel}` : `Enter VT per 1 ${inputLabel}`}
                error={error && !limitPrice}
                endAdornment={unitSwitch}
              />
              {error && !limitPrice && <p className="text-red-500 text-sm mt-1">{priceLabel} is required</p>}
              {(() => {
                const decimals = vault?.ftTokenDecimals || 6;
                const minLimitPrice = Math.pow(10, 6 - decimals);
                const limitPriceNum = parseFloat(limitPrice) || 0;

                if (limitPrice && limitPriceNum > 0 && limitPriceNum < minLimitPrice) {
                  return (
                    <div className="mt-2 p-3 bg-red-900/20 border border-red-600/50 rounded">
                      <p className="text-red-400 text-sm font-medium">⚠️ Price Too Low</p>
                      <p className="text-red-300/90 text-xs mt-1">
                        With {decimals} decimals, minimum limit price is {minLimitPrice} VT per 1 {currencyLabel}. Lower
                        values would result in 0 tokens minted.
                      </p>
                    </div>
                  );
                }

                if (limitPriceNum > maxLimitPrice) {
                  return (
                    <div className="mt-2 p-3 bg-red-900/20 border border-red-600/50 rounded">
                      <p className="text-red-400 text-sm font-medium">
                        {pricePerVt ? 'Price Too Low' : `Too Many VT per 1 ${currencyLabel}`}
                      </p>
                      <p className="text-red-300/90 text-xs mt-1">
                        This equals {limitPriceNum.toLocaleString()} VT per 1 {currencyLabel}. The maximum is{' '}
                        {maxLimitPrice.toLocaleString()} VT per 1 {currencyLabel}
                        {pricePerVt &&
                          ` (lowest price: ${+(1 / maxLimitPrice).toPrecision(3)} ${currencyLabel} per VT)`}
                        .
                      </p>
                    </div>
                  );
                }

                if (limitPrice && limitPriceNum > 0) {
                  return (
                    <div className="mt-2 p-3 bg-steel-800 rounded">
                      <p className="text-xs text-gray-400">Example calculation:</p>
                      <p className="text-sm text-primary font-mono mt-1">
                        1 VT = {+(1 / limitPriceNum).toPrecision(6)} {currencyLabel}
                        {ethUsd > 0 &&
                          ` ≈ $${(ethUsd / limitPriceNum).toLocaleString('en', { maximumSignificantDigits: 6 })}`}
                      </p>
                      <p className="text-sm text-primary font-mono mt-1">
                        {exampleContributionAmount} {currencyLabel} ={' '}
                        {(limitPriceNum * exampleContributionAmount).toLocaleString()} VT
                      </p>
                      <p className="text-xs text-gray-500 mt-1">
                        Min: {minLimitPrice} VT/{currencyLabel}
                      </p>
                    </div>
                  );
                }

                return null;
              })()}
            </div>
          )}

          {vtCapNow > 0 && (
            <div
              className={`mt-3 p-3 rounded-lg border ${
                maxOverVtCap ? 'bg-red-900/20 border-red-600/50' : 'bg-steel-800 border-steel-750'
              }`}
            >
              <p className={`text-sm font-medium ${maxOverVtCap ? 'text-red-400' : 'text-gray-200'}`}>
                Vault token cap: {Math.floor(vtCapNow).toLocaleString()} VT per expansion
                {vtCapPct > 0 ? ` (${vtCapPct}% of the supply)` : ''}
              </p>
              <p className="text-xs text-gray-400 mt-1">
                One expansion can never mint more than this, so the {currencyLabel} maximum above must fit under it.
              </p>
              {vtCapEth > 0 && (
                <p className={`text-xs mt-1 ${maxOverVtCap ? 'text-red-300' : 'text-primary'}`}>
                  At {fixedPriceNum.toLocaleString()} VT per 1 {currencyLabel}, this expansion can raise at most ≈{' '}
                  {+vtCapEth.toPrecision(4)} {currencyLabel}
                  {ethUsd > 0 && ` (≈ $${Math.floor(vtCapEth * ethUsd).toLocaleString()})`}.
                  {maxOverVtCap
                    ? ` Your maximum of ${maxEthNum.toLocaleString()} ${currencyLabel} is above that: lower it, or set fewer VT per 1 ${currencyLabel}.`
                    : ''}
                </p>
              )}
              {priceType === 'nav' && (
                <p className="text-xs text-gray-400 mt-1">
                  With NAV pricing the VT per {currencyLabel} is set at close, so the {currencyLabel} this cap allows is
                  known only then.
                </p>
              )}
              <p className="text-xs text-gray-500 mt-1">
                Estimated from the current supply. VT still waiting to be released can lower it slightly.
              </p>
            </div>
          )}

          {priceType === 'nav' && (
            <div className="mt-3 p-4 bg-steel-700 rounded-lg space-y-2">
              <p className="text-sm text-gray-300">
                Buyers get VT at the vault&apos;s <strong>net asset value per VT</strong>, measured when the window
                closes, before the new ETH is counted:
              </p>
              <div className="p-3 bg-steel-800 rounded font-mono text-sm text-primary">
                VT = ETH sent (after fee) × VT in circulation ÷ vault value
              </div>
              <p className="text-xs text-gray-400">
                The price follows the basket, so current holders are not diluted. The exact VT amount is known at close.
              </p>
            </div>
          )}

          {isNavVault && priceType === 'nav' && (
            <div className="mt-4 space-y-3">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-1.5 text-sm font-medium text-gray-300">
                  Repeat this round
                  <HoverHelp hint="One vote approves a series of rounds. Each round opens on schedule once the previous one has closed, with the same duration, ETH maximum and NAV pricing. Holders can stop the series with a Stop Recurring Expansion proposal." />
                </label>
                <LavaCheckbox
                  name="acquireExpansionRecurring"
                  checked={recurring}
                  onChange={e => setRecurring(e.target.checked)}
                  description="Recurring"
                />
              </div>
              {recurring && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs text-gray-400 mb-1">New round every</label>
                    <LavaSteelSelect
                      options={[
                        { value: 24, label: 'Day (24 h)' },
                        { value: 48, label: '2 days' },
                        { value: 72, label: '3 days' },
                        { value: 168, label: 'Week' },
                        { value: 336, label: '2 weeks' },
                        { value: 720, label: '30 days' },
                      ]}
                      value={intervalHours}
                      onChange={value => setIntervalHours(Number(value))}
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-400 mb-1">Number of rounds (empty = until stopped)</label>
                    <LavaSteelInput
                      type="number"
                      min="2"
                      max="365"
                      step="1"
                      value={maxRounds}
                      onChange={setMaxRounds}
                      placeholder="e.g. 30"
                    />
                  </div>
                  {duration > intervalHours * 3600000 && (
                    <p className="text-red-500 text-sm sm:col-span-2">
                      A round cannot last longer than the time between rounds.
                    </p>
                  )}
                  {maxRounds !== '' && !(parseInt(maxRounds, 10) >= 2 && parseInt(maxRounds, 10) <= 365) && (
                    <p className="text-red-500 text-sm sm:col-span-2">Rounds must be between 2 and 365.</p>
                  )}
                </div>
              )}
            </div>
          )}

          {priceType === 'market' && (
            <div className="mt-3 space-y-2">
              <div className="p-4 bg-steel-700 rounded-lg space-y-2">
                <p className="text-sm text-gray-300">
                  <strong>Market Price Calculation:</strong>
                </p>
                <p className="text-sm text-gray-300">
                  Contributors will receive VT based on the current market price
                  {isEvmVault ? ' from Uniswap' : ' from the Liquidity Pool'}:
                </p>
                <div className="p-3 bg-steel-800 rounded font-mono text-sm text-primary">
                  VT Amount = {currencyLabel} Sent x (Current VT/{currencyLabel} Price from{' '}
                  {isEvmVault ? 'Uniswap' : 'LP'})
                </div>
                <p className="text-xs text-gray-400">
                  {isEvmVault
                    ? `VT price is fetched from the Uniswap pool on Robinhood Chain at cycle close time`
                    : `This ensures contributors receive VT at fair market value based on DEX prices (DexHunter, Taptools)`}
                </p>
              </div>
              {!vault?.hasActiveLp && (
                <div className="p-3 bg-yellow-900/20 border border-yellow-600/50 rounded-lg">
                  <p className="text-yellow-400 text-sm font-medium">⚠️ Market Pricing Requirements:</p>
                  <p className="text-yellow-300/90 text-xs mt-1">
                    {isEvmVault
                      ? `This vault does not have an active Uniswap pool. Market pricing requires a VT pool with liquidity. Please use Limit Price instead.`
                      : `This vault does not have an active Liquidity Pool on DEXes. Market pricing requires an active LP with at least 1,000 ${currencyLabel} in liquidity. Please use Limit Price instead, or create an LP first.`}
                  </p>
                </div>
              )}
              {vault?.hasActiveLp && vault?.vtPrice && (
                <div className="p-3 bg-primary/10 border border-primary/30 rounded-lg">
                  <p className="text-primary text-sm font-medium">✓ {isEvmVault ? 'Uniswap Pool' : 'LP'} Detected</p>
                  <p className="text-gray-300 text-xs mt-1">
                    Current VT Price: {vault.vtPrice.toFixed(6)} {currencyLabel} per VT
                  </p>
                  <p className="text-gray-400 text-xs mt-1">
                    Example: {exampleContributionAmount} {currencyLabel} = ~
                    {(exampleContributionAmount / vault.vtPrice).toFixed(2)} VT (at current price)
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Summary Box */}
        {/* <div className="p-4 bg-primary/10 border border-primary/30 rounded-lg">
          <h4 className="text-sm font-semibold text-primary mb-2">Expansion Summary</h4>
          <div className="space-y-1 text-sm text-gray-300">
            <p>
              <span className="text-gray-400">Duration:</span>{' '}
              {noLimit
                ? 'No limit'
                : duration
                  ? `${Math.floor(duration / 86400000)}d ${Math.floor((duration % 86400000) / 3600000)}h ${Math.floor((duration % 3600000) / 60000)}m`
                  : 'Not set'}
            </p>
            <p>
              <span className="text-gray-400">Max {currencyLabel}:</span>{' '}
              {noMax ? 'Unlimited' : maxAda ? `${parseFloat(maxAda).toLocaleString()} ${currencyLabel}` : 'Not set'}
            </p>
            <p>
              <span className="text-gray-400">Pricing:</span>{' '}
              {priceType === 'market'
                ? 'Market price (from LP)'
                : limitPrice
                  ? `${limitPrice} VT per 1 ₳`
                  : 'Not set'}
            </p>
          </div>
        </div> */}

        {isEvmVault && (
          <ProposalOutcome storageKey="acquire-expansion" summary={evmOutcome.summary} steps={evmOutcome.steps} />
        )}
      </div>
    </div>
  );
}
