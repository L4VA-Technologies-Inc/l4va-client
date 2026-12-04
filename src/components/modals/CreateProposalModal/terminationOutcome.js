/**
 * "What happens if this passes" steps for a termination proposal. Shared by the create form
 * (with this vault's live LP numbers) and the proposal page (generic, no per-vault data).
 */

/** Robinhood: holders redeem in kind; nothing is burned or sold. */
export const buildEvmTerminationSteps = ({ lpStep, claimWindowDays } = {}) => [
  lpStep ?? {
    title: 'Liquidity is withdrawn from Uniswap.',
    detail: 'Any vault liquidity position is removed before termination starts. VT has no backing afterwards.',
  },
  {
    title: 'Governance ends.',
    detail: 'All other open proposals of this vault are closed as rejected and their fees refunded.',
  },
  {
    title: 'Holders redeem.',
    detail:
      'Each holder burns all of their VT and receives their share of every vault asset in one ' +
      "transaction. Holders who don't act can be paid out by the operator.",
  },
  {
    title: claimWindowDays ? `Redemption window: ${claimWindowDays} days.` : 'Redemption window.',
    detail: 'Whatever is not redeemed by the end of the window goes to the treasury.',
  },
];

/** Cardano: NFTs are burned, liquidity removed, holders claim their share. */
export const buildCardanoTerminationSteps = () => [
  {
    title: 'Governance ends.',
    detail: 'All other open proposals of this vault are closed as rejected and their fees refunded.',
  },
  {
    title: 'NFTs are burned.',
    detail: 'NFTs in the vault are sent to the burn wallet; this cannot be undone.',
  },
  {
    title: 'Liquidity is removed.',
    detail: 'Recoverable LP positions of the vault are withdrawn.',
  },
  {
    title: 'Holders claim.',
    detail: 'Claims open for every VT holder: their VT is returned and they receive their share of the vault assets.',
  },
  {
    title: 'The vault closes.',
    detail: 'The vault NFT is burned and the treasury wallet is cleaned up.',
  },
];

export const TERMINATION_OUTCOME_SUMMARY =
  'The vault closes and holders receive their share of its assets. If rejected, nothing changes.';
