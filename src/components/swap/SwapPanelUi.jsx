import clsx from 'clsx';

import { Spinner } from '@/components/Spinner';

// Look of the swap card, shared by the Uniswap panel (Robinhood vaults) and the buy / redeem card
// of AI vaults (Cardano). Presentation only: amounts, quotes and transactions stay in the callers.

const PILL =
  'shrink-0 flex items-center gap-1.5 rounded-full border border-steel-750 bg-steel-850 px-2.5 py-1 text-xs text-white';

export const SWAP_CARD_CLASS = 'bg-steel-850 border border-steel-750 rounded-2xl p-4 flex flex-col gap-3';

export const SWAP_INPUT_CLASS =
  'flex-1 bg-transparent text-xl text-white font-medium outline-none tabular-nums min-w-0 [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none [-moz-appearance:textfield]';

export const SwapHeader = ({ title = 'Swap', source }) => (
  <div className="flex items-center justify-between gap-2">
    <h2 className="text-sm font-medium text-white">{title}</h2>
    <span className="text-[11px] text-dark-100">{source}</span>
  </div>
);

export const SwapSideTabs = ({ sides, side, disabled, onChange }) => (
  <div className="grid grid-flow-col auto-cols-fr gap-1 p-1 rounded-xl bg-steel-900/60 border border-steel-750">
    {sides.map(s => (
      <button
        key={s}
        type="button"
        aria-pressed={side === s}
        disabled={disabled}
        onClick={() => onChange(s)}
        className={clsx(
          'py-1.5 rounded-lg text-xs font-medium capitalize transition-colors',
          side === s ? 'bg-steel-750 text-orange-400' : 'text-dark-100 hover:text-white'
        )}
      >
        {s}
      </button>
    ))}
  </div>
);

export const SwapBox = ({ children }) => (
  <div className="rounded-xl bg-steel-900/50 border border-steel-750 p-3 space-y-2">{children}</div>
);

export const SwapInputRow = ({ children }) => (
  <div className="flex items-center gap-2 rounded-md focus-within:ring-1 focus-within:ring-orange-500/50">
    {children}
  </div>
);

/** Token name next to an amount; a button when `onClick` is given. */
export const SwapTokenPill = ({ image, onClick, children, ...props }) =>
  onClick ? (
    <button
      type="button"
      onClick={onClick}
      className={clsx(PILL, 'transition-colors hover:border-steel-600 disabled:cursor-not-allowed')}
      {...props}
    >
      {children}
    </button>
  ) : (
    <div className={PILL}>
      {image ? <img src={image} alt="" className="w-4 h-4 rounded-full" /> : null}
      {children}
    </div>
  );

export const SwapDetailRow = ({ label, value }) => (
  <div className="flex justify-between text-[11px] text-dark-100">
    <span>{label}</span>
    <span className="text-white tabular-nums">{value}</span>
  </div>
);

export const SwapSubmitButton = ({ busy, busyText, children, type = 'button', ...props }) => (
  <button
    type={type}
    className={clsx(
      'w-full rounded-xl py-2.5 text-sm font-medium transition-colors',
      'bg-orange-500 text-steel-950 hover:bg-orange-400 disabled:opacity-50 disabled:cursor-not-allowed'
    )}
    {...props}
  >
    {busy ? (
      <span className="inline-flex items-center gap-2 justify-center">
        <span className="scale-75">
          <Spinner />
        </span>
        {busyText}
      </span>
    ) : (
      children
    )}
  </button>
);
