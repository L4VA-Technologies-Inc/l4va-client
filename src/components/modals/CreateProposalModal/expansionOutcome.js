const formatCount = n =>
  n >= 1
    ? n.toLocaleString('en', { maximumFractionDigits: 5 })
    : new Intl.NumberFormat('en', { maximumSignificantDigits: 4 }).format(n);

const formatDuration = ms => {
  if (!ms) return null;
  const d = Math.floor(ms / 86400000);
  const h = Math.floor((ms % 86400000) / 3600000);
  return [d ? `${d} day${d === 1 ? '' : 's'}` : null, h ? `${h} h` : null].filter(Boolean).join(' ') || 'under an hour';
};

/** Vault (asset) expansion, step by step, from the values entered so far. */
export function buildExpansionOutcome({
  assetNames = [],
  duration,
  assetMax,
  noMax,
  priceType,
  limitPrice,
  ticker,
  isEvm,
  supply = 0,
}) {
  const durationText = formatDuration(duration);
  const vt = ticker || 'VT';
  const collectionWord = isEvm ? 'contract' : 'collection';
  const assetsText =
    assetNames.length === 0
      ? `the selected ${collectionWord}s`
      : assetNames.length <= 3
        ? assetNames.join(', ')
        : `${assetNames.slice(0, 3).join(', ')} and ${assetNames.length - 3} more`;
  const max = !noMax && assetMax > 0 ? assetMax : null;
  const price = priceType === 'limit' && limitPrice > 0 ? limitPrice : null;

  const steps = [
    {
      title: durationText ? `The vault opens for ${durationText}.` : 'The vault opens for the set duration.',
      detail: 'The window starts when the vote passes.',
    },
    {
      title: `Anyone can contribute assets from ${assetsText}.`,
      detail: `Only whitelisted ${collectionWord}s chosen in this proposal are accepted.`,
    },
    {
      title: max ? `At most ${formatCount(max)} assets are accepted.` : 'No asset maximum.',
      detail: max
        ? 'Contributions that would go over it are refused.'
        : 'The window takes any number of assets until it ends.',
    },
    priceType === 'limit'
      ? {
          title: price
            ? `Contributors get ${formatCount(price)} ${vt} per asset.`
            : `Contributors get ${vt} at the fixed price.`,
          detail: 'The price is fixed by this proposal. New VT is minted when the window closes.',
        }
      : {
          title: `Contributors get ${vt} at market value.`,
          detail: isEvm
            ? `When the window closes, each asset's floor price is divided by the ${vt} price from the Uniswap pool, and that much new VT is minted.`
            : `When the window closes, each asset's floor price is divided by the current ${vt} price, and that much new VT is minted.`,
        },
    {
      title: 'Current holders are diluted.',
      detail:
        max && price
          ? `If the maximum is reached, ${formatCount(max * price)} new ${vt} are minted` +
            (supply > 0
              ? `, about ${formatCount(((max * price) / (supply + max * price)) * 100)}% of the supply after the raise.`
              : '.') +
            ' The contributed assets stay in the vault.'
          : `New ${vt} is minted for every asset contributed. The contributed assets stay in the vault.`,
    },
  ];

  const summary = `Opens the vault to contributions from ${assetsText}${max ? `, up to ${formatCount(max)} assets` : ''}${
    price ? ` at ${formatCount(price)} ${vt} per asset` : priceType === 'market' ? ' at market value' : ''
  }${durationText ? ` for ${durationText}` : ''}.`;

  return { steps, summary };
}
