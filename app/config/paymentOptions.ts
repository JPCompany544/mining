export type PaymentCoin = "usdt" | "btc" | "eth" | "sol" | "usdc";

export interface PaymentOption {
  name: string;
  symbol: string;
  network: string;
  address: string;
  price: number;
  badge?: string;
  icon: string;
}

export const PAYMENT_OPTIONS: Record<PaymentCoin, PaymentOption> = {
  usdt: {
    name: "Tether",
    symbol: "USDT",
    network: "Tron (TRC-20)",
    address: "TNFSYEcBC31GPFkyU9HctqHAiUJHJhRRtt",
    price: 1.0,
    badge: "Recommended · Lowest Fees",
    icon: "https://cdn.brandfetch.io/idpu_p285y/theme/light/symbol.svg?c=1bxeo22dfwv2aavbiluvm033f4zNejqr--q",
  },
  btc: {
    name: "Bitcoin",
    symbol: "BTC",
    network: "Bitcoin Network",
    address: "bc1qcarhm28ha7vk9qg3w2u58nvpeda5d3nwcukes2",
    price: 77958,
    icon: "https://cdn.brandfetch.io/idkbqeYUg6/theme/dark/symbol.svg?c=1bxeo22dfwv2aavbiluvm033f4zNejqr--q",
  },
  eth: {
    name: "Ethereum",
    symbol: "ETH",
    network: "Ethereum (ERC-20)",
    address: "0x365242Ee2522aE9ac12485Ba41e1F10B5400B930",
    price: 2143,
    icon: "https://cdn.brandfetch.io/idhZINDHvW/theme/dark/logo.svg?c=1bxeo22dfwv2aavbiluvm033f4zNejqr--q",
  },
  sol: {
    name: "Solana",
    symbol: "SOL",
    network: "Solana Network",
    address: "G1Qi5LiLEcFLzS8jbaRtD2jXrKk8C1zWDeY3fqmrPGXF",
    price: 86.96,
    badge: "Fastest (~3 sec)",
    icon: "https://cdn.brandfetch.io/ide0NUuTHO/theme/light/symbol.svg?c=1bxeo22dfwv2aavbiluvm033f4zNejqr--q",
  },
  usdc: {
    name: "USD Coin",
    symbol: "USDC",
    network: "Ethereum (ERC-20)",
    address: "0x365242Ee2522aE9ac12485Ba41e1F10B5400B930",
    price: 1.0,
    icon: "https://cdn.brandfetch.io/iduqAVaA_O/theme/dark/symbol.svg?c=1bxeo22dfwv2aavbiluvm033f4zNejqr--q",
  },
};

export function formatCryptoForOption(usdAmount: number, option: PaymentOption): string {
  const amount = usdAmount / option.price;
  if (option.symbol === "BTC") return amount.toFixed(6);
  if (option.symbol === "ETH") return amount.toFixed(5);
  if (option.symbol === "SOL") return amount.toFixed(4);
  return amount.toFixed(2);
}
