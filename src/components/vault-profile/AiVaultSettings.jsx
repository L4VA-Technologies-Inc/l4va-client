import { SettingRow, SettingSection } from '@/components/vault-profile/VaultSettingsUi';
import { assetInfo } from '@/components/pilot/aiGovernanceFormat';
import { useAiMandate } from '@/hooks/usePilotVault';
import { getAddressUrl, getPolicyUrl } from '@/utils/explorer.utils';

// Settings tab of an AI vault. Same look as VaultSettings; the acquire, LP and threshold rows of
// regular vaults do not exist here, so it shows the token, assets, trading and governance setup.

const percent = bps => `${(bps / 100).toFixed(2)}%`;

const governanceRows = m => {
  const change = `${m.votingHours} h vote`;
  const trades =
    m.execution !== 'auto'
      ? `${m.votingHours} h vote on each`
      : m.vetoHours > 0
        ? `${m.vetoHours} h to block`
        : 'Run right away';
  return [
    ['Strategy Version', `v${m.version}`],
    ['Strategy Change', change],
    ['Vote Quorum Threshold', `${m.quorumPct}%`],
    ['AI Trades', trades],
    ...(m.execution === 'auto' && m.vetoHours > 0 ? [['Votes To Block A Trade', `${m.vetoPct}%`]] : []),
    ['Automatic AI Checks', m.aiEnabled ? 'On' : 'Off'],
  ];
};

export const AiVaultSettings = ({ vault }) => {
  const ai = vault.aiVault;
  const { data: mandate } = useAiMandate(ai?.slug);
  // Single-asset vaults have no cap of their own: the asset may take all but the USDCx minimum.
  const maxShare = a => a.maxWeightPct ?? (ai.kind === 'single' && mandate ? 100 - mandate.limits.minStablePct : null);

  return (
    <div className="bg-steel-750 rounded-lg p-4">
      <h2 className="text-2xl font-bold mb-4">Vault Info</h2>
      <div className="space-y-5">
        <SettingSection title="Token">
          <SettingRow label="Token Name" value={vault.name} />
          <SettingRow label="Token Ticker" value={vault.vaultTokenTicker || '—'} />
          {vault.policyId && (
            <SettingRow
              hideLongString
              copyable
              label="Token Policy"
              value={vault.policyId}
              href={getPolicyUrl(vault.policyId, vault.chainType)}
            />
          )}
          {vault.contractAddress && (
            <SettingRow
              hideLongString
              copyable
              label="Vault Contract"
              value={vault.contractAddress}
              href={getAddressUrl(vault.contractAddress, vault.chainType)}
            />
          )}
          <SettingRow label="Total Supply" symbol={vault.vaultTokenTicker} value={vault.ftTokenSupply ?? '—'} />
        </SettingSection>

        {ai?.assets?.length > 0 && (
          <SettingSection title="Assets">
            {ai.assets.map(a => (
              <SettingRow
                key={a.id}
                label={assetInfo(a).symbol}
                value={maxShare(a) != null ? `Up to ${maxShare(a)}% of the vault` : '—'}
              />
            ))}
            {mandate && <SettingRow label="USDCx" value={`At least ${mandate.limits.minStablePct}% of the vault`} />}
            <SettingRow label="Price Source" value="Pyth" />
          </SettingSection>
        )}

        {ai && (
          <SettingSection title="Trading">
            {ai.feeBps != null && <SettingRow label="Buy And Redeem Fee" value={percent(ai.feeBps)} />}
            {mandate && (
              <>
                <SettingRow label="Largest AI Trade" value={`${mandate.limits.maxTradePct}% of the vault`} />
                <SettingRow label="Time Between AI Trades" value={`At least ${mandate.limits.minGapHours} h`} />
              </>
            )}
          </SettingSection>
        )}

        {mandate && (
          <SettingSection title="Governance">
            {governanceRows(mandate).map(([label, value]) => (
              <SettingRow key={label} label={label} value={value} />
            ))}
          </SettingSection>
        )}
      </div>
    </div>
  );
};
