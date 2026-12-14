import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';

import {
  AI_VAULT_CHAT_SESSION_KEY,
  buildAiGreeting,
  buildVaultFromAiDraft,
  buildVaultImagePrompt,
  clearVaultCreationDrafts,
  collectIncompleteFields,
  dropInvalidFields,
  enforceVaultCoherence,
  mergeResolvedAssets,
  readStoredVaultDraft,
  validateAiDraftFields,
  writeStoredVaultDraft,
} from './aiVault.utils';
import { createSmoothTextRevealer } from './smoothTextRevealer';

import { getInitialVaultState } from '@/components/vaults/constants/vaults.constants';
import { VAULT_ARCHETYPES } from '@/components/vaults/index/indexVault.utils';
import { environments } from '@/constants/core.constants';
import { useNetwork } from '@/hooks/useNetwork';
import { useVaultSpec } from '@/components/vaults/constants/vaultSpecBounds';
import { useVaultArchetypes } from '@/hooks/useVaultArchetypes';
import { AiApiProvider } from '@/services/api/ai';
import { CoreApiProvider } from '@/services/api/core';
import { usePresets } from '@/services/api/queries';

const MAX_CORRECTION_ATTEMPTS = 2;
const MAX_HISTORY_MESSAGES = 30;

/** Tokens the user named in chat become the basket; the server matched them to the supported list. */
const withAiBasket = (vault, response) => {
  const targets = response?.indexBasket?.targets;
  if (vault.vaultArchetype !== VAULT_ARCHETYPES.INDEX_WEIGHTED || !targets?.length) return vault;
  return enforceVaultCoherence({ ...vault, indexBasket: { ...vault.indexBasket, targets } });
};

/**
 * Puts every field the user set by hand back to their value. Runs after the whole AI merge
 * (draft, preset, coherence, basket, reset), so nothing the assistant returns can change it.
 */
const pinLockedFields = (candidate, userVault, lockedFields) => {
  if (!lockedFields.length) return candidate;
  const next = { ...candidate };
  lockedFields.forEach(key => {
    if (key in userVault) next[key] = userVault[key];
    else delete next[key];
  });
  return next;
};

const readSession = () => {
  try {
    const stored = sessionStorage.getItem(AI_VAULT_CHAT_SESSION_KEY);
    return stored ? JSON.parse(stored) : null;
  } catch {
    return null;
  }
};

// Only role/content reaches the model: image widgets and attachments are UI state, not conversation.
const toHistoryPayload = history =>
  history.slice(-MAX_HISTORY_MESSAGES).map(({ role, content }) => ({ role, content }));

/** Drops a trailing image-prompt card once it has been used or superseded. */
const withoutTrailingGenerator = messages =>
  messages.length && messages[messages.length - 1].widget?.type === 'image-generator'
    ? messages.slice(0, -1)
    : messages;

/** "fooBarBaz" / "assets[0].id" -> "foo bar baz" (top-level field only). */
const humanizeField = path =>
  String(path)
    .split(/[.[]/)[0]
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .toLowerCase();

/** Tells the user what is still left after the image, so the conversation has a clear next step. */
const describeRemainingSteps = missingFields => {
  const remaining = [...new Set(missingFields.map(humanizeField))].filter(Boolean);
  if (!remaining.length) return 'Everything else is filled in, so the vault is ready to review and launch.';
  return `Still left: ${remaining.join(', ')}.`;
};

export const useAiVaultBuilder = () => {
  const restored = useRef(readSession()).current;
  const { network, isRobinHood } = useNetwork();
  useVaultSpec(network);

  const [messages, setMessages] = useState(() => restored?.messages ?? [buildAiGreeting(isRobinHood)]);
  // The draft is shared with the manual create form via localStorage, so a manual edit made
  // between visits wins over this hook's own (possibly stale) session snapshot.
  const archetypes = useVaultArchetypes();
  const [vault, setVault] = useState(() => readStoredVaultDraft() ?? restored?.vault ?? getInitialVaultState());

  // The assistant never picks a vault type — it builds the one this chain
  // offers. Stamping it on every draft (including a reset or a fresh AI draft,
  // which start from the standard initial state) keeps the chat, the preview and
  // the launch payload on the same product; otherwise launch hits "Standard
  // vaults are not available".
  const withChainArchetype = useCallback(
    draft =>
      archetypes.isLoading || archetypes.isArchetypeAvailable(draft.vaultArchetype)
        ? draft
        : enforceVaultCoherence({ ...draft, vaultArchetype: archetypes.defaultArchetype }),
    [archetypes]
  );
  useEffect(() => {
    setVault(prev => withChainArchetype(prev));
  }, [withChainArchetype, vault.vaultArchetype]);
  const [status, setStatus] = useState(restored?.status ?? 'gathering');
  const [missingFields, setMissingFields] = useState(restored?.missingFields ?? []);
  const [aiFields, setAiFields] = useState(restored?.aiFields ?? []);
  // Fields the user set by hand. The assistant can never change them; only the user can.
  const [lockedFields, setLockedFields] = useState(restored?.lockedFields ?? []);
  const [isSending, setIsSending] = useState(false);
  // Action the backend returned for this turn (e.g. a validated launch confirmation). Transient:
  // it belongs to the turn that produced it, so it is never persisted or restored.
  const [pendingAction, setPendingAction] = useState(null);
  const [isGeneratingImage, setIsGeneratingImage] = useState(false);
  const [isUploadingImage, setIsUploadingImage] = useState(false);

  // The model cannot see other vaults, so the draft's ticker is checked against the same rule
  // vault creation enforces; a taken one blocks launch here instead of failing at submit.
  const [takenTicker, setTakenTicker] = useState(null);
  const draftTicker = vault.vaultTokenTicker?.trim() ?? '';
  useEffect(() => {
    if (!draftTicker) return undefined;
    const controller = new AbortController();
    const timeout = setTimeout(async () => {
      try {
        const { data } = await AiApiProvider.checkTickerAvailability(draftTicker, { signal: controller.signal });
        setTakenTicker(data?.available === false ? { ticker: draftTicker, suggestion: data.suggestion ?? null } : null);
      } catch {
        // A failed lookup must not block the draft; vault creation still enforces uniqueness.
      }
    }, 300);
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [draftTicker]);
  const tickerConflict =
    takenTicker && takenTicker.ticker.toUpperCase() === draftTicker.toUpperCase() ? takenTicker : null;

  const { data: presetsData } = usePresets();
  const presets = useMemo(() => presetsData?.data?.items || presetsData?.data || [], [presetsData]);

  const environment =
    import.meta.env.VITE_CARDANO_NETWORK === environments.MAINNET ? environments.MAINNET : environments.PREPROD;

  const draftEpochRef = useRef(0);

  const persist = useCallback((next, nextVault, nextStatus, nextMissing, nextAiFields, nextLocked, epoch) => {
    if (epoch !== undefined && epoch !== draftEpochRef.current) return;
    // Keep the shared draft in sync so the manual form sees every AI/preview edit on its next mount.
    writeStoredVaultDraft(nextVault);
    try {
      sessionStorage.setItem(
        AI_VAULT_CHAT_SESSION_KEY,
        JSON.stringify({
          messages: next,
          vault: nextVault,
          status: nextStatus,
          missingFields: nextMissing,
          aiFields: nextAiFields,
          lockedFields: nextLocked,
        })
      );
    } catch {
      // Session storage is best-effort; losing the transcript is not fatal.
    }
  }, []);

  useEffect(() => {
    if (messages.length !== 1 || messages[0]?.role !== 'assistant') return;
    const next = buildAiGreeting(isRobinHood);
    if (messages[0].content === next.content) return;
    setMessages([next]);
  }, [isRobinHood, messages]);

  const requestTurn = useCallback(
    async (history, currentDraft, validationErrors) => {
      const { data } = await AiApiProvider.sendVaultAssistantMessage({
        messages: toHistoryPayload(history),
        chain: network,
        network: environment,
        currentDraft,
        lockedFields,
        ...(validationErrors?.length ? { validationErrors } : {}),
      });
      return data;
    },
    [network, environment, lockedFields]
  );

  const streamTurn = useCallback(
    async (history, currentDraft, onDelta) => {
      return AiApiProvider.streamVaultAssistantMessage(
        {
          messages: toHistoryPayload(history),
          chain: network,
          network: environment,
          currentDraft,
          lockedFields,
        },
        { onDelta }
      );
    },
    [network, environment, lockedFields]
  );

  const sendMessage = useCallback(
    async (text, { keepFields = [], indexBasket = null } = {}) => {
      const trimmed = text.trim();
      // A basket the user gave in the message itself (pasted token addresses) is theirs: it goes into
      // the draft before the turn and is pinned like a field they set by hand.
      const startVault = indexBasket ? withChainArchetype(enforceVaultCoherence({ ...vault, indexBasket })) : vault;
      const turnLocked = indexBasket ? [...new Set([...lockedFields, 'indexBasket'])] : lockedFields;
      // Fields the user set by hand, plus any the caller asked to keep: the assistant cannot change them.
      const pinned = [...new Set([...turnLocked, ...keepFields])];
      const lockDraft = next => {
        if (!pinned.length) return next;
        const rest = { ...next };
        pinned.forEach(key => delete rest[key]);
        return rest;
      };
      const pin = next => pinLockedFields(next, startVault, pinned);
      if (!trimmed || isSending) return;

      const epoch = draftEpochRef.current;
      const history = [...messages, { role: 'user', content: trimmed }];
      setMessages([...history, { role: 'assistant', content: '' }]);
      setIsSending(true);
      setPendingAction(null);

      try {
        const revealer = createSmoothTextRevealer(content => {
          setMessages([...history, { role: 'assistant', content }]);
        });

        let response;
        try {
          response = await streamTurn(history, startVault, delta => {
            revealer.push(delta);
          });
        } catch (err) {
          revealer.cancel();
          throw err;
        }

        const streamedContent = await revealer.finish();
        // Show the reply's options as soon as the text is done: draft validation (and a possible
        // correction round trip) still runs, but the composer should not sit disabled meanwhile.
        if (response.options?.length) {
          setMessages([
            ...history,
            { role: 'assistant', content: response.message || streamedContent, options: response.options },
          ]);
        }

        // A reset request replaces the draft from scratch instead of merging onto the old one.
        let base = response.resetDraft ? getInitialVaultState() : startVault;
        let draft = lockDraft(response.vaultDraft ?? {});
        let resolvedAssets = [...(response.resolvedAssets ?? [])];
        let candidate = pin(
          withAiBasket(
            withChainArchetype(mergeResolvedAssets(buildVaultFromAiDraft(base, draft, presets), resolvedAssets)),
            response
          )
        );
        let errors = await validateAiDraftFields(candidate, Object.keys(draft));

        // Feed the live yup errors back so a stale prompt degrades to a retry, never to a bad draft.
        // A correction only fixes the rejected fields, so it is merged onto the first answer's draft:
        // replacing it lost every value the correction did not repeat (e.g. a freshly generated ticker).
        // The user already read the streamed reply, so that stays the chat message.
        const firstMessage = response.message || streamedContent;
        const firstOptions = response.options ?? [];
        const firstBasket = response.indexBasket;
        for (let attempt = 0; attempt < MAX_CORRECTION_ATTEMPTS && errors.length; attempt += 1) {
          const correction = await requestTurn(history, startVault, errors);
          response = {
            ...correction,
            message: firstMessage,
            options: firstOptions,
            indexBasket: correction.indexBasket?.targets?.length ? correction.indexBasket : firstBasket,
          };
          if (correction.resetDraft) base = getInitialVaultState();
          draft = { ...draft, ...lockDraft(correction.vaultDraft ?? {}) };
          resolvedAssets = [...resolvedAssets, ...(response.resolvedAssets ?? [])];
          candidate = pin(
            withAiBasket(
              withChainArchetype(mergeResolvedAssets(buildVaultFromAiDraft(base, draft, presets), resolvedAssets)),
              response
            )
          );
          const previousErrors = errors.join('\n');
          errors = await validateAiDraftFields(candidate, Object.keys(draft));
          // The model gave the same invalid answer again: another round trip would only add latency.
          if (errors.join('\n') === previousErrors) {
            console.warn(
              '[ai-vault] correction did not fix the draft; check the API spec vs client validation',
              errors
            );
            break;
          }
        }

        if (errors.length) {
          draft = dropInvalidFields(draft, errors);
          candidate = pin(
            withAiBasket(
              withChainArchetype(mergeResolvedAssets(buildVaultFromAiDraft(base, draft, presets), resolvedAssets)),
              response
            )
          );
        }

        const nextMessages = [
          ...history,
          {
            role: 'assistant',
            content: response.message || streamedContent,
            options: response.options ?? [],
          },
        ];
        const nextStatus = errors.length ? 'gathering' : response.status;
        const resolvedKeys = [
          ...(resolvedAssets.length ? ['assetsWhitelist'] : []),
          ...(response.indexBasket?.targets?.length ? ['indexBasket'] : []),
        ];
        // Only values the assistant actually changed count as its suggestions. Re-sending a value that
        // was already there (a default, or one the user typed) leaves that field's ownership as it was.
        // Locked fields were pinned to the user's value, so a reset never shows them as AI-changed.
        const before = response.resetDraft ? pin(getInitialVaultState()) : startVault;
        const sameValue = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
        const aiChangedKeys = Object.keys(draft).filter(key => !sameValue(candidate[key], before[key]));
        const nextAiFields = response.resetDraft
          ? [...new Set([...aiChangedKeys, ...resolvedKeys])]
          : [...new Set([...aiFields, ...aiChangedKeys, ...resolvedKeys])];

        // Derived from the vault we are about to show, never from the assistant's own report, so
        // the panel can never claim a field is missing while displaying its value.
        const nextMissingFields = await collectIncompleteFields(candidate);

        setMessages(nextMessages);
        setVault(candidate);
        // The assistant can only ask; the server decides. An action exists here only because a tool
        // ran server-side and its validation passed.
        setPendingAction(response.action ?? null);
        setStatus(nextStatus);
        setMissingFields(nextMissingFields);
        // A basket the user pasted is theirs, not the assistant's suggestion.
        const finalAiFields = indexBasket ? nextAiFields.filter(key => key !== 'indexBasket') : nextAiFields;
        setAiFields(finalAiFields);
        if (indexBasket) setLockedFields(turnLocked);
        persist(nextMessages, candidate, nextStatus, nextMissingFields, finalAiFields, turnLocked, epoch);
      } catch (err) {
        // Drop the empty/partial assistant bubble on failure so the user can retry cleanly.
        setMessages(history);
        toast.error(err?.response?.data?.message ?? err?.message ?? 'The assistant is unavailable right now.');
      } finally {
        setIsSending(false);
      }
    },
    [aiFields, isSending, lockedFields, messages, persist, presets, requestTurn, streamTurn, vault, withChainArchetype]
  );

  /**
   * Applies one image to the vault and shows it in the conversation. The vault and its governance
   * token always share a single image, so both fields are written together.
   */
  const applyImage = useCallback(
    async (url, content) => {
      const next = { ...vault, vaultImage: url, ftTokenImg: url };
      const nextMissingFields = await collectIncompleteFields(next);
      const nextMessages = [
        ...withoutTrailingGenerator(messages),
        {
          role: 'assistant',
          content: `${content} Does this image work for you? ${describeRemainingSteps(nextMissingFields)}`,
          attachment: { type: 'vault-image', url },
          options: [{ label: 'Looks good, continue', value: 'The image looks good. What is the next step?' }],
        },
      ];

      setVault(next);
      setMessages(nextMessages);
      setMissingFields(nextMissingFields);
      persist(nextMessages, next, status, nextMissingFields, aiFields, lockedFields);
    },
    [aiFields, lockedFields, messages, persist, status, vault]
  );

  /** Opens the inline image-prompt card, prefilled from the vault built so far. */
  const startImageGeneration = useCallback(() => {
    if (isGeneratingImage || isUploadingImage) return;

    const isReplacing = !!vault.vaultImage;
    const nextMessages = [
      ...withoutTrailingGenerator(messages),
      {
        role: 'assistant',
        content: isReplacing
          ? 'Describe the image you want instead, or adjust the suggestion below.'
          : 'Describe the image you want, or use the suggestion below.',
        widget: { type: 'image-generator', prompt: buildVaultImagePrompt(vault), isReplacing },
      },
    ];

    setMessages(nextMessages);
    persist(nextMessages, vault, status, missingFields, aiFields, lockedFields);
  }, [aiFields, lockedFields, isGeneratingImage, isUploadingImage, messages, missingFields, persist, status, vault]);

  const generateImage = useCallback(
    async prompt => {
      if (!prompt?.trim() || isGeneratingImage) return;

      setIsGeneratingImage(true);
      try {
        const { data } = await AiApiProvider.generateVaultImage(prompt.trim());
        await applyImage(data.fileUrl, vault.name ? `Image added to ${vault.name}.` : 'Image added.');
      } catch (err) {
        // A failure stays local to the image card; the conversation itself is untouched.
        toast.error(err?.response?.data?.message ?? 'Could not generate the image.');
      } finally {
        setIsGeneratingImage(false);
      }
    },
    [applyImage, isGeneratingImage, vault.name]
  );

  const uploadImage = useCallback(
    async file => {
      if (!file || isUploadingImage) return;

      setIsUploadingImage(true);
      try {
        const { data } = await CoreApiProvider.uploadImage(file, 'background');
        await applyImage(data.url, 'Image added.');
      } catch (err) {
        toast.error(err?.response?.data?.message ?? 'Could not upload the image.');
      } finally {
        setIsUploadingImage(false);
      }
    },
    [applyImage, isUploadingImage]
  );

  const clearAction = useCallback(() => setPendingAction(null), []);

  const reset = useCallback(() => {
    draftEpochRef.current += 1;
    clearVaultCreationDrafts();
    setPendingAction(null);
    setMessages([buildAiGreeting(isRobinHood)]);
    setVault(withChainArchetype(getInitialVaultState()));
    setStatus('gathering');
    setMissingFields([]);
    setAiFields([]);
    setLockedFields([]);
  }, [isRobinHood, withChainArchetype]);

  // Lets the preview panel edit fields (e.g. assetsWhitelist) the assistant never sets itself.
  // A user edit locks the field against the assistant. Pass `{ lock: false }` for updates the
  // page makes on its own (e.g. refreshing basket route status), which are not the user's choice.
  const updateVaultField = useCallback(
    async (field, value, { lock = true } = {}) => {
      const patch = field && typeof field === 'object' && value === undefined ? field : { [field]: value };
      const next = withChainArchetype(enforceVaultCoherence({ ...vault, ...patch }));
      const nextMissingFields = await collectIncompleteFields(next);
      // A value the user set by hand is theirs, no longer the assistant's suggestion.
      const editedKeys = Object.keys(patch);
      const nextAiFields = lock ? aiFields.filter(key => !editedKeys.includes(key)) : aiFields;
      const nextLocked = lock ? [...new Set([...lockedFields, ...editedKeys])] : lockedFields;

      setVault(next);
      setMissingFields(nextMissingFields);
      setAiFields(nextAiFields);
      setLockedFields(nextLocked);
      persist(messages, next, status, nextMissingFields, nextAiFields, nextLocked);
    },
    [aiFields, lockedFields, messages, persist, status, vault, withChainArchetype]
  );

  return {
    messages,
    vault,
    status,
    missingFields,
    aiFields,
    lockedFields,
    isSending,
    isGeneratingImage,
    isUploadingImage,
    pendingAction,
    tickerConflict,
    clearAction,
    sendMessage,
    startImageGeneration,
    generateImage,
    uploadImage,
    updateVaultField,
    reset,
  };
};
