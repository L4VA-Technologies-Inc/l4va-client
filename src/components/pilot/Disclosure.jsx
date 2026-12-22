import { ChevronDown } from 'lucide-react';

import { cn } from '@/lib/utils';

/** Closed-by-default section for details most people do not need. */
export const Disclosure = ({ label, aside, children, className }) => (
  <details className={cn('group', className)}>
    <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-3 text-sm text-white hover:bg-steel-800/60 [&::-webkit-details-marker]:hidden">
      <ChevronDown
        aria-hidden="true"
        className="h-4 w-4 flex-shrink-0 -rotate-90 text-dark-100 group-open:rotate-0 motion-safe:transition-transform"
      />
      <span>{label}</span>
      {aside && <span className="ml-auto text-right text-xs text-dark-100">{aside}</span>}
    </summary>
    <div className="px-5 pb-5 pt-1 text-sm text-dark-100">{children}</div>
  </details>
);
