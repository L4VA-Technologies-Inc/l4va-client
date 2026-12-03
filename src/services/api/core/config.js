export class CoreConfigProvider {
  static login() {
    return '/api/v1/auth/login';
  }

  static evmChallenge() {
    return '/api/v1/auth/evm/challenge';
  }

  static cardanoChallenge() {
    return '/api/v1/auth/cardano/challenge';
  }

  static supportTicket() {
    return '/api/v1/support/ticket';
  }

  static supportUnread() {
    return '/api/v1/support/unread';
  }

  static supportTicketMessages(ticketId) {
    return `/api/v1/support/ticket/${ticketId}/messages`;
  }

  static closeSupportTicket(ticketId) {
    return `/api/v1/support/ticket/${ticketId}/close`;
  }

  static sendNotification() {
    return '/api/v1/send-notification';
  }

  static getProfile() {
    return '/api/v1/users/profile';
  }

  static getPublicProfile(userId) {
    return `/api/v1/users/profile/${userId}`;
  }

  static updateProfile() {
    return '/api/v1/users/profile';
  }

  static verifyEmail() {
    return '/api/v1/users/email/verify';
  }

  static resendEmailVerification() {
    return '/api/v1/users/email/resend-verification';
  }

  static uploadImage() {
    return '/api/v1/upload';
  }

  static uploadProfileImage() {
    return '/api/v1/users/profile/image';
  }

  static handleCsv() {
    return '/api/v1/handle-csv';
  }

  static acquire(vaultId) {
    return `/api/v1/acquire/${vaultId}`;
  }

  static createContributionTx(vaultId) {
    return `/api/v1/contribute/${vaultId}`;
  }

  static updateTransactionHash(txId) {
    return `/api/v1/contribute/transaction/${txId}/hash`;
  }

  static myEvmContributions(vaultId) {
    return `/api/v1/blockchain/evm/vaults/${vaultId}/my-contributions`;
  }

  static prepareEvmContribution() {
    return '/api/v1/blockchain/evm/contribution/prepare';
  }

  static confirmEvmContribution() {
    return '/api/v1/blockchain/evm/contribution/confirm';
  }
}
