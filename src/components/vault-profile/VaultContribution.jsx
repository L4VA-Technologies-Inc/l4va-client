import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import clsx from 'clsx';

import LavaProgressBar from '@/components/shared/LavaProgressBar';
import { VAULT_STATUSES } from '@/components/vaults/constants/vaults.constants';
import { VaultSocialLinks } from '@/components/vault-profile/VaultSocialLinks';
import { formatNum, formatNumber, formatPolicyId } from '@/utils/core.utils';
import { useCurrency } from '@/hooks/useCurrency';

const calculateProgress = (current, target) => {
  if (!target || target <= 0) return 0;
  const progress = (current / target) * 100;
  return Math.min(progress, 100);
};

const findMinValue = (array, property) => {
  if (!array?.length) return 0;
  const min = array.reduce((min, item) => Math.min(min, item[property]), Infinity);
  return min === Infinity ? 0 : min;
};

const getAssetCountByPolicy = (assetsByPolicy, policyId) => {
  if (!assetsByPolicy || !assetsByPolicy.length) return 0;
  const match = assetsByPolicy.find(asset => asset.policyId === policyId);
  return match ? match.quantity : 0;
};

const calculateAcquireProgress = (totalAcquiredUsd, requireReservedCostUsd) => {
  if (totalAcquiredUsd <= 0 || !requireReservedCostUsd || requireReservedCostUsd <= 0) return 0;
  return (totalAcquiredUsd / requireReservedCostUsd) * 100;
};

const calculateLpMinThresholdPosition = (lpMinLiquidityAda, requireReservedCostAda, liquidityPoolContribution) => {
  if (!lpMinLiquidityAda || !requireReservedCostAda || !liquidityPoolContribution || liquidityPoolContribution <= 0)
    return 0;
  // Calculate what percentage of reserve is needed to meet LP minimum
  const lpPercentage = liquidityPoolContribution / 100;
  const requiredAcquiredAda = lpMinLiquidityAda / lpPercentage;
  return (requiredAcquiredAda / requireReservedCostAda) * 100;
};

const ProgressBubble = ({ value, progress }) => {
  const displayValue = formatNumber(value);
  return (
    <div
      className="absolute -top-7.5 flex flex-col items-center z-10"
      style={{ left: `${Math.min(progress, 100)}%`, transform: 'translateX(-50%)' }}
    >
      <div className="flex px-2 py-1 bg-steel-850 border border-steel-750 rounded-md shadow-lg mb-1">
        <span className="text-xs text-white font-semibold whitespace-nowrap">{displayValue}</span>
      </div>
      <div className="w-3 h-3 rounded-full bg-steel-750 border-2 border-primary shadow-sm"></div>
    </div>
  );
};

/**
 * Robinhood V13: one expansion can mint at most a set share of the VT supply. "No Max" removes only
 * the ETH maximum, so this cap can be what really limits the ETH. Shows the VT left and, at a fixed
 * price, the ETH that still fits (the same numbers the API checks contributions against).
 */
const VtCapNote = ({ vault }) => {
  const capVt = Number(vault.acquireExpansionVtCap) || 0;
  if (!(capVt > 0)) return null;
  const leftVt = vault.acquireExpansionVtLeft;
  const ethLeft = vault.acquireExpansionVtCapEthLeft;
  const pct = (Number(vault.evmMaxExpansionBps) || 0) / 100;
  const hasLeft = leftVt !== undefined && leftVt !== null;
  const full = hasLeft && (Number(ethLeft) || 0) < 0.001;
  return (
    <div className={clsx('text-xs mt-2', full ? 'text-yellow-400' : 'text-dark-100')}>
      <div>
        Vault token cap: {hasLeft ? `${formatNum(leftVt, 0)} of ` : ''}
        {formatNum(capVt, 0)} VT {hasLeft ? 'left' : 'max'}
        {pct > 0 ? ` (one expansion can mint up to ${pct}% of the supply)` : ''}
      </div>
      {hasLeft &&
        (full ? (
          <div>The vault token cap is reached: no more ETH can be accepted.</div>
        ) : (
          <div>
            At the fixed price it can take about <span className="text-white">{formatNum(ethLeft, 6)} ETH</span> more,
            counting acquires still in progress.
          </div>
        ))}
    </div>
  );
};

const AcquireExpansionProgress = ({ vault, currencySymbol, pickByCurrency, currencyLabel }) => {
  const isEvm = vault?.chainType?.toLowerCase() === 'robinhood';
  // EVM limits are set in ETH; the ADA figure is only derived from it.
  const hasMax =
    !vault.acquireExpansionNoMax && (isEvm ? vault.acquireExpansionMaxEth > 0 : vault.acquireExpansionMaxAda > 0);
  const currentAda = vault.acquireExpansionCurrentAda || 0;
  const currentUsd = vault.acquireExpansionCurrentUsd || 0;
  const currentEth = vault.acquireExpansionCurrentEth || 0;
  const maxAda = vault.acquireExpansionMaxAda || 0;
  const maxUsd = vault.acquireExpansionMaxUsd || 0;
  const maxEth = vault.acquireExpansionMaxEth || 0;

  const rawProgress = hasMax
    ? isEvm
      ? calculateProgress(currentEth, maxEth)
      : calculateProgress(currentAda, maxAda)
    : 0;
  // Full once less than one minimum acquire is left (0.001 ETH / 5 ADA): nothing more fits, and the
  // backend closes the window. Also covers float rounding of a raise rebuilt from wei.
  const minAcquire = isEvm ? 0.001 : 5;
  const left = isEvm ? maxEth - currentEth : maxAda - currentAda;
  const progress = hasMax && left < minAcquire ? 100 : rawProgress;
  // A real but tiny raise must not read as 0.
  const fmtRaised = value => (value > 0 && value < 0.01 ? '<0.01' : formatNum(value));
  // ETH amounts here are small (e.g. 0.045581), so they keep 6 decimals.
  const isEthDisplay = isEvm && pickByCurrency({ ada: false, usd: false, eth: true });
  const fmtAmount = value => (isEthDisplay ? formatNum(value, 6) : fmtRaised(value));

  return (
    <div>
      <h2 className="font-medium mb-2">Acquire Expansion:</h2>
      {hasMax ? (
        <>
          <div className="flex justify-between text-sm mb-1">
            <span className="text-dark-100">
              Raised:{' '}
              {`${currencySymbol}${fmtAmount(pickByCurrency({ ada: currentAda, usd: currentUsd, eth: currentEth }))}`}
            </span>
            <span className="text-dark-100">{Math.floor(progress)}%</span>
          </div>
          <div className="relative mb-4">
            <LavaProgressBar
              className="h-2 rounded-full bg-steel-750"
              segments={[
                {
                  progress: Math.min(progress, 100),
                  className: 'bg-gradient-to-r from-orange-500/0 to-orange-500',
                },
              ]}
            />
          </div>
          <div className="flex justify-between w-full text-xs text-dark-100">
            <span>min 0 {currencyLabel}</span>
            <span>
              max {`${currencySymbol}${fmtAmount(pickByCurrency({ ada: maxAda, usd: maxUsd, eth: maxEth }))}`}
            </span>
          </div>
          {isEvm && <VtCapNote vault={vault} />}
        </>
      ) : (
        <>
          <div className="flex w-full justify-start gap-1 text-sm text-dark-100 mb-2">
            Total Raised:{' '}
            <span className="text-white font-medium">
              {`${currencySymbol}${fmtRaised(pickByCurrency({ ada: currentAda, usd: currentUsd, eth: currentEth }))}`}
            </span>
          </div>
          {isEvm && Number(vault.acquireExpansionVtCap) > 0 ? (
            <>
              <div className="text-sm text-dark-100">
                No {currencyLabel} maximum set by the proposal. Contributions are accepted until the phase expires or
                the vault token cap is reached.
              </div>
              <VtCapNote vault={vault} />
            </>
          ) : (
            <div className="text-sm text-dark-100 mb-2">
              No {currencyLabel} limit - contributions accepted until the current phase expires
            </div>
          )}
        </>
      )}
    </div>
  );
};

const ContributionProgress = ({
  title,
  contributionProgress,
  minContributeAssets,
  maxContributeAssets,
  assetList,
  assetsCount,
  assetsByPolicy,
  showMoreInfo,
  setShowMoreInfo,
}) => {
  const hasMax = maxContributeAssets != null && maxContributeAssets > 0;

  return (
    <>
      <h2 className={clsx('font-medium', hasMax && assetsCount > 0 ? 'mb-10' : 'mb-2')}>{title}:</h2>
      <div className="flex flex-col items-center relative overflow-visible">
        {hasMax ? (
          <>
            <div className="relative w-full mb-2 overflow-visible">
              <LavaProgressBar
                className="h-3 rounded-full bg-steel-750"
                segments={[
                  {
                    progress: contributionProgress,
                    className: 'bg-gradient-to-r from-orange-500/0 to-orange-500',
                  },
                ]}
              />
              {assetsCount > 0 && <ProgressBubble value={assetsCount} progress={contributionProgress} />}
            </div>
            <div className="flex justify-between w-full text-xs text-dark-100">
              <span>min {formatNum(minContributeAssets, 0)}</span>
              <span>max {formatNum(maxContributeAssets, 0)}</span>
            </div>
          </>
        ) : (
          <>
            <div className="flex w-full justify-start gap-1 text-sm text-dark-100 mb-2">
              Total Contributed: <span className="text-white font-medium">{formatNum(assetsCount, 0)}</span>
            </div>
            <div className="text-sm text-dark-100 mb-2">
              No asset limit - contributions accepted until the current phase expires
            </div>
          </>
        )}
        <AnimatePresence>
          {showMoreInfo && (
            <motion.div
              className="flex flex-col mt-3 gap-6 w-full overflow-visible"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.25, ease: 'easeInOut' }}
            >
              {assetList.map(asset => {
                const assetCount = getAssetCountByPolicy(assetsByPolicy, asset.policyId);
                const hasAssetMax = asset.countCapMax != null && asset.countCapMax > 0;
                const assetProgress = hasAssetMax ? (assetCount / asset.countCapMax) * 100 : 0;
                return (
                  <div key={asset.policyId} className="flex flex-col items-center relative">
                    <p
                      className={clsx(
                        'truncate text-dark-100 w-full',
                        hasAssetMax && assetCount > 0 ? 'mb-10' : 'mb-2'
                      )}
                    >
                      <span className="text-white" title={asset.collectionName || asset.policyId}>
                        {asset.collectionName || formatPolicyId(asset.policyId)}
                      </span>
                    </p>
                    {hasAssetMax ? (
                      <>
                        <div className="relative w-full mb-2">
                          <LavaProgressBar
                            className="h-3 rounded-full bg-steel-750"
                            segments={[
                              {
                                progress: assetProgress,
                                className: 'bg-gradient-to-r from-orange-500/0 to-orange-500',
                              },
                            ]}
                          />
                          {assetCount > 0 && <ProgressBubble value={assetCount} progress={assetProgress} />}
                        </div>
                        <div className="flex justify-between w-full text-xs text-dark-100">
                          <span>min {formatNum(asset.countCapMin, 0)}</span>
                          <span>max {formatNum(asset.countCapMax, 0)}</span>
                        </div>
                      </>
                    ) : (
                      <div className="text-sm text-dark-100 w-full">
                        Contributed: <span className="text-white font-medium">{formatNum(assetCount, 0)}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>
        {assetList?.length > 0 && (
          <button onClick={() => setShowMoreInfo(!showMoreInfo)}>{showMoreInfo ? 'Less' : 'More'} info</button>
        )}
      </div>
    </>
  );
};

export const VaultContribution = ({ vault }) => {
  const [showMoreInfo, setShowMoreInfo] = useState(false);
  const { currencySymbol, currencyLabel, pickByCurrency } = useCurrency();

  const isContribution = vault.vaultStatus === VAULT_STATUSES.CONTRIBUTION;
  const isAcquire = vault.vaultStatus === VAULT_STATUSES.ACQUIRE;
  const isLocked = vault.vaultStatus === VAULT_STATUSES.LOCKED;
  const isExpansion = vault.vaultStatus === VAULT_STATUSES.EXPANSION;
  const isAcquireExpansion = vault.vaultStatus === VAULT_STATUSES.ACQUIRE_EXPANSION;
  const isAcquireOnly = vault.isAcquireOnly;

  const contributionProgress = calculateProgress(vault.assetsCount, vault.maxContributeAssets);
  const acquireProgress = calculateAcquireProgress(vault.assetsPrices.totalAcquiredUsd, vault.requireReservedCostUsd);
  const minContributeAssets = findMinValue(vault.assetsWhitelist, 'countCapMin');

  const reserveThresholdMet = acquireProgress >= 100;

  // For acquire-only vaults, only show progress bar if reserve threshold exists
  const hasReserveThreshold = vault.requireReservedCostAda > 0 || vault.requireReservedCostUsd > 0;

  const lpMinThresholdPosition = calculateLpMinThresholdPosition(
    vault.lpMinLiquidityAda,
    vault.requireReservedCostAda,
    vault.liquidityPoolContribution
  );
  // The 500 ADA LP minimum is Cardano-only: EVM vaults seed the pool from any raise
  // (EVM_LP_MIN_USD, off by default), so the warning would be wrong there.
  const isEvmVault = vault?.chainType?.toLowerCase() === 'robinhood';
  const canMeetLpMinimum = isEvmVault || vault.projectedLpAdaAmount >= vault.lpMinLiquidityAda;
  const lpMinThresholdMet = isEvmVault || (canMeetLpMinimum && acquireProgress >= lpMinThresholdPosition);

  return (
    <div className="space-y-4">
      <div className="relative overflow-visible">
        {isContribution && !isAcquireOnly && (
          <ContributionProgress
            title="Contribution"
            contributionProgress={contributionProgress}
            minContributeAssets={minContributeAssets}
            maxContributeAssets={vault.maxContributeAssets}
            assetList={vault.assetsWhitelist || []}
            assetsCount={vault.assetsCount}
            assetsByPolicy={vault.assetsPrices.assetsByPolicy}
            showMoreInfo={showMoreInfo}
            setShowMoreInfo={setShowMoreInfo}
          />
        )}
      </div>

      <div className="relative">
        {isContribution && !isAcquireOnly ? null : isAcquire ? (
          hasReserveThreshold ? (
            <div>
              <h2 className="font-medium mb-2">Acquire:</h2>
              <div className="flex justify-between text-sm mb-1">
                <span className="text-dark-100">
                  Reserve:{' '}
                  {`${currencySymbol}${formatNum(
                    pickByCurrency({
                      ada: vault.requireReservedCostAda,
                      usd: vault.requireReservedCostUsd,
                      eth: vault.requireReservedCostEth ?? vault.requireReservedCostAda,
                    })
                  )}`}
                </span>
                <span className="text-dark-100">{Math.floor(acquireProgress)}%</span>
              </div>
              <div className="relative">
                <LavaProgressBar
                  className="h-2 rounded-full bg-steel-750 mb-4"
                  segments={[
                    {
                      progress: Math.min(acquireProgress, 100),
                      className: 'bg-gradient-to-r from-orange-500/0 to-orange-500',
                    },
                    ...(reserveThresholdMet
                      ? [
                          {
                            progress: acquireProgress - 100,
                            className: 'bg-gradient-to-r from-[#FB2C3600] to-[#FB2C36]',
                          },
                        ]
                      : []),
                  ]}
                />
              </div>
              {vault.liquidityPoolContribution > 0 && (
                <div className="flex flex-col gap-1 text-xs mt-2">
                  {!canMeetLpMinimum ? (
                    <div className="flex flex-col gap-1 p-2 border border-red-500/30 bg-red-500/5 rounded mt-1">
                      <span className="text-red-400 font-medium">Vault will FAIL at lock</span>
                      <span className="text-red-300 text-xs">
                        LP is required but estimated {currencyLabel} portion of LP (
                        {formatNum(vault.projectedLpAdaAmount)} {currencyLabel}) is below minimum (
                        {vault.lpMinLiquidityAda} {currencyLabel}). Vault needs more acquire contributions or will fail
                        and refund users.
                      </span>
                    </div>
                  ) : (
                    <>
                      <div className="flex justify-between">
                        <span className="text-dark-100">Current {currencyLabel} LP amount:</span>
                        <span className="text-dark-100">
                          {`${currencySymbol}${formatNum(
                            pickByCurrency({
                              ada: vault.projectedLpAdaAmount,
                              usd: vault.projectedLpUsdAmount,
                              eth: vault.projectedLpEthAmount,
                            })
                          )}`}
                        </span>
                      </div>
                      {!isEvmVault && (
                        <>
                          <div className="flex justify-between">
                            <span className="text-dark-100">LP Minimum (₳{vault.lpMinLiquidityAda}):</span>
                            <span className={lpMinThresholdMet ? 'text-green-400' : 'text-yellow-400'}>
                              {lpMinThresholdMet ? '✓ LP Threshold met' : 'Not yet reached'}
                            </span>
                          </div>
                          {!lpMinThresholdMet && (
                            <div className="flex flex-col gap-1 p-2 border border-yellow-500/30 bg-yellow-500/5 rounded mt-1">
                              <span className="text-yellow-300 text-xs">
                                LP minimum not yet met. Vault will fail to lock if acquire contributions don't reach{' '}
                                {Math.ceil(lpMinThresholdPosition)}% reserve threshold.
                              </span>
                            </div>
                          )}
                        </>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div>
              {isAcquireOnly ? (
                <>
                  {vault.liquidityPoolContribution === 0 && (
                    <div className="text-sm text-dark-100 mb-3">Acquire-only vault - no minimum threshold required</div>
                  )}
                  {vault.liquidityPoolContribution > 0 && (
                    <div className="flex flex-col gap-1 text-xs">
                      {!canMeetLpMinimum ? (
                        <div className="flex flex-col gap-1 p-2 border border-red-500/30 bg-red-500/5 rounded">
                          <span className="text-red-400 font-medium">Vault will FAIL at lock</span>
                          <span className="text-red-300 text-xs">
                            LP is required but estimated {currencyLabel} portion of LP (₳
                            {formatNum(vault.projectedLpAdaAmount)}) is below minimum (₳{vault.lpMinLiquidityAda}).
                            Vault needs more acquire contributions or will fail and refund users.
                          </span>
                        </div>
                      ) : (
                        <>
                          <div className="flex justify-between mb-1">
                            <span className="text-dark-100">% Liquidity Pool Contribution</span>
                            <span className="text-white font-medium">{vault.liquidityPoolContribution}%</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-dark-100">Current {currencyLabel} LP amount:</span>
                            <span className="text-dark-100">
                              {`${currencySymbol}${formatNum(
                                pickByCurrency({
                                  ada: vault.projectedLpAdaAmount,
                                  usd: vault.projectedLpUsdAmount,
                                  eth: vault.projectedLpEthAmount,
                                })
                              )}`}
                            </span>
                          </div>
                          {!isEvmVault && (
                            <>
                              <div className="flex justify-between">
                                <span className="text-dark-100">LP Minimum (₳{vault.lpMinLiquidityAda}):</span>
                                <span className={lpMinThresholdMet ? 'text-green-400' : 'text-yellow-400'}>
                                  {lpMinThresholdMet ? '✓ LP Threshold met' : 'Not yet reached'}
                                </span>
                              </div>
                              {!lpMinThresholdMet && (
                                <div className="flex flex-col gap-1 p-2 border border-yellow-500/30 bg-yellow-500/5 rounded mt-1">
                                  <span className="text-yellow-300 text-xs">
                                    ⚠️ LP minimum not yet met. More acquire contributions needed to reach ₳
                                    {vault.lpMinLiquidityAda} minimum for liquidity pool creation.
                                  </span>
                                </div>
                              )}
                            </>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <div className="text-sm text-dark-100">
                  Acquire phase active - contributions accepted until phase expires
                </div>
              )}
            </div>
          )
        ) : isLocked && vault.assetsPrices.totalAcquiredAda && vault.assetsPrices.totalAcquiredUsd ? (
          <div className="w-full">
            <div className="text-sm text-dark-100 font-medium">
              Total Acquired Amount:{' '}
              <span className="text-orange-500">
                {`${currencySymbol}${formatNumber(
                  pickByCurrency({
                    ada: vault.assetsPrices.totalAcquiredAda || 0,
                    usd: vault.assetsPrices.totalAcquiredUsd || 0,
                    eth: vault.assetsPrices.totalAcquiredEth || 0,
                  })
                )}`}
              </span>
            </div>
          </div>
        ) : isExpansion ? (
          <ContributionProgress
            title="Expansion"
            contributionProgress={
              vault.expansionAssetMax > 0
                ? calculateProgress(vault.expansionAssetsCount || 0, vault.expansionAssetMax)
                : 0
            }
            minContributeAssets={0}
            maxContributeAssets={vault.expansionAssetMax}
            assetList={vault.expansionAssetsByPolicy || []}
            assetsCount={vault.expansionAssetsCount || 0}
            assetsByPolicy={vault.expansionAssetsByPolicy || []}
            showMoreInfo={showMoreInfo}
            setShowMoreInfo={setShowMoreInfo}
          />
        ) : isAcquireExpansion ? (
          <AcquireExpansionProgress
            vault={vault}
            currencySymbol={currencySymbol}
            pickByCurrency={pickByCurrency}
            currencyLabel={currencyLabel}
          />
        ) : null}
      </div>

      <VaultSocialLinks socialLinks={vault.socialLinks} />
    </div>
  );
};
