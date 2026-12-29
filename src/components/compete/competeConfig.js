// Static Creator Challenge content. Season dates and rankings come from /competition/leaderboard.

// Each award pays 1st / 2nd / 3rd. Cash is paid in USDG; L4VA follows the same ratio (100 L4VA per 1 USDG).
const PERFORMANCE_PLACES = [
  { cash: 500, l4va: 50000 },
  { cash: 350, l4va: 35000 },
  { cash: 150, l4va: 15000 },
];
const JUDGED_PLACES = [
  { cash: 300, l4va: 30000 },
  { cash: 150, l4va: 15000 },
  { cash: 50, l4va: 5000 },
];

const sum = (places, key) => places.reduce((total, place) => total + place[key], 0);
const award = (fields, places) => ({ ...fields, places, cash: sum(places, 'cash'), l4va: sum(places, 'l4va') });

export const PRIZES = [
  award({ key: 'token', title: 'Best Performing Token', icon: 'token' }, PERFORMANCE_PLACES),
  award(
    { key: 'portfolio', title: 'Best Performing Portfolio', note: 'Different creator', icon: 'portfolio' },
    PERFORMANCE_PLACES
  ),
  award({ key: 'community', title: 'Best Community', icon: 'community' }, JUDGED_PLACES),
  award({ key: 'creative', title: 'Most Creative', icon: 'creative' }, JUDGED_PLACES),
];

export const PRIZE_TOTAL = { cash: sum(PRIZES, 'cash'), l4va: sum(PRIZES, 'l4va') };

export const RULES = [
  {
    title: 'Eligibility',
    items: [
      'Every vault on Robinhood Chain with a live liquidity pool is entered automatically. You do not need to sign up.',
      'Vaults created before the competition can compete too. Their performance is measured from the competition start, not from their launch.',
      'New vaults can enter until performance entry closes (see the timeline), so every entry gets a full 7-day qualifying window.',
      'One creator can enter several vaults, but cannot win both Best Performing Token and Best Performing Portfolio.',
    ],
  },
  {
    title: 'How performance is measured',
    items: [
      'Prices and vault values are snapshotted every hour from on-chain pool data.',
      'Qualifying return compares the 7-day average after entry with the value at entry. Rankings never use a single trade.',
      'Best Performing Token ranks the vault token price. Best Performing Portfolio ranks the value of the vault’s assets.',
      'Returns are provisional until an entry completes its 7-day window.',
    ],
  },
  {
    title: 'Community & Creative awards',
    items: [
      'Best Community and Most Creative are chosen by the L4VA team. Judges look at real community growth and engagement, and at how original and innovative the vault is.',
    ],
  },
  {
    title: 'Anti-manipulation',
    items: [
      'Wash trading, price manipulation, Sybil wallets and related-wallet abuse are prohibited.',
      'A vault needs enough liquidity in its pool to qualify. Entries with suspicious activity are marked Under Review.',
      'L4VA may disqualify any entry that breaks these rules. All prizes are paid only after a final manual review.',
    ],
  },
];
