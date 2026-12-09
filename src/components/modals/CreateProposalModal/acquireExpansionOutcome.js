const formatCount = n =>
  n >= 1
    ? n.toLocaleString('en', { maximumFractionDigits: 2 })
    : new Intl.NumberFormat('en', { maximumSignificantDigits: 4 }).format(n);

const formatDuration = ms => {
  if (!ms) return null;
  const d = Math.floor(ms / 86400000);
  const h = Math.floor((ms % 86400000) / 3600000);
  return [d ? `${d} day${d === 1 ? '' : 's'}` : null, h ? `${h} h` : null].filter(Boolean).join(' ') || 'under an hour';
};

/** Robinhood acquire expansion, step by step, from the values entered so far (also used on the proposal page). */
export function buildEvmOutcome({
  duration,
  maxEth,
  noMax,
  price,
  supply,
  ticker,
  isIndex = false,
  nav = false,
  recurring = null,
}) {
  const durationText = formatDuration(duration);
  const vt = ticker || 'VT';
  const newVtAtMax = !noMax && maxEth > 0 && price > 0 ? maxEth * price : null;
  const dilutionPct = newVtAtMax && supply > 0 ? (newVtAtMax / (supply + newVtAtMax)) * 100 : null;

  const steps = [
    {
      title: durationText ? `The vault opens for ${durationText}.` : 'The vault opens for the set duration.',
      detail: 'The window starts when the vote passes. It ends at that time, or earlier if the ETH maximum is reached.',
    },
    nav
      ? {
          title: `Buyers get ${vt} at the vault's value per ${vt}.`,
          detail:
            'Anyone can send ETH while the window is open. At close, each buyer gets VT worth what they paid ' +
            '(after the protocol fee), at the net asset value per VT measured before the new ETH.',
        }
      : {
          title: price > 0 ? `Buyers get ${formatCount(price)} ${vt} per 1 ETH.` : 'Buyers get VT at the fixed price.',
          detail: 'Anyone can send ETH while the window is open. The price is fixed by this proposal.',
        },
    {
      title: !noMax && maxEth > 0 ? `At most ${formatCount(maxEth)} ETH is accepted.` : 'No ETH maximum.',
      detail:
        !noMax && maxEth > 0
          ? 'Contributions that would go over it are refused. Once it is reached, the window closes ' +
            'within minutes (at most ~15 minutes, while started contributions finish) and the new VT is minted to buyers.'
          : 'The window takes any amount of ETH until it ends.',
    },
    nav
      ? {
          title: 'Current holders keep their share of the value.',
          detail: `New ${vt} is minted at the vault's value per ${vt}, so the value of each existing ${vt} does not drop. The ETH raised stays in the vault.`,
        }
      : {
          title: 'Current holders are diluted.',
          detail:
            newVtAtMax != null
              ? `If the maximum is reached, ${formatCount(newVtAtMax)} new ${vt} are minted` +
                (dilutionPct != null ? `, about ${formatCount(dilutionPct)}% of the supply after the raise.` : '.') +
                ' The ETH raised stays in the vault.'
              : `New ${vt} is minted for every ETH raised. The ETH raised stays in the vault.`,
        },
    ...(recurring
      ? [
          {
            title: recurring.maxRounds
              ? `The round repeats ${recurring.maxRounds} times, every ${formatDuration(recurring.intervalHours * 3600000)}.`
              : `The round repeats every ${formatDuration(recurring.intervalHours * 3600000)} until stopped.`,
            detail:
              'Each new round opens once the previous one has closed, with the same duration, maximum and pricing. ' +
              'A Stop Recurring Expansion proposal ends the series.',
          },
        ]
      : []),
    ...(isIndex
      ? [
          {
            title: 'The vault buys its assets and rebalances automatically.',
            detail:
              'After the window closes, the vault spends the raised ETH (above its cash reserve) on the basket ' +
              'and brings every asset back to its target weight. It may also sell assets that are above their ' +
              'weight. Trades Uniswap cannot route are skipped, and the ETH for them stays in the vault.',
          },
        ]
      : []),
  ];
  const summary = nav
    ? `Opens the vault to buyers at its value per ${vt}${!noMax && maxEth > 0 ? `, up to ${formatCount(maxEth)} ETH` : ''}${durationText ? ` for ${durationText}` : ''}${recurring ? `, repeating every ${formatDuration(recurring.intervalHours * 3600000)}` : ''}.`
    : price > 0 && !noMax && maxEth > 0
      ? `Sells up to ${formatCount(newVtAtMax)} new ${vt} at ${formatCount(price)} ${vt}/ETH for up to ${formatCount(maxEth)} ETH${durationText ? ` over ${durationText}` : ''}.`
      : `Opens the vault to buyers at a fixed ${vt}/ETH price${durationText ? ` for ${durationText}` : ''}.`;
  return { steps, summary };
}

/** Cardano acquire expansion, step by step, from the values entered so far (also used on the proposal page). */
export function buildCardanoOutcome({ duration, maxAda, noMax, priceType, price, supply, ticker }) {
  const durationText = formatDuration(duration);
  const vt = ticker || 'VT';
  const max = !noMax && maxAda > 0 ? maxAda : null;
  const fixed = priceType === 'limit';
  const newVtAtMax = fixed && max && price > 0 ? max * price : null;
  const dilutionPct = newVtAtMax && supply > 0 ? (newVtAtMax / (supply + newVtAtMax)) * 100 : null;

  const steps = [
    {
      title: durationText ? `The vault opens for ${durationText}.` : 'The vault opens for the set duration.',
      detail: 'The window starts when the vote passes. It ends at that time, or earlier if the ADA maximum is reached.',
    },
    fixed
      ? {
          title: price > 0 ? `Buyers get ${formatCount(price)} ${vt} per 1 ADA.` : 'Buyers get VT at the limit price.',
          detail: 'Anyone can send ADA while the window is open. The price is fixed by this proposal.',
        }
      : {
          title: `Buyers get ${vt} at the market price.`,
          detail: `Anyone can send ADA while the window is open. When it closes, each buyer's ADA is divided by the ${vt} price on Cardano DEXes at that time.`,
        },
    {
      title: max ? `At most ${formatCount(max)} ADA is accepted.` : 'No ADA maximum.',
      detail: max
        ? 'Contributions that would go over it are refused. Once it is reached, the window closes and the new VT is minted to buyers.'
        : 'The window takes any amount of ADA until it ends.',
    },
    {
      title: 'Current holders are diluted.',
      detail:
        newVtAtMax != null
          ? `If the maximum is reached, ${formatCount(newVtAtMax)} new ${vt} are minted` +
            (dilutionPct != null ? `, about ${formatCount(dilutionPct)}% of the supply after the raise.` : '.') +
            ' The ADA raised stays in the vault.'
          : `New ${vt} is minted for every ADA raised. The ADA raised stays in the vault.`,
    },
  ];
  const summary =
    fixed && price > 0 && max
      ? `Sells up to ${formatCount(newVtAtMax)} new ${vt} at ${formatCount(price)} ${vt}/ADA for up to ${formatCount(max)} ADA${durationText ? ` over ${durationText}` : ''}.`
      : `Opens the vault to buyers at ${fixed ? `a fixed ${vt}/ADA price` : 'the market price'}${max ? `, up to ${formatCount(max)} ADA` : ''}${durationText ? ` for ${durationText}` : ''}.`;
  return { steps, summary };
}
