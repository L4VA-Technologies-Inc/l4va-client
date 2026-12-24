import { InfoRow } from '@/components/ui/infoRow';

// Building blocks of the Settings tab, shared by regular and AI vaults.

/** Table-style row: label may wrap, value stays on one line so "4.01 USD" never splits. */
export const SettingRow = props => (
  <InfoRow
    customClassName="gap-3 py-2.5 text-sm"
    labelClassName="min-w-0 flex-1 shrink"
    valueWrapperClassName="flex-none whitespace-nowrap text-right font-medium"
    {...props}
  />
);

export const SettingSection = ({ title, children }) => (
  <section>
    <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-dark-100">{title}</h3>
    <div className="divide-y divide-white/10 rounded-md bg-black/15 px-3">{children}</div>
  </section>
);
