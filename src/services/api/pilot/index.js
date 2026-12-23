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

  // --- admin (token = admin service token, kept in memory by the caller) ---

  static listAllVaults(token) {
    return axiosInstance.get(`${BASE}/admin/vaults`, { headers: { Authorization: `Bearer ${token}` } });
  }

  static registerVault(body, token) {
    return axiosInstance.post(`${BASE}/admin/vaults`, body, { headers: { Authorization: `Bearer ${token}` } });
  }

  /** Basket vaults: on-chain weight caps, percent per asset in basket order (admin config). */
  static setWeightCaps(slug, capsPct, token) {
    return axiosInstance.post(
      `${BASE}/admin/vaults/${encodeURIComponent(slug)}/weight-caps`,
      { capsPct },
      { headers: { Authorization: `Bearer ${token}` } }
    );
  }

  static setVaultStatus(slug, status, token) {
    return axiosInstance.patch(
      `${BASE}/admin/vaults/${encodeURIComponent(slug)}/status`,
      { status },
      { headers: { Authorization: `Bearer ${token}` } }
    );
  }

  /** Monitor results per vault; refresh = run a check now. */
  static getHealth(token, refresh = false) {
    return axiosInstance.get(`${BASE}/admin/health`, {
      params: refresh ? { refresh: 1 } : {},
      headers: { Authorization: `Bearer ${token}` },
    });
  }

  static getAdoption(token) {
    return axiosInstance.get(`${BASE}/adoption`, { headers: { Authorization: `Bearer ${token}` } });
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

  /** Admin only: `token` is the admin service token, kept in memory by the caller. */
  static saveMandate(slug, body, token) {
    return axiosInstance.put(`${V(slug)}/mandate`, body, { headers: { Authorization: `Bearer ${token}` } });
  }

  /** Admin only: run the AI against the mandate now. */
  static runAi(slug, token) {
    return axiosInstance.post(`${V(slug)}/proposals/ai`, {}, { headers: { Authorization: `Bearer ${token}` } });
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
