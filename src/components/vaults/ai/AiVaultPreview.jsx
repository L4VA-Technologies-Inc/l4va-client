import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { addMilliseconds } from 'date-fns';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  ListChecks,
  Loader2,
  Lock,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Upload,
} from 'lucide-react';

import {
  conditionallyRequiredFields,
  fieldMax,
  fieldMin,
  getFieldLabel,
  getHintForLabel,
  isFieldDisabled,
  isFieldRequired,
} from '@/components/vaults/constants/vaultSpecBounds';
import { Chip } from '@/components/shared/Chip';
import { HoverHelp } from '@/components/shared/HoverHelp';
import { SocialPlatformIcon } from '@/components/shared/SocialPlatformIcon';
import { LavaDatePicker } from '@/components/shared/LavaDatePicker';
import { LavaIntervalPicker } from '@/components/shared/LavaIntervalPicker';
import PrimaryButton from '@/components/shared/PrimaryButton';
import SecondaryButton from '@/components/shared/SecondaryButton';
import {
  ACQUIRE_OPENS_ON_LAUNCH,
  MIN_SUPPLY,
  MAX_SUPPLY,
  TERMINATION_TYPE_OPTIONS,
  VAULT_PRIVACY_OPTIONS,
  VAULT_PRIVACY_TYPES,
  VAULT_TAGS_OPTIONS,
  INDEX_VAULT_TAGS_OPTIONS,
  VAULT_VALUE_METHOD_OPTIONS,
  vaultSchema,
} from '@/components/vaults/constants/vaults.constants';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useModalControls } from '@/lib/modals/modal.context';
import { useNetwork } from '@/hooks/useNetwork';
import { useNewVaultBasketCap } from '@/hooks/useBasketAssetCap';
import { useNativePrices } from '@/services/api/queries';
import { isImeComposing } from '@/utils/keyboard';
import { useSyncedBasketRoutes } from '@/components/vaults/index/IndexBasketEditor';
import {
  MAX_EVM_THRESHOLD_ETH,
  MIN_EVM_THRESHOLD_ETH,
  usdToEthThreshold,
} from '@/components/vaults/utils/vaults.utils';
import {
  formatBps,
  friendlyRouteReason,
  validateIndexBasket,
  VAULT_ARCHETYPES,
} from '@/components/vaults/index/indexVault.utils';

const percent = value => (value === null || value === undefined ? '—' : `${value}%`);
const isEmptyValue = value =>
  value === null || value === undefined || value === '' || (Array.isArray(value) && !value.length);

const CONTRIBUTION_OPENS_OPTIONS = [
  { value: 'upon-vault-launch', label: 'Upon vault launch' },
  { value: 'custom', label: 'Custom date' },
];

const ACQUIRE_OPENS_OPTIONS = [
  { value: 'upon-asset-window-closing', label: 'Upon contribution closing' },
  { value: 'custom', label: 'Custom date' },
];

// Acquire-only vaults have no contribution window, so "upon closing" is the launch itself.
const ACQUIRE_ONLY_OPENS_OPTIONS = [
  { value: ACQUIRE_OPENS_ON_LAUNCH, label: 'Upon vault launch' },
  { value: 'custom', label: 'Custom date' },
];

const YES_NO_OPTIONS = [
  { value: true, label: 'Yes' },
  { value: false, label: 'No' },
];

// The fields that actually gate launch — used only to compute the completion header, never the
// launch button itself (that stays on the full schema via vaultSchema.isValidSync).
const BASE_REQUIRED_KEYS = [
  'name',
  'vaultImage',
  'privacy',
  'valueMethod',
  'ftTokenSupply',
  'terminationType',
  'creationThreshold',
  'cosigningThreshold',
  'executionThreshold',
  'tokensForAcquires',
  'acquireReserve',
  'liquidityPoolContribution',
];

const SECTIONS = [
  {
    id: 'identity',
    label: 'Identity',
    fields: ['name', 'vaultTokenTicker', 'description', 'tokenDescription', 'tags', 'socialLinks', 'vaultImage'],
  },
  {
    id: 'assets',
    label: 'Assets',
    fields: [
      'assetsWhitelist',
      'contributorWhitelist',
      'acquirerWhitelist',
      'acquireReserve',
      'isAcquireOnly',
      'allowAcquireExpansion',
    ],
  },
  {
    id: 'launch',
    label: 'Launch',
    fields: [
      'privacy',
      'valueMethod',
      'contributionDuration',
      'contributionOpenWindowType',
      'acquireWindowDuration',
      'acquireOpenWindowType',
      'minAcquireThreshold',
    ],
  },
  {
    id: 'tokenomics',
    label: 'Tokenomics',
    fields: ['ftTokenSupply', 'tokensForAcquires', 'liquidityPoolContribution'],
  },
  {
    id: 'governance',
    label: 'Governance',
    fields: ['creationThreshold', 'cosigningThreshold', 'executionThreshold', 'terminationType'],
  },
];

const EditableRow = ({
  label,
  value,
  displayValue,
  isAiSet,
  isChanged,
  isEmptyAction,
  actionLabel,
  onAction,
  onCommit,
  multiline = false,
  maxLength,
  sanitize,
  suffix,
  placeholder = 'Type here',
}) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value ?? '');
  const inputRef = useRef(null);

  useEffect(() => {
    if (!editing) setDraft(value ?? '');
  }, [editing, value]);

  useEffect(() => {
    if (!editing) return undefined;
    const node = inputRef.current;
    if (!node) return undefined;
    node.focus();
    if (typeof node.setSelectionRange === 'function') {
      const length = node.value.length;
      node.setSelectionRange(length, length);
    }
    return undefined;
  }, [editing]);

  const commit = () => {
    setEditing(false);
    const next = (draft ?? '').trim();
    if (next === (value ?? '').trim()) return;
    onCommit(next);
  };

  const cancel = () => {
    setDraft(value ?? '');
    setEditing(false);
  };

  const handleChange = event => {
    const next = sanitize ? sanitize(event.target.value) : event.target.value;
    setDraft(next);
  };

  const handleKeyDown = event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      cancel();
      return;
    }
    if (event.key === 'Enter' && (!multiline || event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      if (isImeComposing(event)) return;
      commit();
    }
  };

  const fieldClassName =
    'w-full min-w-0 bg-transparent text-right text-sm text-white caret-orange-400 outline-none border-b border-orange-400/70 py-0.5 transition-[border-color] duration-150 placeholder:text-dark-100';

  return (
    <div
      className={`group flex items-start justify-between gap-4 py-2.5 border-b border-steel-800/70 last:border-b-0 rounded-md px-2 -mx-2 transition-colors duration-700 ${isChanged ? 'bg-orange-500/15' : ''}`}
    >
      <FieldLabel className="pt-0.5" label={label} />
      {editing ? (
        <div className="min-w-0 flex-1">
          {multiline ? (
            <textarea
              ref={inputRef}
              className={`${fieldClassName} min-h-[4.5rem] resize-none leading-5`}
              maxLength={maxLength}
              placeholder={placeholder}
              rows={3}
              value={draft}
              onBlur={commit}
              onChange={handleChange}
              onKeyDown={handleKeyDown}
            />
          ) : (
            <div className="relative">
              <input
                ref={inputRef}
                className={`${fieldClassName} ${suffix ? (String(suffix).length > 1 ? 'pr-12' : 'pr-5') : ''}`}
                maxLength={maxLength}
                placeholder={placeholder}
                type="text"
                value={draft}
                onBlur={commit}
                onChange={handleChange}
                onKeyDown={handleKeyDown}
              />
              {suffix ? (
                <span className="pointer-events-none absolute right-0 top-0.5 text-sm text-dark-100">{suffix}</span>
              ) : null}
            </div>
          )}
        </div>
      ) : (
        <div className="flex min-w-0 flex-1 items-start justify-end gap-2">
          <button
            className="min-w-0 text-right text-sm text-white break-words transition-[color,transform] duration-150 ease-out hover:text-orange-200 active:scale-[0.99]"
            title="Click to edit"
            type="button"
            onClick={() => setEditing(true)}
          >
            {displayValue || <span className="text-dark-100">Not set</span>}
          </button>
          {isEmptyAction && actionLabel ? (
            <button
              className="shrink-0 text-sm font-medium text-orange-300 underline decoration-orange-500/40 underline-offset-2 transition-[color,transform] duration-150 ease-out hover:text-orange-200 active:scale-[0.97]"
              type="button"
              onClick={onAction}
            >
              {actionLabel}
            </button>
          ) : isAiSet ? (
            <span
              className="flex shrink-0 items-center pt-1 opacity-40 transition-opacity duration-150 group-hover:opacity-100"
              title="AI suggested this value — click to change it, or ask the assistant"
            >
              <Sparkles className="h-3 w-3 text-orange-400/80" />
            </span>
          ) : null}
        </div>
      )}
    </div>
  );
};

// Helpful hints for terms unique to L4VA, shown on hover next to the field label.
const TERM_HINTS = {
  'Acquire duration':
    'How long the acquire window stays open. Acquirers send ETH during this window and receive vault tokens when it closes.',
  'Acquire opens': 'When the acquire window starts. Acquire-only vaults open the moment the vault launches.',
  'Acquire launch date': 'The date and time the acquire window opens.',
  'Acquisitions only': 'The vault raises ETH from acquirers only; there is no asset contribution phase.',
  'Acquire expansion':
    'Holders can later vote to reopen the vault for new ETH in exchange for newly minted vault tokens.',
  'Reserve %': 'Share of the ETH raised that stays in the vault. Fixed at 100% for acquire vaults.',
  'Reserve amount':
    'Minimum the acquire window must raise, entered in USD and stored in ETH at the current price. If less is raised, the vault fails and every acquirer is refunded.',
  'Min acquire':
    'Minimum ETH the acquire window must raise. If less is raised, the vault fails and every acquirer is refunded.',
  'For acquirers': 'Share of vault tokens that goes to acquirers. Fixed at 100% for acquire vaults.',
  'LP contribution':
    'Share of vault tokens and ETH used to seed a liquidity pool when the vault locks. 0% means no pool.',
  'Proposal threshold': 'Share of vault tokens a holder needs to create a governance proposal.',
  Quorum: 'Share of all vault tokens that must vote for a proposal to count.',
  Approval: 'Share of the votes cast that must be "yes" for a proposal to pass.',
  Termination: 'How the vault can be wound down. DAO: holders vote to terminate.',
  'Token supply': 'Total number of vault tokens minted.',
};

const FieldLabel = ({ label, hint, className = '' }) => {
  // The API spec's hint is the source (the assistant reads the same text); TERM_HINTS covers loading.
  const text = hint ?? getHintForLabel(label) ?? TERM_HINTS[label];
  return (
    <span
      className={`flex shrink-0 items-center gap-1 text-xs uppercase tracking-wide text-dark-100 font-russo ${className}`}
    >
      {label}
      {text && <HoverHelp hint={text} />}
    </span>
  );
};

const compactControlClass =
  'inline-flex h-7 items-center justify-center gap-1 rounded-md border border-steel-750 bg-steel-850 px-2 text-xs leading-none text-white';

const FieldShell = ({ label, hint, isAiSet, isChanged, children }) => (
  <div
    className={`group flex items-center justify-between gap-3 py-2 border-b border-steel-800/70 last:border-b-0 rounded-md px-2 -mx-2 transition-colors duration-700 ${isChanged ? 'bg-orange-500/15' : ''}`}
  >
    <FieldLabel hint={hint} label={label} />
    <div className="flex min-w-0 flex-1 items-center justify-end gap-1.5">
      {children}
      {isAiSet && (
        <span
          className="flex shrink-0 items-center opacity-40 transition-opacity duration-150 group-hover:opacity-100"
          title="AI suggested this value — click to change it, or ask the assistant"
        >
          <Sparkles className="h-3 w-3 text-orange-400/80" />
        </span>
      )}
    </div>
  </div>
);

const SelectRow = ({ label, value, options, isAiSet, isChanged, onCommit }) => {
  const [open, setOpen] = useState(false);
  const selected = options.find(option => option.value === value);

  return (
    <FieldShell isAiSet={isAiSet} isChanged={isChanged} label={label}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            className={`${compactControlClass} max-w-full transition-[color,transform] duration-150 ease-out hover:text-orange-200 active:scale-[0.99]`}
            type="button"
          >
            <span className="min-w-0 truncate">
              {selected?.label || <span className="text-dark-100">Not set</span>}
            </span>
            <ChevronDown
              className={`h-3 w-3 shrink-0 text-dark-100 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
            />
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="end"
          className="z-50 min-w-[200px] border-steel-750 bg-steel-850 p-1 shadow-xl"
          sideOffset={6}
        >
          {options.map(option => (
            <button
              key={String(option.value)}
              className={`flex w-full rounded-md px-3 py-2 text-left text-sm transition-colors duration-100 ${
                option.value === value ? 'text-orange-300' : 'text-white hover:bg-white/5'
              }`}
              type="button"
              onClick={() => {
                onCommit(option.value);
                setOpen(false);
              }}
            >
              {option.label}
            </button>
          ))}
        </PopoverContent>
      </Popover>
    </FieldShell>
  );
};

const DurationRow = ({ label, value, isAiSet, isChanged, minMs, maxMs, onCommit }) => (
  <FieldShell isAiSet={isAiSet} isChanged={isChanged} label={label}>
    <div className="w-auto [&_div]:mt-0 [&_button]:h-7 [&_button]:min-h-7 [&_button]:w-auto [&_button]:justify-center [&_button]:px-2 [&_button]:py-0 [&_button]:text-xs [&_span]:text-xs [&_svg]:mr-1 [&_svg]:h-3 [&_svg]:w-3">
      <LavaIntervalPicker margin={0} maxMs={maxMs} minMs={minMs} value={value} variant="steel" onChange={onCommit} />
    </div>
  </FieldShell>
);

/** A value fixed for this launch: shown, not editable, with the reason on hover. */
const LockedRow = ({ label, value, hint }) => (
  <FieldShell hint={hint} label={label}>
    <span className="flex items-center gap-1.5 text-sm text-white">
      {value}
      <Lock className="h-3 w-3 text-dark-100" />
    </span>
  </FieldShell>
);

const formatUsd = value => value.toLocaleString('en-US', { maximumFractionDigits: 2 });

const imageFileName = url => {
  try {
    return decodeURIComponent(new URL(url).pathname.split('/').pop() || 'image');
  } catch {
    return 'image';
  }
};

const DateRow = ({ label, value, isAiSet, isChanged, minDate, onCommit }) => (
  <div
    className={`rounded-md px-2 -mx-2 py-2.5 border-b border-steel-800/70 last:border-b-0 transition-colors duration-700 ${isChanged ? 'bg-orange-500/15' : ''}`}
  >
    <div className="flex items-center justify-between gap-2">
      <FieldLabel label={label} />
      {isAiSet && (
        <span
          className="flex shrink-0 items-center opacity-40 transition-opacity duration-150 group-hover:opacity-100"
          title="AI suggested this value — click to change it, or ask the assistant"
        >
          <Sparkles className="h-3 w-3 text-orange-400/80" />
        </span>
      )}
    </div>
    <div className="mt-2 w-full min-w-0 [&_button]:h-auto [&_button]:min-h-10 [&_button]:min-w-0 [&_button]:shrink [&_button]:whitespace-normal">
      <LavaDatePicker minDate={minDate} value={value} variant="steel" onChange={onCommit} />
    </div>
  </div>
);

// Same lists as the manual form: index vaults hold fungible tokens, so NFT/RWA-type tags are excluded.
const TagsRow = ({
  value = [],
  options = VAULT_TAGS_OPTIONS,
  isAiSet,
  isChanged,
  isEmptyAction,
  onAction,
  onCommit,
}) => {
  const [open, setOpen] = useState(false);
  const selected = value || [];
  const available = options.filter(option => !selected.includes(option.value));

  return (
    <FieldShell isAiSet={isAiSet} isChanged={isChanged} label="Tags">
      <div className="flex min-w-0 flex-1 flex-col items-end gap-2">
        {selected.length > 0 && (
          <div className="flex flex-wrap justify-end gap-1.5">
            {selected.map(tag => {
              const option = VAULT_TAGS_OPTIONS.find(item => item.value === tag);
              return (
                <Chip
                  key={tag}
                  label={option?.label || tag}
                  selected
                  size="sm"
                  value={tag}
                  variant="removable"
                  onRemove={next => onCommit(selected.filter(item => item !== next))}
                />
              );
            })}
          </div>
        )}
        <div className="flex items-center gap-2">
          {available.length > 0 && (
            <Popover open={open} onOpenChange={setOpen}>
              <PopoverTrigger asChild>
                <button
                  className="flex items-center gap-1 text-sm font-medium text-orange-300 underline decoration-orange-500/40 underline-offset-2 transition-[color,transform] duration-150 ease-out hover:text-orange-200 active:scale-[0.97]"
                  type="button"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add tag
                </button>
              </PopoverTrigger>
              <PopoverContent
                align="end"
                className="z-50 max-h-64 min-w-[200px] overflow-y-auto border-steel-750 bg-steel-850 p-1 shadow-xl"
                sideOffset={6}
              >
                {available.map(option => (
                  <button
                    key={option.value}
                    className="flex w-full rounded-md px-3 py-2 text-left text-sm text-white transition-colors duration-100 hover:bg-white/5"
                    type="button"
                    onClick={() => {
                      onCommit([...selected, option.value]);
                      setOpen(false);
                    }}
                  >
                    {option.label}
                  </button>
                ))}
              </PopoverContent>
            </Popover>
          )}
          {isEmptyAction && onAction ? (
            <button
              className="text-sm font-medium text-orange-300 underline decoration-orange-500/40 underline-offset-2 transition-[color,transform] duration-150 ease-out hover:text-orange-200 active:scale-[0.97]"
              type="button"
              onClick={onAction}
            >
              Generate
            </button>
          ) : null}
        </div>
      </div>
    </FieldShell>
  );
};

const IDENTITY_FIELDS = [
  { key: 'name', label: 'name' },
  { key: 'vaultTokenTicker', label: 'ticker' },
  { key: 'description', label: 'description' },
  { key: 'tokenDescription', label: 'token description' },
  { key: 'tags', label: 'tags' },
];

const displayLinkUrl = url =>
  String(url)
    .replace(/^https?:\/\/(www\.)?/i, '')
    .replace(/\/$/, '');

const SocialLinksRow = ({ links = [], onManage }) => (
  <FieldShell label="Social links">
    <div className="flex min-w-0 flex-1 flex-col items-end gap-2">
      {links.length > 0 && (
        <div className="flex max-w-full flex-wrap justify-end gap-1.5">
          {links.map((link, index) => (
            <a
              key={link.id ?? `${link.url}-${index}`}
              className="flex min-w-0 max-w-full items-center gap-1.5 rounded-full border border-steel-750 bg-steel-850 py-1 pl-2 pr-3 text-sm text-white transition-colors duration-150 hover:border-steel-600"
              href={link.url}
              rel="noopener noreferrer"
              target="_blank"
              title={link.url}
            >
              <SocialPlatformIcon className="h-3.5 w-3.5 shrink-0 text-dark-100" platformId={link.name} />
              <span className="truncate">{displayLinkUrl(link.url)}</span>
            </a>
          ))}
        </div>
      )}
      <button
        className="flex items-center gap-1 text-sm font-medium text-orange-300 underline decoration-orange-500/40 underline-offset-2 transition-[color,transform] duration-150 ease-out hover:text-orange-200 active:scale-[0.97]"
        type="button"
        onClick={onManage}
      >
        {links.length > 0 ? (
          'Edit links'
        ) : (
          <>
            <Plus className="h-3.5 w-3.5" />
            Add link
          </>
        )}
      </button>
    </div>
  </FieldShell>
);

const ManageList = ({ label, count, max, emptyHint, names = [], onManage, manageLabel }) => (
  <div className="border-b border-steel-800/70 pb-3 last:border-b-0">
    <div className="flex items-center justify-between">
      <span className="text-sm text-dark-100">{label}</span>
      <span className="text-sm text-dark-100">
        {count}
        {max ? `/${max}` : ''}
      </span>
    </div>
    {names.length > 0 ? (
      <ul className="mt-3 space-y-2">
        {names.slice(0, 5).map((name, index) => (
          <li key={`${name}-${index}`} className="truncate text-sm text-white">
            {name}
          </li>
        ))}
        {names.length > 5 ? <li className="text-sm text-dark-100">+{names.length - 5} more</li> : null}
      </ul>
    ) : (
      <p className="mt-1 text-sm text-dark-100">{emptyHint}</p>
    )}
    <SecondaryButton className="mt-3 w-full" onClick={onManage}>
      <ListChecks className="h-4 w-4" />
      {manageLabel}
    </SecondaryButton>
  </div>
);

const filledWallets = list => (list || []).filter(item => item?.walletAddress);

const Section = ({ id, label, isOpen, onToggle, children }) => (
  <div className="border-b border-steel-800 last:border-b-0">
    <button
      className="flex w-full items-center justify-between py-3 text-left transition-colors duration-150 hover:text-white"
      type="button"
      onClick={() => onToggle(id)}
    >
      <span className="text-xs uppercase tracking-wide text-dark-100 font-russo">{label}</span>
      <ChevronDown
        className={`h-4 w-4 text-dark-100 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
      />
    </button>
    <AnimatePresence initial={false}>
      {isOpen && (
        <motion.div
          animate={{ height: 'auto', opacity: 1 }}
          className="overflow-hidden"
          exit={{ height: 0, opacity: 0 }}
          initial={{ height: 0, opacity: 0 }}
          transition={{ type: 'spring', bounce: 0, duration: 0.3 }}
        >
          <div className="pb-3">{children}</div>
        </motion.div>
      )}
    </AnimatePresence>
  </div>
);

/** Route check result for one basket token, as the basket editor stored it. */
const BasketRouteIcon = ({ target }) => {
  const status = target.routeStatus;
  if (!status) return null;
  if (status === 'checking') {
    return <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-dark-100" aria-label="Checking Uniswap route" />;
  }
  if (status === 'ok') {
    return <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-green-500" aria-label="Tradable on Uniswap" />;
  }
  const label =
    status === 'unavailable'
      ? "Couldn't check the Uniswap route"
      : `${status === 'illiquid' ? 'Too illiquid' : "Can't be traded on Uniswap"}${target.routeReason ? `: ${friendlyRouteReason(target.routeReason)}` : ''}`;
  return (
    <span title={label} className="flex shrink-0 items-center gap-1 text-xs text-red-400">
      <AlertTriangle className="h-3.5 w-3.5" />
      {status === 'unavailable' ? 'check failed' : status === 'illiquid' ? 'illiquid' : 'no route'}
    </span>
  );
};

export const AiVaultPreview = ({
  isSheet = false,
  vault,
  aiFields = [],
  missingFields = [],
  tickerConflict = null,
  onLaunch,
  isLaunching,
  onReset,
  onSaveDraft,
  isSavingDraft = false,
  onUpdateVault,
  onSendMessage,
  onGenerateImageRequest,
  onUploadImage,
  isUploadingImage = false,
}) => {
  const imageInputRef = useRef(null);
  const { isRobinHood } = useNetwork();
  const { openModal } = useModalControls();
  const { data: nativePrices } = useNativePrices();
  const previousVault = useRef(vault);
  const [changedFields, setChangedFields] = useState(() => new Set());
  const [openSections, setOpenSections] = useState(() => {
    const firstIncomplete = SECTIONS.find(section => section.fields.some(field => missingFields.includes(field)));
    // Launch timing is what most often trips a launch, so it is always shown open.
    return new Set([firstIncomplete?.id ?? SECTIONS[0].id, 'launch']);
  });

  useEffect(() => {
    const prev = previousVault.current;
    const next = new Set();
    Object.keys(vault || {}).forEach(key => {
      if (JSON.stringify(prev?.[key]) !== JSON.stringify(vault?.[key])) {
        next.add(key);
      }
    });
    previousVault.current = vault;
    if (!next.size) return undefined;
    setChangedFields(next);

    // Surface exactly what the AI just touched, so the user never has to go hunting for it.
    const touchedSections = SECTIONS.filter(section => section.fields.some(field => next.has(field))).map(
      section => section.id
    );
    if (touchedSections.length) {
      setOpenSections(prevOpen => new Set([...prevOpen, ...touchedSections]));
    }

    const timeout = setTimeout(() => setChangedFields(new Set()), 1000);
    return () => clearTimeout(timeout);
  }, [vault]);

  const toggleSection = id => {
    setOpenSections(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const isAiSet = field => aiFields.includes(field);
  const isChanged = field => changedFields.has(field);
  // Mirrors the manual form's own gate (same schema powers "Confirm & launch" there) instead of
  // trusting the assistant's self-reported status, which can lag behind an already-valid draft.
  // A ticker another vault holds passes the schema but is rejected at creation, so it gates launch too.
  const canOpenInForm = vaultSchema.isValidSync(vault) && !tickerConflict;
  const whitelistAssets = (vault.assetsWhitelist || []).filter(item => item?.policyId);
  const whitelistCount = whitelistAssets.length;
  // Robinhood: the whitelist shares the basket cap (termination slots minus native ETH).
  const basketCap = useNewVaultBasketCap();
  const maxWhitelist = isRobinHood ? basketCap : 10;
  // An index vault has no whitelist to curate: its "assets" are the basket it
  // buys, which the assistant cannot invent and the user picks here.
  const isIndexVault = vault.vaultArchetype === VAULT_ARCHETYPES.INDEX_WEIGHTED;
  const basketTargets = vault.indexBasket?.targets || [];
  // Keep each basket token's Uniswap route check live here too: the basket modal writes the
  // status onto the targets, and without this a status saved as "checking" would never clear.
  useSyncedBasketRoutes(isIndexVault ? basketTargets : [], null, targets =>
    // Route status refresh, not a user edit: must not lock the basket against the assistant.
    onUpdateVault('indexBasket', { ...vault.indexBasket, targets }, { lock: false })
  );
  const basketProblem = isIndexVault ? validateIndexBasket(vault.indexBasket) : null;

  const requiredKeys = [
    ...BASE_REQUIRED_KEYS,
    // The ticker is optional, but a taken one must be changed before launch.
    ...(tickerConflict ? ['vaultTokenTicker'] : []),
    ...(isIndexVault ? ['indexBasket'] : []),
    ...(vault.isAcquireOnly ? [] : ['contributionDuration', 'contributionOpenWindowType', 'assetsWhitelist']),
    ...(Number(vault.tokensForAcquires) === 0 ? [] : ['acquireWindowDuration', 'acquireOpenWindowType']),
    // Conditional requirements from the API spec (per chain, config-overridable).
    ...conditionallyRequiredFields(vault).filter(key => !BASE_REQUIRED_KEYS.includes(key)),
    ...(vault.privacy === VAULT_PRIVACY_TYPES.PRIVATE && vault.valueMethod === 'lbe' && !isIndexVault
      ? ['contributorWhitelist']
      : []),
    ...(vault.privacy === VAULT_PRIVACY_TYPES.PRIVATE ? ['acquirerWhitelist'] : []),
  ];
  // missingFields lags a beat behind on a brand-new draft (it is only computed once the first
  // assistant turn resolves), so before that lands fall back to raw emptiness — otherwise the
  // header would briefly claim "ready" while the button correctly still reads "Complete setup".
  const missingRequired = requiredKeys.filter(key => {
    if (key === 'vaultTokenTicker' && tickerConflict) return true;
    const fieldMissing = missingFields.some(field => field === key || field.startsWith(`${key}[`));
    if (fieldMissing) return true;
    if (missingFields.length > 0 || canOpenInForm) return false;
    if (key === 'contributorWhitelist' || key === 'acquirerWhitelist') {
      return filledWallets(vault[key]).length === 0;
    }
    if (key === 'indexBasket') return !!basketProblem;
    return isEmptyValue(vault[key]);
  });
  const completionPercent = requiredKeys.length
    ? Math.round(((requiredKeys.length - missingRequired.length) / requiredKeys.length) * 100)
    : 100;

  // Only ask for the identity fields that are still empty; filled ones are locked for this turn
  // so the assistant can't silently overwrite what the user already wrote.
  const requestIdentityGeneration = () => {
    const empty = IDENTITY_FIELDS.filter(field => isEmptyValue(vault[field.key]));
    const filled = IDENTITY_FIELDS.filter(field => !isEmptyValue(vault[field.key]));
    if (!empty.length) return;
    const keep = filled.length ? ` Keep the existing ${filled.map(field => field.label).join(', ')} unchanged.` : '';
    onSendMessage?.(`Please generate the vault ${empty.map(field => field.label).join(', ')} now.${keep}`, {
      keepFields: filled.map(field => field.key),
    });
  };

  const openBasketModal = () => {
    openModal('AiIndexBasketModal', {
      basket: vault.indexBasket,
      setBasket: basket => onUpdateVault('indexBasket', basket),
    });
  };

  const openWhitelistModal = () => {
    openModal('AiAssetWhitelistModal', {
      whitelist: vault.assetsWhitelist || [],
      setWhitelist: assets => onUpdateVault('assetsWhitelist', assets),
      isExpandable: vault.isExpandableAssetWhitelist,
      onExpandableChange: checked => onUpdateVault('isExpandableAssetWhitelist', checked),
    });
  };

  const openWalletWhitelistModal = ({ field, title, description, required }) => {
    openModal('AiWalletWhitelistModal', {
      title,
      description,
      label: title,
      required,
      whitelist: vault[field] || [],
      setWhitelist: next => onUpdateVault(field, next),
    });
  };

  const openSocialLinksModal = () => {
    openModal('AiSocialLinksModal', {
      socialLinks: vault.socialLinks || [],
      setSocialLinks: next => onUpdateVault('socialLinks', next),
    });
  };

  // Acquire-only vaults (index included) have no contributors, so semi-private means nothing there.
  const privacyOptions = (
    vault.isAcquireOnly === true || isIndexVault
      ? VAULT_PRIVACY_OPTIONS.filter(option => option.name !== VAULT_PRIVACY_TYPES.SEMI_PRIVATE)
      : VAULT_PRIVACY_OPTIONS
  ).map(option => ({
    value: option.name,
    label: option.label.replace(/ Vault$/i, ''),
  }));

  const isPrivate = vault.privacy === VAULT_PRIVACY_TYPES.PRIVATE;
  const isSemiPrivate = vault.privacy === VAULT_PRIVACY_TYPES.SEMI_PRIVATE;
  const isAcquireOnly = vault.isAcquireOnly === true;
  const hasAcquireWindow = Number(vault.tokensForAcquires) !== 0;
  const showContributorWhitelist = (isPrivate && vault.valueMethod === 'lbe' && !isIndexVault) || isSemiPrivate;
  const showAcquirerWhitelist = isPrivate || isSemiPrivate;
  const contributorWallets = filledWallets(vault.contributorWhitelist);
  const acquirerWallets = filledWallets(vault.acquirerWhitelist);
  const valueMethodOptions = VAULT_VALUE_METHOD_OPTIONS.map(option => ({
    value: option.name,
    label: option.label,
  }));
  const valuationCurrencyOptions = [
    ...(isRobinHood ? [] : [{ value: 'ADA', label: 'ADA' }]),
    { value: 'USD', label: 'USD' },
    ...(isRobinHood ? [{ value: 'ETH', label: 'ETH' }] : []),
  ];
  const acquireMinDate =
    !isAcquireOnly && vault.contributionOpenWindowType === 'custom' && vault.contributionOpenWindowTime
      ? addMilliseconds(new Date(vault.contributionOpenWindowTime), vault.contributionDuration || 0)
      : undefined;

  const nativeLabel = isRobinHood ? 'ETH' : 'ADA';
  // Robinhood: entered in USD, stored in ETH. Cardano: entered and stored in ADA.
  const ethUsd = Number(nativePrices?.data?.ethUsd) || 0;
  // Bounds from the API spec (system settings); the constants only cover the moment before it loads.
  const minThresholdEth = fieldMin('minAcquireThreshold') ?? MIN_EVM_THRESHOLD_ETH;
  const thresholdMax = fieldMax('minAcquireThreshold') ?? (isRobinHood ? MAX_EVM_THRESHOLD_ETH : 100000);
  const thresholdSet =
    vault.minAcquireThreshold !== null &&
    vault.minAcquireThreshold !== undefined &&
    Number(vault.minAcquireThreshold) > 0;
  // Robinhood acquire-only vaults always have a minimum raise: unset means the 0.1 ETH floor (the API applies the same).
  const thresholdNative = thresholdSet ? Number(vault.minAcquireThreshold) : isRobinHood ? minThresholdEth : 0;
  const hasThreshold = thresholdNative > 0;
  // What the creator typed, so re-editing does not drift through the ETH rounding.
  const thresholdUsd = hasThreshold
    ? (vault.minAcquireThresholdUsd ?? Math.round(thresholdNative * ethUsd * 100) / 100)
    : null;

  const commitThreshold = raw => {
    if (raw === '') {
      onUpdateVault({ minAcquireThreshold: isRobinHood ? minThresholdEth : null, minAcquireThresholdUsd: null });
      return;
    }
    if (!isRobinHood) {
      commitNumber('minAcquireThreshold', raw, {
        min: fieldMin('minAcquireThreshold') ?? 1,
        max: thresholdMax,
        integer: true,
      });
      return;
    }
    const eth = usdToEthThreshold(raw, ethUsd);
    if (eth === null) {
      onUpdateVault({ minAcquireThreshold: minThresholdEth, minAcquireThresholdUsd: null });
      return;
    }
    if (eth < minThresholdEth) {
      toast.error(
        `The reserve amount must be at least ${minThresholdEth} ETH (≈ $${formatUsd(minThresholdEth * ethUsd)}).`
      );
      return;
    }
    if (eth > thresholdMax) {
      toast.error(
        `The minimum raise can be at most ${thresholdMax.toLocaleString()} ETH (≈ $${formatUsd(thresholdMax * ethUsd)}).`
      );
      return;
    }
    onUpdateVault({ minAcquireThreshold: eth, minAcquireThresholdUsd: Number(raw) });
  };

  const commitNumber = (field, raw, { min = 0, max = 100, emptyValue = null, integer = false } = {}) => {
    if (raw === '') {
      onUpdateVault(field, emptyValue);
      return;
    }
    const parsed = Number(String(raw).replace(',', '.'));
    if (Number.isNaN(parsed)) return;
    const clamped = Math.min(max, Math.max(min, parsed));
    onUpdateVault(field, integer ? Math.round(clamped) : clamped);
  };

  const sanitizeDecimal = next => {
    const cleaned = next.replace(/[^0-9.]/g, '');
    const [whole, ...rest] = cleaned.split('.');
    return rest.length ? `${whole}.${rest.join('').slice(0, 2)}` : whole;
  };

  return (
    <div
      className={
        // In the mobile sheet the sheet itself is the card — drop the inner frame so rows use the full width.
        isSheet ? 'space-y-5 pt-1' : 'rounded-2xl border border-steel-750 bg-steel-900 p-6 space-y-5'
      }
    >
      <div className="flex items-center justify-between">
        <h2 className="font-russo uppercase text-lg text-white">Vault draft</h2>
        <div className="flex items-center gap-3">
          {onSaveDraft && (
            <button
              className="flex items-center gap-1.5 rounded-lg border border-steel-750 px-2.5 py-1 text-xs text-dark-100 transition-[color,border-color,transform] duration-150 ease-out hover:border-steel-600 hover:text-white active:scale-95 disabled:opacity-50 disabled:pointer-events-none"
              disabled={isSavingDraft || isLaunching}
              title="Save to your drafts and finish later"
              type="button"
              onClick={onSaveDraft}
            >
              {isSavingDraft ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              {isSavingDraft ? 'Saving…' : 'Save draft'}
            </button>
          )}
          <button
            className="text-dark-100 transition-[color,transform] duration-150 ease-out hover:text-white active:scale-90"
            title="Start over"
            type="button"
            onClick={onReset}
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>
      <p className="-mt-3 flex items-center gap-1.5 text-xs text-dark-100">
        <Sparkles className="h-3 w-3 shrink-0 text-orange-400/80" />
        Suggested by the assistant — click a value to change it, or ask the assistant.
      </p>

      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="uppercase tracking-wide text-dark-100 font-russo">{completionPercent}% complete</span>
          <span className="text-dark-100">
            {missingRequired.length === 0 ? 'Ready to launch' : `${missingRequired.length} left before launch`}
          </span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-steel-800">
          <motion.div
            animate={{ width: `${completionPercent}%` }}
            className="h-full rounded-full bg-orange-gradient"
            transition={{ type: 'spring', bounce: 0, duration: 0.5 }}
          />
        </div>
      </div>

      {/* The mobile sheet has its own sticky launch button in the footer. */}
      {!isSheet && (
        <PrimaryButton className="w-full uppercase" disabled={!canOpenInForm || isLaunching} onClick={onLaunch}>
          <Sparkles className="w-4 h-4" />
          {isLaunching
            ? 'Launching...'
            : canOpenInForm
              ? 'Confirm & launch'
              : missingRequired.length > 0
                ? `Complete setup · ${missingRequired.length} remaining`
                : 'Complete setup'}
        </PrimaryButton>
      )}

      <div>
        <Section id="identity" isOpen={openSections.has('identity')} label="Identity" onToggle={toggleSection}>
          <EditableRow
            actionLabel="Generate"
            displayValue={vault.name}
            isAiSet={isAiSet('name')}
            isChanged={isChanged('name')}
            isEmptyAction={!vault.name}
            label="Name"
            maxLength={50}
            placeholder="Vault name"
            value={vault.name || ''}
            onAction={requestIdentityGeneration}
            onCommit={next => onUpdateVault('name', next)}
          />
          <EditableRow
            actionLabel="Generate"
            displayValue={vault.vaultTokenTicker}
            isAiSet={isAiSet('vaultTokenTicker')}
            isChanged={isChanged('vaultTokenTicker')}
            isEmptyAction={!vault.vaultTokenTicker}
            label="Ticker"
            maxLength={9}
            placeholder="TICKER"
            sanitize={next => next.replace(/[^A-Za-z0-9]/g, '').slice(0, 9)}
            value={vault.vaultTokenTicker || ''}
            onAction={requestIdentityGeneration}
            onCommit={next => onUpdateVault('vaultTokenTicker', next)}
          />
          {tickerConflict ? (
            <div className="-mt-1 flex flex-wrap items-center justify-end gap-x-2 border-b border-steel-800/70 pb-2.5 text-xs text-red-400">
              <span>Already used by another vault</span>
              {tickerConflict.suggestion ? (
                <button
                  className="font-medium text-orange-300 underline decoration-orange-500/40 underline-offset-2 transition-colors duration-150 hover:text-orange-200"
                  type="button"
                  onClick={() => onUpdateVault('vaultTokenTicker', tickerConflict.suggestion)}
                >
                  Use {tickerConflict.suggestion}
                </button>
              ) : null}
            </div>
          ) : null}
          <EditableRow
            multiline
            actionLabel="Generate"
            displayValue={vault.description}
            isAiSet={isAiSet('description')}
            isChanged={isChanged('description')}
            isEmptyAction={!vault.description}
            label="Description"
            maxLength={500}
            placeholder="Vault description"
            value={vault.description || ''}
            onAction={requestIdentityGeneration}
            onCommit={next => onUpdateVault('description', next)}
          />
          <EditableRow
            multiline
            actionLabel="Generate"
            displayValue={vault.tokenDescription}
            isAiSet={isAiSet('tokenDescription')}
            isChanged={isChanged('tokenDescription')}
            isEmptyAction={!vault.tokenDescription}
            label="Token description"
            maxLength={300}
            placeholder="Token description"
            value={vault.tokenDescription || ''}
            onAction={requestIdentityGeneration}
            onCommit={next => onUpdateVault('tokenDescription', next)}
          />
          <TagsRow
            options={isIndexVault ? INDEX_VAULT_TAGS_OPTIONS : VAULT_TAGS_OPTIONS}
            isAiSet={isAiSet('tags')}
            isChanged={isChanged('tags')}
            isEmptyAction={!vault.tags?.length}
            value={vault.tags || []}
            onAction={requestIdentityGeneration}
            onCommit={next => onUpdateVault('tags', next)}
          />
          <SocialLinksRow links={(vault.socialLinks || []).filter(link => link?.url)} onManage={openSocialLinksModal} />
          <FieldShell isAiSet={isAiSet('vaultImage')} isChanged={isChanged('vaultImage')} label="Image">
            <input
              ref={imageInputRef}
              accept="image/*"
              className="hidden"
              type="file"
              onChange={event => {
                const file = event.target.files?.[0];
                if (file) onUploadImage?.(file);
                event.target.value = '';
              }}
            />
            <div className="flex min-w-0 flex-col items-end gap-1">
              {vault.vaultImage ? (
                <a
                  className="flex min-w-0 max-w-[180px] items-center gap-1 text-sm text-orange-300 hover:text-orange-200"
                  href={vault.vaultImage}
                  rel="noopener noreferrer"
                  target="_blank"
                  title="Open image preview"
                >
                  <span className="truncate">{imageFileName(vault.vaultImage)}</span>
                  <ExternalLink className="h-3 w-3 shrink-0" />
                </a>
              ) : (
                <span className="text-sm text-dark-100">Not set</span>
              )}
              <div className="flex items-center gap-3 text-xs">
                <button
                  className="flex items-center gap-1 text-orange-300 underline decoration-orange-500/40 underline-offset-2 hover:text-orange-200 disabled:opacity-50"
                  disabled={isUploadingImage || !onUploadImage}
                  type="button"
                  onClick={() => imageInputRef.current?.click()}
                >
                  <Upload className="h-3 w-3" />
                  {isUploadingImage ? 'Uploading…' : 'Upload'}
                </button>
                <button
                  className="text-orange-300 underline decoration-orange-500/40 underline-offset-2 hover:text-orange-200"
                  type="button"
                  onClick={() => onGenerateImageRequest?.()}
                >
                  {vault.vaultImage ? 'Regenerate' : 'Generate'}
                </button>
              </div>
            </div>
          </FieldShell>
        </Section>

        <Section id="assets" isOpen={openSections.has('assets')} label="Assets" onToggle={toggleSection}>
          {isIndexVault && (
            <div className="pb-3">
              <div className="flex items-center justify-between">
                <span className="text-sm text-dark-100">Index basket</span>
                <span className="text-dark-100 text-sm">
                  {basketTargets.length}/{basketCap}
                </span>
              </div>
              {basketTargets.length > 0 ? (
                <>
                  <ul className="mt-3 space-y-2">
                    {basketTargets.map(target => (
                      <li key={target.assetAddress} className="flex items-center gap-2 min-w-0">
                        {target.image && (
                          <img alt="" className="h-6 w-6 rounded-full object-cover shrink-0" src={target.image} />
                        )}
                        <span className="text-white text-sm truncate">{target.symbol || target.assetAddress}</span>
                        <BasketRouteIcon target={target} />
                        <span className="ml-auto text-sm tabular-nums text-dark-100">
                          {formatBps(target.weightBps)}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {basketProblem &&
                    (basketTargets.some(t => t.routeStatus === 'checking') && !/can't|Couldn't/.test(basketProblem) ? (
                      <p className="mt-2 flex items-center gap-2 text-sm text-dark-100">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        {basketProblem}
                      </p>
                    ) : (
                      <div className="mt-3 flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{basketProblem}</span>
                      </div>
                    ))}
                </>
              ) : (
                <></>
              )}
              <SecondaryButton className="mt-3 w-full" onClick={openBasketModal}>
                <ListChecks className="w-4 h-4" />
                {basketTargets.length > 0 ? 'Manage index basket' : 'Add index basket'}
              </SecondaryButton>
            </div>
          )}
          {!isAcquireOnly && (
            <div className="pb-3">
              <div className="flex items-center justify-between">
                <span className="text-sm text-dark-100">Asset whitelist</span>
                <span className="text-dark-100 text-sm">
                  {whitelistCount}/{maxWhitelist}
                </span>
              </div>
              {whitelistAssets.length > 0 ? (
                <ul className="mt-3 space-y-2">
                  {whitelistAssets.map(asset => (
                    <li key={asset.uniqueId || asset.policyId} className="flex items-center gap-2 min-w-0">
                      {(asset.imageUrl || asset.image) && (
                        <img
                          alt=""
                          className="h-6 w-6 rounded-full object-cover shrink-0"
                          src={asset.imageUrl || asset.image}
                        />
                      )}
                      <span className="text-white text-sm truncate">
                        {asset.name || asset.assetName || asset.collectionName || asset.policyId}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-sm text-dark-100">
                  Pick verified collections contributors can deposit, plus min/max caps for each.
                </p>
              )}
              <SecondaryButton className="mt-3 w-full" onClick={openWhitelistModal}>
                <ListChecks className="w-4 h-4" />
                {whitelistCount > 0 ? 'Manage asset whitelist' : 'Add asset whitelist'}
              </SecondaryButton>
            </div>
          )}
          {showContributorWhitelist && (
            <ManageList
              count={contributorWallets.length}
              emptyHint="Wallets allowed to contribute assets."
              label="Contributor whitelist"
              manageLabel={contributorWallets.length > 0 ? 'Manage contributor whitelist' : 'Add contributor whitelist'}
              max={100}
              names={contributorWallets.map(item => item.walletAddress)}
              onManage={() =>
                openWalletWhitelistModal({
                  field: 'contributorWhitelist',
                  title: 'Contributor whitelist',
                  description: 'Wallets that can deposit assets during the contribution window.',
                  required: isPrivate,
                })
              }
            />
          )}
          {showAcquirerWhitelist && (
            <ManageList
              count={acquirerWallets.length}
              emptyHint="Wallets allowed to acquire vault tokens."
              label="Acquirer whitelist"
              manageLabel={acquirerWallets.length > 0 ? 'Manage acquirer whitelist' : 'Add acquirer whitelist'}
              max={100}
              names={acquirerWallets.map(item => item.walletAddress)}
              onManage={() =>
                openWalletWhitelistModal({
                  field: 'acquirerWhitelist',
                  title: 'Acquirer whitelist',
                  description: 'Wallets that can acquire vault tokens during the acquire window.',
                  required: isPrivate,
                })
              }
            />
          )}
          {isIndexVault ? (
            <>
              <LockedRow
                hint="Acquire vaults reserve the whole raise; fixed at 100% for launch."
                label="Reserve %"
                value="100%"
              />
              <LockedRow
                hint="Acquire-only for launch. Asset contribution vaults come in a later release."
                label="Acquisitions only"
                value="Yes"
              />
              {!isFieldDisabled('allowAcquireExpansion') && (
                <SelectRow
                  isAiSet={isAiSet('allowAcquireExpansion')}
                  isChanged={isChanged('allowAcquireExpansion')}
                  label="Acquire expansion"
                  options={YES_NO_OPTIONS}
                  value={vault.allowAcquireExpansion ?? false}
                  onCommit={next => onUpdateVault('allowAcquireExpansion', next)}
                />
              )}
            </>
          ) : (
            <>
              <EditableRow
                displayValue={percent(vault.acquireReserve)}
                isAiSet={isAiSet('acquireReserve')}
                isChanged={isChanged('acquireReserve')}
                label="Reserve"
                placeholder="100"
                sanitize={sanitizeDecimal}
                suffix="%"
                value={vault.acquireReserve === 0 || vault.acquireReserve ? String(vault.acquireReserve) : ''}
                onCommit={next => commitNumber('acquireReserve', next)}
              />
              <SelectRow
                isAiSet={isAiSet('isAcquireOnly')}
                isChanged={isChanged('isAcquireOnly')}
                label="Acquisitions only"
                options={YES_NO_OPTIONS}
                value={!!vault.isAcquireOnly}
                onCommit={next => onUpdateVault('isAcquireOnly', next)}
              />
              {!isFieldDisabled('allowAcquireExpansion') && (
                <SelectRow
                  isAiSet={isAiSet('allowAcquireExpansion')}
                  isChanged={isChanged('allowAcquireExpansion')}
                  label="Acquire expansion"
                  options={YES_NO_OPTIONS}
                  value={vault.allowAcquireExpansion ?? false}
                  onCommit={next => onUpdateVault('allowAcquireExpansion', next)}
                />
              )}
            </>
          )}
        </Section>

        <Section id="launch" isOpen={openSections.has('launch')} label="Launch" onToggle={toggleSection}>
          <SelectRow
            isAiSet={isAiSet('privacy')}
            isChanged={isChanged('privacy')}
            label="Privacy"
            options={privacyOptions}
            value={vault.privacy}
            onCommit={next => onUpdateVault('privacy', next)}
          />
          {isPrivate && (
            <>
              <SelectRow
                isAiSet={isAiSet('valueMethod')}
                isChanged={isChanged('valueMethod')}
                label="Value method"
                options={valueMethodOptions}
                value={vault.valueMethod}
                onCommit={next => onUpdateVault('valueMethod', next)}
              />
              {vault.valueMethod === 'fixed' && (
                <>
                  <SelectRow
                    isAiSet={isAiSet('valuationCurrency')}
                    isChanged={isChanged('valuationCurrency')}
                    label="Valuation currency"
                    options={valuationCurrencyOptions}
                    value={vault.valuationCurrency}
                    onCommit={next => onUpdateVault('valuationCurrency', next)}
                  />
                  <EditableRow
                    displayValue={vault.valuationAmount ? String(vault.valuationAmount) : ''}
                    isAiSet={isAiSet('valuationAmount')}
                    isChanged={isChanged('valuationAmount')}
                    label="Valuation amount"
                    placeholder="Amount"
                    sanitize={sanitizeDecimal}
                    value={vault.valuationAmount ? String(vault.valuationAmount) : ''}
                    onCommit={next => commitNumber('valuationAmount', next, { min: 0, max: Number.MAX_SAFE_INTEGER })}
                  />
                </>
              )}
            </>
          )}
          {!isAcquireOnly && (
            <>
              <DurationRow
                isAiSet={isAiSet('contributionDuration')}
                isChanged={isChanged('contributionDuration')}
                label="Contribution"
                minMs={fieldMin('contributionDuration')}
                value={vault.contributionDuration}
                onCommit={next => onUpdateVault('contributionDuration', next)}
              />
              <SelectRow
                isAiSet={isAiSet('contributionOpenWindowType')}
                isChanged={isChanged('contributionOpenWindowType')}
                label="Contribution opens"
                options={CONTRIBUTION_OPENS_OPTIONS}
                value={vault.contributionOpenWindowType}
                onCommit={next => onUpdateVault('contributionOpenWindowType', next)}
              />
              {vault.contributionOpenWindowType === 'custom' && (
                <DateRow
                  isAiSet={isAiSet('contributionOpenWindowTime')}
                  isChanged={isChanged('contributionOpenWindowTime')}
                  label="Contribution date"
                  value={vault.contributionOpenWindowTime}
                  onCommit={next => onUpdateVault('contributionOpenWindowTime', next)}
                />
              )}
            </>
          )}
          {hasAcquireWindow && (
            <>
              <DurationRow
                isAiSet={isAiSet('acquireWindowDuration')}
                isChanged={isChanged('acquireWindowDuration')}
                label="Acquire duration"
                maxMs={fieldMax('acquireWindowDuration')}
                minMs={fieldMin('acquireWindowDuration')}
                value={vault.acquireWindowDuration}
                onCommit={next => onUpdateVault('acquireWindowDuration', next)}
              />
              <SelectRow
                isAiSet={isAiSet('acquireOpenWindowType')}
                isChanged={isChanged('acquireOpenWindowType')}
                label="Acquire opens"
                options={isAcquireOnly ? ACQUIRE_ONLY_OPENS_OPTIONS : ACQUIRE_OPENS_OPTIONS}
                value={vault.acquireOpenWindowType}
                onCommit={next => onUpdateVault('acquireOpenWindowType', next)}
              />
              {vault.acquireOpenWindowType === 'custom' && (
                <DateRow
                  isAiSet={isAiSet('acquireOpenWindowTime')}
                  isChanged={isChanged('acquireOpenWindowTime')}
                  label="Acquire launch date"
                  minDate={acquireMinDate}
                  value={vault.acquireOpenWindowTime}
                  onCommit={next => onUpdateVault('acquireOpenWindowTime', next)}
                />
              )}
            </>
          )}
          {isAcquireOnly &&
            !isFieldDisabled('minAcquireThreshold') &&
            (isRobinHood && !ethUsd ? (
              // Without a price the USD amount cannot be converted; never read the number as ETH instead.
              <LockedRow
                hint="Waiting for the ETH price to convert the USD amount."
                label={getFieldLabel('minAcquireThreshold', isIndexVault ? 'Reserve amount' : 'Min acquire')}
                value="Loading price…"
              />
            ) : (
              <EditableRow
                displayValue={
                  hasThreshold
                    ? isRobinHood
                      ? `$${formatUsd(thresholdUsd)} (≈ ${thresholdNative} ETH)`
                      : `${thresholdNative} ${nativeLabel}`
                    : ''
                }
                isAiSet={isAiSet('minAcquireThreshold')}
                isChanged={isChanged('minAcquireThreshold')}
                label={getFieldLabel('minAcquireThreshold', isIndexVault ? 'Reserve amount' : 'Min acquire')}
                placeholder={
                  isRobinHood
                    ? `Min ${minThresholdEth} ETH`
                    : isFieldRequired('minAcquireThreshold', vault)
                      ? 'Required'
                      : 'Optional'
                }
                sanitize={sanitizeDecimal}
                suffix={isRobinHood ? 'USD' : nativeLabel}
                value={hasThreshold ? String(isRobinHood ? thresholdUsd : thresholdNative) : ''}
                onCommit={commitThreshold}
              />
            ))}
        </Section>

        <Section id="tokenomics" isOpen={openSections.has('tokenomics')} label="Tokenomics" onToggle={toggleSection}>
          <EditableRow
            displayValue={vault.ftTokenSupply?.toLocaleString() ?? ''}
            isAiSet={isAiSet('ftTokenSupply')}
            isChanged={isChanged('ftTokenSupply')}
            label="Token supply"
            placeholder="1,000,000"
            sanitize={next => next.replace(/[^0-9]/g, '')}
            value={vault.ftTokenSupply ? String(vault.ftTokenSupply) : ''}
            onCommit={next => commitNumber('ftTokenSupply', next, { min: MIN_SUPPLY, max: MAX_SUPPLY, integer: true })}
          />
          {isAcquireOnly ? (
            <FieldShell
              isAiSet={isAiSet('tokensForAcquires')}
              isChanged={isChanged('tokensForAcquires')}
              label="For acquirers"
            >
              <span className="text-sm text-white">100%</span>
            </FieldShell>
          ) : (
            <EditableRow
              displayValue={percent(vault.tokensForAcquires)}
              isAiSet={isAiSet('tokensForAcquires')}
              isChanged={isChanged('tokensForAcquires')}
              label="For acquirers"
              placeholder="50"
              sanitize={sanitizeDecimal}
              suffix="%"
              value={vault.tokensForAcquires === 0 || vault.tokensForAcquires ? String(vault.tokensForAcquires) : ''}
              onCommit={next => commitNumber('tokensForAcquires', next)}
            />
          )}
          <EditableRow
            displayValue={percent(vault.liquidityPoolContribution)}
            isAiSet={isAiSet('liquidityPoolContribution')}
            isChanged={isChanged('liquidityPoolContribution')}
            label="LP contribution"
            placeholder="10"
            sanitize={sanitizeDecimal}
            suffix="%"
            value={
              vault.liquidityPoolContribution === 0 || vault.liquidityPoolContribution
                ? String(vault.liquidityPoolContribution)
                : ''
            }
            onCommit={next => commitNumber('liquidityPoolContribution', next)}
          />
        </Section>

        <Section id="governance" isOpen={openSections.has('governance')} label="Governance" onToggle={toggleSection}>
          <EditableRow
            displayValue={percent(vault.creationThreshold)}
            isAiSet={isAiSet('creationThreshold')}
            isChanged={isChanged('creationThreshold')}
            label="Proposal threshold"
            placeholder="1"
            sanitize={sanitizeDecimal}
            suffix="%"
            value={vault.creationThreshold === 0 || vault.creationThreshold ? String(vault.creationThreshold) : ''}
            onCommit={next => commitNumber('creationThreshold', next)}
          />
          <EditableRow
            displayValue={percent(vault.cosigningThreshold)}
            isAiSet={isAiSet('cosigningThreshold')}
            isChanged={isChanged('cosigningThreshold')}
            label="Quorum"
            placeholder="35"
            sanitize={sanitizeDecimal}
            suffix="%"
            value={vault.cosigningThreshold === 0 || vault.cosigningThreshold ? String(vault.cosigningThreshold) : ''}
            onCommit={next => commitNumber('cosigningThreshold', next, { min: 1 })}
          />
          <EditableRow
            displayValue={percent(vault.executionThreshold)}
            isAiSet={isAiSet('executionThreshold')}
            isChanged={isChanged('executionThreshold')}
            label="Approval"
            placeholder="51"
            sanitize={sanitizeDecimal}
            suffix="%"
            value={vault.executionThreshold === 0 || vault.executionThreshold ? String(vault.executionThreshold) : ''}
            onCommit={next => commitNumber('executionThreshold', next, { min: 1 })}
          />
          <SelectRow
            isAiSet={isAiSet('terminationType')}
            isChanged={isChanged('terminationType')}
            label="Termination"
            options={TERMINATION_TYPE_OPTIONS.map(option => ({ value: option.name, label: option.label }))}
            value={vault.terminationType}
            onCommit={next => onUpdateVault('terminationType', next)}
          />
        </Section>
      </div>
    </div>
  );
};
