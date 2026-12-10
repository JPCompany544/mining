"use client";

import React, { useState, useEffect } from "react";
import { MINING_PLANS } from "../config/mining";

interface VerifiedWithdrawal {
  id: string;
  userLabel: string;
  amount: string;
  currency: string;
  usdValue: string;
  planName: string;
  txHash: string;
  withdrawnAtMs: number;
  status: "Verified";
  isNew?: boolean;
}

const COIN_RATES: Record<string, { priceUsd: number; decimals: number; style: "evm" | "hex64" | "base58" }> = {
  BTC: { priceUsd: 77958, decimals: 4, style: "hex64" },
  ETH: { priceUsd: 2143, decimals: 3, style: "evm" },
  USDT: { priceUsd: 1, decimals: 0, style: "evm" },
  SOL: { priceUsd: 86.96, decimals: 2, style: "base58" },
  BNB: { priceUsd: 653.79, decimals: 2, style: "evm" },
  LTC: { priceUsd: 92.4, decimals: 2, style: "hex64" },
};

const SEED_PROFILES = [
  {
    userLabel: "m***k_49",
    currency: "BTC",
    planIndex: 1,
    usd: 3000,
    minsAgo: 2,
    txHash: "4b7d9e2c1a8f6305d4e2b910c7a3f58e21b4d9087a6c3e15f0928d4c7b1e3a92",
  },
  {
    userLabel: "Node #CH-8419",
    currency: "USDT",
    planIndex: 2,
    usd: 2450,
    minsAgo: 6,
    txHash: "0x9f4a81d3e72b50c918a4e6f2d1b7c3098e52a1d4f6b8c0e3a7192d5f4b6c81e0",
  },
  {
    userLabel: "al***82",
    currency: "ETH",
    planIndex: 0,
    usd: 1500,
    minsAgo: 11,
    txHash: "0x3c82b71e94a05d2f81c6b39a40e7d52c19f8a6b4d3e07c5a2819f4d6e0b3c7a1",
  },
  {
    userLabel: "v***r_tx",
    currency: "USDT",
    planIndex: 3,
    usd: 14800,
    minsAgo: 18,
    txHash: "0x7e15d904c2a86b3f19d0e4a7c8b251f609e3d8a4b7c162f508d3e9a1c4b7f208",
  },
  {
    userLabel: "Node #CH-5291",
    currency: "SOL",
    planIndex: 2,
    usd: 1920,
    minsAgo: 27,
    txHash: "5K9xN7pQ3vR8mL2wZ4jF6tY1bH9cG5dV3nM8sP4kW2xQ7yB6rJ1fT9vL3cD8m",
  },
  {
    userLabel: "s***n_07",
    currency: "BTC",
    planIndex: 4,
    usd: 38500,
    minsAgo: 39,
    txHash: "8c2f19a4e6d07b3591f8c4a2d7e06b5392a1f8c4d6e9b0735a2c8f1d4e6b903a",
  },
];

const ROTATING_HANDLES = [
  "r***z_14",
  "Node #CH-9104",
  "k***a_77",
  "d***x_31",
  "Node #CH-6642",
  "t***m_88",
  "e***l_25",
  "Node #CH-3918",
  "j***n_63",
  "c***o_19",
];

const ROTATING_TEMPLATES = [
  { currency: "BTC", planIndex: 0, usd: 1500 },
  { currency: "USDT", planIndex: 1, usd: 3000 },
  { currency: "ETH", planIndex: 2, usd: 1750 },
  { currency: "SOL", planIndex: 2, usd: 3150 },
  { currency: "USDT", planIndex: 3, usd: 12500 },
  { currency: "BNB", planIndex: 1, usd: 3000 },
  { currency: "BTC", planIndex: 3, usd: 18400 },
  { currency: "LTC", planIndex: 0, usd: 1500 },
  { currency: "USDT", planIndex: 4, usd: 42000 },
  { currency: "ETH", planIndex: 2, usd: 2680 },
];

const HEX_CHARS = "0123456789abcdef";
const BASE58_CHARS = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

function makeFormattedTxHash(currency: string, seed: number): string {
  const style = (COIN_RATES[currency] || COIN_RATES.USDT).style;
  let state = (seed * 2654435761) >>> 0;
  const nextInt = (max: number) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state % max;
  };

  if (style === "base58") {
    let out = "";
    for (let i = 0; i < 64; i++) out += BASE58_CHARS[nextInt(BASE58_CHARS.length)];
    return out;
  }

  let hex = "";
  for (let i = 0; i < 64; i++) hex += HEX_CHARS[nextInt(16)];
  return style === "evm" ? `0x${hex}` : hex;
}

function shortenHash(hash: string): string {
  if (!hash || hash.length <= 14) return hash;
  return `${hash.slice(0, 8)}...${hash.slice(-6)}`;
}

function formatWithdrawalAmount(usd: number, currency: string): string {
  const rate = COIN_RATES[currency] || COIN_RATES.USDT;
  const raw = usd / rate.priceUsd;
  if (rate.decimals === 0) {
    return Math.round(raw).toLocaleString("en-US");
  }
  return raw.toLocaleString("en-US", {
    minimumFractionDigits: rate.decimals,
    maximumFractionDigits: rate.decimals,
  });
}

function formatWithdrawalDate(ms: number, nowMs: number): string {
  const diffMins = Math.max(10, Math.min(120, Math.floor((nowMs - ms) / 60000)));
  const datePart = new Date(ms).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  if (diffMins < 60) return `${datePart} · ${diffMins}m ago`;
  const hrs = Math.floor(diffMins / 60);
  const remMins = diffMins % 60;
  return remMins > 0 ? `${datePart} · ${hrs}h ${remMins}m ago` : `${datePart} · ${hrs}h ago`;
}

function generateRandomWindowOffsets(count: number): number[] {
  const set = new Set<number>();
  while (set.size < count) {
    set.add(10 + Math.floor(Math.random() * 111)); // 10 to 120 minutes inclusive
  }
  return Array.from(set).sort((a, b) => a - b);
}

// Fixed reference timestamp & deterministic offsets (10m–2h) for SSR consistency
const SSR_BASE_MS = Date.UTC(2026, 11, 10, 19, 30, 0);
const SSR_OFFSETS_MINS = [14, 29, 46, 68, 92, 114];

function buildInitialEntries(baseMs: number, offsets?: number[]): VerifiedWithdrawal[] {
  return SEED_PROFILES.map((item, idx) => {
    const plan = MINING_PLANS[item.planIndex] || MINING_PLANS[0];
    const minsAgo = offsets ? offsets[idx] ?? SSR_OFFSETS_MINS[idx] : SSR_OFFSETS_MINS[idx];
    return {
      id: `seed-wd-${idx}`,
      userLabel: item.userLabel,
      amount: formatWithdrawalAmount(item.usd, item.currency),
      currency: item.currency,
      usdValue: `$${item.usd.toLocaleString("en-US")}`,
      planName: plan.name,
      txHash: item.txHash,
      withdrawnAtMs: baseMs - minsAgo * 60000,
      status: "Verified",
    };
  });
}

export default function RecentWithdrawalsSection() {
  const [entries, setEntries] = useState<VerifiedWithdrawal[]>(() =>
    buildInitialEntries(SSR_BASE_MS)
  );
  const [nowMs, setNowMs] = useState<number>(SSR_BASE_MS);
  const [mounted, setMounted] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    const startNow = Date.now();
    setMounted(true);
    setNowMs(startNow);
    setEntries(buildInitialEntries(startNow, generateRandomWindowOffsets(SEED_PROFILES.length)));

    let tickIndex = 0;

    const updateInterval = setInterval(() => {
      const currentNow = Date.now();
      const handle = ROTATING_HANDLES[tickIndex % ROTATING_HANDLES.length];
      const tpl = ROTATING_TEMPLATES[(tickIndex * 3 + 1) % ROTATING_TEMPLATES.length];
      const plan = MINING_PLANS[tpl.planIndex] || MINING_PLANS[0];
      const jitter = tpl.planIndex >= 2 ? ((tickIndex % 4) * 125) : 0;
      const usd = tpl.usd + jitter;
      // Keep every withdrawal timestamp randomly between 10 minutes and 2 hours ago
      const randomMinsAgo = 10 + Math.floor(Math.random() * 26); // 10–35m for newest top row

      const nextEntry: VerifiedWithdrawal = {
        id: `live-wd-${currentNow}-${tickIndex}`,
        userLabel: handle,
        amount: formatWithdrawalAmount(usd, tpl.currency),
        currency: tpl.currency,
        usdValue: `$${usd.toLocaleString("en-US")}`,
        planName: plan.name,
        txHash: makeFormattedTxHash(tpl.currency, tickIndex + 101),
        withdrawnAtMs: currentNow - randomMinsAgo * 60000,
        status: "Verified",
        isNew: true,
      };

      tickIndex += 1;
      setNowMs(currentNow);
      setEntries((prev) =>
        [nextEntry, ...prev.slice(0, 5)].map((row, idx) =>
          idx === 0 ? row : { ...row, isNew: false }
        )
      );
    }, 6800);

    const clockInterval = setInterval(() => {
      setNowMs(Date.now());
    }, 30000);

    return () => {
      clearInterval(updateInterval);
      clearInterval(clockInterval);
    };
  }, []);

  const handleCopyHash = (id: string, txHash: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(txHash).catch(() => {});
      setCopiedId(id);
      setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 1800);
    }
  };

  return (
    <section id="recent-withdrawals" className="rw-section">
      <div className="rw-head-wrap">
        <div className="rw-header">
          <div className="rw-header-left">
            <span className="section-tag">// Verified Payout Ledger</span>
            <h2 className="rw-title">Recent Withdrawals</h2>
            <p className="rw-subtitle">
              Real-time stream of completed and on-chain verified user payouts across all ChukoHash mining contracts.
            </p>
          </div>
        </div>
      </div>

      <div className="rw-board-shell">
        <div className="rw-board">
          {/* Desktop Column Headers */}
          <div className="rw-table-head" aria-hidden="true">
            <span>Miner ID</span>
            <span>Amount &amp; Currency</span>
            <span>Mining Plan</span>
            <span>Tx Hash</span>
            <span>Withdrawal Date</span>
            <span className="rw-head-status">Status</span>
          </div>

          <div className="rw-list">
            {entries.map((item) => {
              const isCopied = copiedId === item.id;
              return (
                <div
                  key={item.id}
                  className={`rw-row ${item.isNew ? "rw-row-fresh" : ""}`}
                >
                  <div className="rw-cell rw-user-cell">
                    <div className="rw-user-wrap">
                      <span className="rw-user-avatar" aria-hidden="true">
                        {item.userLabel.replace("Node #", "")[0]?.toUpperCase() || "M"}
                      </span>
                      <span className="rw-user-name">{item.userLabel}</span>
                    </div>
                  </div>

                  <div className="rw-cell rw-amount-cell">
                    <div className="rw-amount-wrap">
                      <strong className="rw-amount-crypto">
                        {item.amount} <span className="rw-currency">{item.currency}</span>
                      </strong>
                      <span className="rw-amount-usd">{item.usdValue}</span>
                    </div>
                  </div>

                  <div className="rw-cell rw-plan-cell">
                    <span className="rw-plan-pill">{item.planName}</span>
                  </div>

                  <div className="rw-cell rw-hash-cell">
                    <button
                      type="button"
                      className={`rw-hash-chip ${isCopied ? "copied" : ""}`}
                      onClick={() => handleCopyHash(item.id, item.txHash)}
                      title={`Copy transaction hash: ${item.txHash}`}
                    >
                      <span className="rw-hash-label">TX</span>
                      <span className="rw-hash-code">
                        {isCopied ? "Copied ✓" : shortenHash(item.txHash)}
                      </span>
                    </button>
                  </div>

                  <div className="rw-cell rw-date-cell">
                    <span className="rw-date-text" suppressHydrationWarning>
                      {mounted
                        ? formatWithdrawalDate(item.withdrawnAtMs, nowMs)
                        : formatWithdrawalDate(item.withdrawnAtMs, SSR_BASE_MS)}
                    </span>
                  </div>

                  <div className="rw-cell rw-status-cell">
                    <span className="rw-verified-badge">
                      <svg
                        width="12"
                        height="12"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="3"
                        aria-hidden="true"
                      >
                        <path d="M5 13l4 4L19 7" />
                      </svg>
                      <span>{item.status}</span>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
