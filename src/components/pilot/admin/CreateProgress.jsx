import { useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Check, Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';

import { card, errText } from './styles';

import SecondaryButton from '@/components/shared/SecondaryButton';
import { cn } from '@/lib/utils';
import { PilotApiProvider } from '@/services/api/pilot';

const Step = ({ label, state }) => (
  <li
    aria-current={state === 'now' ? 'step' : undefined}
    className={cn('flex items-center gap-3 text-sm', state === 'next' ? 'text-dark-100' : 'text-white')}
  >
    <span className="grid h-5 w-5 flex-shrink-0 place-items-center">
      {state === 'done' && <Check aria-label="Done" className="h-4 w-4 text-green-400" />}
      {state === 'now' && <Loader2 aria-hidden="true" className="h-4 w-4 text-orange-500 motion-safe:animate-spin" />}
      {state === 'stopped' && <span className="font-bold text-red-300">!</span>}
      {state === 'next' && <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-steel-600" />}
    </span>
    {label}
  </li>
);

/** The vault being created, or the last one that stopped half way; a link once it is ready. */
export const CreateProgress = ({ creates, canCreate }) => {
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const latest = creates?.[0];
  const status = latest?.status;

  // A finished vault belongs in the vault table.
  useEffect(() => {
    if (status === 'done') queryClient.invalidateQueries({ queryKey: ['catalyst-pilot', 'admin', 'vaults'] });
  }, [status, queryClient]);

  if (!latest) return null;

  const resume = async () => {
    setBusy(true);
    try {
      await PilotApiProvider.continueCreate(latest.id);
      await queryClient.invalidateQueries({ queryKey: ['catalyst-pilot', 'admin', 'creates'] });
    } catch (err) {
      toast.error(errText(err));
    } finally {
      setBusy(false);
    }
  };

  if (status === 'done') {
    return (
      <div role="status" className={cn(card, 'flex flex-wrap items-center justify-between gap-3')}>
        <span className="flex items-center gap-2 text-white">
          <Check aria-hidden="true" className="h-4 w-4 text-green-400" />
          {latest.name} is ready
        </span>
        <Link to="/pilot/$vault" params={{ vault: latest.slug }} className="text-orange-400 hover:underline">
          Open the vault
        </Link>
      </div>
    );
  }

  const stateOf = i => (i < latest.done ? 'done' : i > latest.done ? 'next' : status === 'running' ? 'now' : 'stopped');
  return (
    <div className={card}>
      <h2 className="text-lg font-semibold text-white">
        {status === 'running' ? `Creating ${latest.name}` : `${latest.name} stopped`}
      </h2>
      <p role="status" className="mt-1 text-sm text-dark-100">
        {status === 'running'
          ? `Step ${Math.min(latest.done + 1, latest.steps.length)} of ${latest.steps.length}. You can close this page.`
          : 'Finished steps are kept. Continue starts from the one that stopped.'}
      </p>
      <ol className="mt-4 space-y-2">
        {latest.steps.map((label, i) => (
          <Step key={label} label={label} state={stateOf(i)} />
        ))}
      </ol>
      {latest.error && <p className="mt-4 break-words text-sm text-red-300">{latest.error}</p>}
      {latest.canContinue && canCreate && (
        <SecondaryButton type="button" className="mt-4" disabled={busy} onClick={resume}>
          {busy ? 'Starting…' : 'Continue'}
        </SecondaryButton>
      )}
    </div>
  );
};
