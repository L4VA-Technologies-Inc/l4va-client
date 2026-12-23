import { axiosInstance } from '@/services/api';

const BASE = '/api/v1/catalyst-pilot';
const V = slug => `${BASE}/vaults/${encodeURIComponent(slug)}`;

/** Catalyst pilot liquid vault (Pyth Pro + USDCx on Cardano). */
export class PilotApiProvider {
  /** Listed vaults of the factory (registry entries, no chain data). */
  static listVaults() {
    return axiosInstance.get(`${BASE}/vaults`);
  }

  /** Curated assets and templates the factory can deploy. */
  static getAssets() {
    return axiosInstance.get(`${BASE}/assets`);
  }

  // --- admin page: the API checks the signed-in wallet against its lists on every call ---

  /** { who, view, create } of the signed-in wallet. */
  static getAdminAccess() {
    return axiosInstance.get(`${BASE}/admin/me`);
  }

  static listAllVaults() {
    return axiosInstance.get(`${BASE}/admin/vaults`);
  }

  /** Assets with live prices and the limits of the create form. */
  static getCreateOptions() {
    return axiosInstance.get(`${BASE}/admin/create/options`);
  }

  /** Latest vaults created from the form, with their progress. */
  static listCreates() {
    return axiosInstance.get(`${BASE}/admin/create`);
  }

  static createVault(body) {
    return axiosInstance.post(`${BASE}/admin/create`, body);
  }

  /** Goes on with a creation that stopped; finished steps are not repeated. */
  static continueCreate(id) {
    return axiosInstance.post(`${BASE}/admin/create/${id}/continue`);
  }

  static registerVault(body) {
    return axiosInstance.post(`${BASE}/admin/vaults`, body);
  }

  /** Basket vaults: on-chain weight caps, percent per asset in basket order (admin config). */
  static setWeightCaps(slug, capsPct) {
    return axiosInstance.post(`${BASE}/admin/vaults/${encodeURIComponent(slug)}/weight-caps`, { capsPct });
  }

  static setVaultStatus(slug, status) {
    return axiosInstance.patch(`${BASE}/admin/vaults/${encodeURIComponent(slug)}/status`, { status });
  }

  /** Monitor results per vault; refresh = run a check now. */
  static getHealth(refresh = false) {
    return axiosInstance.get(`${BASE}/admin/health`, { params: refresh ? { refresh: 1 } : {} });
  }

  static getAdoption() {
    return axiosInstance.get(`${BASE}/adoption`);
  }

  /** One vault: registry entry + treasury, NAV, VT price. */
  static getVault(slug) {
    return axiosInstance.get(`${V(slug)}`);
  }

  static getPrices() {
    return axiosInstance.get(`${BASE}/prices`);
  }

  /** amount: USDCx base units (6 decimals) as a string. */
  static buildBuy(slug, { address, amount }) {
    return axiosInstance.post(`${V(slug)}/buy`, { address, amount });
  }

  /** amount: VT base units as a string. */
  static buildRedeem(slug, { address, amount }) {
    return axiosInstance.post(`${V(slug)}/redeem`, { address, amount });
  }

  /** Basket vaults: burn VT for a share of every asset, no price needed. amount: VT base units as a string. */
  static buildRedeemInKind(slug, { address, amount }) {
    return axiosInstance.post(`${V(slug)}/redeem-in-kind`, { address, amount });
  }

  /** Mandate in force (objectives, rules, limits, permitted actions) or null. */
  static getMandate(slug) {
    return axiosInstance.get(`${V(slug)}/mandate`);
  }

  /** { regime }: current regime, signals and target weights; regime is null without a regime rule. */
  static getRegime(slug) {
    return axiosInstance.get(`${V(slug)}/regime`);
  }

  static getMandateVersions(slug) {
    return axiosInstance.get(`${V(slug)}/mandate/versions`);
  }

  /** Creator wallets only. */
  static saveMandate(slug, body) {
    return axiosInstance.put(`${V(slug)}/mandate`, body);
  }

  /** Creator wallets only: run the AI against the mandate now. */
  static runAi(slug) {
    return axiosInstance.post(`${V(slug)}/proposals/ai`, {});
  }

  /** AI decision log: what it saw, answered and why. */
  static getDecisions(slug, limit = 20) {
    return axiosInstance.get(`${V(slug)}/decisions`, { params: { limit } });
  }

  /** Stored samples of the vault asset's feed: [{ t, price, session }]. */
  static getPriceHistory(slug, hours = 168) {
    return axiosInstance.get(`${V(slug)}/prices/history`, { params: { hours } });
  }

  static getProposals(slug) {
    return axiosInstance.get(`${V(slug)}/proposals`);
  }

  static vote(slug, id, support) {
    return axiosInstance.post(`${V(slug)}/proposals/${id}/vote`, { support });
  }

  /** status: confirmed | pending | expired (expired = never landed, safe to retry). */
  static txStatus(hash, validToMs) {
    return axiosInstance.get(`${BASE}/tx/${hash}`, { params: { validTo: validToMs } });
  }

  /** Adds the wallet witness and checks the vault state; the wallet then submits it itself. */
  static assemble(slug, { txCbor, witness }) {
    return axiosInstance.post(`${V(slug)}/assemble`, { txCbor, witness });
  }

  /** Fallback relay for wallets without submitTx. */
  static submit(slug, { txCbor, witness }) {
    return axiosInstance.post(`${V(slug)}/submit`, { txCbor, witness });
  }
}
