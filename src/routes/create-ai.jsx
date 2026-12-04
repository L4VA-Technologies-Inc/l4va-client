import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute, Navigate, useNavigate } from '@tanstack/react-router';
import { AnimatePresence, motion, MotionConfig, useDragControls } from 'framer-motion';
import { ArrowLeft, X } from 'lucide-react';
import toast from 'react-hot-toast';

import { getLaunchErrorMessage } from '@/utils/launchError';
import { AiVaultChat } from '@/components/vaults/ai/AiVaultChat';
import { AiVaultPreview } from '@/components/vaults/ai/AiVaultPreview';
import { AI_VAULT_STORAGE_META_KEY } from '@/components/vaults/ai/aiVault.utils';
import { useAiVaultBuilder } from '@/components/vaults/ai/useAiVaultBuilder';
import {
  BPS,
  INDEX_DEFAULT_RESERVE_BPS,
  VAULT_ARCHETYPES,
  emptyIndexBasket,
  evenWeights,
} from '@/components/vaults/index/indexVault.utils';
import { CREATE_VAULT_STEPS, vaultSchema } from '@/components/vaults/constants/vaults.constants';
import PrimaryButton from '@/components/shared/PrimaryButton';
import { LaunchVaultConfirmModal } from '@/components/modals/LaunchVaultConfirmModal';
import { ResetVaultConfirmModal } from '@/components/modals/ResetVaultConfirmModal';
import { useLaunchVault } from '@/hooks/useLaunchVault';
import { useAuth } from '@/lib/auth/auth';
import { useModalControls } from '@/lib/modals/modal.context';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useNetwork } from '@/hooks/useNetwork';
import { useAssetSource } from '@/hooks/useAssetSource';
import { VaultsApiProvider } from '@/services/api/vaults';
import { formatVaultData } from '@/components/vaults/utils/vaults.utils';
import { tickerLookalikeWarning } from '@/utils/tickerImpersonation';

const EVM_ADDRESS_RE = /0x[0-9a-fA-F]{40}(?![0-9a-fA-F])/g;

// A positive percentage: "15%", "12.5 %". A sign or digit right before it ("-38%") rules it out,
// so a drawdown column next to the weight is never read as the weight.
const WEIGHT_RE = /(?:^|[^\d.+\-−])(\d{1,3}(?:\.\d+)?)\s*%/;

/**
 * Basket rows from a chat message: distinct EVM addresses in the order written, each with the
 * weight (%) written for it, or null. The message is read one way throughout: if a percentage
 * comes before the first address, every weight is the first positive percentage between the
 * previous address and this one (table rows: "NVDA 15% -38% 0x…"); otherwise it is the first one
 * after the address on its own line ("0x… 15%").
 */
const extractBasketRows = text => {
  const matches = [...text.matchAll(EVM_ADDRESS_RE)];
  if (!matches.length) return [];
  const weightsFirst = WEIGHT_RE.test(text.slice(0, matches[0].index));
  const rows = [];
  const seen = new Set();
  matches.forEach((match, i) => {
    const address = match[0].toLowerCase();
    if (seen.has(address)) return;
    seen.add(address);
    const prevEnd = i > 0 ? matches[i - 1].index + matches[i - 1][0].length : 0;
    const before = text.slice(prevEnd, match.index);
    const end = match.index + match[0].length;
    const nextStart = i + 1 < matches.length ? matches[i + 1].index : text.length;
    const after = text.slice(end, nextStart).split('\n')[0];
    const found = (weightsFirst ? before : after).match(WEIGHT_RE);
    const weight = found ? Number(found[1]) : null;
    rows.push({ address, weight: weight > 0 && weight <= 100 ? weight : null });
  });
  return rows;
};

/**
 * Weights in bps summing to exactly 10000. Uses the weights the user wrote when every row has one
 * (scaled to 100% if they do not add up, rounding remainder to the largest shares); otherwise
 * splits evenly.
 */
const basketWeights = rows => {
  if (!rows.length || rows.some(r => r.weight === null)) return evenWeights(rows.length);
  const sum = rows.reduce((acc, r) => acc + r.weight, 0);
  const exact = rows.map(r => (r.weight / sum) * BPS);
  const bps = exact.map(Math.floor);
  let remainder = BPS - bps.reduce((a, b) => a + b, 0);
  exact
    .map((v, i) => ({ i, frac: v - Math.floor(v) }))
    .sort((a, b) => b.frac - a.frac)
    .forEach(({ i }) => {
      if (remainder > 0) {
        bps[i] += 1;
        remainder -= 1;
      }
    });
  return bps;
};

const CreateAiComponent = () => {
  const { isAuthenticated, isLoading } = useAuth();
  const navigate = useNavigate();
  const builder = useAiVaultBuilder();
  const { launchVault } = useLaunchVault();
  const { openModal } = useModalControls();
  const [isLaunching, setIsLaunching] = useState(false);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  // Snapshot of the draft as last saved (id left out: saving assigns it). Save draft only shows
  // once the user has done something and the draft differs from what was saved.
  const [savedDraftKey, setSavedDraftKey] = useState(null);
  const queryClient = useQueryClient();
  const { isRobinHood } = useNetwork();
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  const sheetDrag = useDragControls();
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  // On mobile the draft is a sheet over the chat, so it stays closed until the user asks for it.
  const [showPreview, setShowPreview] = useState(() => window.matchMedia('(min-width: 1024px)').matches);
  const userCollapsedPreview = useRef(false);

  // Slide the draft open as soon as the conversation starts populating it, so fields appear live.
  useEffect(() => {
    if (!isDesktop || userCollapsedPreview.current) return;
    if (builder.isSending || builder.aiFields.length > 0) {
      setShowPreview(true);
    }
  }, [isDesktop, builder.isSending, builder.aiFields.length]);

  // Close the sheet when shrinking to mobile, and lock the page behind it while it is open.
  useEffect(() => {
    if (!isDesktop) setShowPreview(false);
  }, [isDesktop]);

  const isSheetOpen = !isDesktop && showPreview;
  useEffect(() => {
    if (!isSheetOpen) return;
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
    };
  }, [isSheetOpen]);

  const togglePreview = () => {
    setShowPreview(prev => {
      const next = !prev;
      userCollapsedPreview.current = !next;
      return next;
    });
  };

  const openInForm = (startStep = CREATE_VAULT_STEPS.length) => {
    localStorage.setItem('storageVault', JSON.stringify(builder.vault));
    localStorage.setItem(AI_VAULT_STORAGE_META_KEY, JSON.stringify({ source: 'ai', startStep }));
    navigate({ to: '/create' });
  };

  // An index vault's asset picker IS the basket editor, so "choose_assets" and "choose_basket"
  // open the same modal. Show one button for them instead of two that do the same thing.
  const isIndexDraft = builder.vault.vaultArchetype === VAULT_ARCHETYPES.INDEX_WEIGHTED;
  const chatMessages = useMemo(() => {
    if (!isIndexDraft) return builder.messages;
    return builder.messages.map(message => {
      if (!message.options?.length) return message;
      let hasBasketOption = false;
      const options = message.options.filter(option => {
        const value = typeof option === 'string' ? option : option?.value;
        if (value !== 'choose_assets' && value !== 'choose_basket') return true;
        if (hasBasketOption) return false;
        hasBasketOption = true;
        return true;
      });
      return options.length === message.options.length ? message : { ...message, options };
    });
  }, [builder.messages, isIndexDraft]);

  // The chat owns the image flow; the pickers are the reserved actions that need a modal.
  const handleOptionSelect = option => {
    // An index vault's tokens are its basket, so an asset picker request opens the basket too.
    const isIndexVault = builder.vault.vaultArchetype === VAULT_ARCHETYPES.INDEX_WEIGHTED;
    if (option.value === 'choose_basket' || (option.value === 'choose_assets' && isIndexVault)) {
      openModal('AiIndexBasketModal', {
        basket: builder.vault.indexBasket,
        setBasket: basket => builder.updateVaultField('indexBasket', basket),
      });
      return;
    }
    if (option.value === 'choose_assets') {
      openModal('AiAssetWhitelistModal', {
        whitelist: builder.vault.assetsWhitelist || [],
        setWhitelist: assets => builder.updateVaultField('assetsWhitelist', assets),
        isExpandable: builder.vault.isExpandableAssetWhitelist,
        onExpandableChange: checked => builder.updateVaultField('isExpandableAssetWhitelist', checked),
      });
      return;
    }
    builder.sendMessage(option.value);
  };

  // Token addresses pasted in the chat ARE the basket: the assistant never sets addresses itself, so
  // build the basket here (the weights written next to each address, or equal weights; 10% cash reserve), send it with the turn, and open the
  // basket modal so the user sees exactly what was added and can adjust the weights.
  const assetSource = useAssetSource();
  const handleSend = async text => {
    const rows = isRobinHood && isIndexDraft ? extractBasketRows(text) : [];
    if (!rows.length) return builder.sendMessage(text);
    const addresses = rows.map(r => r.address);

    let tokens;
    try {
      tokens = await assetSource.lookupPolicies(addresses);
    } catch (err) {
      console.error('Token lookup failed:', err);
      tokens = [];
    }
    const weights = basketWeights(rows);
    const basket = {
      ...emptyIndexBasket(),
      ...builder.vault.indexBasket,
      reserveBps: INDEX_DEFAULT_RESERVE_BPS,
      targets: addresses.map((address, i) => {
        const token = tokens[i] || {};
        return {
          assetAddress: address,
          symbol: token.name || token.assetName || '',
          name: token.collectionName || token.name || '',
          image: token.imageUrl || token.image || null,
          weightBps: weights[i],
        };
      }),
    };
    await builder.sendMessage(text, { indexBasket: basket });
    // Opened once the turn is merged (effect below): the modal writes through the builder of the
    // render it opened in, so opening it mid-turn would lose either the reply or the user's edits.
    setShowBasketAfterTurn(true);
  };

  const [showBasketAfterTurn, setShowBasketAfterTurn] = useState(false);
  useEffect(() => {
    if (!showBasketAfterTurn || builder.isSending) return;
    setShowBasketAfterTurn(false);
    openModal('AiIndexBasketModal', {
      basket: builder.vault.indexBasket,
      setBasket: next => builder.updateVaultField('indexBasket', next),
    });
  }, [showBasketAfterTurn, builder, openModal]);

  // The assistant requests a launch through a backend-validated action; the user still confirms it.
  const launchRequest = builder.pendingAction?.name === 'launch_vault' ? builder.pendingAction : null;

  const { data: supportedTokens } = useQuery({
    queryKey: ['index-supported-tokens'],
    queryFn: () => VaultsApiProvider.getIndexSupportedTokens(),
    staleTime: 10 * 60 * 1000,
    retry: 1,
    enabled: !!launchRequest,
  });
  const tickerWarning = isRobinHood
    ? tickerLookalikeWarning(
        builder.vault?.vaultTokenTicker,
        (supportedTokens?.tokens ?? []).map(t => t.symbol)
      )
    : null;

  const handleLaunch = async () => {
    if (isLaunching) return;
    if (builder.tickerConflict) {
      userCollapsedPreview.current = false;
      setShowPreview(true);
      toast.error(`The ticker ${builder.tickerConflict.ticker} is already used by another vault — choose another one.`);
      return;
    }

    setIsLaunching(true);
    try {
      await launchVault(builder.vault, {
        onSuccess: () => {
          builder.clearAction();
          builder.reset();
        },
      });
      toast.success('Vault launched successfully');
    } catch (error) {
      if (error?.name === 'ValidationError') {
        // Name the fields, otherwise the user has no way to tell what blocked the launch.
        const reasons = [...new Set((error.inner?.length ? error.inner : [error]).map(issue => issue.message))];
        toast.error(`Can't launch yet: ${reasons.slice(0, 3).join('; ')}`, { duration: 8000 });
      } else if (error?.code === 'INSUFFICIENT_VLRM') {
        toast.error(error.message);
      } else if (
        error?.name === 'UserRejectedRequestError' ||
        error?.message === 'user declined sign tx' ||
        error?.message?.includes('User rejected the request')
      ) {
        toast.error('Vault launch cancelled by user');
      } else {
        console.error(error);
        toast.error(getLaunchErrorMessage(error));
      }
    } finally {
      setIsLaunching(false);
    }
  };

  // Same gate the preview's own launch button uses.
  const canLaunch = vaultSchema.isValidSync(builder.vault) && !builder.tickerConflict;
  // The assistant can call the draft ready while the schema still rejects it (e.g. a stale date), so
  // the chat CTA follows either signal and, when the schema disagrees, shows what is blocking.
  const showLaunchCta = canLaunch || builder.status === 'ready';
  const handleChatLaunch = () => {
    if (!canLaunch) {
      userCollapsedPreview.current = false;
      setShowPreview(true);
    }
    handleLaunch();
  };

  // Same endpoint as the manual form's "Save draft". The returned id is kept on the vault, so saving
  // again (or launching) updates this draft instead of creating another one. The chat stays open.
  const draftKey = useMemo(() => JSON.stringify({ ...builder.vault, id: undefined }), [builder.vault]);
  const hasDraftActivity =
    builder.messages.some(message => message.role === 'user') ||
    builder.aiFields.length > 0 ||
    builder.lockedFields.length > 0;
  const canSaveDraft = hasDraftActivity && draftKey !== savedDraftKey;

  const handleSaveDraft = async () => {
    if (isSavingDraft) return;
    setIsSavingDraft(true);
    try {
      const keyAtSave = draftKey;
      const payload = formatVaultData(builder.vault, isRobinHood);
      if (builder.vault.id) payload.id = builder.vault.id;
      const { data } = await VaultsApiProvider.saveDraft(payload);
      if (data?.id && data.id !== builder.vault.id) {
        await builder.updateVaultField('id', data.id, { lock: false });
      }
      setSavedDraftKey(keyAtSave);
      await queryClient.invalidateQueries({ queryKey: ['vaults'] });
      toast.success('Draft saved. Find it in your profile under Drafts.');
    } catch (error) {
      console.error(error);
      toast.error('Failed saving draft');
    } finally {
      setIsSavingDraft(false);
    }
  };

  const renderPreview = (isSheet = false) => (
    <AiVaultPreview
      isSheet={isSheet}
      aiFields={builder.aiFields}
      isLaunching={isLaunching}
      missingFields={builder.missingFields}
      status={builder.status}
      tickerConflict={builder.tickerConflict}
      vault={builder.vault}
      isUploadingImage={builder.isUploadingImage}
      onGenerateImageRequest={builder.startImageGeneration}
      onUploadImage={builder.uploadImage}
      onLaunch={handleLaunch}
      onReset={() => setIsResetModalOpen(true)}
      isSavingDraft={isSavingDraft}
      onSaveDraft={canSaveDraft || isSavingDraft ? handleSaveDraft : undefined}
      onSendMessage={builder.sendMessage}
      onUpdateVault={builder.updateVaultField}
    />
  );

  if (isLoading) {
    return null;
  }

  if (!isAuthenticated) {
    return <Navigate to="/" />;
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex h-[calc(var(--app-height,100dvh)-var(--header-height)-var(--content-space-top))] flex-col overflow-hidden lg:pb-6">
        <div className="flex shrink-0 flex-col items-start gap-2 pb-3 md:flex-row md:py-4 md:items-center md:justify-between">
          <button
            className="group order-last flex items-center gap-2 text-dark-100 transition-colors duration-150 hover:text-white active:opacity-70 md:order-none"
            type="button"
            onClick={() => openInForm(1)}
          >
            <ArrowLeft className="w-4 h-4 transition-transform duration-150 ease-out group-hover:-translate-x-0.5" />
            <span className="uppercase font-russo text-sm">Manual setup</span>
          </button>
          <span className="order-first font-russo text-2xl uppercase tracking-tight md:order-none md:text-3xl">
            Create token with AI
          </span>
          <span className="hidden w-32 md:block" />
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-6 lg:flex-row lg:items-stretch">
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <AiVaultChat
              isGeneratingImage={builder.isGeneratingImage}
              isPreviewOpen={showPreview}
              isSending={builder.isSending}
              isUploadingImage={builder.isUploadingImage}
              messages={chatMessages}
              onGenerateImage={builder.generateImage}
              onOptionSelect={handleOptionSelect}
              onSend={handleSend}
              onStartImageGeneration={builder.startImageGeneration}
              onTogglePreview={togglePreview}
              onUploadImage={builder.uploadImage}
              canLaunch={showLaunchCta}
              isLaunching={isLaunching}
              onLaunch={handleChatLaunch}
            />
          </div>
          <AnimatePresence initial={false}>
            {isDesktop && showPreview && (
              <motion.div
                key="preview"
                animate={{ opacity: 1, x: 0 }}
                className="w-full shrink-0 lg:min-h-0 lg:w-[380px] lg:overflow-y-auto lg:overscroll-contain"
                exit={{ opacity: 0, x: 16 }}
                initial={{ opacity: 0, x: 16 }}
                transition={{ type: 'spring', bounce: 0, duration: 0.35 }}
              >
                {renderPreview()}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <AnimatePresence>
          {isSheetOpen && (
            <motion.div key="preview-sheet" className="fixed inset-0 z-50">
              <motion.div
                animate={{ opacity: 1 }}
                className="absolute inset-0 bg-black/60"
                exit={{ opacity: 0 }}
                initial={{ opacity: 0 }}
                onClick={togglePreview}
              />
              <motion.div
                animate={{ y: 0 }}
                className="absolute inset-x-0 bottom-0 flex max-h-[88dvh] flex-col rounded-t-3xl border-t border-steel-750 bg-primary-background"
                drag="y"
                dragConstraints={{ top: 0, bottom: 0 }}
                dragElastic={{ top: 0, bottom: 0.6 }}
                dragListener={false}
                dragControls={sheetDrag}
                exit={{ y: '100%' }}
                initial={{ y: '100%' }}
                transition={{ type: 'spring', bounce: 0, duration: 0.35 }}
                onDragEnd={(_, info) => {
                  if (info.offset.y > 100 || info.velocity.y > 500) togglePreview();
                }}
              >
                <div
                  className="flex shrink-0 touch-none items-center justify-between px-4 pb-2 pt-3"
                  onPointerDown={event => sheetDrag.start(event)}
                >
                  <span className="w-8" />
                  <span className="h-1.5 w-10 rounded-full bg-steel-750" />
                  <button
                    aria-label="Close settings"
                    className="rounded-lg p-1.5 text-dark-100"
                    type="button"
                    onClick={togglePreview}
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[max(16px,env(safe-area-inset-bottom))]">
                  {renderPreview(true)}
                </div>
                {canLaunch && (
                  <div className="shrink-0 border-t border-steel-850 px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-3">
                    <PrimaryButton className="w-full uppercase" disabled={isLaunching} onClick={handleLaunch}>
                      {isLaunching ? 'Launching...' : 'Confirm & launch'}
                    </PrimaryButton>
                  </div>
                )}
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
        {launchRequest && (
          <LaunchVaultConfirmModal
            description={launchRequest.description}
            isLaunching={isLaunching}
            isOpen
            vaultName={builder.vault?.name}
            warning={tickerWarning}
            onClose={builder.clearAction}
            onConfirm={handleLaunch}
          />
        )}
        <ResetVaultConfirmModal
          isOpen={isResetModalOpen}
          onClose={() => setIsResetModalOpen(false)}
          onConfirm={() => {
            userCollapsedPreview.current = false;
            setShowPreview(false);
            builder.reset();
          }}
        />
      </div>
    </MotionConfig>
  );
};

export const Route = createFileRoute('/create-ai')({
  component: CreateAiComponent,
});
