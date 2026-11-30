import { lazy } from 'react';

// Modals load on first open, so their dependencies (swap widget, charts, wallet UI) stay out of the entry bundle.
const lazyNamed = (load, name) => lazy(() => load().then(m => ({ default: m[name] })));

export const MODAL_ENTRIES = [
  { name: 'LoginModal', Component: lazyNamed(() => import('@/components/modals/LoginModal'), 'LoginModal') },
  { name: 'AcquireModal', Component: lazyNamed(() => import('@/components/modals/AcquireModal'), 'AcquireModal') },
  {
    name: 'ProposalConfirmationModal',
    Component: lazyNamed(() => import('@/components/modals/ProposalConfirmationModal'), 'ProposalConfirmationModal'),
  },
  {
    name: 'CreateProposalModal',
    Component: lazyNamed(
      () => import('@/components/modals/CreateProposalModal/CreateProposalModal'),
      'CreateProposalModal'
    ),
  },
  {
    name: 'ContributeModal',
    Component: lazyNamed(() => import('@/components/modals/ContributeModal.jsx'), 'ContributeModal'),
  },
  { name: 'ProfileModal', Component: lazyNamed(() => import('@/components/modals/ProfileModal'), 'ProfileModal') },
  {
    name: 'VaultFiltersModal',
    Component: lazyNamed(() => import('@/components/modals/VaultFiltersModal'), 'VaultFiltersModal'),
  },
  { name: 'ChartModal', Component: lazyNamed(() => import('@/components/modals/ChartModal'), 'ChartModal') },
  { name: 'BannerModal', Component: lazyNamed(() => import('@/components/modals/BannerModal.jsx'), 'BannerModal') },
  { name: 'EmailModal', Component: lazyNamed(() => import('@/components/modals/EmailModal.jsx'), 'EmailModal') },
  { name: 'SupportModal', Component: lazyNamed(() => import('@/components/modals/SupportModal.jsx'), 'SupportModal') },
  { name: 'MainNetModal', Component: lazyNamed(() => import('@/components/modals/MainNetModal.jsx'), 'MainNetModal') },
  { name: 'NftModal', Component: lazyNamed(() => import('@/components/modals/NftModal.jsx'), 'NftModal') },
  {
    name: 'TransactionFilterModal',
    Component: lazyNamed(() => import('@/components/modals/TransactionsFilterModal.jsx'), 'TransactionFilterModal'),
  },
  {
    name: 'MarketFiltersModal',
    Component: lazyNamed(() => import('@/components/modals/MarketFiltersModal.jsx'), 'MarketFiltersModal'),
  },
  {
    name: 'SavePresetModal',
    Component: lazyNamed(() => import('@/components/modals/SavePresetModal.jsx'), 'SavePresetModal'),
  },
  {
    name: 'ChangePresetWarningModal',
    Component: lazyNamed(() => import('@/components/modals/ChangePresetWarningModal.jsx'), 'ChangePresetWarningModal'),
  },
  {
    name: 'DeletePresetConfirmModal',
    Component: lazyNamed(() => import('@/components/modals/DeletePresetConfirmModal.jsx'), 'DeletePresetConfirmModal'),
  },
  {
    name: 'DeleteDraftConfirmModal',
    Component: lazyNamed(() => import('@/components/modals/DeleteDraftConfirmModal.jsx'), 'DeleteDraftConfirmModal'),
  },
  {
    name: 'DeleteWhitelistConfirmModal',
    Component: lazyNamed(
      () => import('@/components/modals/DeleteWhitelistConfirmModal.jsx'),
      'DeleteWhitelistConfirmModal'
    ),
  },
  {
    name: 'DeleteProposalConfirmModal',
    Component: lazyNamed(
      () => import('@/components/modals/DeleteProposalConfirmModal.jsx'),
      'DeleteProposalConfirmModal'
    ),
  },
  {
    name: 'VoteConfirmModal',
    Component: lazyNamed(() => import('@/components/modals/VoteConfirmModal.jsx'), 'VoteConfirmModal'),
  },
  {
    name: 'RewardsInfoModal',
    Component: lazyNamed(() => import('@/components/modals/RewardsInfoModal.jsx'), 'RewardsInfoModal'),
  },
  {
    name: 'StakingConfirmModal',
    Component: lazyNamed(() => import('@/components/modals/StakingConfirmModal'), 'StakingConfirmModal'),
  },
  {
    name: 'EditUpcomingVaultModal',
    Component: lazyNamed(() => import('@/components/modals/EditUpcomingVaultModal'), 'EditUpcomingVaultModal'),
  },
  {
    name: 'AiAssetWhitelistModal',
    Component: lazyNamed(() => import('@/components/modals/AiAssetWhitelistModal'), 'AiAssetWhitelistModal'),
  },
  {
    name: 'AiIndexBasketModal',
    Component: lazyNamed(() => import('@/components/modals/AiIndexBasketModal'), 'AiIndexBasketModal'),
  },
  {
    name: 'AiSocialLinksModal',
    Component: lazyNamed(() => import('@/components/modals/AiSocialLinksModal'), 'AiSocialLinksModal'),
  },
  {
    name: 'AiWalletWhitelistModal',
    Component: lazyNamed(() => import('@/components/modals/AiWalletWhitelistModal'), 'AiWalletWhitelistModal'),
  },
];
