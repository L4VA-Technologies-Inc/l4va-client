import * as yup from 'yup';

import { environments } from '@/constants/core.constants.js';
import {
  fieldMin,
  getFieldDefault,
  isFieldRequired,
  specBoundsTest,
} from '@/components/vaults/constants/vaultSpecBounds';
import { validateSocialUrlForPlatform } from '@/utils/urlValidation';
import {
  VAULT_ARCHETYPES,
  emptyIndexBasket,
  getNewVaultBasketCap,
  validateIndexBasket,
} from '@/components/vaults/index/indexVault.utils';
import { getNetwork } from '@/hooks/useNetwork';
import { nameImpersonationReason, tickerImpersonationReason } from '@/utils/tickerImpersonation';

export const MIN_SUPPLY = 1000000; // 10^6 VT
export const MAX_SUPPLY = 1000000000000; // 10^12 VT

const environment = import.meta.env.VITE_CARDANO_NETWORK;

// Contribution / acquire window bounds come from the API vault spec (system settings + env
// overrides applied there): see fieldMin/fieldMax in vaultSpecBounds.js.
// Fallback only: the API sends each vault's minimum (minVotingDurationMs), 1 hour for vaults with fewer than 10 holders.
export const MIN_TIME_FOR_VOTING = environment === environments.PREPROD ? 300000 : 86400000; // 5 min (preprod) / 24 hours (mainnet)
export const MAX_TIME_FOR_VOTING = 1209600000; // 14 days
export const MIN_EXPANSION_DURATION_MS = 86400000; // 1 day

// Cardano address regex based on environment
let cardanoAddressRegex;
if (environment === environments.PREPROD) {
  // Only testnet addresses allowed in preprod
  cardanoAddressRegex = /^addr_test1[a-z0-9]{20,}$/i;
} else if (environment === environments.MAINNET) {
  // Only mainnet addresses allowed in mainnet
  cardanoAddressRegex = /^addr1[a-z0-9]{20,}$/i;
} else {
  // Default: allow both (for development)
  cardanoAddressRegex = /^addr(_test)?1[a-z0-9]{20,}$/i;
}

export const VAULT_PRIVACY_TYPES = {
  PUBLIC: 'public',
  PRIVATE: 'private',
  SEMI_PRIVATE: 'semi-private',
};

export const VAULT_STATUSES = {
  DRAFT: 'draft',
  CREATED: 'created',
  PUBLISHED: 'published',
  CONTRIBUTION: 'contribution',
  ACQUIRE: 'acquire',
  LOCKED: 'locked',
  EXPANSION: 'expansion',
  ACQUIRE_EXPANSION: 'acquire_expansion',
  TERMINATING: 'terminating',
  BURNED: 'burned',
  FAILED: 'failed',
  /** AI vaults: buy / redeem open continuously, no phases. */
  LIVE: 'live',
};

/** True when acquirers get 0% of vault tokens — the acquire window is skipped. */
export const hasNoAcquirePhase = tokensForAcquires =>
  tokensForAcquires !== null &&
  tokensForAcquires !== undefined &&
  tokensForAcquires !== '' &&
  Number(tokensForAcquires) === 0;

export const CREATE_VAULT_STEPS = [
  {
    id: 1,
    title: 'Configure',
    status: 'in progress',
    hasErrors: false,
  },
  {
    id: 2,
    title: 'Contribute',
    status: 'pending',
    hasErrors: false,
  },
  {
    id: 3,
    title: 'Acquire',
    status: 'pending',
    hasErrors: false,
  },
  {
    id: 4,
    title: 'Govern',
    status: 'pending',
    hasErrors: false,
  },
  {
    id: 5,
    title: 'Confirm',
    status: 'pending',
    hasErrors: false,
  },
];

export const VAULT_TYPE_OPTIONS = [
  { name: 'single', label: 'Single NFT' },
  { name: 'multi', label: 'Multi NFT' },
  { name: 'cnt', label: 'Any CNT' },
];

export const VAULT_PRIVACY_OPTIONS = [
  { name: 'public', label: 'Public Vault' },
  { name: 'private', label: 'Private Vault' },
  { name: 'semi-private', label: 'Semi-Private Vault' },
];

export const VAULT_TAGS_OPTIONS = [
  { value: 'NFT', label: 'NFT' },
  { value: 'FT', label: 'FT' },
  { value: 'RWA', label: 'RWA' },
  { value: 'Real Estate', label: 'Real Estate' },
  { value: 'Insurance', label: 'Insurance' },
  { value: 'Commodity', label: 'Commodity' },
  { value: 'Synthetic', label: 'Synthetic' },
  { value: 'Exotic', label: 'Exotic' },
  { value: 'Precious Metal', label: 'Precious Metal' },
  { value: 'Gem', label: 'Gem' },
  { value: 'DeFi', label: 'DeFi' },
  { value: 'PFP', label: 'PFP' },
  { value: 'Staking', label: 'Staking' },
  { value: 'DePin', label: 'DePin' },
  { value: 'Stablecoin', label: 'Stablecoin' },
  { value: 'Memecoins', label: 'Memecoins' },
  { value: 'Governance', label: 'Governance' },
  { value: 'DEX', label: 'DEX' },
  { value: 'Gaming', label: 'Gaming' },
  { value: 'Music', label: 'Music' },
  { value: 'Art', label: 'Art' },
  { value: 'Metaverse', label: 'Metaverse' },
  { value: 'Utility', label: 'Utility' },
  { value: 'Collectible', label: 'Collectible' },
  { value: 'Protocol', label: 'Protocol' },
  { value: 'LP Token', label: 'LP Token' },
  { value: 'Wrapped', label: 'Wrapped' },
  { value: 'AI', label: 'AI' },
];

// Tags for NFT / real-world-asset vaults, hidden on index vaults (fungible tokens only).
const NON_INDEX_TAGS = new Set([
  'NFT',
  'Real Estate',
  'Insurance',
  'Commodity',
  'Precious Metal',
  'Gem',
  'PFP',
  'Music',
  'Art',
  'Collectible',
]);
export const INDEX_VAULT_TAGS_OPTIONS = VAULT_TAGS_OPTIONS.filter(tag => !NON_INDEX_TAGS.has(tag.value));

export const VAULT_VALUE_METHOD_OPTIONS = [
  { name: 'lbe', label: 'Market / Floor Price' },
  { name: 'fixed', label: 'Fixed' },
];

export const TERMINATION_TYPE_OPTIONS = [
  { name: 'dao', label: 'DAO' },
  // { name: 'programmed', label: 'Programmed' },
];

export const socialLinkSchema = yup.object({
  name: yup.string().required('Name is required'),
  url: yup
    .string()
    .required('URL is required')
    .test('valid-social-url', 'Invalid URL', function validateSocialUrl(value) {
      if (!value) {
        return true;
      }

      const validation = validateSocialUrlForPlatform(value, this.parent.name);

      if (!validation.isValid) {
        return this.createError({ message: validation.error });
      }

      return true;
    }),
});

export const assetWhitelistItemSchema = yup.object({
  policyId: yup
    .string()
    .required('Policy ID is required')
    .test('valid-policy-id', 'Invalid Policy ID', function validatePolicyId(value) {
      if (!value) return true; // let .required() handle empty

      const isRobinHood = getNetwork() === 'robinhood';

      if (isRobinHood) {
        // EVM: contract address — 0x followed by 40 hex chars
        if (/^0x[0-9a-fA-F]{40}$/.test(value)) return true;
        return this.createError({ message: 'Contract address must be a 0x-prefixed 40-character hex string' });
      }

      // Cardano: policy ID — 56 hex chars (no prefix)
      if (/^[0-9a-fA-F]{56}$/.test(value)) return true;
      return this.createError({ message: 'Policy ID must be a 56-character hex string' });
    }),
  isVerified: yup
    .boolean()
    .nullable()
    .test('verified-or-evm', 'Only verified collections can be added to a vault', function validateVerified(value) {
      const isRobinHood = getNetwork() === 'robinhood';
      // EVM contracts don't go through the Cardano verification system
      if (isRobinHood) return true;
      if (value !== true) return this.createError({ message: 'Only verified collections can be added to a vault' });
      return true;
    }),
  countCapMin: yup.mixed().default(1),
  countCapMax: yup.mixed().default(1000),
  valuationMethod: yup.string().oneOf(['market', 'custom', 'lp_token_dynamic']).default('market'),
  customPriceAda: yup.number().when('valuationMethod', {
    is: 'custom',
    then: schema =>
      schema
        .required('Custom price is required when valuation method is custom')
        .positive('Custom price must be positive')
        .max(1000000, 'Custom price cannot exceed 1,000,000 ADA')
        .typeError('Custom price must be a valid number'),
    otherwise: schema => schema.nullable(),
  }),
});

export const assetWhitelistProposalItemSchema = assetWhitelistItemSchema.omit(['countCapMin', 'countCapMax']);

// Whitelist addresses follow the vault's chain: 0x addresses on Robinhood, bech32 on Cardano.
const whitelistAddressSchema = yup
  .string()
  .required('Wallet address is required')
  .test('chain-address', function (value) {
    if (!value) return true;
    if (getNetwork() === 'robinhood') {
      return /^0x[0-9a-fA-F]{40}$/.test(value.trim())
        ? true
        : this.createError({ message: 'Invalid EVM wallet address (0x + 40 hex characters)' });
    }
    if (value.length < 20) return this.createError({ message: 'Wallet address must be at least 20 characters' });
    return cardanoAddressRegex.test(value)
      ? true
      : this.createError({ message: 'Invalid Cardano wallet address format' });
  });

const acquirerWhitelistItemSchema = yup.object({ walletAddress: whitelistAddressSchema });

const contributorWhitelistItemSchema = yup.object({ walletAddress: whitelistAddressSchema });

export const vaultSchema = yup.object({
  // Step 1: Configure Vault
  name: yup
    .string()
    .min(3, 'Vault name must be at least 3 characters')
    .max(50, 'Vault name must be less than 50 characters')
    .test('name-impersonation', function (value) {
      const reason = getNetwork() === 'robinhood' ? nameImpersonationReason(value) : null;
      return reason ? this.createError({ message: reason }) : true;
    })
    .required('Vault name is required'),
  type: yup.string().required('Type is required'),
  preset: yup.string().required('Preset is required'),
  privacy: yup
    .string()
    .required('Privacy setting is required')
    .test('acquire-only-privacy', 'Acquire-only and index vaults can be public or private only', function (value) {
      const { isAcquireOnly, preset, vaultArchetype } = this.parent;
      const acquireOnly =
        !!isAcquireOnly || preset === 'acquire_only' || vaultArchetype === VAULT_ARCHETYPES.INDEX_WEIGHTED;
      return !(acquireOnly && value === 'semi-private');
    }),
  vaultTokenTicker: yup
    .string()
    .matches(/^[A-Za-z0-9]{1,9}$/, 'Ticker must be 1-9 letters or numbers')
    .test('ticker-impersonation', function (value) {
      const reason = getNetwork() === 'robinhood' ? tickerImpersonationReason(value) : null;
      return reason ? this.createError({ message: reason }) : true;
    })
    .nullable(),
  description: yup.string().max(500, 'Description must be less than 500 characters').optional(),
  tokenDescription: yup.string().max(300, 'Token description must be less than 300 characters').optional(),
  isExpandableAssetWhitelist: yup.boolean().optional().default(true),
  vaultImage: yup.string().required('Vault image is required'),
  socialLinks: yup.array().of(socialLinkSchema).default([]),
  tags: yup.array().of(yup.string()).default([]),

  // Step 2: Asset Contribution
  contributorWhitelist: yup
    .array()
    .of(contributorWhitelistItemSchema)
    .default([])
    .when('privacy', {
      is: 'semi-private',
      then: schema =>
        schema
          .max(100, 'Contributor whitelist can have a maximum of 100 items')
          .test(
            'semi-private-contributor-whitelist',
            'For Semi-private vaults, either Contributor Whitelist or Acquirer Whitelist must have at least 1 item, or change vault type to Public',
            function (value) {
              const { acquirerWhitelist } = this.parent;
              const hasContributorWhitelist = value && value.length > 0;
              const hasAcquirerWhitelist = acquirerWhitelist && acquirerWhitelist.length > 0;
              return hasContributorWhitelist || hasAcquirerWhitelist;
            }
          )
          .test(
            'combined-whitelist-limit',
            'Combined contributor and acquirer whitelist cannot exceed 100 unique addresses (currently ${uniqueCount})',
            function (value) {
              const { acquirerWhitelist } = this.parent;
              const contributorAddresses = (value || []).map(item => item.walletAddress?.toLowerCase()).filter(Boolean);
              const acquirerAddresses = (acquirerWhitelist || [])
                .map(item => item.walletAddress?.toLowerCase())
                .filter(Boolean);
              const uniqueAddresses = new Set([...contributorAddresses, ...acquirerAddresses]);
              const uniqueCount = uniqueAddresses.size;
              if (uniqueCount > 100) {
                return this.createError({
                  message: `Combined contributor and acquirer whitelist cannot exceed 100 unique addresses (currently ${uniqueCount})`,
                });
              }
              return true;
            }
          ),
      otherwise: schema =>
        schema.when(['privacy', 'valueMethod', 'vaultArchetype'], {
          // Index vaults are acquire-only: nobody contributes, so no contributor whitelist.
          is: (privacy, valueMethod, vaultArchetype) =>
            privacy === 'private' && valueMethod === 'lbe' && vaultArchetype !== VAULT_ARCHETYPES.INDEX_WEIGHTED,
          then: schema =>
            schema
              .min(1, 'Contributor whitelist must have at least 1 item')
              .max(100, 'Contributor whitelist can have a maximum of 100 items')
              .required('Contributor whitelist is required')
              .test(
                'combined-whitelist-limit',
                'Combined contributor and acquirer whitelist cannot exceed 100 unique addresses (currently ${uniqueCount})',
                function (value) {
                  const { acquirerWhitelist } = this.parent;
                  const contributorAddresses = (value || [])
                    .map(item => item.walletAddress?.toLowerCase())
                    .filter(Boolean);
                  const acquirerAddresses = (acquirerWhitelist || [])
                    .map(item => item.walletAddress?.toLowerCase())
                    .filter(Boolean);
                  const uniqueAddresses = new Set([...contributorAddresses, ...acquirerAddresses]);
                  const uniqueCount = uniqueAddresses.size;
                  if (uniqueCount > 100) {
                    return this.createError({
                      message: `Combined contributor and acquirer whitelist cannot exceed 100 unique addresses (currently ${uniqueCount})`,
                    });
                  }
                  return true;
                }
              ),
          otherwise: schema => schema.notRequired(),
        }),
    }),
  valueMethod: yup.string().required('Vault value method is required'),
  valuationCurrency: yup.string().when(['privacy', 'valueMethod'], {
    is: (privacy, valueMethod) => privacy === 'private' && valueMethod === 'fixed',
    then: schema => schema.required('Valuation currency is required'),
    otherwise: schema => schema.nullable(),
  }),
  valuationAmount: yup
    .number()
    .typeError('Valuation amount must be a number')
    .when(['privacy', 'valueMethod'], {
      is: (privacy, valueMethod) => privacy === 'private' && valueMethod === 'fixed',
      then: schema => schema.required('Valuation amount is required').positive('Must be a positive number'),
      otherwise: schema => schema.nullable(),
    }),
  contributionOpenWindowType: yup
    .string()
    .oneOf(['custom', 'upon-vault-launch'], 'Invalid contribution window type')
    .when('isAcquireOnly', {
      is: true,
      then: schema => schema.nullable().notRequired(),
      otherwise: schema => schema.required('Contribution window type is required'),
    }),
  contributionOpenWindowTime: yup
    .number()
    .typeError('Time is required')
    .when(['contributionOpenWindowType', 'isAcquireOnly'], {
      // Acquire-only vaults have no contribution window, whatever a stale draft carries.
      is: (type, isAcquireOnly) => type === 'custom' && !isAcquireOnly,
      then: schema => schema.required('Time is required for custom window type'),
      otherwise: schema => schema.nullable(),
    }),
  assetsWhitelist: yup
    .array()
    .default([])
    // Index vaults derive the whitelist from indexBasket, which has its own
    // validation; their form never shows these rows, so an error here would be
    // an unexplained step-1 failure.
    .when('vaultArchetype', {
      is: VAULT_ARCHETYPES.INDEX_WEIGHTED,
      then: () => yup.array().default([]),
    })
    .when('isAcquireOnly', {
      // Acquire-only vaults have no contributors: the whitelist is unused, or (index
      // vaults) derived from the basket, which `indexBasket` validates on the Acquire
      // step. Validating its items here flagged step 1 for a basket not yet filled in.
      is: true,
      then: schema => schema.notRequired(),
      otherwise: schema =>
        schema
          .of(assetWhitelistItemSchema)
          .required('Assets whitelist is required')
          .min(1, 'Assets whitelist must have at least 1 item')
          .test('whitelist-max', function whitelistMax(value) {
            // Mirrors l4va-api maxAssetsWhitelistFor: Robinhood = the new-vault basket cap, Cardano = 10.
            const max = getNetwork() === 'robinhood' ? getNewVaultBasketCap() : 10;
            return (value?.length ?? 0) <= max
              ? true
              : this.createError({ message: `Assets whitelist can have a maximum of ${max} items` });
          }),
    }),
  contributionDuration: yup
    .number()
    .typeError('Duration is required')
    .when('isAcquireOnly', {
      is: true,
      then: schema => schema.nullable().notRequired(),
      otherwise: schema =>
        schema
          .required('Duration is required')
          .test(specBoundsTest('contributionDuration', 'Contribution window', { unit: 'ms' })),
    }),
  vaultArchetype: yup.string().oneOf(Object.values(VAULT_ARCHETYPES)).default(VAULT_ARCHETYPES.STANDARD),
  indexBasket: yup
    .mixed()
    .nullable()
    .test('valid-index-basket', 'Invalid index basket', function validateBasket(value) {
      if (this.parent.vaultArchetype !== VAULT_ARCHETYPES.INDEX_WEIGHTED) return true;
      const problem = validateIndexBasket(value);
      return problem ? this.createError({ message: problem }) : true;
    }),
  isAcquireOnly: yup.boolean().default(false),
  minAcquireThreshold: yup
    .number()
    .typeError('Minimum threshold must be a number')
    .when('isAcquireOnly', {
      is: true,
      then: schema =>
        schema
          .nullable()
          .positive('Must be a positive number')
          .test('spec-required-minAcquireThreshold', 'Minimum raise is required', function requiredBySpec(value) {
            if (!isFieldRequired('minAcquireThreshold', this.parent)) return true;
            return value !== null && value !== undefined && !Number.isNaN(value);
          })
          // Robinhood ETH range from the API spec; Cardano thresholds are whole ADA, checked on submit.
          .test(
            specBoundsTest('minAcquireThreshold', 'Minimum acquire threshold', {
              unit: 'ETH',
              skipIf: () => getNetwork() !== 'robinhood',
            })
          ),
      otherwise: schema => schema.nullable().notRequired(),
    }),

  // Step 3: Acquire Window
  acquireWindowDuration: yup
    .number()
    .typeError('Acquire window duration is required')
    .when('tokensForAcquires', {
      is: value => hasNoAcquirePhase(value),
      then: schema => schema.nullable().notRequired(),
      otherwise: schema =>
        schema
          .required('Acquire window duration is required')
          .test(specBoundsTest('acquireWindowDuration', 'Acquire window', { unit: 'ms' })),
    }),
  acquireOpenWindowType: yup.string().when('tokensForAcquires', {
    is: value => hasNoAcquirePhase(value),
    then: schema => schema.nullable().notRequired(),
    otherwise: schema => schema.required('Acquire window type is required'),
  }),
  acquireOpenWindowTime: yup
    .mixed()
    .nullable()
    .when(['acquireOpenWindowType', 'tokensForAcquires'], {
      // The API rejects a custom open type without a time; catch it here instead of at launch.
      is: (type, tokensForAcquires) => type === 'custom' && !hasNoAcquirePhase(tokensForAcquires),
      then: schema =>
        schema
          .required('Acquire open time is required for a custom start')
          .test('acquire-open-future', 'Acquire launch date must be in the future', value => {
            const ms = typeof value === 'number' ? value : new Date(value).getTime();
            return Number.isFinite(ms) && ms > Date.now();
          }),
    }),
  acquirerWhitelist: yup
    .array()
    .of(acquirerWhitelistItemSchema)
    .default([])
    .when('privacy', {
      is: 'semi-private',
      then: schema =>
        schema
          .max(100, 'Acquirer whitelist can have a maximum of 100 items')
          .test(
            'semi-private-acquirer-whitelist',
            'For Semi-private vaults, either Contributor Whitelist or Acquirer Whitelist must have at least 1 item, or change vault type to Public',
            function (value) {
              const { contributorWhitelist } = this.parent;
              const hasContributorWhitelist = contributorWhitelist && contributorWhitelist.length > 0;
              const hasAcquirerWhitelist = value && value.length > 0;
              return hasContributorWhitelist || hasAcquirerWhitelist;
            }
          )
          .test(
            'combined-whitelist-limit',
            'Combined contributor and acquirer whitelist cannot exceed 100 unique addresses (currently ${uniqueCount})',
            function (value) {
              const { contributorWhitelist } = this.parent;
              const contributorAddresses = (contributorWhitelist || [])
                .map(item => item.walletAddress?.toLowerCase())
                .filter(Boolean);
              const acquirerAddresses = (value || []).map(item => item.walletAddress?.toLowerCase()).filter(Boolean);
              const uniqueAddresses = new Set([...contributorAddresses, ...acquirerAddresses]);
              const uniqueCount = uniqueAddresses.size;
              if (uniqueCount > 100) {
                return this.createError({
                  message: `Combined contributor and acquirer whitelist cannot exceed 100 unique addresses (currently ${uniqueCount})`,
                });
              }
              return true;
            }
          ),
      otherwise: schema =>
        schema.when('privacy', {
          is: 'private',
          then: schema =>
            schema
              .min(1, 'Acquirer whitelist must have at least 1 item')
              .max(100, 'Acquirer whitelist can have a maximum of 100 items')
              .required('Acquirer whitelist is required')
              .test(
                'combined-whitelist-limit',
                'Combined contributor and acquirer whitelist cannot exceed 100 unique addresses (currently ${uniqueCount})',
                function (value) {
                  const { contributorWhitelist } = this.parent;
                  const contributorAddresses = (contributorWhitelist || [])
                    .map(item => item.walletAddress?.toLowerCase())
                    .filter(Boolean);
                  const acquirerAddresses = (value || [])
                    .map(item => item.walletAddress?.toLowerCase())
                    .filter(Boolean);
                  const uniqueAddresses = new Set([...contributorAddresses, ...acquirerAddresses]);
                  const uniqueCount = uniqueAddresses.size;
                  if (uniqueCount > 100) {
                    return this.createError({
                      message: `Combined contributor and acquirer whitelist cannot exceed 100 unique addresses (currently ${uniqueCount})`,
                    });
                  }
                  return true;
                }
              ),
          otherwise: schema => schema.notRequired(),
        }),
    }),
  tokensForAcquires: yup
    .number()
    .typeError('Assets offered is required')
    .required('Assets offered is required')
    .max(100, 'Cannot exceed 100%'),
  acquireReserve: yup.number().typeError('Acquire reserve is required').required('Acquire reserve is required'),
  liquidityPoolContribution: yup
    .number()
    .typeError('Liquidity pool contribution is required')
    .required('Liquidity pool contribution is required')
    .max(100, 'Cannot exceed 100%')
    // Range comes from the API vault spec (Robinhood: 5–20%). With no acquire phase LP must be 0 instead.
    .test(
      specBoundsTest('liquidityPoolContribution', 'Liquidity pool contribution', {
        skipIf: parent => hasNoAcquirePhase(parent?.tokensForAcquires),
      })
    )
    .test(
      'no-lp-when-no-acquirers',
      'Liquidity pool contribution must be 0 when tokens for acquirers is 0',
      function (value) {
        const { tokensForAcquires } = this.parent;
        if (hasNoAcquirePhase(tokensForAcquires)) {
          return value === 0;
        }
        return true;
      }
    ),
  // Step 4: Governance
  ftTokenSupply: yup
    .number()
    .typeError('Token supply is required')
    .required('Token supply is required')
    .integer('Must be an integer')
    .min(MIN_SUPPLY, 'Must be greater than 1,000,000')
    .max(MAX_SUPPLY, 'Must be less than or equal to 1,000,000,000,000'),
  ftTokenImg: yup.string().required('Token image is required'),
  terminationType: yup.string().required('Termination type is required'),
  creationThreshold: yup
    .number()
    .typeError('Creation threshold is required')
    .required('Creation threshold is required')
    // Floor comes from the API vault spec (Robinhood 0.1%, Cardano 0.5%).
    .test(specBoundsTest('creationThreshold', 'Proposal threshold')),
  // startThreshold: yup.number().typeError('Start threshold is required').required('Start threshold is required'),
  cosigningThreshold: yup
    .number()
    .typeError('Vote Quorum Threshold is required')
    .required('Vote Quorum Threshold is required')
    .test(specBoundsTest('cosigningThreshold', 'Vote Quorum Threshold')),
  executionThreshold: yup
    .number()
    .typeError('Execution threshold is required')
    .required('Approval threshold is required')
    .test(specBoundsTest('executionThreshold', 'Approval threshold')),

  // Programmed specific fields
  timeElapsedIsEqualToTime: yup
    .number()
    .typeError('Time elapsed is required')
    .when('terminationType', {
      is: 'programmed',
      then: schema => schema.required('Time elapsed is required for programmed termination'),
      otherwise: schema => schema.nullable(),
    }),
  vaultAppreciation: yup
    .number()
    .typeError('Vault appreciation is required')
    .when('terminationType', {
      is: 'programmed',
      then: schema => schema.required('Vault appreciation is required for programmed termination'),
      otherwise: schema => schema.nullable(),
    }),
});

export const editUpcomingVaultSchema = yup.object({
  vaultTokenTicker: yup
    .string()
    .matches(/^[A-Za-z0-9]{1,9}$/, 'Ticker must be 1-9 letters or numbers')
    .test('ticker-impersonation', function (value) {
      const reason = getNetwork() === 'robinhood' ? tickerImpersonationReason(value) : null;
      return reason ? this.createError({ message: reason }) : true;
    })
    .required('Ticker is required'),
  vaultImage: yup.string().required('Vault image is required'),
  ftTokenImg: yup.string().required('Token image is required'),
  description: yup.string().max(500, 'Description must be less than 500 characters').optional().nullable(),
  tokenDescription: yup.string().max(300, 'Token description must be less than 300 characters').optional().nullable(),
  tokensForAcquires: yup
    .number()
    .typeError('Tokens for acquirers is required')
    .required('Tokens for acquirers is required')
    .min(0)
    .max(100, 'Cannot exceed 100%'),
  acquireReserve: yup
    .number()
    .typeError('Acquire reserve is required')
    .required('Acquire reserve is required')
    .min(0)
    .max(100, 'Cannot exceed 100%'),
  liquidityPoolContribution: yup
    .number()
    .typeError('Liquidity pool contribution is required')
    .required('Liquidity pool contribution is required')
    .min(0)
    .max(100, 'Cannot exceed 100%')
    // Range comes from the API vault spec (Robinhood: 5–20%). With no acquire phase LP must be 0 instead.
    .test(
      specBoundsTest('liquidityPoolContribution', 'Liquidity pool contribution', {
        skipIf: parent => hasNoAcquirePhase(parent?.tokensForAcquires),
      })
    )
    .test(
      'no-lp-when-no-acquirers',
      'Liquidity pool contribution must be 0 when tokens for acquirers is 0',
      function (value) {
        const { tokensForAcquires } = this.parent;
        if (Number(tokensForAcquires) === 0) return value === 0;
        return true;
      }
    ),
  creationThreshold: yup
    .number()
    .typeError('Creation threshold is required')
    .required('Creation threshold is required')
    // Floor comes from the API vault spec (Robinhood 0.1%, Cardano 0.5%).
    .test(specBoundsTest('creationThreshold', 'Proposal threshold'))
    .max(100, 'Cannot exceed 100%'),
  cosigningThreshold: yup
    .number()
    .typeError('Vote Quorum Threshold is required')
    .required('Vote Quorum Threshold is required')
    .test(specBoundsTest('cosigningThreshold', 'Vote Quorum Threshold'))
    .max(100, 'Cannot exceed 100%'),
  executionThreshold: yup
    .number()
    .typeError('Execution threshold is required')
    .required('Approval threshold is required')
    .test(specBoundsTest('executionThreshold', 'Approval threshold'))
    .max(100, 'Cannot exceed 100%'),
  socialLinks: yup.array().of(socialLinkSchema).default([]),
  tags: yup.array().of(yup.string()).default([]),
});

// Matches the shape LavaWhitelistWithCaps.addNewAsset() creates, so the asset
// table (header + row) is visible as soon as the create flow loads instead of
// showing only the "+" button until the user adds a row themselves.
export const createEmptyWhitelistAsset = () => ({
  policyId: '',
  assetName: '',
  name: '',
  count: 1,
  policyName: 'N/A',
  collectionName: null,
  isVerified: null,
  verificationPlatform: null,
  imageUrl: null,
  image: null,
  valuationMethod: 'market',
  customPriceAda: null,
  countCapMin: 1,
  countCapMax: 1000,
  uniqueId: Date.now() + Math.floor(Math.random() * 1000),
});

/**
 * Acquire window opens with no wait. For an acquire-only vault there is no
 * contribution window, so the API starts acquire when the vault launches.
 */
export const ACQUIRE_OPENS_ON_LAUNCH = 'upon-asset-window-closing';

export const initialVaultState = {
  // Step 1: Configure Vault
  name: '',
  type: 'cnt',
  preset: 'simple',
  preset_id: null,
  privacy: 'public',
  vaultTokenTicker: '',
  description: '',
  tokenDescription: '',
  isExpandableAssetWhitelist: true,
  vaultImage: '',
  socialLinks: [],
  tags: [],

  // Step 2: Asset Contribution
  contributorWhitelist: [],
  valueMethod: 'lbe',
  contributionOpenWindowType: 'upon-vault-launch',
  contributionOpenWindowTime: null,
  contributionDuration: null, // set from the API spec minimum in getInitialVaultState
  assetsWhitelist: [createEmptyWhitelistAsset()],
  valuationCurrency: 'ADA',
  valuationAmount: null,

  // Step 3: Acquire Window
  acquireWindowDuration: null, // 48 hours, or the spec minimum if higher: see getInitialVaultState
  acquireOpenWindowType: 'upon-asset-window-closing',
  acquireOpenWindowTime: null,
  acquirerWhitelist: [],
  tokensForAcquires: null,
  acquireReserve: null,
  liquidityPoolContribution: null,
  isAcquireOnly: false,
  vaultArchetype: VAULT_ARCHETYPES.STANDARD,
  indexBasket: emptyIndexBasket(),
  minAcquireThreshold: null, // in ADA (converted to lovelace before API call) on Cardano, in ETH as-is on Robinhood
  allowAcquireExpansion: false,

  // Step 4: Governance
  ftTokenSupply: MIN_SUPPLY,
  ftTokenImg: '',
  terminationType: 'dao',
  // DAO specific fields
  creationThreshold: 0.1,
  // startThreshold: null,
  voteThreshold: 0,
  executionThreshold: 51,
  cosigningThreshold: 33,
  // Programmed specific fields
  timeElapsedIsEqualToTime: null,
  vaultAppreciation: null,
};

// Robinhood launch spec: acquire expansion is on by default (creator can turn it off).
export const getInitialVaultState = () => ({
  ...initialVaultState,
  // Defaults come from the API vault spec (per chain, with config overrides), same as the AI.
  allowAcquireExpansion: getFieldDefault('allowAcquireExpansion', false),
  contributionDuration: fieldMin('contributionDuration'),
  // Spec default when the API sets one (staging's short window); otherwise 48 hours within the bounds.
  acquireWindowDuration: getFieldDefault(
    'acquireWindowDuration',
    Math.max(fieldMin('acquireWindowDuration') ?? 0, 172800000)
  ),
  // API vault spec default (Robinhood 10%); keeps the AI and the form starting from a valid value.
  liquidityPoolContribution: getFieldDefault('liquidityPoolContribution', initialVaultState.liquidityPoolContribution),
});

export const stepFields = {
  1: [
    'name',
    'type',
    'preset',
    'privacy',
    'vaultTokenTicker',
    'description',
    'tokenDescription',
    'vaultImage',
    'ftTokenImg',
    'socialLinks',
    'tags',
    'assetsWhitelist',
    'contributorWhitelist',
    'acquirerWhitelist',
    'allowAcquireExpansion',
    'vaultArchetype',
  ],
  2: [
    'valueMethod',
    'contributionDuration',
    'contributionOpenWindowType',
    'contributionOpenWindowTime',
    'valuationCurrency',
    'valuationAmount',
  ],
  3: [
    'acquireWindowDuration',
    'acquireOpenWindowType',
    'acquireOpenWindowTime',
    'tokensForAcquires',
    'acquireReserve',
    'liquidityPoolContribution',
    'indexBasket',
  ],
  4: ['ftTokenSupply', 'terminationType', 'creationThreshold', 'cosigningThreshold', 'executionThreshold'],
  5: [],
};

export const PRIVACY_HINT = `Public Vault HH: Public vaults allow anyone to contribute assets and acquire Vault Tokens.\n
Private Vault HH: Private vaults allow contribution only by the creator and/or whitelisted wallets, and Vault Tokens can only be acquired by whitelisted wallets.\n
Semi-private Vault HH: Semi-private vaults can be configured to allow public or private whitelisted access for users to contribute assets and/or acquire Vault Tokens.
`;

// EVM chains only support public vaults for now, so the hint must not describe options the user can't pick.
export const ACQUIRE_ONLY_PRIVACY_HINT = `Public Vault HH: Anyone can acquire Vault Tokens.\n
Private Vault HH: Only wallets on the acquirer whitelist can acquire Vault Tokens.
`;

export const VALUE_METHOD_HINT = `Market / Floor Price: Vault value for reserve % purposes set equal to aggregated price of all assets in the vault at end of the Contribution Window.\n
Fixed: Vault value for reserve % purposes set as fixed amount.
`;

export const getReserveHint = currencyLabel =>
  `The percentage (%) threshold that must be surpassed for the vault to lock, equal to the total amount of ${currencyLabel} sent by Acquirers divided by the Vault Value. (Example: if the Reserve (%) is set at 80%, the Vault Market Value is = 10,000 ${currencyLabel}, and ${currencyLabel} sent by Acquirers is = 7,999 ${currencyLabel} at the end of the Acquire Window, then the vault will NOT lock and all users will be refunded.)`;

export const getLiquidityPoolContributionHint =
  currencyLabel => `Input determines the amount of ${currencyLabel} and Vault Tokens sent to the initial Liquidity Pool.
Note: The net tokens and ${currencyLabel} received by Contributors and tokens received by Acquirers is calculated as the net of tokens available after the Liquidity Pool (LP) Contribution tokens and ${currencyLabel} are sent.`;

export const ASSET_WHITE_LIST = {
  f61a534fd4484b4b58d5ff18cb77cfc9e74ad084a18c0409321c811a: {
    imgUrl: '/assets/white-list/snake.webp',
    assetName: 'Snake',
  },
  ed8145e0a4b8b54967e8f7700a5ee660196533ded8a55db620cc6a37: {
    imgUrl: '/assets/white-list/chaddy.webp',
    assetName: 'Chaddy',
  },
  fd948c7248ecef7654f77a0264a188dccc76bae5b73415fc51824cf3: {
    imgUrl: '/assets/white-list/berry.webp',
    assetName: 'Berry',
  },
  add6529cc60380af5d51566e32925287b5b04328332652ccac8de0a9: {
    imgUrl: '/assets/white-list/o.webp',
    assetName: 'O',
  },
  '755457ffd6fffe7b20b384d002be85b54a0b3820181f19c5f9032c2e': {
    imgUrl: '/assets/white-list/pxlz.webp',
    assetName: 'Pxlz',
  },
  '4e529151fe66164ebcf52f81033eb0ec55cc012cb6c436104b30fa36': {
    imgUrl: '/assets/white-list/goats.webp',
    assetName: 'Goats',
  },
  '0b89a746fd2d859e0b898544487c17d9ac94b187ea4c74fd0bfbab16': {
    imgUrl: '/assets/white-list/diamond.webp',
    assetName: 'Diamond',
  },
  '436ca2e51fa2887fa306e8f6aa0c8bda313dd5882202e21ae2972ac8': {
    imgUrl: '/assets/white-list/gold.webp',
    assetName: 'GOLD',
  },
  '0d27d4483fc9e684193466d11bc6d90a0ff1ab10a12725462197188a': {
    imgUrl: '/assets/white-list/slvr.webp',
    assetName: 'SLVR',
  },
  '53173a3d7ae0a0015163cc55f9f1c300c7eab74da26ed9af8c052646': {
    imgUrl: '/assets/white-list/insurance.webp',
    assetName: 'Insurance Asset',
  },
  '91918871f0baf335d32be00af3f0604a324b2e0728d8623c0d6e2601': {
    imgUrl: '/assets/white-list/real-estate.webp',
    assetName: 'Real Estate Equity',
  },
};

// Browse tabs shared by the home page and /vaults. Upcoming + expansion fold into Acquire,
// locked into All; finer status filters live in the Filters modal. Contribute is Cardano-only.
export const BROWSE_VAULT_TABS = [
  { id: 'all', label: 'All', filter: 'all' },
  { id: 'contribution', label: 'Contribute', filter: 'contribution' },
  { id: 'acquire', label: 'Acquire', filter: 'acquiring' },
  { id: 'govern', label: 'Govern', filter: 'govern' },
  { id: 'terminated', label: 'Terminated', filter: 'terminated' },
];
