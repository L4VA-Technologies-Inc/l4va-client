import { axiosInstance } from '@/services/api';

const BASE = '/api/v1/catalyst-pilot';

/** Catalyst pilot liquid vault (Pyth Pro + USDCx on Cardano). */
export class PilotApiProvider {
  static getVault() {
    return axiosInstance.get(`${BASE}/vault`);
  }

  static getPrices() {
    return axiosInstance.get(`${BASE}/prices`);
  }

  /** amount: USDCx base units (6 decimals) as a string. */
  static buildBuy({ address, amount }) {
    return axiosInstance.post(`${BASE}/vault/buy`, { address, amount });
  }

  /** amount: VT base units as a string. */
  static buildRedeem({ address, amount }) {
    return axiosInstance.post(`${BASE}/vault/redeem`, { address, amount });
  }

  /** Mandate in force (objectives, rules, limits, permitted actions) or null. */
  static getMandate() {
    return axiosInstance.get(`${BASE}/mandate`);
  }

  static getMandateVersions() {
    return axiosInstance.get(`${BASE}/mandate/versions`);
  }

  /** Admin only: `token` is the admin service token, kept in memory by the caller. */
  static saveMandate(body, token) {
    return axiosInstance.put(`${BASE}/mandate`, body, { headers: { Authorization: `Bearer ${token}` } });
  }

  /** Admin only: run the AI against the mandate now. */
  static runAi(token) {
    return axiosInstance.post(`${BASE}/proposals/ai`, {}, { headers: { Authorization: `Bearer ${token}` } });
  }

  /** AI decision log: what it saw, answered and why. */
  static getDecisions(limit = 20) {
    return axiosInstance.get(`${BASE}/decisions`, { params: { limit } });
  }

  /** Stored XAG/USD samples: [{ t, price, session }]. */
  static getPriceHistory(hours = 168) {
    return axiosInstance.get(`${BASE}/prices/history`, { params: { hours } });
  }

  static getProposals() {
    return axiosInstance.get(`${BASE}/proposals`);
  }

  static vote(id, support) {
    return axiosInstance.post(`${BASE}/proposals/${id}/vote`, { support });
  }

  /** status: confirmed | pending | expired (expired = never landed, safe to retry). */
  static txStatus(hash, validToMs) {
    return axiosInstance.get(`${BASE}/vault/tx/${hash}`, { params: { validTo: validToMs } });
  }

  static submit({ txCbor, witness }) {
    return axiosInstance.post(`${BASE}/vault/submit`, { txCbor, witness });
  }
}
