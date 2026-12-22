import { Link, createFileRoute } from '@tanstack/react-router';
import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';

import { PilotApiProvider } from '@/services/api/pilot';

// Catalyst pilot factory admin: register deployed vaults, change their status, adoption per vault.
// Unlisted; every request carries the admin service token, kept in memory only.

const input =
  'w-full rounded-lg border border-steel-750 bg-steel-900 px-2 py-1.5 text-white outline-none focus:border-orange-500';
const card = 'rounded-xl border border-steel-750 bg-steel-850 p-5';

const EMPTY = {
  kind: 'single',
  slug: '',
  name: '',
  assetId: 'gold',
  basketId: 'gold-ada',
  strategy: 'rotation',
  scriptHash: '',
  scriptAddress: '',
  refScript: '',
};

const errText = err => err?.response?.data?.message || err?.message || 'Request failed';

const Field = ({ label, value, onChange, placeholder }) => (
  <label className="flex flex-col gap-1 text-xs text-dark-100">
    {label}
    <input className={input} value={value} placeholder={placeholder} onChange={e => onChange(e.target.value)} />
  </label>
);

function RegisterForm({ token, assets, baskets, onDone }) {
  const [form, setForm] = useState(EMPTY);
  const [json, setJson] = useState('');
  const [busy, setBusy] = useState(false);
  const set = patch => setForm(f => ({ ...f, ...patch }));
  const isBasket = form.kind === 'basket';
  const strategies = isBasket
    ? (baskets.find(b => b.id === form.basketId)?.strategies ?? [])
    : (assets.find(a => a.id === form.assetId)?.strategies ?? []);

  // The deploy script prints the registration JSON: paste it to fill the form.
  const fromJson = text => {
    setJson(text);
    try {
      const j = JSON.parse(text);
      set({
        ...Object.fromEntries(Object.keys(EMPTY).map(k => [k, j[k] ?? form[k]])),
        // deploy-basket-vault.ts prints basketId; deploy-pilot-vault.ts prints assetId.
        kind: j.basketId ? 'basket' : 'single',
      });
    } catch {
      // keep typing
    }
  };

  const submit = async e => {
    e.preventDefault();
    if (!token) return toast.error('Enter the admin token');
    setBusy(true);
    try {
      let manifest;
      try {
        manifest = json ? JSON.parse(json).manifest : undefined;
      } catch {
        manifest = undefined;
      }
      const { kind, assetId, basketId, ...common } = form;
      const body =
        kind === 'basket' ? { ...common, basketId, template: 'BASKET_V6', manifest } : { ...common, assetId, manifest };
      const { data } = await PilotApiProvider.registerVault(body, token);
      toast.success(
        `Registered ${data.slug}${data.defaultMandateVersion ? ' with its starting mandate (AI off)' : ''}`
      );
      setForm(EMPTY);
      setJson('');
      onDone();
    } catch (err) {
      toast.error(errText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className={`${card} flex flex-col gap-3`} onSubmit={submit}>
      <h2 className="text-lg font-semibold text-white">Register a deployed vault</h2>
      <p className="text-xs text-dark-100">
        Paste the JSON printed by deploy-pilot-vault.ts or deploy-basket-vault.ts, or fill the fields. The API reads the
        treasury and checks its datum against the asset or basket registry before listing the vault. A basket also needs
        the deploy manifest (scripts and reference UTxOs), so register it from the pasted JSON.
      </p>
      <textarea
        className={`${input} min-h-24 font-mono text-xs`}
        placeholder='{"slug": "...", "scriptHash": "...", ...}'
        value={json}
        onChange={e => fromJson(e.target.value)}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Slug (URL)" value={form.slug} onChange={v => set({ slug: v })} placeholder="gold-rotation" />
        <Field label="Name" value={form.name} onChange={v => set({ name: v })} placeholder="Gold Rotation" />
        <label className="flex flex-col gap-1 text-xs text-dark-100">
          Kind
          <select className={input} value={form.kind} onChange={e => set({ kind: e.target.value })}>
            <option value="single">One asset + USDCx</option>
            <option value="basket">Basket (several assets + USDCx)</option>
          </select>
        </label>
        {isBasket ? (
          <label className="flex flex-col gap-1 text-xs text-dark-100">
            Basket
            <select className={input} value={form.basketId} onChange={e => set({ basketId: e.target.value })}>
              {baskets.map(b => (
                <option key={b.id} value={b.id}>
                  {b.label} ({b.assets.join(' + ')})
                </option>
              ))}
            </select>
          </label>
        ) : (
          <label className="flex flex-col gap-1 text-xs text-dark-100">
            Asset
            <select className={input} value={form.assetId} onChange={e => set({ assetId: e.target.value })}>
              {assets.map(a => (
                <option key={a.id} value={a.id}>
                  {a.label} (feed {a.feedId}){a.mainnetReady ? '' : ' · not cleared for mainnet'}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="flex flex-col gap-1 text-xs text-dark-100">
          Strategy
          <select className={input} value={form.strategy} onChange={e => set({ strategy: e.target.value })}>
            {strategies.map(s => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <Field label="Script hash" value={form.scriptHash} onChange={v => set({ scriptHash: v.trim() })} />
        <Field label="Script address" value={form.scriptAddress} onChange={v => set({ scriptAddress: v.trim() })} />
        <Field
          label="Reference script UTxO"
          value={form.refScript}
          onChange={v => set({ refScript: v.trim() })}
          placeholder="txHash#0"
        />
      </div>
      <button
        type="submit"
        disabled={busy}
        className="self-start rounded-lg bg-orange-500 px-4 py-2 font-semibold text-white hover:bg-orange-600 disabled:opacity-50"
      >
        {busy ? 'Checking the chain…' : 'Register'}
      </button>
    </form>
  );
}

function VaultTable({ token, vaults, onChange }) {
  const setStatus = async (slug, status) => {
    try {
      await PilotApiProvider.setVaultStatus(slug, status, token);
      toast.success(`${slug}: ${status}`);
      onChange();
    } catch (err) {
      toast.error(errText(err));
    }
  };
  return (
    <div className={card}>
      <h2 className="mb-3 text-lg font-semibold text-white">Vaults</h2>
      {vaults.length === 0 ? (
        <div className="text-sm text-dark-100">No vaults registered yet.</div>
      ) : (
        <table className="w-full text-left text-sm">
          <thead className="text-xs uppercase text-dark-100">
            <tr>
              <th className="py-2">Vault</th>
              <th>Asset</th>
              <th>Strategy</th>
              <th>Script</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {vaults.map(v => (
              <tr key={v.id} className="border-t border-steel-750 text-white">
                <td className="py-2">
                  <Link to="/pilot/$vault" params={{ vault: v.slug }} className="text-orange-400 hover:underline">
                    {v.name}
                  </Link>
                  <div className="text-xs text-dark-100">{v.slug}</div>
                </td>
                <td>{v.assetLabel}</td>
                <td>{v.strategy}</td>
                <td className="font-mono text-xs text-dark-100">{v.scriptHash.slice(0, 12)}…</td>
                <td>
                  <select
                    className={input}
                    value={v.status}
                    disabled={!token}
                    onChange={e => setStatus(v.slug, e.target.value)}
                  >
                    <option value="active">active (listed)</option>
                    <option value="hidden">hidden (by link)</option>
                    <option value="retired">retired (redeem only)</option>
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

/** Basket weight caps: on-chain configuration the admin sets any time (0..100% per asset), as on the RH vaults. */
function WeightCapsForm({ token, vaults }) {
  const baskets = vaults.filter(v => v.kind === 'basket');
  const [slug, setSlug] = useState('');
  const [caps, setCaps] = useState({});
  const [busy, setBusy] = useState(false);
  const vault = baskets.find(v => v.slug === slug) ?? baskets[0];
  if (!vault) return null;

  const save = async () => {
    if (!token) return toast.error('Enter the admin token');
    const capsPct = vault.assets.map(a => Number(caps[a.id] ?? 100));
    setBusy(true);
    try {
      const { data } = await PilotApiProvider.setWeightCaps(vault.slug, capsPct, token);
      toast.success(`Weight caps sent: ${data.txHash.slice(0, 12)}…`);
    } catch (err) {
      toast.error(errText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`${card} flex flex-col gap-3`}>
      <h2 className="text-lg font-semibold text-white">Basket weight caps</h2>
      <p className="text-xs text-dark-100">
        The most each asset may weigh after an AI purchase, checked by the contract. 100% = no cap. Target weights are
        part of the AI mandate (vault page).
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
            {a.label} cap %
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
        <button
          type="button"
          disabled={busy}
          onClick={save}
          className="rounded-lg bg-orange-500 px-4 py-2 font-semibold text-white hover:bg-orange-600 disabled:opacity-50"
        >
          {busy ? 'Sending…' : 'Set caps'}
        </button>
      </div>
    </div>
  );
}

function HealthPanel({ health }) {
  if (!health) return null;
  return (
    <div className={card}>
      <h2 className="mb-3 text-lg font-semibold text-white">Health</h2>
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

function PilotAdminPage() {
  const [token, setToken] = useState('');
  const [assets, setAssets] = useState([]);
  const [baskets, setBaskets] = useState([]);
  const [vaults, setVaults] = useState([]);
  const [report, setReport] = useState(null);
  const [health, setHealth] = useState(null);

  useEffect(() => {
    PilotApiProvider.getAssets()
      .then(r => {
        setAssets(r.data.assets);
        setBaskets(r.data.baskets ?? []);
      })
      .catch(() => setAssets([]));
  }, []);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      setVaults((await PilotApiProvider.listAllVaults(token)).data);
    } catch (err) {
      toast.error(errText(err));
    }
  }, [token]);

  const loadHealth = async () => {
    if (!token) return toast.error('Enter the admin token');
    try {
      setHealth((await PilotApiProvider.getHealth(token, true)).data);
    } catch (err) {
      toast.error(errText(err));
    }
  };

  const loadReport = async () => {
    if (!token) return toast.error('Enter the admin token');
    try {
      setReport((await PilotApiProvider.getAdoption(token)).data);
    } catch (err) {
      toast.error(errText(err));
    }
  };

  return (
    <div className="container mx-auto flex max-w-5xl flex-col gap-6 px-4 py-10">
      <div>
        <Link to="/pilot" className="text-xs uppercase tracking-wide text-orange-500 hover:underline">
          ← Catalyst pilot vaults
        </Link>
        <h1 className="mt-1 text-3xl font-bold text-white">Vault factory admin</h1>
      </div>

      <div className={`${card} flex flex-wrap items-end gap-3`}>
        <label className="flex flex-1 flex-col gap-1 text-xs text-dark-100">
          Admin token (not stored)
          <input className={input} type="password" value={token} onChange={e => setToken(e.target.value)} />
        </label>
        <button
          type="button"
          onClick={load}
          className="rounded-lg bg-steel-750 px-4 py-2 text-white hover:bg-steel-700"
        >
          Load vaults
        </button>
        <button
          type="button"
          onClick={loadHealth}
          className="rounded-lg bg-steel-750 px-4 py-2 text-white hover:bg-steel-700"
        >
          Health check
        </button>
        <button
          type="button"
          onClick={loadReport}
          className="rounded-lg bg-steel-750 px-4 py-2 text-white hover:bg-steel-700"
        >
          Adoption report
        </button>
      </div>

      <HealthPanel health={health} />
      <VaultTable token={token} vaults={vaults} onChange={load} />
      <WeightCapsForm token={token} vaults={vaults} />
      <RegisterForm token={token} assets={assets} baskets={baskets} onDone={load} />
      <AdoptionTable report={report} />
    </div>
  );
}

export const Route = createFileRoute('/pilot/admin')({
  component: PilotAdminPage,
});
