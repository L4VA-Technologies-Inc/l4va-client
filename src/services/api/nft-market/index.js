import { axiosInstance } from '@/services/api';

const base = '/api/v1';

/** Robinhood NFT marketplace: offers on vault NFTs (signed Seaport orders) and market prices. */
export class NftMarketApiProvider {
  static async getConfig() {
    const { data } = await axiosInstance.get(`${base}/nft-market/config`);
    return data;
  }

  static async getMarket(nftContract, tokenId) {
    const { data } = await axiosInstance.get(`${base}/nft-market/price/${nftContract}/${tokenId}`);
    return data;
  }

  static async listOffers(vaultId, params = {}) {
    const { data } = await axiosInstance.get(`${base}/vaults/${vaultId}/nft-offers`, { params });
    return data;
  }

  static async createOffer(vaultId, body) {
    const { data } = await axiosInstance.post(`${base}/vaults/${vaultId}/nft-offers`, body);
    return data;
  }

  static async importOpenSeaOffer(vaultId, body) {
    const { data } = await axiosInstance.post(`${base}/vaults/${vaultId}/nft-offers/opensea`, body);
    return data;
  }

  static async cancelOffer(vaultId, offerId) {
    const { data } = await axiosInstance.delete(`${base}/vaults/${vaultId}/nft-offers/${offerId}`);
    return data;
  }

  /** Trade fee of the vault and OpenSea fee / royalties of a collection, in bps (null = unknown). */
  static async getTradeFees(vaultId, nftContract) {
    const { data } = await axiosInstance.get(`${base}/vaults/${vaultId}/nft-market/fees`, {
      params: nftContract ? { nftContract } : {},
    });
    return data;
  }

  static async getBoughtNfts(vaultId) {
    const { data } = await axiosInstance.get(`${base}/vaults/${vaultId}/bought-nfts`);
    return data;
  }

  /** Fixed-price OpenSea listings of the vault NFTs (status: active | sold | cancelled). */
  static async getListings(vaultId, status) {
    const { data } = await axiosInstance.get(`${base}/vaults/${vaultId}/nft-listings`, {
      params: status ? { status } : {},
    });
    return data;
  }

  /** NFTs held directly by the vault (contributed, still locked): what can be listed. */
  static async getListableNfts(vaultId) {
    const { data } = await axiosInstance.post(`${base}/assets/contributed/${vaultId}`, { page: 1, limit: 100 });
    return (data?.items || []).filter(a => a.type === 'nft' && a.status === 'locked');
  }
}
