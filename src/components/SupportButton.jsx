import { useQuery } from '@tanstack/react-query';
import { MessageCircleQuestion } from 'lucide-react';

import { useModalControls } from '@/lib/modals/modal.context';
import { useAuth } from '@/lib/auth/auth';
import { CoreApiProvider } from '@/services/api/core';
import { SUPPORT_UNREAD_QUERY_KEY } from '@/constants/core.constants';

const UNREAD_POLL_INTERVAL_MS = 30000;

/** Floating "Support" entry point on every page; opens the support chat (login required to write). */
export const SupportButton = () => {
  const { openModal } = useModalControls();
  const { isAuthenticated } = useAuth();

  // Team replies the user has not seen yet; opening the chat marks them read.
  const { data: unread = 0 } = useQuery({
    queryKey: SUPPORT_UNREAD_QUERY_KEY,
    queryFn: async () => (await CoreApiProvider.getSupportUnread()).data.count,
    enabled: isAuthenticated,
    refetchInterval: UNREAD_POLL_INTERVAL_MS,
    refetchIntervalInBackground: false,
    retry: false,
  });
  const count = isAuthenticated ? unread : 0;

  return (
    <button
      aria-label={count > 0 ? `Contact support, ${count} new ${count === 1 ? 'reply' : 'replies'}` : 'Contact support'}
      className="fixed bottom-4 right-4 md:bottom-6 md:right-6 z-50 flex items-center justify-center gap-2 h-11 px-4 sm:w-40 sm:px-0 rounded-full bg-steel-850 border border-steel-750 text-sm font-semibold shadow-lg hover:bg-steel-800 transition-colors"
      type="button"
      onClick={() => openModal('SupportModal')}
    >
      <MessageCircleQuestion className="w-5 h-5 text-orange-500" />
      <span className="hidden sm:inline">Support</span>
      {count > 0 && (
        <span
          aria-hidden="true"
          className="absolute -top-1.5 -right-1.5 min-w-5 h-5 px-1.5 flex items-center justify-center rounded-full bg-orange-500 text-[11px] font-bold leading-none text-white ring-2 ring-steel-950"
        >
          {count > 9 ? '9+' : count}
        </span>
      )}
    </button>
  );
};
