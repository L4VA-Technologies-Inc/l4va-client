import clsx from 'clsx';

const TIMELINE_TONES = {
  orange: 'bg-orange-500/15 text-orange-500 ring-orange-500/30',
  emerald: 'bg-emerald-500/15 text-emerald-500 ring-emerald-500/30',
  blue: 'bg-blue-500/15 text-blue-500 ring-blue-500/30',
  rose: 'bg-rose-500/15 text-rose-500 ring-rose-500/30',
};

/** One node on a timeline: a ringed icon on the rail, content to its right. Shared by Vault Activity and the proposal page. */
export const TimelineNode = ({ icon: NodeIcon, tone, isLast, children }) => (
  <div className="relative flex gap-3">
    {!isLast && <span className="absolute left-4 top-9 bottom-0 w-px -translate-x-1/2 bg-steel-750" />}
    <div
      className={clsx(
        'relative z-10 flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center ring-1',
        TIMELINE_TONES[tone]
      )}
    >
      <NodeIcon className="w-4 h-4" />
    </div>
    <div className={clsx('flex-1 min-w-0', isLast ? 'pb-0' : 'pb-5')}>{children}</div>
  </div>
);

/** Simple node: label left, date right. */
export const TimelineStep = ({ icon, tone, isLast, label, date }) => (
  <TimelineNode icon={icon} tone={tone} isLast={isLast}>
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 pt-1.5">
      <span className="text-sm font-medium text-white">{label}</span>
      {date && <span className="text-xs text-dark-100">{date}</span>}
    </div>
  </TimelineNode>
);

const OUTCOME_BAR = { rose: 'bg-rose-500', orange: 'bg-orange-500', emerald: 'bg-emerald-500', blue: 'bg-blue-500' };
const OUTCOME_PILL = {
  rose: 'bg-rose-500/15 text-rose-400',
  orange: 'bg-orange-500/15 text-orange-400',
  emerald: 'bg-emerald-500/15 text-emerald-400',
  blue: 'bg-blue-500/15 text-blue-400',
};

/** Final node: a card with a coloured edge, a title, a status pill and an explanation. */
export const TimelineOutcome = ({ icon, tone, title, pill, text, mono = false, date, children }) => (
  <TimelineNode icon={icon} tone={tone} isLast>
    <div className="relative overflow-hidden rounded-xl border border-steel-750 bg-steel-850 py-3 pl-4 pr-3">
      <span className={clsx('absolute inset-y-0 left-0 w-1', OUTCOME_BAR[tone])} />
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold text-white">{title}</span>
        {pill && (
          <span
            className={clsx(
              'text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full',
              OUTCOME_PILL[tone]
            )}
          >
            {pill}
          </span>
        )}
        {date && <span className="ml-auto text-xs text-dark-100">{date}</span>}
      </div>
      {text &&
        (mono ? (
          <p className="mt-2 rounded-md bg-steel-950/60 border border-steel-750 px-2 py-1.5 font-mono text-xs text-rose-300 break-words">
            {text}
          </p>
        ) : (
          <p className="mt-1 text-sm text-gray-300">{text}</p>
        ))}
      {children}
    </div>
  </TimelineNode>
);
