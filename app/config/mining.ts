export interface MiningMode {
  id: string;
  tierIndex: number;
  name: string;
  badge?: string;
  priceUsd: number;
  maxPriceUsd: number;
  fixedFeeUsd: number;
  weeklyRatePct: number;
  returnLabel: string;
  targetUsd: number;
  dailyUsd: number;
  durationDays: number;
  durationLabel: string;
  durationMs: number;
  rigHardware: string;
  hashrateDisplay: string;
  hashrateNumeric: number;
  hashrateUnit: string;
  allowedCoins: string[];
}

const ALL_COINS = [
  "btc", "eth", "bnb", "sol", "ton", "xmr", "doge",
  "trx", "ada", "dot", "usdt", "usdc", "ltc", "xrp"
];

export const MINING_MODES: Record<string, MiningMode> = {
  starter: {
    id: "starter",
    tierIndex: 0,
    name: "Node Starter",
    badge: "STARTER RIG",
    priceUsd: 150,
    maxPriceUsd: 150,
    fixedFeeUsd: 150,
    weeklyRatePct: 0,
    returnLabel: "$1,500",
    targetUsd: 1500,
    dailyUsd: 214.28,
    durationDays: 7,
    durationLabel: "7 Days",
    durationMs: 7 * 24 * 60 * 60 * 1000,
    rigHardware: "4× NVIDIA RTX 4090 Cloud Nodes",
    hashrateDisplay: "180 TH/s",
    hashrateNumeric: 180,
    hashrateUnit: "TH/s",
    allowedCoins: ["btc", "ltc", "doge"],
  },
  boosted: {
    id: "boosted",
    tierIndex: 1,
    name: "Cluster Rig",
    badge: "MOST POPULAR",
    priceUsd: 300,
    maxPriceUsd: 300,
    fixedFeeUsd: 300,
    weeklyRatePct: 0,
    returnLabel: "$3,000",
    targetUsd: 3000,
    dailyUsd: 428.57,
    durationDays: 7,
    durationLabel: "7 Days",
    durationMs: 7 * 24 * 60 * 60 * 1000,
    rigHardware: "8× Bitmain Antminer S21 Hydro",
    hashrateDisplay: "450 TH/s",
    hashrateNumeric: 450,
    hashrateUnit: "TH/s",
    allowedCoins: ["btc", "ltc", "doge", "eth", "sol", "ton", "trx", "bnb"],
  },
  pro: {
    id: "pro",
    tierIndex: 2,
    name: "Pro Cluster",
    badge: "HIGH YIELD",
    priceUsd: 500,
    maxPriceUsd: 5000,
    fixedFeeUsd: 500,
    weeklyRatePct: 35,
    returnLabel: "35%",
    targetUsd: 675,
    dailyUsd: 32.14,
    durationDays: 21,
    durationLabel: "3 Weeks",
    durationMs: 21 * 24 * 60 * 60 * 1000,
    rigHardware: "12× Bitmain Antminer S21 XP",
    hashrateDisplay: "850 TH/s",
    hashrateNumeric: 850,
    hashrateUnit: "TH/s",
    allowedCoins: ["btc", "eth", "bnb", "sol", "ton", "ltc", "doge", "trx", "ada", "xrp"],
  },
  enterprise: {
    id: "enterprise",
    tierIndex: 3,
    name: "Enterprise Farm",
    badge: "VIP TIER",
    priceUsd: 5000,
    maxPriceUsd: 20000,
    fixedFeeUsd: 5000,
    weeklyRatePct: 50,
    returnLabel: "50% weekly",
    targetUsd: 12500,
    dailyUsd: 357.14,
    durationDays: 21,
    durationLabel: "3 Weeks Plan",
    durationMs: 21 * 24 * 60 * 60 * 1000,
    rigHardware: "16× NVIDIA H100 AI/GPU Cluster",
    hashrateDisplay: "1.8 PH/s",
    hashrateNumeric: 1.8,
    hashrateUnit: "PH/s",
    allowedCoins: ALL_COINS,
  },
  quantum: {
    id: "quantum",
    tierIndex: 4,
    name: "Quantum Titan",
    badge: "MAX PROFIT",
    priceUsd: 20000,
    maxPriceUsd: 50000,
    fixedFeeUsd: 20000,
    weeklyRatePct: 75,
    returnLabel: "75% weekly",
    targetUsd: 65000,
    dailyUsd: 2142.86,
    durationDays: 21,
    durationLabel: "3 Weeks Plan",
    durationMs: 21 * 24 * 60 * 60 * 1000,
    rigHardware: "32× NVIDIA H200 Quantum Cluster",
    hashrateDisplay: "4.5 PH/s",
    hashrateNumeric: 4.5,
    hashrateUnit: "PH/s",
    allowedCoins: ALL_COINS,
  },
};

// Backwards-compatibility aliases for any persisted sessions
MINING_MODES.standard = MINING_MODES.starter;
MINING_MODES.turbo = MINING_MODES.pro;
MINING_MODES.max = MINING_MODES.quantum;

export const MINING_PLANS: MiningMode[] = [
  MINING_MODES.starter,
  MINING_MODES.boosted,
  MINING_MODES.pro,
  MINING_MODES.enterprise,
  MINING_MODES.quantum,
];

export interface MiningSession {
  sessionId: string;
  selectedCoin: string;
  speedTier: number;
  startTimestamp: number;
  durationMs: number;
  targetUsd: number;
  baseCoinPrice: number;
  isTrialSession?: boolean;
}

export interface PastSession {
  sessionId: string;
  coin: string;
  amount: number;
  date: string;
  speedTier?: number;
  completedUsd?: number;
  startedAt?: number;
  completedAt?: number;
  status?: "completed" | "stopped";
}
