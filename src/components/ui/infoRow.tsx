import type { ReactNode } from 'react';
import { Copy } from 'lucide-react';
import toast from 'react-hot-toast';

import { formatNum } from '@/utils/core.utils';
import { cn } from '@/lib/utils';

type InfoRowProps = {
  label: string;
  value: string | number;
  copyable?: boolean;
  hideValue?: boolean;
  labelClassName?: string;
  symbol?: string;
  customClassName?: string;
  /** Applied to the value column (e.g. full width + alignment when stacked on small screens) */
  valueWrapperClassName?: string;
  hideLongString?: boolean;
  /** Extra controls rendered after the copy button */
  actions?: ReactNode;
  /** Makes the value itself a link (opens in a new tab) */
  href?: string;
};

export const InfoRow = ({
  label,
  value,
  symbol = '',
  copyable,
  labelClassName = '',
  hideValue = false,
  hideLongString = false,
  customClassName,
  valueWrapperClassName,
  actions,
  href,
}: InfoRowProps) => {
  const formattedValue = (text: any) => {
    if (typeof text === 'number') {
      return formatNum(text);
    }
    if (hideLongString) {
      return `${text.substring(0, 6)}...${text.substring(text.length - 6)}`;
    }

    return text;
  };

  const handleCopy = () => {
    navigator.clipboard
      .writeText(value.toString())
      .then(() => {
        toast.success(`${label} copied to clipboard`);
      })
      .catch(err => {
        console.error('Failed to copy:', err);
        toast.error('Failed to copy to clipboard');
      });
  };

  return (
    <div className={cn('flex w-full min-w-0 justify-between items-center gap-4 py-2', customClassName)}>
      <span className={cn('text-dark-100 shrink-0', labelClassName)}>{label}</span>
      <div className={cn('flex min-w-0 flex-1 items-center justify-end gap-2 break-words', valueWrapperClassName)}>
        {!hideValue && (
          href ? (
            <a className="hover:text-white hover:underline" href={href} rel="noopener noreferrer" target="_blank">
              {formattedValue(value)} {symbol}
            </a>
          ) : (
            <span>
              {formattedValue(value)} {symbol}
            </span>
          )
        )}
        {copyable && (
          <button aria-label="Copy" className="text-gray-500 hover:text-gray-700" type="button" onClick={handleCopy}>
            <Copy className="h-5 w-5" />
          </button>
        )}
        {actions}
      </div>
    </div>
  );
};
