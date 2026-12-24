import { useEffect, useCallback } from 'react';
import { useRouter } from '@tanstack/react-router';

import { useAuth } from '@/lib/auth/auth.js';
import VaultContributedAssetsList from '@/components/vault-profile/VaultContributedAssetsList';
import { VaultAcquiredAssetsList } from '@/components/vault-profile/VaultAcquiredAssetsList';
import { VaultSettings } from '@/components/vault-profile/VaultSettings';
import { VaultGovernance } from '@/components/vault-profile/VaultGovernance';
import { LavaTabs } from '@/components/shared/LavaTabs';
import { VaultChatWrapper } from '@/components/vault-profile/VaultChat';
import { VaultActivity } from '@/components/vault-profile/VaultActivity.jsx';
import { VaultIndexAllocation } from '@/components/vault-profile/VaultIndexAllocation';
import { VaultLiquidityPool } from '@/components/vault-profile/VaultLiquidityPool';
import { isAiVault, isIndexVault } from '@/components/vaults/index/indexVault.utils';
import { AiVaultGovernance } from '@/components/vault-profile/AiVaultGovernance';
import { AiVaultSettings } from '@/components/vault-profile/AiVaultSettings';
import { AiVaultBasket } from '@/components/vault-profile/AiVaultBasket';

export const VaultTabs = ({ vault, activeTab: propActiveTab, onTabChange }) => {
  const { isAuthenticated } = useAuth();
  const router = useRouter();

  // AI vaults (Catalyst pilot): composition from the engine, AI strategy + proposals and
  // their own settings. No LP; on-chain activity comes in phase 2.
  const aiTabContent = isAiVault(vault) && {
    Assets: vault.aiVault ? (
      <AiVaultBasket vault={vault.aiVault} />
    ) : (
      <p className="p-4 text-sm text-dark-100">Composition is not available right now.</p>
    ),
    Governance: <AiVaultGovernance vault={vault} />,
  };

  const baseTabContent = aiTabContent || {
    Assets: isIndexVault(vault) ? <VaultIndexAllocation vault={vault} /> : <VaultContributedAssetsList vault={vault} />,
    Token: (
      <>
        <VaultLiquidityPool vault={vault} />
        <VaultAcquiredAssetsList vault={vault} />
      </>
    ),
    Governance: <VaultGovernance vault={vault} />,
    Activity: <VaultActivity vault={vault} />,
  };

  const tabContent = {
    ...baseTabContent,
    ...(vault.isChatVisible && isAuthenticated ? { Chat: <VaultChatWrapper vault={vault} /> } : {}),
    Settings: aiTabContent ? <AiVaultSettings vault={vault} /> : <VaultSettings vault={vault} />,
  };

  const tabs = Object.keys(tabContent);

  const handleTabSelect = useCallback(
    selectedTab => {
      onTabChange(selectedTab);
      router.navigate({
        search: prev => ({ ...prev, tab: selectedTab }),
        // Switching tabs only syncs the URL; the page must stay where the user is.
        resetScroll: false,
        replace: true,
      });
    },
    [onTabChange, router]
  );

  useEffect(() => {
    if (propActiveTab && !tabs.includes(propActiveTab)) {
      handleTabSelect('Assets');
    }
  }, [propActiveTab, tabs, handleTabSelect]);

  const activeTab = tabs.includes(propActiveTab) ? propActiveTab : 'Assets';

  return (
    <>
      <div className="mb-6">
        <div className="flex-1 w-full sm:w-auto">
          <LavaTabs
            activeTab={activeTab}
            activeTabClassName="text-primary"
            className="w-full md:bg-steel-850 overflow-x-auto text-sm md:text-base"
            inactiveTabClassName="text-dark-100"
            tabClassName="flex-1 text-center"
            tabs={tabs}
            onTabChange={handleTabSelect}
          />
        </div>
      </div>
      {tabContent[activeTab]}
    </>
  );
};
