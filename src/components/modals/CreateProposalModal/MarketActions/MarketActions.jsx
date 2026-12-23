import { useCallback, useState } from 'react';

import SwapAction from './SwapAction';
import EvmSwapAction from './EvmSwapAction';
import EvmNftSellOfferAction from './EvmNftSellOfferAction';
import EvmNftBuyAction from './EvmNftBuyAction';
import EvmNftListAction from './EvmNftListAction';
import EvmNftUnlistAction from './EvmNftUnlistAction';

import { useNftMarketplaceEnabled } from '@/hooks/useNftMarketplace';
import { LavaSteelSelect } from '@/components/shared/LavaSelect.jsx';
import { UnlistAction } from '@/components/modals/CreateProposalModal/MarketActions/UnlistAction.jsx';
import { UpdateListingAction } from '@/components/modals/CreateProposalModal/MarketActions/UpdateListingAction.jsx';
import { BuyAction } from '@/components/modals/CreateProposalModal/MarketActions/BuyAction.jsx';
import { SellAction } from '@/components/modals/CreateProposalModal/MarketActions/SellAction.jsx';
import { CancelOfferAction } from '@/components/modals/CreateProposalModal/MarketActions/CancelOfferAction.jsx';

const cardanoMarketOptions = [
  { value: 'sell', label: 'Sell' },
  { value: 'unlist', label: 'Unlist' },
  { value: 'update_list', label: 'Update List' },
  { value: 'buy', label: 'Buy/Offer' },
  { value: 'cancel_offer', label: 'Cancel Offer' },
  { value: 'swap', label: 'Swap (DexHunter)' },
];

const evmMarketOptions = [{ value: 'evm_swap', label: 'Swap (Uniswap)' }];
// Robinhood NFT marketplace (Seaport). Index vaults trade only through re-weights.
const evmNftMarketOptions = [
  { value: 'evm_nft_list', label: 'List NFT on OpenSea' },
  { value: 'evm_nft_unlist', label: 'Withdraw NFT listing' },
  { value: 'evm_nft_sell_offer', label: 'Sell NFT at an offer' },
  { value: 'evm_nft_buy', label: 'Buy NFT (OpenSea listing)' },
];

export const MarketActions = ({ vault, vaultId, assetsWhitelist, onDataChange, error, isEvmVault }) => {
  const nftMarketplaceEnabled = useNftMarketplaceEnabled(vault);
  const evmNftEnabled = isEvmVault && nftMarketplaceEnabled;
  const marketOptions = isEvmVault
    ? [...evmMarketOptions, ...(evmNftEnabled ? evmNftMarketOptions : [])]
    : cardanoMarketOptions;
  const [selectedOption, setSelectedOption] = useState(marketOptions[0].value);

  const handleOptionChange = value => {
    setSelectedOption(value);
    onDataChange?.({
      marketActionType: value,
      unlistAssets: [],
      updateListingAssets: [],
      cancelOfferAssets: [],
      isValid: false,
    });
  };

  const handleActionDataChange = useCallback(
    data => {
      onDataChange?.({
        ...data,
        marketActionType: selectedOption,
      });
    },
    [onDataChange, selectedOption]
  );

  return (
    <div className="space-y-5">
      {/* A one-option picker is noise: index vaults only swap on Uniswap, and the swap form
          below already says so. */}
      {marketOptions.length > 1 && (
        <>
          <h3 className="text-lg font-medium">Market Options</h3>
          <LavaSteelSelect
            options={marketOptions}
            placeholder="Select market option"
            value={selectedOption}
            onChange={handleOptionChange}
          />
        </>
      )}
      {/* Cardano actions */}
      {!isEvmVault && selectedOption === 'buy' && (
        <BuyAction
          error={error}
          vaultId={vaultId}
          assetsWhitelist={assetsWhitelist}
          onDataChange={handleActionDataChange}
        />
      )}
      {!isEvmVault && selectedOption === 'sell' && (
        <SellAction error={error} vaultId={vaultId} onDataChange={handleActionDataChange} />
      )}
      {!isEvmVault && selectedOption === 'swap' && (
        <SwapAction vaultId={vaultId} onDataChange={handleActionDataChange} />
      )}
      {!isEvmVault && selectedOption === 'unlist' && (
        <UnlistAction vaultId={vaultId} onDataChange={handleActionDataChange} />
      )}
      {!isEvmVault && selectedOption === 'update_list' && (
        <UpdateListingAction vaultId={vaultId} onDataChange={handleActionDataChange} />
      )}
      {!isEvmVault && selectedOption === 'cancel_offer' && (
        <CancelOfferAction vaultId={vaultId} onDataChange={handleActionDataChange} />
      )}
      {/* EVM actions */}
      {isEvmVault && selectedOption === 'evm_swap' && (
        <EvmSwapAction vault={vault} onDataChange={handleActionDataChange} error={error} />
      )}
      {evmNftEnabled && selectedOption === 'evm_nft_sell_offer' && (
        <EvmNftSellOfferAction vault={vault} onDataChange={handleActionDataChange} error={error} />
      )}
      {evmNftEnabled && selectedOption === 'evm_nft_list' && (
        <EvmNftListAction vault={vault} onDataChange={handleActionDataChange} error={error} />
      )}
      {evmNftEnabled && selectedOption === 'evm_nft_unlist' && (
        <EvmNftUnlistAction vault={vault} onDataChange={handleActionDataChange} error={error} />
      )}
      {evmNftEnabled && selectedOption === 'evm_nft_buy' && (
        <EvmNftBuyAction vault={vault} onDataChange={handleActionDataChange} error={error} />
      )}
    </div>
  );
};
