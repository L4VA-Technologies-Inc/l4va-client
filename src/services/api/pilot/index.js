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

  static getStrategy() {
    return axiosInstance.get(`${BASE}/strategy`);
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
