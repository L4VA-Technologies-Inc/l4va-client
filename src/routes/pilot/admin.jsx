import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import toast from 'react-hot-toast';

import { NotFound } from '@/components/NotFound';
import { Spinner } from '@/components/Spinner';
import { Disclosure } from '@/components/pilot/Disclosure';
import { CreateProgress } from '@/components/pilot/admin/CreateProgress';
import { CreateVaultForm } from '@/components/pilot/admin/CreateVaultForm';
import { card, errText, input } from '@/components/pilot/admin/styles';
import { assetInfo } from '@/components/pilot/aiGovernanceFormat';
import SecondaryButton from '@/components/shared/SecondaryButton';
import { usePilotAdminAccess, usePilotCreates } from '@/hooks/usePilotVault';
import { useAuth } from '@/lib/auth/auth';
import { PilotApiProvider } from '@/services/api/pilot';

// AI vault admin. The API keeps two wallet lists: who sees this page and who may create and change
// vaults. Anyone else gets the usual "not found" page, and the API refuses their requests.

const useAdminQuery = (key, fn) =>
  useQuery({ queryKey: ['catalyst-pilot', 'admin', key], queryFn: async () => (await fn()).data });

/** For vaults deployed with the script (mainnet): paste the JSON it prints. */
function RegisterForm({ onDone }) {
  const [json, setJson] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async e => {
    e.preventDefault();
    let body;
    try {
      body = JSON.parse(json);
    } catch {
      return toast.error('This is not valid JSON: paste everything the deploy script printed');
    }
    setBusy(true);
    try {
      const { data } = await PilotApiProvider.registerVault(body);
      toast.success(`Added ${data.name}. The AI is off.`);
      setJson('');
      onDone();
    } catch (err) {
      toast.error(errText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="flex flex-col gap-3" onSubmit={submit}>
      <label htmlFor="register-json" className="font-semibold text-white">
        Add a vault deployed with the script
      </label>
      <p id="register-hint" className="text-xs text-dark-100">
        Paste the JSON the deploy script printed. The vault is checked on chain before it is added.
      </p>
      <textarea
        id="register-json"
        required
        aria-describedby="register-hint"
        className={`${input} min-h-24 font-mono text-xs`}
        value={json}
        onChange={e => setJson(e.target.value)}
      />
      <SecondaryButton type="submit" className="self-start" disabled={busy}>
        {busy ? 'Checking the chain…' : 'Add vault'}
      </SecondaryButton>
    </form>
  );
}

function VaultTable({ vaults, canEdit, onChange }) {
  const setStatus = async (v, status) => {
    try {
      await PilotApiProvider.setVaultStatus(v.slug, status);
      toast.success(`${v.name}: ${status}`);
    } catch (err) {
      toast.error(errText(err));
    }
    onChange();
  };
  return (
    <div className={card}>
      <h2 className="mb-3 text-lg font-semibold text-white">Vaults</h2>
      {vaults.length === 0 ? (
        <div className="text-sm text-dark-100">No vaults yet.</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[36rem] text-left text-sm">
            <thead className="text-xs text-dark-100">
              <tr>
                <th className="py-2 font-normal">Vault</th>
                <th className="font-normal">Assets</th>
                <th className="font-normal">Strategy</th>
                <th className="font-normal">Status</th>
              </tr>
            </thead>
            <tbody>
              {vaults.map(v => (
                <tr key={v.id} className="border-t border-steel-750 text-white">
                  <td className="py-3 pr-3">
                    <Link to="/pilot/$vault" params={{ vault: v.slug }} className="text-orange-400 hover:underline">
                      {v.name}
                    </Link>
                  </td>
                  <td className="pr-3">
                    {(v.assets?.length ? v.assets.map(a => assetInfo(a).symbol) : [v.assetLabel]).join(', ')}, USDCx
                  </td>
                  <td className="pr-3">
                    {v.vaultId ? (
                      <Link
                        to="/vaults/$id"
                        params={{ id: v.vaultId }}
                        search={{ tab: 'Governance' }}
                        className="text-orange-400 hover:underline"
                      >
                        {canEdit ? 'Edit' : 'View'}
                      </Link>
                    ) : (
                      '–'
                    )}
                  </td>
                  <td>
                    <select
                      className={input}
                      aria-label={`Status of ${v.name}`}
                      value={v.status}
                      disabled={!canEdit}
                      onChange={e => setStatus(v, e.target.value)}
                    >
                      <option value="active">Active: listed</option>
                      <option value="hidden">Hidden: by link only</option>
                      <option value="retired">Retired: redeem only</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/** Basket weight caps: on-chain configuration the admin sets any time (0..100% per asset), as on the RH vaults. */
function WeightCapsForm({ vaults }) {
  const baskets = vaults.filter(v => v.kind === 'basket');
  const [slug, setSlug] = useState('');
  const [caps, setCaps] = useState({});
  const [busy, setBusy] = useState(false);
  const vault = baskets.find(v => v.slug === slug) ?? baskets[0];
  if (!vault) return null;

  const save = async () => {
    const capsPct = vault.assets.map(a => Number(caps[a.id] ?? 100));
    setBusy(true);
    try {
      const { data } = await PilotApiProvider.setWeightCaps(vault.slug, capsPct);
      toast.success(`Weight caps sent: ${data.txHash.slice(0, 12)}…`);
    } catch (err) {
      toast.error(errText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <h3 className="font-semibold text-white">Weight caps</h3>
      <p className="text-xs text-dark-100">
        The most each asset may weigh after an AI purchase, checked by the contract. 100% = no cap. Target weights are
        part of the strategy, on the vault's Governance tab.
      </p>
      <div className="grid items-end gap-3 sm:grid-cols-4">
        <label className="flex flex-col gap-1 text-xs text-dark-100">
          Basket vault
          <select className={input} value={vault.slug} onChange={e => setSlug(e.target.value)}>
            {baskets.map(v => (
              <option key={v.slug} value={v.slug}>
                {v.name}
              </option>
            ))}
          </select>
        </label>
        {vault.assets.map(a => (
          <label key={a.id} className="flex flex-col gap-1 text-xs text-dark-100">
            {assetInfo(a).symbol} cap %
            <input
              className={input}
              type="number"
              min="0"
              max="100"
              placeholder="100"
              value={caps[a.id] ?? ''}
              onChange={e => setCaps(c => ({ ...c, [a.id]: e.target.value }))}
            />
          </label>
        ))}
        <SecondaryButton type="button" disabled={busy} onClick={save}>
          {busy ? 'Sending…' : 'Set caps'}
        </SecondaryButton>
      </div>
    </div>
  );
}

function HealthPanel({ health, onCheck, checking }) {
  if (!health) return null;
  return (
    <div className={card}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-white">Health</h2>
        <SecondaryButton type="button" size="sm" disabled={checking} onClick={onCheck}>
          {checking ? 'Checking…' : 'Check now'}
        </SecondaryButton>
      </div>
      {health.length === 0 && <div className="text-sm text-dark-100">No live vaults.</div>}
      {health.map(h => (
        <div key={h.slug} className="mb-3 border-t border-steel-750 pt-3 first:border-0 first:pt-0">
          <div className="text-sm text-white">
            {h.name}{' '}
            <span className={h.ok ? 'text-green-400' : 'text-yellow-300'}>
              {h.ok ? 'OK' : `${h.issues.length} issue(s)`}
            </span>
            <span className="ml-2 text-xs text-dark-100">checked {new Date(h.checkedAt).toLocaleTimeString()}</span>
          </div>
          <ul className="mt-1 text-xs">
            {h.issues.map(i => (
              <li key={i.code} className={i.severity === 'critical' ? 'text-red-300' : 'text-yellow-200'}>
                {i.severity}: {i.message}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

function AdoptionTable({ report }) {
  if (!report) return null;
  const rows = report.vaults ?? [];
  const line = (i, target) =>
    `${i.countedFeesAda.toFixed(2)} / ${target} ADA counted · ${i.txCount} tx · ${i.distinctWallets} wallets`;
  return (
    <div className={card}>
      <h2 className="mb-1 text-lg font-semibold text-white">Catalyst adoption</h2>
      <p className="mb-3 text-xs text-dark-100">
        Pyth: {line(report.oracle, 500)}. USDCx: {line(report.stablecoin, 1000)}. Per vault below: external fees before
        the program caps (daily and wallet caps apply to the total only).
      </p>
      <table className="w-full text-left text-sm">
        <thead className="text-xs uppercase text-dark-100">
          <tr>
            <th className="py-2">Vault</th>
            <th>Integration</th>
            <th>Tx</th>
            <th>Fees, ADA</th>
            <th>Wallets</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(r => (
            <tr key={`${r.scriptHash}-${r.integration}`} className="border-t border-steel-750 text-white">
              <td className="py-2">{r.name ?? `${r.scriptHash.slice(0, 12)}…`}</td>
              <td>{r.integration === 'oracle' ? 'Pyth' : 'USDCx'}</td>
              <td>{r.txCount}</td>
              <td>{r.grossFeesAda.toFixed(2)}</td>
              <td>{r.distinctWallets}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function AdminContent({ canCreate }) {
  const queryClient = useQueryClient();
  const [checking, setChecking] = useState(false);
  const { data: vaults = [], error, refetch } = useAdminQuery('vaults', PilotApiProvider.listAllVaults);
  const { data: health } = useAdminQuery('health', PilotApiProvider.getHealth.bind(null, false));
  const { data: report } = useAdminQuery('adoption', PilotApiProvider.getAdoption);
  const { data: creates } = usePilotCreates();

  const checkNow = async () => {
    setChecking(true);
    try {
      queryClient.setQueryData(['catalyst-pilot', 'admin', 'health'], (await PilotApiProvider.getHealth(true)).data);
    } catch (err) {
      toast.error(errText(err));
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="container mx-auto flex max-w-5xl flex-col gap-6 px-4 py-10">
      <div>
        <h1 className="text-3xl font-bold text-white">AI vaults admin</h1>
        {!canCreate && (
          <p className="mt-1 text-sm text-dark-100">Your wallet can view this page but not change vaults.</p>
        )}
      </div>
      {error && <div className={card}>{errText(error)}</div>}

      <CreateProgress creates={creates} canCreate={canCreate} />
      {canCreate && (
        <CreateVaultForm
          busy={creates?.[0]?.status === 'running'}
          onCreated={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        />
      )}
      <VaultTable vaults={vaults} canEdit={canCreate} onChange={refetch} />
      <HealthPanel health={health} onCheck={checkNow} checking={checking} />
      <AdoptionTable report={report} />
      {canCreate && (
        <div className="rounded-xl border border-steel-750 bg-steel-850">
          <Disclosure label="Advanced">
            <div className="flex flex-col gap-8">
              <WeightCapsForm vaults={vaults} />
              <RegisterForm onDone={refetch} />
            </div>
          </Disclosure>
        </div>
      )}
    </div>
  );
}

function PilotAdminPage() {
  const { isLoading: signingIn } = useAuth();
  const { data: access, isLoading } = usePilotAdminAccess();
  if (signingIn || isLoading) {
    return (
      <div className="flex justify-center py-20">
        <Spinner />
      </div>
    );
  }
  return access?.view ? <AdminContent canCreate={access.create} /> : <NotFound />;
}

export const Route = createFileRoute('/pilot/admin')({
  component: PilotAdminPage,
});
