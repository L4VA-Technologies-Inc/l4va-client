import { TimelineOutcome } from '@/components/vault-profile/TimelineNode';
import { formatDateWithTime } from '@/utils/core.utils';

/**
 * The proposal's outcome card (executed / failed / rejected / waiting).
 * Created / start / end dates are not repeated here: the Information panel already shows them.
 */
export const ProposalStatusTimeline = ({ outcome, children }) => {
  if (!outcome) return null;
  return (
    <TimelineOutcome {...outcome} date={outcome.date ? formatDateWithTime(outcome.date) : null}>
      {children}
    </TimelineOutcome>
  );
};
