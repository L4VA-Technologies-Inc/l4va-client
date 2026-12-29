/**
 * Messages for proposal execution status
 */

const getPaymentAsset = () => {
  const selectedCurrency = typeof localStorage !== 'undefined' ? localStorage.getItem('selectedCurrency') : null;
  if (selectedCurrency === 'eth') return 'ETH';
  if (selectedCurrency === 'usdt') return 'USD';
  return 'ADA';
};

export const PROPOSAL_EXECUTION_MESSAGES = {
  // In Progress messages
  inProgress: {
    burning: 'Burning transaction is being prepared and executed...',
    distribution: 'Distribution transaction is being prepared and executed...',
    marketplace_action: 'Marketplace transactions are being prepared and executed...',
    buy_sell: 'Marketplace transactions are being prepared and executed...',
    staking: 'Staking transaction is being prepared and executed...',
    termination: 'Termination process is being prepared and executed...',
    asset_whitelist_update: 'Asset whitelist update is being prepared and executed...',
    expansion: 'Vault expansion is being prepared and executed...',
    acquire_expansion: 'Acquire expansion is being prepared and executed...',
    index_reweight: 'The vault is adopting the new weights and trading to them...',
    stop_recurring_expansion: 'The recurring expansion is being stopped...',
    cancel_expansion: 'The expansion is being closed. Contributors so far will receive VT shortly...',
    lp_migration: 'Liquidity is being moved from VyFi to Minswap. DEX orders can take a while to fill...',
    default: 'Proposal actions are being prepared and executed...',
  },

  // Successfully executed messages
  success: {
    burning: 'Assets have been successfully burned and removed from the vault.',
    distribution: currencyLabel => `${currencyLabel} has been successfully distributed to all eligible VT holders.`,
    staking: 'Assets have been successfully staked according to the proposal.',
    asset_whitelist_update: 'New assets have been successfully added to the vault whitelist.',
    expansion: 'Vault expansion has been successfully opened. New assets can now be contributed.',
    acquire_expansion: currencyLabel =>
      `Acquire expansion has been successfully opened. The vault is now accepting ${currencyLabel} contributions.`,
    index_reweight: 'The vault has adopted the new weights and completed its rebalancing trades.',
    stop_recurring_expansion: 'The recurring expansion has been stopped. No more rounds will open.',
    cancel_expansion: 'The expansion has been closed. Contributors receive VT through the usual distribution.',
    lp_migration: 'Liquidity has been moved to Minswap. The new LP tokens are held by the vault treasury.',
    termination: {
      default: 'Vault termination has been successfully completed.',
      dao: 'Vault has been successfully terminated by governance vote.',
    },
    default: 'Proposal has been successfully executed.',
  },

  // Helper messages
  helper: {
    inProgress:
      'This proposal has been approved and is currently being executed on the blockchain. Please check back shortly for the final status.',
  },
};

/**
 * Termination status messages for progress tracking
 */
export const TERMINATION_STATUS_MESSAGES = {
  initiated: 'Termination initiated - Preparing to process vault assets...',
  nft_burning: 'Burning NFTs - Sending NFTs to burn wallet...',
  nft_burned: 'NFTs burned successfully - Proceeding to liquidity removal...',
  lp_removal_pending: 'Removing liquidity - Sending LP tokens to VyFi...',
  lp_removal_awaiting: currencyLabel =>
    `Awaiting liquidity return - Waiting for VyFi to return VT and ${currencyLabel}...`,
  lp_return_received: currencyLabel => `Liquidity returned - VT and ${currencyLabel} received from VyFi...`,
  vt_burned: 'VT tokens burned - Preparing treasury distribution...',
  ada_in_treasury: currencyLabel => `${currencyLabel} transferred to treasury - Creating claims for VT holders...`,
  claims_created: 'Claims created - VT holders can now claim their share...',
  claims_processing: 'Claims in progress - VT holders are claiming their distributions...',
  claims_complete: 'All claims processed - Finalizing vault termination...',
  vault_burned: 'Vault NFT burned - Cleaning up treasury wallet...',
  treasury_cleaned: 'Treasury cleaned - Termination complete!',
  default: 'Termination process is being prepared and executed...',
};

/**
 * Get in-progress message for proposal type
 */
export const getInProgressMessage = proposalType => {
  return PROPOSAL_EXECUTION_MESSAGES.inProgress[proposalType] || PROPOSAL_EXECUTION_MESSAGES.inProgress.default;
};

/**
 * Get success message for proposal type
 */
export const getSuccessMessage = (proposalType, vault = null) => {
  if (proposalType === 'termination') {
    if (!vault) return PROPOSAL_EXECUTION_MESSAGES.success.termination.default;
    if (vault.termination_type === 'dao') {
      return PROPOSAL_EXECUTION_MESSAGES.success.termination.dao;
    }
    return PROPOSAL_EXECUTION_MESSAGES.success.termination.default;
  }

  const message = PROPOSAL_EXECUTION_MESSAGES.success[proposalType] || PROPOSAL_EXECUTION_MESSAGES.success.default;
  return typeof message === 'function' ? message(getPaymentAsset()) : message;
};

/**
 * Get termination status message
 */
export const getTerminationStatusMessage = status => {
  const message = TERMINATION_STATUS_MESSAGES[status] || TERMINATION_STATUS_MESSAGES.default;
  return typeof message === 'function' ? message(getPaymentAsset()) : message;
};
