import { CheckCircle, Play, Vote } from 'lucide-react';

import { TimelineOutcome, TimelineStep } from '@/components/vault-profile/TimelineNode';
import { formatDateWithTime } from '@/utils/core.utils';

const fmt = date => (date ? formatDateWithTime(date) : null);

/**
 * What happened to a proposal, in the same shape as the Vault Activity timeline:
 * created → voting started → voting ended → outcome card.
 */
export const ProposalStatusTimeline = ({ proposal, outcome, children }) => {
  const steps = [
    proposal?.createdAt && {
      key: 'created',
      icon: Vote,
      tone: 'orange',
      label: 'Proposal created',
      at: proposal.createdAt,
    },
    proposal?.startDate && {
      key: 'started',
      icon: Play,
      tone: 'emerald',
      label: 'Voting started',
      at: proposal.startDate,
    },
    proposal?.endDate && { key: 'ended', icon: CheckCircle, tone: 'blue', label: 'Voting ended', at: proposal.endDate },
  ].filter(Boolean);

  return (
    <div>
      <p className="text-xs font-medium uppercase tracking-wider text-dark-100 mb-3">What happened</p>
      {steps.map((step, i) => (
        <TimelineStep
          key={step.key}
          icon={step.icon}
          tone={step.tone}
          label={step.label}
          date={fmt(step.at)}
          isLast={i === steps.length - 1 && !outcome}
        />
      ))}
      {outcome && (
        <TimelineOutcome {...outcome} date={fmt(outcome.date)}>
          {children}
        </TimelineOutcome>
      )}
    </div>
  );
};
