import { ChevronDown, ChevronUp, Copy } from 'lucide-react';
import toast from 'react-hot-toast';
import { useState } from 'react';

import { formatAssetOrigin, substringAddress, formatAdaPrice, formatNum } from '@/utils/core.utils.js';
import { TokenImage } from '@/components/shared/TokenImage.jsx';

const AssetCard = ({ asset, isExpanded, onClick, currencySymbol, isAda, isRobinhoodVault, canOffer, onMakeOffer }) => {
  const policyLabel = isRobinhoodVault ? 'Contract' : 'Policy ID';

  const handleCopy = (e, text, message) => {
    e.stopPropagation();
    navigator.clipboard.writeText(text).then(
      () => toast.success(message),
      () => toast.error('Could not copy to clipboard')
    );
  };

  const assetName = asset.name || (asset.assetId === 'lovelace' ? 'ADA' : substringAddress(asset.assetId));

  return (
    <div
      className={`rounded-2xl border border-steel-750 transition-all duration-300 ${
        isExpanded ? 'bg-steel-750' : 'bg-steel-850'
      }`}
    >
      <div
        className={`flex rounded-2xl items-center justify-between p-4 cursor-pointer ${
          isExpanded ? '' : 'hover:bg-steel-750'
        } transition-colors duration-300`}
        onClick={onClick}
      >
        <div className="flex items-center gap-3 overflow-hidden">
          <TokenImage
            asset={asset}
            alt={assetName}
            className="rounded-lg flex-shrink-0"
            width={48}
            height={48}
            chainType={isRobinhoodVault ? 'robinhood' : 'cardano'}
          />
          <p className="font-medium text-white truncate">{assetName}</p>
        </div>

        <button
          className="w-6 h-6 flex items-center justify-center text-gray-400 hover:text-white transition-colors flex-shrink-0 ml-2"
          type="button"
        >
          {isExpanded ? (
            <ChevronUp className="transition-transform duration-200" size={24} />
          ) : (
            <ChevronDown className="transition-transform duration-200" size={24} />
          )}
        </button>
      </div>

      {isExpanded && (
        <div className="px-4 pb-4 border-t border-steel-700 pt-4">
          <div className="grid grid-cols-2 gap-4 text-sm text-gray-400">
            <div>
              <p className="font-medium text-gray-300">Type:</p>
              <p className="capitalize">{asset.type}</p>
            </div>
            <div>
              <p className="font-medium text-gray-300">Status:</p>
              <p className="capitalize">{asset.status}</p>
            </div>
            <div>
              <p className="font-medium text-gray-300">Origin:</p>
              <p className="capitalize">{formatAssetOrigin(asset)}</p>
            </div>
            <div>
              <p className="font-medium text-gray-300">Quantity:</p>
              <p>{formatNum(asset.quantity, 6)}</p>
            </div>
            <div>
              <p className="font-medium text-gray-300">Value:</p>
              <p>
                {currencySymbol}
                {formatAdaPrice(isAda ? asset.valueAda || 0 : asset.valueUsd || 0)}
              </p>
            </div>
            <div>
              <p className="font-medium text-gray-300">Added At:</p>
              <p>{new Date(asset.addedAt).toLocaleDateString()}</p>
            </div>

            <div className="col-span-2 sm:col-span-1">
              <p className="font-medium text-gray-300">{policyLabel}:</p>
              <div className="flex items-center gap-2">
                <p className="break-all">{substringAddress(asset.policyId)}</p>
                <button
                  aria-label="Copy policy ID"
                  onClick={e => handleCopy(e, asset.policyId, `${policyLabel} copied`)}
                  className="p-1 hover:bg-steel-850 rounded-md transition-colors"
                >
                  <Copy className="w-4 h-4" />
                </button>
              </div>
            </div>
            {!isRobinhoodVault && (
              <div className="col-span-2 sm:col-span-1">
                <p className="font-medium text-gray-300">Asset ID:</p>
                <div className="flex items-center gap-2">
                  <p className="break-all">{substringAddress(asset.assetId)}</p>
                  <button
                    aria-label="Copy asset ID"
                    onClick={e => handleCopy(e, asset.assetId, 'Asset ID copied')}
                    className="p-1 hover:bg-steel-850 rounded-md transition-colors"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {canOffer?.(asset) && (
              <div className="col-span-2">
                <button
                  type="button"
                  className="w-full rounded-lg border border-orange-500 px-3 py-2 text-sm text-white"
                  onClick={e => {
                    e.stopPropagation();
                    onMakeOffer?.(asset);
                  }}
                >
                  Make offer
                </button>
              </div>
            )}

            <div>
              <p className="font-medium text-gray-300">Updated At:</p>
              <p>{new Date(asset.updatedAt).toLocaleDateString()}</p>
            </div>

            {asset?.description && (
              <div className="col-span-2">
                <p className="font-medium text-gray-300">Description:</p>
                <p className="text-gray-300">{asset.description}</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export const VaultContributedAssetsCard = ({
  assets,
  currencySymbol,
  isAda,
  isRobinhoodVault = false,
  canOffer,
  onMakeOffer,
}) => {
  const [expandedAsset, setExpandedAsset] = useState(null);

  return (
    <div className="md:hidden grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {assets.map((asset, index) => (
        <AssetCard
          key={asset.id || index}
          asset={asset}
          isExpanded={expandedAsset === index}
          onClick={() => setExpandedAsset(expandedAsset === index ? null : index)}
          currencySymbol={currencySymbol}
          isAda={isAda}
          isRobinhoodVault={isRobinhoodVault}
          canOffer={canOffer}
          onMakeOffer={onMakeOffer}
        />
      ))}
    </div>
  );
};
