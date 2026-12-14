export const SOCIAL_PLATFORMS = {
  FACEBOOK: 'facebook',
  X: 'x',
  MEDIUM: 'medium',
  TELEGRAM: 'telegram',
  TIKTOK: 'tiktok',
  YOUTUBE: 'youtube',
  WEBSITE: 'website',
};

export const socialPlatforms = [
  {
    id: SOCIAL_PLATFORMS.FACEBOOK,
    name: 'Facebook',
    placeholder: 'facebook.com/',
  },
  {
    id: SOCIAL_PLATFORMS.X,
    name: 'X',
    placeholder: 'x.com/',
  },
  {
    id: SOCIAL_PLATFORMS.MEDIUM,
    name: 'Medium',
    placeholder: 'medium.com/@',
  },
  {
    id: SOCIAL_PLATFORMS.TELEGRAM,
    name: 'Telegram',
    placeholder: 't.me/',
  },
  {
    id: SOCIAL_PLATFORMS.TIKTOK,
    name: 'TikTok',
    placeholder: 'tiktok.com/@',
  },
  {
    id: SOCIAL_PLATFORMS.YOUTUBE,
    name: 'YouTube',
    placeholder: 'youtube.com/@',
  },
  {
    id: SOCIAL_PLATFORMS.WEBSITE,
    name: 'Website',
    placeholder: 'https://',
  },
];

export const environments = {
  PREPROD: 'preprod',
  MAINNET: 'mainnet',
};

export const NETWORK_TYPES = {
  MAINNET_ON_TESTNET: 'mainnet_on_testnet',
  TESTNET_ON_MAINNET: 'testnet_on_mainnet',
  WALLET_NOT_WHITELISTED: 'wallet_not_whitelisted',
};

/** React Query key for the count of unread support replies (Support button badge). */
export const SUPPORT_UNREAD_QUERY_KEY = ['support', 'unread'];
