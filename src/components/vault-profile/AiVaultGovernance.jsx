import { PilotGovernance } from '@/components/pilot/PilotGovernance';
import { VaultGovernance } from '@/components/vault-profile/VaultGovernance';

// Governance tab of an AI vault (archetype ai_liquid): the AI strategy (mandate, Pyth chart,
// decision log; strategy editor for creator wallets) above the regular proposal list and voting, which
// the API serves from the pilot engine through the governance facade.

/** The vault page's `aiVault` block in the shape the pilot components read. */
const pilotViewOf = vault => {
  const ai = vault.aiVault;
  return {
    slug: ai.slug,
    kind: ai.kind,
    assetLabel: ai.kind === 'basket' ? vault.name : ai.assets[0]?.label,
    assets: ai.assets,
    holdsAda: ai.kind === 'single' && ai.assets[0]?.id === 'ada',
    navUsd: ai.navUsd,
    usdcxHeld: ai.usdcxHeld,
    priceUsd: ai.assets[0]?.priceUsd,
  };
};

export const AiVaultGovernance = ({ vault }) => (
  <div className="space-y-8">
    {vault.aiVault && <PilotGovernance vault={pilotViewOf(vault)} showProposals={false} className="" />}
    <VaultGovernance vault={vault} />
  </div>
);
