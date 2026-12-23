export class VaultsConfigProvider {
  static createVault() {
    return '/api/v1/vaults';
  }

  static getAcquire() {
    return '/api/v1/vaults/acquire';
  }

  static getStatistics() {
    return '/api/v1/vaults/statistics';
  }

  static getVaults() {
    return `/api/v1/vaults/search`;
  }

  static getMyDraftVaults() {
    return '/api/v1/vaults/my/drafts';
  }

  static getMyOpenVaults() {
    return '/api/v1/vaults/my?filter=open';
  }

  static getMyLockedVaults() {
    return '/api/v1/vaults/my?filter=locked';
  }

  static saveDraft() {
    return '/api/v1/vaults/save-draft';
  }

  static launchVault() {
    return '/api/v1/vaults/publish';
  }

  static getVault(id) {
    return `/api/v1/vaults/${id}`;
  }

  static getVaultAssets(id) {
    return `/api/v1/assets/contributed/${id}`;
  }

  static getVaultAcquiredAssets(id) {
    return `/api/v1/assets/acquired/${id}`;
  }

  static viewVault(id) {
    return `/api/v1/vaults/${id}/view`;
  }

  static buildBurnTransaction(id) {
    return `/api/v1/vaults/${id}/burn/build`;
  }

  static publishBurnTransaction(id) {
    return `/api/v1/vaults/${id}/burn/publish`;
  }

  static deleteDraft(id) {
    return `/api/v1/vaults/${id}`;
  }

  static cancelVaultByOwner(id) {
    return `/api/v1/vaults/${id}/cancel`;
  }

  static getMarketStatistics() {
    return '/api/v1/markets';
  }

  static getMarketByIdWithOHLCV(id) {
    return `/api/v1/markets/${id}/ohlcv`;
  }

  static getVaultActivity(id) {
    return `/api/v1/vaults/activity/${id}`;
  }

  static getCollectionNames() {
    return '/api/v1/vaults/collection-names';
  }

  static getEvmVerifiedCollections() {
    return '/api/v1/vaults/evm-verified-collections';
  }

  static getAssetsWhitelist() {
    return '/api/v1/vaults/assets-whitelist';
  }

  static editUpcomingVaultSettings(id) {
    return `/api/v1/vaults/${id}/upcoming-settings`;
  }

  static getIndexSupportedAssets() {
    return '/api/v1/vaults/index/assets';
  }

  static getIndexSupportedTokens() {
    return '/api/v1/vaults/index/supported-tokens';
  }

  static getVaultSwapCap(id) {
    return `/api/v1/vaults/${id}/swap-cap`;
  }

  static getIndexAssetRoutes(address) {
    return `/api/v1/vaults/index/assets/${address}/routes`;
  }

  static getIndexOverview(id) {
    return `/api/v1/vaults/${id}/index`;
  }

  static getVaultLp(id) {
    return `/api/v1/vaults/${id}/lp`;
  }

  static previewIndexReweight(id) {
    return `/api/v1/vaults/${id}/index/preview`;
  }
}
