import { CoreConfigProvider } from '@/services/api/core/config';
import { axiosInstance } from '@/services/api';

export class CoreApiProvider {
  static async login({ signature, stakeAddress, walletAddress, chainType, evmSignature }) {
    const response = await axiosInstance.post(CoreConfigProvider.login(), {
      signature,
      stakeAddress,
      walletAddress,
      chainType,
      evmSignature,
    });
    return response;
  }

  static async cardanoChallenge(stakeAddress) {
    const response = await axiosInstance.post(CoreConfigProvider.cardanoChallenge(), { stakeAddress });
    return response;
  }

  static async evmChallenge(walletAddress) {
    const response = await axiosInstance.post(CoreConfigProvider.evmChallenge(), { walletAddress });
    return response;
  }

  static async getSupportTicket() {
    return await axiosInstance.get(CoreConfigProvider.supportTicket());
  }

  static async getSupportUnread() {
    return await axiosInstance.get(CoreConfigProvider.supportUnread());
  }

  static async openSupportTicket(data) {
    return await axiosInstance.post(CoreConfigProvider.supportTicket(), data);
  }

  static async sendSupportMessage(ticketId, message) {
    return await axiosInstance.post(CoreConfigProvider.supportTicketMessages(ticketId), { message });
  }

  static async closeSupportTicket(ticketId) {
    return await axiosInstance.post(CoreConfigProvider.closeSupportTicket(ticketId));
  }

  static async sendNotification(data) {
    const response = await axiosInstance.post(CoreConfigProvider.sendNotification(), data);
    return response;
  }

  static async getProfile() {
    const response = await axiosInstance.get(CoreConfigProvider.getProfile());
    return response;
  }

  static async getPublicProfile(userId) {
    return await axiosInstance.get(CoreConfigProvider.getPublicProfile(userId));
  }

  static async updateProfile(profileData) {
    const response = await axiosInstance.patch(CoreConfigProvider.updateProfile(), profileData);
    return response;
  }

  static async verifyEmail(token) {
    return await axiosInstance.post(CoreConfigProvider.verifyEmail(), { token });
  }

  static async resendEmailVerification() {
    return await axiosInstance.post(CoreConfigProvider.resendEmailVerification());
  }

  static async uploadImage(file, imageType = '') {
    const formData = new FormData();
    formData.append('image', file);

    if (imageType) formData.append('imageType', String(imageType));

    return await axiosInstance.post(CoreConfigProvider.uploadImage(), formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
  }

  static async uploadProfileImage(file, imageType = '') {
    const formData = new FormData();
    formData.append('image', file);

    if (imageType) formData.append('imageType', String(imageType));

    return await axiosInstance.post(CoreConfigProvider.uploadProfileImage(), formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
  }

  static async handleCsv(file) {
    const formData = new FormData();
    formData.append('csv', file);

    const response = await axiosInstance.post(CoreConfigProvider.handleCsv(), formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return response;
  }

  static async acquireAda({ vaultId, assets }) {
    const response = await axiosInstance.post(CoreConfigProvider.acquire(vaultId), { assets });
    return response;
  }

  static async createContributionTx({ vaultId, assets }) {
    const response = await axiosInstance.post(CoreConfigProvider.createContributionTx(vaultId), {
      assets,
    });
    return response;
  }

  static async updateTransactionHash({ txId, txHash }) {
    const response = await axiosInstance.patch(CoreConfigProvider.updateTransactionHash(txId), {
      txHash,
    });
    return response;
  }

  static async getMyEvmContributions(vaultId) {
    return axiosInstance.get(CoreConfigProvider.myEvmContributions(vaultId));
  }

  static async prepareEvmContribution({ txId, feeTxHash = '' }) {
    const response = await axiosInstance.post(CoreConfigProvider.prepareEvmContribution(), {
      txId,
      ...(feeTxHash ? { feeTxHash } : {}),
    });
    return response;
  }

  static async confirmEvmContribution({ txId, txHash, childTxHashes }) {
    const response = await axiosInstance.post(CoreConfigProvider.confirmEvmContribution(), {
      txId,
      txHash,
      childTxHashes,
    });
    return response;
  }
}
