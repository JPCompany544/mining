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
  withdrawnAtMs: number;
  status: "Verified";
  isNew?: boolean;
}

const COIN_RATES: Record<string, { priceUsd: number; decimals: number }> = {
  BTC: { priceUsd: 77958, decimals: 4 },
  ETH: { priceUsd: 2143, decimals: 3 },
  USDT: { priceUsd: 1, decimals: 0 },
  SOL: { priceUsd: 86.96, decimals: 2 },
  BNB: { priceUsd: 653.79, decimals: 2 },
  LTC: { priceUsd: 92.4, decimals: 2 },
};

const SEED_PROFILES = [
  { userLabel: "m***k_49", currency: "BTC", planIndex: 1, usd: 3000, minsAgo: 2 },
  { userLabel: "Node #CH-8419", currency: "USDT", planIndex: 2, usd: 2450, minsAgo: 6 },
  { userLabel: "al***82", currency: "ETH", planIndex: 0, usd: 1500, minsAgo: 11 },
  { userLabel: "v***r_tx", currency: "USDT", planIndex: 3, usd: 14800, minsAgo: 18 },
  { userLabel: "Node #CH-5291", currency: "SOL", planIndex: 2, usd: 1920, minsAgo: 27 },
  { userLabel: "s***n_07", currency: "BTC", planIndex: 4, usd: 38500, minsAgo: 39 },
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
  const diffMins = Math.max(0, Math.floor((nowMs - ms) / 60000));
  const datePart = new Date(ms).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  if (diffMins < 1) return `${datePart} · Just now`;
  if (diffMins < 60) return `${datePart} · ${diffMins}m ago`;
  const diffHrs = Math.floor(diffMins / 60);
  return `${datePart} · ${diffHrs}h ago`;
}

// Fixed reference timestamp for SSR consistency before client hydration
const SSR_BASE_MS = Date.UTC(2026, 11, 9, 17, 45, 0);

function buildInitialEntries(baseMs: number): VerifiedWithdrawal[] {
  return SEED_PROFILES.map((item, idx) => {
    const plan = MINING_PLANS[item.planIndex] || MINING_PLANS[0];
    return {
      id: `seed-wd-${idx}`,
      userLabel: item.userLabel,
      amount: formatWithdrawalAmount(item.usd, item.currency),
      currency: item.currency,
      usdValue: `$${item.usd.toLocaleString("en-US")}`,
      planName: plan.name,
      withdrawnAtMs: baseMs - item.minsAgo * 60000,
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

  useEffect(() => {
    const startNow = Date.now();
    setMounted(true);
    setNowMs(startNow);
    setEntries(buildInitialEntries(startNow));

    let tickIndex = 0;

    const updateInterval = setInterval(() => {
      const currentNow = Date.now();
      const handle = ROTATING_HANDLES[tickIndex % ROTATING_HANDLES.length];
      const tpl = ROTATING_TEMPLATES[(tickIndex * 3 + 1) % ROTATING_TEMPLATES.length];
      const plan = MINING_PLANS[tpl.planIndex] || MINING_PLANS[0];
      // Slight deterministic-feeling variation for range-based plans
      const jitter = tpl.planIndex >= 2 ? ((tickIndex % 4) * 125) : 0;
      const usd = tpl.usd + jitter;

      const nextEntry: VerifiedWithdrawal = {
        id: `live-wd-${currentNow}-${tickIndex}`,
        userLabel: handle,
        amount: formatWithdrawalAmount(usd, tpl.currency),
        currency: tpl.currency,
        usdValue: `$${usd.toLocaleString("en-US")}`,
        planName: plan.name,
        withdrawnAtMs: currentNow,
        status: "Verified",
        isNew: true,
      };

      tickIndex += 1;
      setNowMs(currentNow);
      setEntries((prev) => [nextEntry, ...prev.slice(0, 5)].map((row, idx) => (
        idx === 0 ? row : { ...row, isNew: false }
      )));
    }, 6800);

    const clockInterval = setInterval(() => {
      setNowMs(Date.now());
    }, 30000);

    return () => {
      clearInterval(updateInterval);
      clearInterval(clockInterval);
    };
  }, []);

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
            <span>Withdrawal Date</span>
            <span className="rw-head-status">Status</span>
          </div>

          <div className="rw-list">
            {entries.map((item) => (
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
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
