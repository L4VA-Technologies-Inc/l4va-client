import { Link, createFileRoute } from '@tanstack/react-router';

import { Spinner } from '@/components/Spinner';
import { usePilotVaults } from '@/hooks/usePilotVault';

// Catalyst pilot: vaults created by the Cardano vault factory (one asset + USDCx each: an RWA token or ADA).
// Unlisted while in testing: reachable only by URL.

const STRATEGY = {
  rotation: 'Rotation',
  macro_rotation: 'Macro rotation',
  risk_rotation: 'Risk rotation (BTC, S&P 500, gold)',
  basket_regime: 'Basket · AI weights',
};

function PilotVaultList() {
  const { data: vaults, isLoading, error } = usePilotVaults();

  return (
    <div className="container mx-auto max-w-5xl px-4 py-10">
      <div className="mb-8">
        <div className="text-xs uppercase tracking-wide text-orange-500">Catalyst pilot</div>
        <h1 className="mt-1 text-3xl font-bold text-white">Real-world asset vaults</h1>
        <p className="mt-2 max-w-2xl text-dark-100">
          Each vault holds one tokenised real-world asset and USDCx. Buy and redeem with USDCx at net asset value,
          priced on chain by Pyth Pro. An AI proposes allocation changes within the vault&apos;s mandate; vault token
          holders vote.
        </p>
      </div>

      {isLoading && (
        <div className="flex justify-center py-20">
          <Spinner />
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-steel-750 bg-steel-850 p-6 text-dark-100">
          Vaults are not available right now.
        </div>
      )}
      {vaults && vaults.length === 0 && (
        <div className="rounded-xl border border-steel-750 bg-steel-850 p-6 text-dark-100">No vaults yet.</div>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {(vaults ?? []).map(v => (
          <Link
            key={v.id}
            to="/pilot/$vault"
            params={{ vault: v.slug }}
            className="rounded-xl border border-steel-750 bg-steel-850 p-5 transition hover:border-orange-500"
          >
            <div className="text-xs uppercase tracking-wide text-dark-100">{STRATEGY[v.strategy] ?? v.strategy}</div>
            <div className="mt-1 text-xl font-semibold text-white">{v.name}</div>
            <div className="mt-2 text-sm text-dark-100">
              {v.kind === 'basket'
                ? `${v.assets.map(a => a.label).join(' + ')} + USDCx · every asset priced by Pyth`
                : `${v.assetLabel} + USDCx · priced per ${v.feedUnit} by Pyth`}
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}

export const Route = createFileRoute('/pilot/')({
  component: PilotVaultList,
});
