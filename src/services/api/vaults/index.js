import { axiosInstance } from '@/services/api';
import { VaultsConfigProvider } from '@/services/api/vaults/config';

export class VaultsApiProvider {
  static async createVault(vaultData) {
    const response = await axiosInstance.post(VaultsConfigProvider.createVault(), vaultData);
    return response;
  }

  static async getVaults(filters) {
    return await axiosInstance.post(VaultsConfigProvider.getVaults(), filters);
  }

  static async getAcquire() {
    const response = await axiosInstance.get(VaultsConfigProvider.getAcquire());
    return response;
  }

  static async getStatistics(params = {}) {
    const response = await axiosInstance.get(VaultsConfigProvider.getStatistics(), { params });
    return response;
  }

  static async getMyDraftVaults() {
    const response = await axiosInstance.get(VaultsConfigProvider.getMyDraftVaults());
    return response;
  }

  static async getMyOpenVaults() {
    const response = await axiosInstance.get(VaultsConfigProvider.getMyOpenVaults());
    return response;
  }

  static async getMyLockedVaults() {
    const response = await axiosInstance.get(VaultsConfigProvider.getMyLockedVaults());
    return response;
  }

  static async saveDraft(vaultData) {
    const response = await axiosInstance.post(VaultsConfigProvider.saveDraft(), vaultData);
    return response;
  }

  static async launchVault(vaultData) {
    const response = await axiosInstance.post(VaultsConfigProvider.launchVault(), vaultData);
    return response;
  }

  static async getVault(id) {
    const response = await axiosInstance.get(VaultsConfigProvider.getVault(id));
    return response;
  }

  static async getVaultAssets(id, search = '', page = 1, limit = 10, filter = {}) {
    return await axiosInstance.post(VaultsConfigProvider.getVaultAssets(id), {
      search,
      page,
      limit,
      filter,
    });
  }

  static async getVaultAcquiredAssets(id, page = 1, limit = 10, search = '', minQuantity, maxQuantity) {
    const params = { page, limit };
    if (search) params.search = search;
    if (minQuantity !== undefined && minQuantity !== null) params.minQuantity = minQuantity;
    if (maxQuantity !== undefined && maxQuantity !== null) params.maxQuantity = maxQuantity;
    return await axiosInstance.get(VaultsConfigProvider.getVaultAcquiredAssets(id), {
      params,
    });
  }

  static async viewVault(vaultId) {
    const response = await axiosInstance.post(VaultsConfigProvider.viewVault(vaultId));
    return response;
  }

  static async buildBurnTransaction(vaultId) {
    const response = await axiosInstance.post(VaultsConfigProvider.buildBurnTransaction(vaultId));
    return response;
  }

  static async publishBurnTransaction(vaultId, payload) {
    const response = await axiosInstance.post(VaultsConfigProvider.publishBurnTransaction(vaultId), payload);
    return response;
  }

  static async deleteDraft(vaultId) {
    const response = await axiosInstance.delete(VaultsConfigProvider.deleteDraft(vaultId));
    return response;
  }

  static async cancelVaultByOwner(vaultId) {
    const response = await axiosInstance.delete(VaultsConfigProvider.cancelVaultByOwner(vaultId));
    return response;
  }

  static async getMarketStatistics(params = {}) {
    return await axiosInstance.get(VaultsConfigProvider.getMarketStatistics(), {
      params,
    });
  }

  static async getMarketByIdWithOHLCV(id, interval = '1h') {
    return await axiosInstance.get(VaultsConfigProvider.getMarketByIdWithOHLCV(id), {
      params: { interval },
    });
  }

  static async getVaultActivity(vaultId, params = {}) {
    return await axiosInstance.get(VaultsConfigProvider.getVaultActivity(vaultId), {
      params,
    });
  }

  static async getCollectionNames(collections) {
    const response = await axiosInstance.post(VaultsConfigProvider.getCollectionNames(), { collections });
    return response;
  }

  static async getEvmVerifiedCollections() {
    const response = await axiosInstance.get(VaultsConfigProvider.getEvmVerifiedCollections());
    return response.data;
  }

  static async getAssetsWhitelist({ myVaults = false, page = 1, limit = 10, search = '', chainType = '' } = {}) {
    return await axiosInstance.get(VaultsConfigProvider.getAssetsWhitelist(), {
      params: { myVaults, page, limit, search, ...(chainType ? { chainType } : {}) },
    });
  }

  static async editUpcomingVaultSettings(vaultId, data) {
    const response = await axiosInstance.patch(VaultsConfigProvider.editUpcomingVaultSettings(vaultId), data);
    return response;
  }

  static async getIndexSupportedAssets() {
    const response = await axiosInstance.get(VaultsConfigProvider.getIndexSupportedAssets());
    return response.data;
  }

  /** Public reviewed list of tokens index vaults can trade today (the /supported-tokens page). */
  static async getIndexSupportedTokens() {
    const response = await axiosInstance.get(VaultsConfigProvider.getIndexSupportedTokens());
    return response.data;
  }

  /** Can this token be bought with ETH and sold back through Uniswap (for `vaultId`, or a new vault)? */
  static async getVaultSwapCap(vaultId, asset) {
    const response = await axiosInstance.get(VaultsConfigProvider.getVaultSwapCap(vaultId), { params: { asset } });
    return response.data;
  }

  static async getIndexAssetRoutes(address, vaultId) {
    const response = await axiosInstance.get(VaultsConfigProvider.getIndexAssetRoutes(address), {
      params: vaultId ? { vaultId } : undefined,
    });
    return response.data;
  }

  static async getIndexOverview(vaultId) {
    const response = await axiosInstance.get(VaultsConfigProvider.getIndexOverview(vaultId));
    return response.data;
  }

  static async getVaultLp(vaultId) {
    const response = await axiosInstance.get(VaultsConfigProvider.getVaultLp(vaultId));
    return response.data;
  }

  static async previewIndexReweight(vaultId, basket) {
    const response = await axiosInstance.post(VaultsConfigProvider.previewIndexReweight(vaultId), basket);
    return response.data;
  }
}
