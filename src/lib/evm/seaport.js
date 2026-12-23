import { zeroAddress } from 'viem';

/** Seaport 1.6 order building for offers on vault NFTs (WETH offer for one ERC-721). */

export const ZERO_BYTES32 = '0x0000000000000000000000000000000000000000000000000000000000000000';

export const SEAPORT_TYPES = {
  OrderComponents: [
    { name: 'offerer', type: 'address' },
    { name: 'zone', type: 'address' },
    { name: 'offer', type: 'OfferItem[]' },
    { name: 'consideration', type: 'ConsiderationItem[]' },
    { name: 'orderType', type: 'uint8' },
    { name: 'startTime', type: 'uint256' },
    { name: 'endTime', type: 'uint256' },
    { name: 'zoneHash', type: 'bytes32' },
    { name: 'salt', type: 'uint256' },
    { name: 'conduitKey', type: 'bytes32' },
    { name: 'counter', type: 'uint256' },
  ],
  OfferItem: [
    { name: 'itemType', type: 'uint8' },
    { name: 'token', type: 'address' },
    { name: 'identifierOrCriteria', type: 'uint256' },
    { name: 'startAmount', type: 'uint256' },
    { name: 'endAmount', type: 'uint256' },
  ],
  ConsiderationItem: [
    { name: 'itemType', type: 'uint8' },
    { name: 'token', type: 'address' },
    { name: 'identifierOrCriteria', type: 'uint256' },
    { name: 'startAmount', type: 'uint256' },
    { name: 'endAmount', type: 'uint256' },
    { name: 'recipient', type: 'address' },
  ],
};

export const SEAPORT_ABI = [
  {
    type: 'function',
    name: 'getCounter',
    stateMutability: 'view',
    inputs: [{ name: 'offerer', type: 'address' }],
    outputs: [{ type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'incrementCounter',
    stateMutability: 'nonpayable',
    inputs: [],
    outputs: [{ type: 'uint256' }],
  },
];

export const WETH_ABI = [
  { type: 'function', name: 'deposit', stateMutability: 'payable', inputs: [], outputs: [] },
  {
    type: 'function',
    name: 'balanceOf',
    stateMutability: 'view',
    inputs: [{ name: 'a', type: 'address' }],
    outputs: [{ type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'allowance',
    stateMutability: 'view',
    inputs: [
      { name: 'o', type: 'address' },
      { name: 's', type: 'address' },
    ],
    outputs: [{ type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'approve',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 's', type: 'address' },
      { name: 'a', type: 'uint256' },
    ],
    outputs: [{ type: 'bool' }],
  },
];

export const seaportDomain = (chainId, seaport) => ({
  name: 'Seaport',
  version: '1.6',
  chainId,
  verifyingContract: seaport,
});

const randomSalt = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return BigInt('0x' + Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')).toString();
};

/**
 * OrderComponents (strings) for a WETH offer of `priceWei` on `nft#tokenId`, valid `durationSec`.
 * Fee items (e.g. marketplace fee / royalties) are paid out of the price: `fees = [{ recipient, amountWei }]`.
 */
export function buildOfferParameters({ offerer, weth, nft, tokenId, priceWei, durationSec, counter, fees = [] }) {
  const now = Math.floor(Date.now() / 1000);
  const price = BigInt(priceWei);
  return {
    offerer,
    zone: zeroAddress,
    offer: [
      {
        itemType: 1,
        token: weth,
        identifierOrCriteria: '0',
        startAmount: price.toString(),
        endAmount: price.toString(),
      },
    ],
    consideration: [
      {
        itemType: 2,
        token: nft,
        identifierOrCriteria: String(tokenId),
        startAmount: '1',
        endAmount: '1',
        recipient: offerer,
      },
      ...fees.map(f => ({
        itemType: 1,
        token: weth,
        identifierOrCriteria: '0',
        startAmount: String(f.amountWei),
        endAmount: String(f.amountWei),
        recipient: f.recipient,
      })),
    ],
    orderType: 0,
    startTime: String(now - 60),
    // Margin for the time spent signing: the API checks the lifetime left when the offer arrives.
    endTime: String(now + durationSec + 600),
    zoneHash: ZERO_BYTES32,
    salt: randomSalt(),
    conduitKey: ZERO_BYTES32,
    counter: String(counter),
    totalOriginalConsiderationItems: String(1 + fees.length),
  };
}

/** Typed-data message (bigints) of OrderComponents, for signTypedData. */
export function toTypedMessage(p) {
  const item = i => ({
    itemType: Number(i.itemType),
    token: i.token,
    identifierOrCriteria: BigInt(i.identifierOrCriteria),
    startAmount: BigInt(i.startAmount),
    endAmount: BigInt(i.endAmount),
  });
  return {
    offerer: p.offerer,
    zone: p.zone,
    offer: p.offer.map(item),
    consideration: p.consideration.map(c => ({ ...item(c), recipient: c.recipient })),
    orderType: Number(p.orderType),
    startTime: BigInt(p.startTime),
    endTime: BigInt(p.endTime),
    zoneHash: p.zoneHash,
    salt: BigInt(p.salt),
    conduitKey: p.conduitKey,
    counter: BigInt(p.counter),
  };
}
