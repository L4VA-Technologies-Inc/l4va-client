import { useState, useEffect, useCallback, useMemo, useRef, lazy, Suspense } from 'react';
import {
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  BookOpen,
  RotateCcw,
  AlertTriangle,
  AlertCircle,
  RefreshCcw,
  Sparkles,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useWallet } from '@ada-anvil/weld/react';
import { useAccount } from 'wagmi';
import { useNavigate } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';

import { Spinner } from '@/components/Spinner';
import PrimaryButton from '@/components/shared/PrimaryButton';
import SecondaryButton from '@/components/shared/SecondaryButton';
import { LavaSelect } from '@/components/shared/LavaSelect';
import { VaultsApiProvider } from '@/services/api/vaults';
import { ConfigureVault } from '@/components/vaults/steps/ConfigureVault';
import { AssetContribution } from '@/components/vaults/steps/AssetContribution';
import { AcquireWindow } from '@/components/vaults/steps/AcquireWindow';
import { Governance } from '@/components/vaults/steps/Governance';
import { Launch } from '@/components/vaults/steps/Launch';
import { LavaStepCircle } from '@/components/shared/LavaStepCircle';
import { MIN_EVM_THRESHOLD_ETH, formatVaultData } from '@/components/vaults/utils/vaults.utils';
import { transformYupErrors } from '@/utils/core.utils';
import {
  updateStepsCompletionStatus,
  updateStepErrorIndicators as updateStepErrors,
} from '@/components/vaults/utils/stepCompletion';
import { isStepFullyComplete } from '@/utils/stepValidation';
import {
  ACQUIRE_OPENS_ON_LAUNCH,
  CREATE_VAULT_STEPS,
  createEmptyWhitelistAsset,
  hasNoAcquirePhase,
  getInitialVaultState,
  stepFields,
  VAULT_PRIVACY_TYPES,
  vaultSchema,
} from '@/components/vaults/constants/vaults.constants';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { useVlrmBalance } from '@/hooks/useVlrmBalance.ts';
import { VaultCreationTutorial } from '@/components/vaults/VaultCreationTutorial';
import { usePresets, useDeletePreset, useVlrmFeeSettings } from '@/services/api/queries';
import { useModalControls } from '@/lib/modals/modal.context';
import { useAuth } from '@/lib/auth/auth';
import { ResetVaultConfirmModal } from '@/components/modals/ResetVaultConfirmModal';
import { canCreateVault, IS_MAINNET } from '@/utils/networkValidation';
import { clearVaultCreationDrafts, writeStoredVaultDraft } from '@/components/vaults/ai/aiVault.utils';
import { useCreateEvmVault } from '@/hooks/useCreateEvmVault';
import { useNetwork } from '@/hooks/useNetwork';
import { useVaultSpec } from '@/components/vaults/constants/vaultSpecBounds';
import { useVaultArchetypes } from '@/hooks/useVaultArchetypes';
import { getLaunchErrorMessage } from '@/utils/launchError';
import {
  VAULT_ARCHETYPES,
  basketToAssetsWhitelist,
  emptyIndexBasket,
} from '@/components/vaults/index/indexVault.utils';
import { scrollBehavior } from '@/utils/a11y';

const LazySwapComponent = lazy(() =>
  import('@/components/swap/Swap').then(module => ({
    default: module.SwapComponent,
  }))
);

// `showAiLink`: /create already has its own AI link in the page header, so it turns this one off.
export const CreateVaultForm = ({ vault, setVault, initialStep = 1, aiPrefilled = false, showAiLink = true }) => {
  const [currentStep, setCurrentStep] = useState(initialStep);
  const [errors, setErrors] = useState({});
  const [steps, setSteps] = useState(CREATE_VAULT_STEPS);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [isVisibleSwipe, setIsVisibleSwipe] = useState(false);
  const [visitedSteps, setVisitedSteps] = useState(
    () => new Set(Array.from({ length: initialStep }, (_, index) => index + 1))
  );
  const [isImageUploading, setIsImageUploading] = useState(false);
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  const [canCreateVaults, setCanCreateVaults] = useState(true);

  const [vaultData, setVaultData] = useState(getInitialVaultState);
  const [selectedPresetId, setSelectedPresetId] = useState(null);
  const [deletingPresetId, setDeletingPresetId] = useState(null);

  // Tracks whether the preset has been manually changed by the user (for edit-vault warning modal)
  const isPresetManuallyChanged = useRef(false);
  // Tracks which vault key we have already resolved presets for, to avoid re-running on query refetches
  const resolvedForVaultRef = useRef(null);
  // After a successful launch, skip writing the old draft back to localStorage.
  const skipPersistRef = useRef(false);

  const { vlrmBalance, lastUpdated, fetchVlrmBalance } = useVlrmBalance();

  const { network, isRobinHood } = useNetwork();
  useVaultSpec(network);
  const archetypes = useVaultArchetypes();
  const { createEvmVault } = useCreateEvmVault();
  const { isConnected: isEvmConnected } = useAccount();

  const navigate = useNavigate();
  const wallet = useWallet('handler', 'isConnected');
  const queryClient = useQueryClient();
  const { openModal } = useModalControls();
  const { user } = useAuth();

  const {
    data: presetsData,
    isLoading: isPresetsLoading,
    isError: isPresetsError,
    refetch: refetchPresets,
  } = usePresets();
  const { mutateAsync: deletePreset } = useDeletePreset();
  const { data: vlrmFeeData } = useVlrmFeeSettings();
  const presets = useMemo(() => presetsData?.data?.items || presetsData?.data || [], [presetsData]);

  // --- Derived preset state ---

  const isAdvancedPresetAvailable = useMemo(
    () =>
      Array.isArray(presets) &&
      presets.some(p => p?.type?.toLowerCase() === 'advanced' || p?.name?.toLowerCase() === 'advanced'),
    [presets]
  );

  // Config-controlled inputs are locked unless an advanced preset exists AND is currently active.
  // An AI-prefilled draft already carries explicit values, so it stays editable regardless of preset.
  const isPresetConfigLocked = !aiPrefilled && (!isAdvancedPresetAvailable || vaultData.preset !== 'advanced');

  const isIndexVault = isRobinHood && vaultData.vaultArchetype === VAULT_ARCHETYPES.INDEX_WEIGHTED;
  // An AI draft marks index vaults acquire-only without switching the preset, so
  // the flag and the archetype count too — index vaults never have contributors.
  const isAcquireOnly = vaultData.preset === 'acquire_only' || !!vaultData.isAcquireOnly || isIndexVault;
  const isContributionOnly = hasNoAcquirePhase(vaultData.tokensForAcquires);

  // Preset resolution can reset isAcquireOnly from a draft's preset (an AI draft
  // keeps whatever preset it chose), so pin the index-vault shape back in the form.
  useEffect(() => {
    if (!isIndexVault) return;
    if (vaultData.isAcquireOnly && Number(vaultData.tokensForAcquires) === 100) return;
    setVaultData(prev => ({ ...prev, isAcquireOnly: true, tokensForAcquires: 100 }));
  }, [isIndexVault, vaultData.isAcquireOnly, vaultData.tokensForAcquires]);

  // Acquire-only vaults have no contribution window: leftover contribution timing
  // from another preset or an old draft must not fail validation on hidden fields.
  useEffect(() => {
    if (!isAcquireOnly) return;
    const needsContributionReset =
      vaultData.contributionOpenWindowType !== 'upon-vault-launch' || vaultData.contributionOpenWindowTime != null;
    const needsAcquireDefault = !vaultData.acquireOpenWindowType;
    if (!needsContributionReset && !needsAcquireDefault) return;
    setVaultData(prev => ({
      ...prev,
      contributionOpenWindowType: 'upon-vault-launch',
      contributionOpenWindowTime: null,
      ...(needsAcquireDefault ? { acquireOpenWindowType: ACQUIRE_OPENS_ON_LAUNCH, acquireOpenWindowTime: null } : {}),
    }));
  }, [
    isAcquireOnly,
    vaultData.contributionOpenWindowType,
    vaultData.contributionOpenWindowTime,
    vaultData.acquireOpenWindowType,
  ]);

  // Acquire-only locks Reserve and LP in the form, but an AI draft keeps its own
  // values instead of the preset's, so one that left them unset would be stuck
  // on "required" with no way to type a value. Fill only the gaps from the preset.
  useEffect(() => {
    if (!isAcquireOnly) return;
    if (vaultData.acquireReserve != null && vaultData.liquidityPoolContribution != null) return;
    const config = presets?.find(p => p?.type?.toLowerCase() === 'acquire_only')?.config || {};
    setVaultData(prev => ({
      ...prev,
      acquireReserve: prev.acquireReserve ?? config.acquireReserve ?? 100,
      liquidityPoolContribution:
        prev.liquidityPoolContribution ?? config.liquidityPoolContribution ?? (isRobinHood ? 5 : 0),
    }));
  }, [isAcquireOnly, isRobinHood, vaultData.acquireReserve, vaultData.liquidityPoolContribution, presets]);

  // Acquire-only vaults (index included) have no contributors, so semi-private falls back to public.
  useEffect(() => {
    if (isAcquireOnly && vaultData.privacy === VAULT_PRIVACY_TYPES.SEMI_PRIVATE) {
      setVaultData(prev => ({ ...prev, privacy: VAULT_PRIVACY_TYPES.PUBLIC }));
    }
  }, [isAcquireOnly, vaultData.privacy]);

  // A vault type the chain no longer offers (a draft moved between chains, or a
  // type switched off in settings) falls back to whatever that chain does offer.
  useEffect(() => {
    if (archetypes.isLoading) return;
    const current = vaultData.vaultArchetype || VAULT_ARCHETYPES.STANDARD;
    if (archetypes.isArchetypeAvailable(current)) return;

    const next = archetypes.defaultArchetype;
    setVaultData(prev => ({
      ...prev,
      vaultArchetype: next,
      ...(next === VAULT_ARCHETYPES.INDEX_WEIGHTED
        ? (() => {
            // The whitelist is derived from the basket; leaving the standard
            // placeholder row here fails step 1 on a field the index form hides.
            const indexBasket = prev.indexBasket?.targets ? prev.indexBasket : emptyIndexBasket();
            return { indexBasket, assetsWhitelist: basketToAssetsWhitelist(indexBasket) };
          })()
        : { assetsWhitelist: [createEmptyWhitelistAsset()] }),
    }));

    const acquireOnlyPreset = presets.find(preset => preset?.type?.toLowerCase() === 'acquire_only');
    if (next === VAULT_ARCHETYPES.INDEX_WEIGHTED && acquireOnlyPreset) {
      applySelectedPreset(acquireOnlyPreset.id.toString());
      setSelectedPresetId(acquireOnlyPreset.id.toString());
    }
    // applySelectedPreset is stable enough for this one-shot correction.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [archetypes, vaultData.vaultArchetype, presets]);

  // Hide the Contribute step (id=2) for acquire-only vaults — no contributors allowed
  // Hide the Acquire step (id=3) for contribution-only vaults — no acquirers allowed
  const visibleSteps = steps.filter(s => {
    if (isAcquireOnly && s.id === 2) return false;
    if (isContributionOnly && s.id === 3) return false;
    return true;
  });

  const presetOptions = useMemo(
    () =>
      Array.isArray(presets)
        ? presets
            .filter(preset => preset?.id !== undefined && preset?.id !== null)
            // Index vaults raise native only, so the acquire-only preset is the single valid choice.
            .filter(preset => !isIndexVault || preset?.type?.toLowerCase() === 'acquire_only')
            .map(preset => ({
              name: preset.id.toString(),
              label: preset?.name || preset?.type || 'Preset',
              type: preset?.type || '',
              isCustom: preset?.type === 'custom',
            }))
        : [],
    [presets, isIndexVault]
  );

  // Whether the form should be fully blocked (loading or fetch error)
  const isFormBlocked = isPresetsLoading || isPresetsError;

  // --- Authorization check ---

  useEffect(() => {
    if (IS_MAINNET && user?.address) {
      const authorized = canCreateVault(user.address);
      setCanCreateVaults(authorized);
      if (!authorized) {
        toast.error('Your wallet address is not authorized to create vaults', {
          duration: 6000,
          id: 'vault-creation-unauthorized',
        });
      }
    }
  }, [user?.address]);

  // --- Vault data initialization (editing a draft / restoring local state) ---

  useEffect(() => {
    if (vault) {
      setVaultData({
        ...vault,
        // A draft saved before any assets were added would otherwise leave the
        // asset table hidden behind an empty array, same as a brand new vault.
        // Index vaults derive the whitelist from their basket instead.
        assetsWhitelist:
          vault.vaultArchetype === VAULT_ARCHETYPES.INDEX_WEIGHTED
            ? basketToAssetsWhitelist(vault.indexBasket)
            : vault.assetsWhitelist?.length
              ? vault.assetsWhitelist
              : [createEmptyWhitelistAsset()],
      });
      isPresetManuallyChanged.current = false;
      // Allow the preset resolution effect to re-run for the new vault
      resolvedForVaultRef.current = null;
    }
  }, [vault]);

  // --- Single preset resolution effect ---
  // Runs once per vault identity after presets successfully load.
  // Handles: new vault default, draft with valid preset, draft with deleted/missing preset.

  useEffect(() => {
    if (isPresetsLoading || isPresetsError || !Array.isArray(presets) || presets.length === 0) return;
    // Wait for the flags: on an index-only chain the default preset is not the
    // first one, and resolving twice would overwrite the right answer.
    if (archetypes.isLoading) return;

    const vaultKey = vault?.id?.toString() ?? '__new__';
    if (resolvedForVaultRef.current === vaultKey) return;
    resolvedForVaultRef.current = vaultKey;

    // Index vaults raise native only, so acquire-only is the only preset that fits.
    const wantsIndexVault =
      (vaultData.vaultArchetype || archetypes.defaultArchetype) === VAULT_ARCHETYPES.INDEX_WEIGHTED;
    const acquireOnlyPreset = presets.find(preset => preset?.type?.toLowerCase() === 'acquire_only');
    const firstPreset = (wantsIndexVault && acquireOnlyPreset) || presets[0];

    const applyPresetData = preset => {
      if (!preset) return;
      const config = preset.config || {};
      const isAcquireOnlyPreset = preset.type?.toLowerCase() === 'acquire_only';
      setVaultData(prev => ({
        ...prev,
        preset: preset.type || 'advanced',
        preset_id: preset.id ?? null,
        tokensForAcquires: isAcquireOnlyPreset ? 100 : (config.tokensForAcquires ?? prev.tokensForAcquires),
        acquireReserve: config.acquireReserve ?? prev.acquireReserve,
        liquidityPoolContribution: config.liquidityPoolContribution ?? prev.liquidityPoolContribution,
        creationThreshold: config.creationThreshold ?? prev.creationThreshold,
        voteThreshold: 0,
        cosigningThreshold: config.cosigningThreshold ?? prev.cosigningThreshold,
        executionThreshold: config.executionThreshold ?? prev.executionThreshold,
        isAcquireOnly: isAcquireOnlyPreset,
      }));
      setSelectedPresetId(preset.id.toString());
    };

    const isAdvancedPreset = preset =>
      preset?.type?.toLowerCase() === 'advanced' || preset?.name?.toLowerCase() === 'advanced';

    if (vault) {
      const savedPresetId = vault?.preset_id?.toString();
      if (savedPresetId) {
        const foundPreset = presets.find(p => p?.id?.toString() === savedPresetId);
        if (foundPreset) {
          setSelectedPresetId(savedPresetId);
          // Locked presets must copy config (including tokensForAcquires: 0). Syncing only the
          // type left leftover acquire values on Asset Contributors Only until the user toggled.
          if (aiPrefilled || isAdvancedPreset(foundPreset)) {
            setVaultData(prev => ({
              ...prev,
              preset: foundPreset.type || 'advanced',
              preset_id: foundPreset.id ?? null,
              isAcquireOnly: foundPreset.type?.toLowerCase() === 'acquire_only',
            }));
          } else {
            applyPresetData(foundPreset);
          }
        } else {
          // The preset was deleted — fall back to the first available preset
          toast.error(
            `The previously selected preset is no longer available. Defaulting to "${firstPreset?.name || firstPreset?.type || 'first'}" preset.`,
            { id: 'preset-fallback' }
          );
          applyPresetData(firstPreset);
        }
      } else if (!aiPrefilled) {
        // Draft has no preset_id — apply first preset. An AI draft keeps its own values.
        applyPresetData(firstPreset);
      }
    } else {
      // New vault creation — default to first preset from backend
      applyPresetData(firstPreset);
    }

    isPresetManuallyChanged.current = false;
    // vaultData.vaultArchetype is read once here, on the run that resolves this
    // vault; a later archetype change goes through handleArchetypeChange.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPresetsLoading, isPresetsError, presets, vault, aiPrefilled, archetypes]);

  // --- Step state sync ---

  useEffect(() => {
    scrollToTop();
  }, [currentStep]);

  useEffect(() => {
    setSteps(prevSteps => updateStepsCompletionStatus(prevSteps, vaultData, currentStep));
  }, [vaultData, currentStep]);

  useEffect(() => {
    if (skipPersistRef.current) return;
    if (setVault) {
      setVault(vaultData);
    }
  }, [vaultData, setVault]);

  // --- Privacy side-effect ---

  const updateValueMethod = useCallback(value => {
    setVaultData(prevData => ({ ...prevData, valueMethod: value }));
  }, []);

  useEffect(() => {
    if (vaultData.privacy !== VAULT_PRIVACY_TYPES.PRIVATE) {
      updateValueMethod('lbe');
    }
  }, [vaultData.privacy, updateValueMethod]);

  // --- Helpers ---

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: scrollBehavior() });
  };

  const scrollToTutorial = () => {
    const tutorialElement = document.getElementById('vault-creation-tutorial');
    if (tutorialElement) {
      const headerHeight = 72;
      const offset = headerHeight + 24;
      const elementPosition = tutorialElement.getBoundingClientRect().top;
      const offsetPosition = elementPosition + window.pageYOffset - offset;
      window.scrollTo({ top: offsetPosition, behavior: scrollBehavior() });
    }
  };

  // --- Step navigation ---

  const handleNextStep = async () => {
    if (currentStep < steps.length) {
      const isAdvancedMode = (isAdvancedPresetAvailable && vaultData.preset === 'advanced') || aiPrefilled;
      let nextStep;
      if (isAdvancedMode || isAcquireOnly || isContributionOnly) {
        nextStep = currentStep + 1;
        // Skip contribution step for acquire-only vaults
        if (isAcquireOnly && nextStep === 2) {
          nextStep = 3;
        }
        // Skip acquire step for contribution-only vaults
        if (isContributionOnly && nextStep === 3) {
          nextStep = 4;
        }
      } else {
        nextStep = steps.length;
      }
      await changeStep(nextStep);
    }
  };

  const handlePreviousStep = async () => {
    if (currentStep > 1) {
      let prevStep = currentStep - 1;
      // Skip contribution step for acquire-only vaults
      if (isAcquireOnly && prevStep === 2) {
        prevStep = 1;
      }
      // Skip acquire step for contribution-only vaults
      if (isContributionOnly && prevStep === 3) {
        prevStep = 2;
      }
      await changeStep(prevStep, true);
    }
  };

  const updateStepErrorIndicators = currentErrors => {
    setSteps(prevSteps => updateStepErrors(prevSteps, currentErrors, stepFields));
  };

  const validateStepNavigation = async (targetStep, currentVisitedSteps) => {
    const previousSteps = [...currentVisitedSteps].filter(stepId => stepId < targetStep);

    const belongsToPreviousStep = errorKey => {
      return previousSteps.some(stepId => {
        const stepFieldNames = stepFields[stepId] || [];
        return stepFieldNames.some(stepField => {
          return errorKey === stepField || errorKey.startsWith(`${stepField}.`) || errorKey.startsWith(`${stepField}[`);
        });
      });
    };

    try {
      await vaultSchema.validate(vaultData, { abortEarly: false });
      setErrors(prevErrors => {
        if (!prevErrors || Object.keys(prevErrors).length === 0) {
          updateStepErrorIndicators(prevErrors || {});
          return prevErrors || {};
        }

        const remainingErrors = {};
        Object.keys(prevErrors).forEach(errorKey => {
          if (!belongsToPreviousStep(errorKey)) {
            remainingErrors[errorKey] = prevErrors[errorKey];
          }
        });
        updateStepErrorIndicators(remainingErrors);
        return remainingErrors;
      });
      return true;
    } catch (err) {
      const formattedErrors = transformYupErrors(err);
      const filteredErrors = {};

      Object.keys(formattedErrors).forEach(errorKey => {
        if (belongsToPreviousStep(errorKey)) {
          filteredErrors[errorKey] = formattedErrors[errorKey];
        }
      });

      setErrors(prevErrors => {
        const mergedErrors = { ...filteredErrors };
        if (prevErrors) {
          Object.keys(prevErrors).forEach(errorKey => {
            if (!belongsToPreviousStep(errorKey)) {
              mergedErrors[errorKey] = prevErrors[errorKey];
            }
          });
        }
        updateStepErrorIndicators(mergedErrors);
        return mergedErrors;
      });
      return false;
    }
  };

  const syncArrayErrors = (currentErrors, fieldName, deletedIndex) => {
    const nextErrors = {};
    const regex = new RegExp(`^${fieldName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\[(\\d+)\\]`);

    Object.keys(currentErrors).forEach(key => {
      if (!key.startsWith(`${fieldName}[`)) {
        nextErrors[key] = currentErrors[key];
        return;
      }

      const match = key.match(regex);
      if (match) {
        const index = parseInt(match[1], 10);
        if (index === deletedIndex) return;
        if (index > deletedIndex) {
          const newKey = key.replace(`[${index}]`, `[${index - 1}]`);
          nextErrors[newKey] = currentErrors[key];
        } else {
          nextErrors[key] = currentErrors[key];
        }
      } else {
        nextErrors[key] = currentErrors[key];
      }
    });

    return nextErrors;
  };

  const handleRemoveWhitelistItem = (fieldName, index) => {
    setErrors(prev => {
      const updated = syncArrayErrors(prev, fieldName, index);
      updateStepErrorIndicators(updated);
      return updated;
    });
  };

  const changeStep = async (newStep, skipValidation = false) => {
    const updatedVisitedSteps = new Set([...visitedSteps, newStep]);
    setVisitedSteps(updatedVisitedSteps);

    if (skipValidation) {
      setCurrentStep(newStep);
      setSteps(prevSteps => updateStepsCompletionStatus(prevSteps, vaultData, newStep));
      return;
    }

    await validateStepNavigation(newStep, updatedVisitedSteps);
    setCurrentStep(newStep);
    setSteps(prevSteps => updateStepsCompletionStatus(prevSteps, vaultData, newStep));
  };

  const clearFieldError = fieldName => {
    setErrors(prevErrors => {
      const nextErrors = { ...prevErrors };
      let hasChanges = false;
      if (nextErrors[fieldName]) {
        delete nextErrors[fieldName];
        hasChanges = true;
      }

      Object.keys(nextErrors).forEach(errorKey => {
        if (errorKey.startsWith(`${fieldName}[`)) {
          delete nextErrors[errorKey];
          hasChanges = true;
        }
      });

      if (hasChanges) {
        updateStepErrorIndicators(nextErrors);
        return nextErrors;
      }

      return prevErrors;
    });
  };

  const validateField = async (fieldName, value) => {
    try {
      const tempData = { ...vaultData, [fieldName]: value };
      await vaultSchema.validateAt(fieldName, tempData, { abortEarly: false });
      return true;
    } catch {
      return false;
    }
  };

  const handleServerFieldErrors = error => {
    const responseData = error?.response?.data;
    const message = responseData?.message;
    if (!message) return false;

    const errorCode = responseData?.code;
    const errorTitle = responseData?.error;

    if (errorCode === 'UTXO_MINIMUM_NOT_MET' || errorTitle?.toLowerCase().includes('utxo balance insufficient')) {
      toast.error(message);
      return true;
    }

    if (message.toLowerCase().includes('ticker')) {
      const tickerError = { vaultTokenTicker: message };
      setErrors(prev => ({ ...prev, ...tickerError }));
      updateStepErrorIndicators(tickerError);
      toast.error(message);
      return true;
    }
    if (
      error?.response?.status === 400 ||
      error?.response?.status === 422 ||
      error?.status === 400 ||
      error?.status === 422
    ) {
      toast.error(message);
      return true;
    }

    return false;
  };

  const updateField = async (fieldName, value) => {
    setVaultData(prev => ({
      ...prev,
      [fieldName]: value,
      // The whitelist of an index vault is derived from its basket, never edited directly.
      ...(fieldName === 'indexBasket' && isIndexVault ? { assetsWhitelist: basketToAssetsWhitelist(value) } : {}),
    }));

    // When editing a field on a non-config step, auto-switch to the advanced preset if available.
    // Also sync vaultData.preset / preset_id so isPresetConfigLocked and handleNextStep
    // immediately reflect the advanced mode (unlocks inputs, restores step-by-step navigation).
    // Do NOT auto-switch if the current preset is acquire_only — LP% is intentionally editable there.
    if (currentStep !== 1 && !aiPrefilled && isAdvancedPresetAvailable && vaultData.preset !== 'acquire_only') {
      const advancedPreset = presets.find(
        preset => preset?.type?.toLowerCase() === 'advanced' || preset?.name?.toLowerCase() === 'advanced'
      );
      if (advancedPreset && selectedPresetId !== advancedPreset.id.toString()) {
        setSelectedPresetId(advancedPreset.id.toString());
        setVaultData(prev => ({
          ...prev,
          preset: advancedPreset.type || 'advanced',
          preset_id: advancedPreset.id ?? null,
        }));
        isPresetManuallyChanged.current = true;
      }
    }

    const isValid = await validateField(fieldName, value);
    if (isValid) {
      clearFieldError(fieldName);
    }
  };

  // Applies a preset's config values to vaultData based on a preset ID string
  const applySelectedPreset = presetId => {
    const selectedPreset = presets.find(p => p?.id?.toString() === presetId);
    if (!selectedPreset) return;

    const isAdvanced =
      selectedPreset?.type?.toLowerCase() === 'advanced' || selectedPreset?.name?.toLowerCase() === 'advanced';

    const isAcquireOnly = selectedPreset?.type?.toLowerCase() === 'acquire_only';

    if (isAdvanced) {
      setVaultData(prev => ({
        ...prev,
        preset: selectedPreset.type || 'advanced',
        preset_id: selectedPreset.id ?? null,
        isAcquireOnly: false,
      }));
      return;
    }

    const config = selectedPreset.config || {};
    setVaultData(prev => ({
      ...prev,
      preset: selectedPreset.type || prev.preset,
      preset_id: selectedPreset.id ?? null,
      tokensForAcquires: isAcquireOnly ? 100 : (config.tokensForAcquires ?? null),
      acquireReserve: config.acquireReserve ?? null,
      liquidityPoolContribution: config.liquidityPoolContribution ?? null,
      creationThreshold: config.creationThreshold ?? null,
      voteThreshold: 0,
      cosigningThreshold: config.cosigningThreshold ?? null,
      executionThreshold: config.executionThreshold ?? null,
      isAcquireOnly,
      // Reset minAcquireThreshold when switching away from acquire-only
      // Robinhood acquire-only vaults must have one; start at the 0.1 ETH floor.
      minAcquireThreshold: isAcquireOnly
        ? (prev.minAcquireThreshold ?? (isRobinHood ? MIN_EVM_THRESHOLD_ETH : null))
        : null,
    }));
  };

  const handleArchetypeChange = value => {
    if (value === vaultData.vaultArchetype) return;

    if (value === VAULT_ARCHETYPES.INDEX_WEIGHTED) {
      const acquireOnlyPreset = presets.find(p => p?.type?.toLowerCase() === 'acquire_only');
      if (!acquireOnlyPreset) {
        toast.error('Index vaults need the Acquire-Only preset, which is not available right now.');
        return;
      }
      applySelectedPreset(acquireOnlyPreset.id.toString());
      setSelectedPresetId(acquireOnlyPreset.id.toString());
      setVaultData(prev => {
        const indexBasket = prev.indexBasket?.targets ? prev.indexBasket : emptyIndexBasket();
        return {
          ...prev,
          vaultArchetype: VAULT_ARCHETYPES.INDEX_WEIGHTED,
          indexBasket,
          assetsWhitelist: basketToAssetsWhitelist(indexBasket),
        };
      });
    } else {
      setVaultData(prev => ({
        ...prev,
        vaultArchetype: VAULT_ARCHETYPES.STANDARD,
        assetsWhitelist: [createEmptyWhitelistAsset()],
      }));
    }

    if (vault) isPresetManuallyChanged.current = true;
    clearFieldError('indexBasket');
    clearFieldError('assetsWhitelist');
  };

  const handlePresetChange = value => {
    if (!value) return;

    if (vault && !isPresetManuallyChanged.current) {
      openModal('ChangePresetWarningModal', {
        onConfirm: () => {
          setSelectedPresetId(value);
          isPresetManuallyChanged.current = true;
          clearFieldError('preset');
          applySelectedPreset(value);
        },
      });
      return;
    }

    setSelectedPresetId(value);
    if (vault) isPresetManuallyChanged.current = true;
    clearFieldError('preset');
    applySelectedPreset(value);
  };

  // --- Submission ---

  const onSubmit = async () => {
    if (currentStep < steps.length) {
      await handleNextStep();
    } else {
      // ---- EVM (Robinhood) path ---------------------------------------------
      if (isRobinHood) {
        setIsSubmitting(true);
        try {
          await vaultSchema.validate(vaultData, { abortEarly: false });
          const formattedData = formatVaultData(vaultData, isRobinHood);
          setErrors({});

          const { dbVaultId } = await createEvmVault(formattedData);
          toast.success('Vault launched on Robinhood Chain!');

          await Promise.all([
            queryClient.invalidateQueries({ queryKey: ['vault', dbVaultId] }),
            queryClient.invalidateQueries({ queryKey: ['vaults'] }),
          ]);
          skipPersistRef.current = true;
          clearVaultCreationDrafts();
          setVaultData(getInitialVaultState());
          if (setVault) setVault(null);
          navigate({ to: `/vaults/${dbVaultId}` });
          await changeStep(1, true);
          setSteps(CREATE_VAULT_STEPS);
          setErrors({});
        } catch (err) {
          if (err?.name === 'ValidationError') {
            const formattedErrors = transformYupErrors(err);
            setErrors(formattedErrors);
            updateStepErrorIndicators(formattedErrors);
            toast.error(
              `Please fix before launching: ${[...new Set(Object.values(formattedErrors))].slice(0, 3).join('; ')}`,
              {
                duration: 8000,
              }
            );
            return;
          }
          // Walk the viem error cause chain to detect wallet rejection
          const isUserRejected =
            err?.name === 'UserRejectedRequestError' ||
            err?.cause?.name === 'UserRejectedRequestError' ||
            err?.cause?.cause?.name === 'UserRejectedRequestError' ||
            err?.message?.includes('User rejected the request') ||
            err?.details?.includes('User denied');
          if (isUserRejected) {
            toast.error('Vault launch cancelled by user');
            return;
          }
          if (!handleServerFieldErrors(err)) {
            console.error(err);
            toast.error(getLaunchErrorMessage(err, 'Failed to launch vault on Robinhood Chain.'));
          }
        } finally {
          setIsSubmitting(false);
        }
        return;
      }

      // ---- Cardano path (original) ------------------------------------------
      const BALANCE_STALENESS_MS = 5 * 60 * 1000;
      const isBalanceOutdated = !lastUpdated || Date.now() - lastUpdated.getTime() > BALANCE_STALENESS_MS;

      let currentBalance = vlrmBalance;

      if (isBalanceOutdated) {
        try {
          const refreshedBalance = await fetchVlrmBalance(false);
          if (refreshedBalance !== undefined) {
            currentBalance = refreshedBalance;
          }
        } catch (err) {
          console.error('Error refreshing VLRM balance:', err);
        }
      }

      const vlrmFeeSettings = vlrmFeeData?.data || {
        vlrm_creator_fee: 100,
        vlrm_creator_fee_enabled: true,
      };

      if (currentBalance < vlrmFeeSettings.vlrm_creator_fee && vlrmFeeSettings.vlrm_creator_fee_enabled) {
        const feeMessage = `You need at least ${vlrmFeeSettings.vlrm_creator_fee} VLRM to launch a vault.`;
        toast.error(feeMessage);
        setIsVisibleSwipe(true);
        return;
      }

      setIsSubmitting(true);

      try {
        await vaultSchema.validate(vaultData, { abortEarly: false });

        const formattedData = formatVaultData(vaultData, isRobinHood);
        setErrors({});

        const { data } = await VaultsApiProvider.createVault(formattedData);

        const signature = await wallet.handler.signTx(data.presignedTx, true);

        await VaultsApiProvider.launchVault({
          vaultId: data.vaultId,
          transaction: data.presignedTx,
          txId: data.txId,
          signatures: [signature],
        }).then(res => {
          if (res.data.id) {
            skipPersistRef.current = true;
            clearVaultCreationDrafts();
            setVaultData(getInitialVaultState());
            if (setVault) setVault(null);
            navigate({ to: `/vaults/${data.vaultId}` });
          }
        });
        toast.success('Vault launched successfully');

        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['vault', data.vaultId] }),
          queryClient.invalidateQueries({ queryKey: ['vaults'] }),
        ]);
        await changeStep(1, true);
        setSteps(CREATE_VAULT_STEPS);
        setErrors({});
      } catch (err) {
        console.log(err);
        if (err?.name === 'ValidationError') {
          const formattedErrors = transformYupErrors(err);
          setErrors(formattedErrors);
          updateStepErrorIndicators(formattedErrors);
          toast.error('Please fix the validation errors before submitting');
          return;
        }

        if (err?.message === 'user declined sign tx') {
          toast.error('Vault launch cancelled by user');
          return;
        }

        if (!handleServerFieldErrors(err)) {
          console.error(err);
          toast.error(
            `${getLaunchErrorMessage(err, 'Failed to launch vault.')} Your progress has been saved as a draft.`
          );
          await navigate({ to: '/profile', search: { tab: 'draft' } });
        }
      } finally {
        setIsSubmitting(false);
      }
    }
  };

  const handleStepClick = async stepId => {
    if (stepId === currentStep) return;
    // Prevent navigating to the contribution step for acquire-only vaults
    if (stepId === 2 && isAcquireOnly) return;
    if (stepId === 3 && isContributionOnly) return;
    const skipValidation = stepId < currentStep;
    await changeStep(stepId, skipValidation);
    scrollToTop();
  };

  // A saved draft opens here (/vaults/$id), not on /create, so it needs its own way into the AI flow.
  // The draft id rides along, so saving or launching from the chat updates this draft instead of
  // creating a second one; the previous chat session belongs to another draft and is dropped.
  const continueInAi = () => {
    clearVaultCreationDrafts();
    writeStoredVaultDraft({ ...vaultData, id: vaultData?.id ?? vault?.id });
    navigate({ to: '/create-ai' });
  };

  const saveDraft = async () => {
    try {
      setIsSavingDraft(true);
      const formattedData = formatVaultData(vaultData, isRobinHood);
      // Without it the API stores the column default (cardano) and the draft shows the wrong chain.
      formattedData.chainType = isRobinHood ? 'robinhood' : 'cardano';
      const existingDraftId = vaultData?.id ?? vault?.id;
      if (existingDraftId) {
        formattedData.id = existingDraftId;
      }

      const { data } = await VaultsApiProvider.saveDraft(formattedData);
      await queryClient.invalidateQueries({ queryKey: ['vault', data.id] });
      await queryClient.invalidateQueries({ queryKey: ['vaults'] });

      localStorage.removeItem('storageVault');

      await navigate({
        to: '/profile',
        search: { tab: 'draft' },
      });
    } catch (e) {
      console.log(e);
      toast.error('Failed saving draft');
    } finally {
      setIsSavingDraft(false);
    }
  };

  const handleOpenSavePresetModal = () => {
    openModal('SavePresetModal', {
      vaultData,
      onSuccess: () => queryClient.invalidateQueries({ queryKey: ['presets'] }),
    });
  };

  const handleDeletePreset = async option => {
    if (!option?.name) return;
    const presetId = option.name;
    const presetToDelete = presets.find(preset => preset?.id?.toString() === presetId);
    const presetName = presetToDelete?.name || presetToDelete?.type || option?.label || 'this preset';

    const performDelete = async () => {
      try {
        setDeletingPresetId(presetId);
        await deletePreset(presetId);
        await queryClient.invalidateQueries({ queryKey: ['presets'] });

        if (selectedPresetId === presetId) {
          // Fall back to the first preset that is not the one being deleted
          const fallbackPreset = presets.find(p => p?.id?.toString() !== presetId);
          const fallbackId = fallbackPreset?.id?.toString() ?? null;
          setSelectedPresetId(fallbackId);
          if (fallbackPreset) {
            applySelectedPreset(fallbackId);
          }
        }

        toast.success('Preset deleted');
      } catch (e) {
        console.error(e);
        toast.error('Failed to delete preset');
      } finally {
        setDeletingPresetId(null);
      }
    };

    openModal('DeletePresetConfirmModal', {
      presetName,
      onConfirm: performDelete,
    });
  };

  const handleDeleteDraft = () => {
    if (!vault?.id) {
      toast.error('No draft to delete');
      return;
    }

    const performDelete = async () => {
      try {
        setIsSavingDraft(true);
        await VaultsApiProvider.deleteDraft(vault.id);
        await queryClient.invalidateQueries({ queryKey: ['vault', vault.id] });
        await queryClient.invalidateQueries({ queryKey: ['vaults'] });

        toast.success('Draft deleted successfully');
        navigate({
          to: '/profile',
          search: { tab: 'draft' },
        });
      } catch (e) {
        console.error(e);
        toast.error('Failed to delete draft');
      } finally {
        setIsSavingDraft(false);
      }
    };

    openModal('DeleteDraftConfirmModal', {
      vaultName: vaultData.name || vault.name,
      onConfirm: performDelete,
    });
  };

  const handleResetVault = () => {
    setIsResetModalOpen(true);
  };

  const resetVault = async () => {
    skipPersistRef.current = true;
    clearVaultCreationDrafts();

    // On an index-only chain the starting point is the acquire-only index vault,
    // not whatever preset happens to be first.
    const startsAsIndexVault = archetypes.defaultArchetype === VAULT_ARCHETYPES.INDEX_WEIGHTED;
    const acquireOnlyPreset = presets.find(preset => preset?.type?.toLowerCase() === 'acquire_only');
    const firstPreset = (startsAsIndexVault && acquireOnlyPreset) || presets[0] || null;
    const resetData = getInitialVaultState();

    if (startsAsIndexVault) {
      const indexBasket = emptyIndexBasket();
      resetData.vaultArchetype = VAULT_ARCHETYPES.INDEX_WEIGHTED;
      resetData.indexBasket = indexBasket;
      resetData.assetsWhitelist = basketToAssetsWhitelist(indexBasket);
    }

    if (firstPreset?.config) {
      const config = firstPreset.config;
      resetData.preset = firstPreset.type || 'simple';
      resetData.preset_id = firstPreset.id ?? null;
      resetData.tokensForAcquires = config.tokensForAcquires ?? null;
      resetData.acquireReserve = config.acquireReserve ?? null;
      resetData.liquidityPoolContribution = config.liquidityPoolContribution ?? null;
      resetData.creationThreshold = config.creationThreshold ?? null;
      resetData.voteThreshold = 0;
      resetData.cosigningThreshold = config.cosigningThreshold ?? null;
      resetData.executionThreshold = config.executionThreshold ?? null;
    }
    if (firstPreset?.type?.toLowerCase() === 'acquire_only') {
      resetData.isAcquireOnly = true;
      resetData.tokensForAcquires = 100;
    }

    skipPersistRef.current = false;
    resolvedForVaultRef.current = null;
    setVaultData(resetData);
    await changeStep(1, true);
    setSteps(CREATE_VAULT_STEPS);
    setErrors({});
    setVisitedSteps(new Set([1]));
    setSelectedPresetId(firstPreset?.id?.toString() ?? null);
    isPresetManuallyChanged.current = false;

    if (setVault) {
      setVault(resetData);
    }

    toast.success('Vault creation form has been reset');
  };

  // --- Render helpers ---

  const renderStepContent = step => {
    switch (step) {
      case 1:
        return (
          <ConfigureVault
            data={vaultData}
            errors={errors}
            updateField={updateField}
            presetOptions={presetOptions}
            presetValue={selectedPresetId || ''}
            onPresetChange={handlePresetChange}
            onDeletePreset={handleDeletePreset}
            deletingPresetId={deletingPresetId}
            onImageUploadingChange={setIsImageUploading}
            onRemoveWhitelistItem={handleRemoveWhitelistItem}
            onArchetypeChange={handleArchetypeChange}
          />
        );
      case 2:
        return (
          <AssetContribution data={vaultData} errors={errors} updateField={updateField} isRobinHood={isRobinHood} />
        );
      case 3:
        return (
          <AcquireWindow
            data={vaultData}
            errors={errors}
            updateField={updateField}
            isPresetConfigLocked={isPresetConfigLocked}
            isAdvancedPresetAvailable={isAdvancedPresetAvailable}
          />
        );
      case 4:
        return (
          <Governance
            data={vaultData}
            errors={errors}
            updateField={updateField}
            isPresetConfigLocked={isPresetConfigLocked}
            isAdvancedPresetAvailable={isAdvancedPresetAvailable}
          />
        );
      case 5:
        return (
          <Launch
            data={vaultData}
            setCurrentStep={async stepId => {
              await changeStep(stepId, stepId < currentStep);
            }}
            errors={errors}
            updateField={updateField}
          />
        );
      default:
        return null;
    }
  };

  const renderPresetsLoadingState = () => (
    <div className="my-16 flex flex-col items-center justify-center gap-6 py-20">
      <div className="relative w-16 h-16">
        <div className="absolute inset-0 rounded-full border-4 border-steel-700" />
        <div className="absolute inset-0 rounded-full border-4 border-transparent border-t-orange-500 animate-spin" />
      </div>
      <div className="flex flex-col items-center gap-3">
        <p className="text-white font-russo uppercase text-sm tracking-widest">Loading presets</p>
        <div className="flex gap-1.5">
          {[0, 150, 300].map(delay => (
            <span
              key={delay}
              className="w-1.5 h-1.5 rounded-full bg-orange-500 animate-bounce"
              style={{ animationDelay: `${delay}ms` }}
            />
          ))}
        </div>
      </div>
    </div>
  );

  const renderPresetsErrorState = () => (
    <div className="my-16 flex flex-col items-center justify-center py-16">
      <div className="p-6 bg-red-900/20 border border-red-600/30 rounded-lg max-w-lg w-full">
        <div className="flex items-start gap-3">
          <AlertCircle className="w-6 h-6 text-red-500 flex-shrink-0 mt-0.5" />
          <div className="flex-1">
            <h3 className="text-red-400 font-bold text-lg mb-1">Failed to Load Presets</h3>
            <p className="text-red-300 text-sm mb-4">
              Vault presets could not be fetched from the server. Vault creation requires presets to be loaded
              successfully.
            </p>
            <button
              onClick={() => refetchPresets()}
              className="flex items-center gap-2 text-sm font-semibold text-red-300 hover:text-white transition-colors"
            >
              <RefreshCcw className="w-4 h-4" />
              Try again
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  const renderButtons = () => {
    if (currentStep === 5) {
      return (
        <div className="flex justify-center gap-4 py-8">
          {isAdvancedPresetAvailable && (
            <SecondaryButton
              className="uppercase font-semibold"
              disabled={
                isSubmitting ||
                isSavingDraft ||
                isFormBlocked ||
                presets.filter(preset => preset.type === 'custom').length >= 3
              }
              onClick={handleOpenSavePresetModal}
            >
              Save preset
            </SecondaryButton>
          )}
          <PrimaryButton
            className="uppercase"
            disabled={
              isSubmitting ||
              isFormBlocked ||
              !(isRobinHood ? isEvmConnected : wallet.isConnected) ||
              (IS_MAINNET && !canCreateVaults)
            }
            onClick={onSubmit}
            title={IS_MAINNET && !canCreateVaults ? 'Your wallet is not authorized to create vaults' : ''}
          >
            {isSubmitting
              ? 'Launching...'
              : !(isRobinHood ? isEvmConnected : wallet.isConnected)
                ? 'Connect wallet to launch'
                : 'Confirm & launch'}
          </PrimaryButton>
        </div>
      );
    }
    return (
      <div className="flex justify-center gap-4 py-8">
        {currentStep > 1 && (
          <SecondaryButton
            size="lg"
            disabled={isSubmitting || isSavingDraft || isFormBlocked}
            onClick={handlePreviousStep}
          >
            <ChevronLeft size={24} />
            <span className="uppercase">Back</span>
          </SecondaryButton>
        )}
        {vault && vault.vaultStatus === 'draft' && (
          <SecondaryButton
            size="lg"
            disabled={isSubmitting || isSavingDraft || isFormBlocked}
            onClick={handleDeleteDraft}
          >
            Delete draft
          </SecondaryButton>
        )}
        <SecondaryButton size="lg" disabled={isSubmitting || isSavingDraft || isFormBlocked} onClick={saveDraft}>
          Save for later
        </SecondaryButton>
        <PrimaryButton
          size="lg"
          disabled={
            isSubmitting || isSavingDraft || isImageUploading || isFormBlocked || (IS_MAINNET && !canCreateVaults)
          }
          onClick={handleNextStep}
          title={IS_MAINNET && !canCreateVaults ? 'Your wallet is not authorized to create vaults' : ''}
        >
          {isImageUploading ? (
            <div className="flex items-center gap-2">
              <Spinner size="sm" />
            </div>
          ) : (
            <>
              <span className="uppercase">Next</span>
              <ChevronRight size={24} />
            </>
          )}
        </PrimaryButton>
      </div>
    );
  };

  const stepOptions = visibleSteps.map((step, index) => ({
    value: step.id.toString(),
    label: `${index + 1}. ${step.title}`,
  }));

  const handleStepSelect = stepId => {
    handleStepClick(parseInt(stepId));
  };

  return (
    <div className="pb-8">
      {IS_MAINNET && !canCreateVaults && (
        <div className="mb-6 p-4 bg-red-900/20 border border-red-600/30 rounded-lg">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <h3 className="text-red-500 font-bold text-lg mb-1">Vault Creation Not Authorized</h3>
              <p className="text-red-300 text-sm">
                Your wallet address is not currently authorized to create vaults. Vault creation is restricted.
              </p>
            </div>
          </div>
        </div>
      )}
      <button
        onClick={handleResetVault}
        disabled={isSubmitting || isSavingDraft}
        className="fixed bottom-[124px] right-4 z-50 flex h-11 items-center justify-center gap-2 px-3.5 sm:w-40 sm:px-0 md:bottom-[136px] md:right-6 bg-steel-850 hover:bg-steel-800 text-white rounded-full shadow-lg transition-colors group border border-steel-750 disabled:opacity-50 disabled:cursor-not-allowed"
        aria-label="Reset vault creation"
        title="Reset vault creation"
      >
        <RotateCcw className="w-5 h-5 group-hover:-rotate-45 transition-transform duration-300" />
        <span className="hidden sm:inline text-sm font-semibold">Reset</span>
      </button>
      <button
        onClick={scrollToTutorial}
        className="fixed bottom-[68px] right-4 z-50 flex h-11 items-center justify-center gap-2 px-3.5 sm:w-40 sm:px-0 md:bottom-20 md:right-6 bg-steel-850 hover:bg-steel-800 text-white rounded-full shadow-lg transition-colors group border border-steel-750"
        aria-label="Scroll to tutorial"
        type="button"
      >
        <BookOpen className="w-5 h-5 group-hover:rotate-12 transition-transform duration-300" />
        <span className="hidden sm:inline text-sm font-semibold">Tutorial</span>
        <ChevronDown className="hidden sm:block w-4 h-4 group-hover:translate-y-1 transition-transform duration-300" />
      </button>
      {showAiLink && vault?.id && (
        <div className="mb-6 flex justify-end">
          <button
            className="flex items-center gap-2 text-dark-100 transition-colors hover:text-white"
            type="button"
            onClick={continueInAi}
          >
            <Sparkles className="h-4 w-4" />
            <span className="font-russo text-sm uppercase">Continue with AI</span>
          </button>
        </div>
      )}
      <div className="md:hidden mb-8">
        <LavaSelect
          label="Current Step"
          options={stepOptions}
          value={currentStep.toString()}
          onChange={handleStepSelect}
          placeholder="Select a step"
        />
        <div className="mt-4 p-4 bg-steel-850 rounded-lg border border-steel-750">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-dark-100 uppercase font-russo">
                {isStepFullyComplete(currentStep, vaultData) ? 'completed' : 'in progress'}
              </p>
              <p className="text-lg font-bold text-white">
                {visibleSteps.find(step => step.id === currentStep)?.title || ''}
              </p>
            </div>
            {visibleSteps.find(step => step.id === currentStep)?.hasErrors && (
              <div className="w-8 h-8 bg-red-600 rounded-full flex items-center justify-center">
                <span className="text-white font-bold">!</span>
              </div>
            )}
          </div>
        </div>
      </div>
      <div className="hidden md:flex relative items-center mb-8">
        {visibleSteps.map((step, index) => (
          <div key={`step-${step.id}`} className="flex-1 flex flex-col items-center relative">
            <button
              className="focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 rounded-md flex flex-col items-center"
              type="button"
              onClick={() => handleStepClick(step.id)}
            >
              {step.hasErrors && (
                <div className="absolute -top-4 left-1/2 transform -translate-x-1/2 z-20">
                  <span className="w-6 h-6 bg-red-600 rounded-full flex items-center justify-center">!</span>
                </div>
              )}
              <div className="relative z-10">
                <LavaStepCircle isActive={currentStep === step.id} number={index + 1} status={step.status} />
              </div>
              <p className="uppercase font-russo text-sm text-dark-100 mt-8">{step.status}</p>
              <p className="font-bold text-2xl whitespace-nowrap">{step.title}</p>
            </button>
            {index < visibleSteps.length - 1 && (
              <div
                className={`absolute top-[25%] -right-[15%] lg:-right-[25%] w-[30%] lg:w-[45%] h-[3px] 
                  ${step.id < currentStep ? 'bg-orange-gradient' : 'bg-white/10'}
                `}
                style={{ transform: 'translateX(0)' }}
              />
            )}
          </div>
        ))}
      </div>
      <>
        {isPresetsLoading
          ? renderPresetsLoadingState()
          : isPresetsError
            ? renderPresetsErrorState()
            : renderStepContent(currentStep)}
      </>
      <>{renderButtons()}</>
      <Dialog open={isVisibleSwipe} onOpenChange={() => setIsVisibleSwipe(false)}>
        <DialogContent className="sm:max-w-4xl items-center justify-center pt-8 bg-steel-950 border-none max-h-[90vh] flex w-full">
          {isVisibleSwipe ? (
            <Suspense fallback={<div className="px-12 py-10 text-dark-100">Loading swap widget…</div>}>
              <LazySwapComponent
                config={{
                  defaultTokenOut: import.meta.env.VITE_SWAP_VLRM_TOKEN_ID,
                  supportedTokens: [import.meta.env.VITE_SWAP_VLRM_TOKEN_ID],
                }}
              />
            </Suspense>
          ) : null}
        </DialogContent>
      </Dialog>
      <ResetVaultConfirmModal
        isOpen={isResetModalOpen}
        onClose={() => setIsResetModalOpen(false)}
        onConfirm={resetVault}
      />
      <VaultCreationTutorial isAcquireOnly={!!vaultData.isAcquireOnly} />
    </div>
  );
};
