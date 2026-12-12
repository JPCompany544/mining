import { create } from "zustand";
import { MINING_MODES, MiningSession, PastSession } from "../config/mining";
import {
  migrateLegacyStorage,
  loadPreferences,
  savePreferences,
  loadActiveSession,
  saveActiveSession,
  loadHistory,
  saveHistory as persistHistory,
} from "../storage/persistence";

interface MiningStore {
  isMining: boolean;
  selectedCoin: string;
  speedTier: number; // 0 = standard, 1 = boosted, 2 = turbo, 3 = max
  currentSession: MiningSession | null;
  history: PastSession[];

  // Unpaid Sessions
  unpaidSessions: Array<{
    sessionId: string;
    coinId: string;
    coinName: string;
    coinTicker: string;
    minedAmount: number;
    minedUsd: number;
    speedTier: number;
    isTrialSession?: boolean;
  }>;

  // Withdrawal Modal centralized state
  isWithdrawalModalOpen: boolean;
  withdrawalSession: {
    sessionId: string;
    coinId: string;
    coinName: string;
    coinTicker: string;
    minedAmount: number;
    minedUsd: number;
    speedTier: number;
    isTrialSession?: boolean;
  } | null;

  userEmail: string | null;
  isPlanPaid: boolean;
  isFreeTrial: boolean;
  trialEndsAt: number | null;

  // Actions
  setUserEmail: (email: string) => void;
  setPlanPaid: (isPaid: boolean, tier?: number) => void;
  startFreeTrial: (tier?: number) => void;
  setSelectedCoin: (coin: string) => void;
  setSpeedTier: (tier: number) => void;
  startMining: (coinPrice: number) => void;
  stopMining: (saveHistory: boolean) => void;
  restoreSession: () => void;
  clearHistory: () => void;
  openWithdrawalModal: (session: {
    sessionId: string;
    coinId: string;
    coinName: string;
    coinTicker: string;
    minedAmount: number;
    minedUsd: number;
    speedTier: number;
    isTrialSession?: boolean;
  }) => void;
  closeWithdrawalModal: () => void;
  addUnpaidSession: (session: any) => void;
  removeUnpaidSession: (sessionId: string) => void;
}

const generateSessionId = (): string => {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  const r = (length: number) =>
    Array.from({ length }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
  return `NX-${r(4)}-${r(4)}`;
};

const getModeKeyByTier = (tier: number): string => {
  switch (tier) {
    case 0:
      return "starter";
    case 1:
      return "boosted";
    case 2:
      return "pro";
    case 3:
      return "enterprise";
    case 4:
      return "quantum";
    default:
      return "boosted";
  }
};

// Payout settlements default honestly to empty for every account and future ones
export const DEFAULT_BTC_SETTLEMENTS: PastSession[] = [];

export const useMiningStore = create<MiningStore>((set, get) => ({
  isMining: false,
  selectedCoin: "btc",
  speedTier: 1, // default Boosted
  currentSession: null,
  history: [],
  unpaidSessions: [],
  isWithdrawalModalOpen: false,
  withdrawalSession: null,

  userEmail: null,
  isPlanPaid: false,
  isFreeTrial: false,
  trialEndsAt: null,

  setUserEmail: (email: string) => {
    const { selectedCoin, speedTier, isPlanPaid, isFreeTrial, trialEndsAt } = get();
    set({ userEmail: email });
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem("chukohash_user_email", email);
        savePreferences({
          selectedCoin,
          speedTier,
          userEmail: email,
          isPlanPaid,
          isFreeTrial,
          trialEndsAt: trialEndsAt || undefined,
        });
      } catch {}
    }
  },

  setPlanPaid: (isPaid: boolean, tier?: number) => {
    const { selectedCoin, speedTier, userEmail } = get();
    const effectiveTier = tier !== undefined ? tier : speedTier;
    // Paying for a plan upgrades out of free-trial mode
    const nextIsTrial = isPaid ? false : get().isFreeTrial;
    set({ isPlanPaid: isPaid, speedTier: effectiveTier, isFreeTrial: nextIsTrial });
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem("chukohash_plan_paid", isPaid ? "true" : "false");
        if (isPaid) {
          localStorage.setItem("chukohash_free_trial", "false");
        }
        savePreferences({
          selectedCoin,
          speedTier: effectiveTier,
          userEmail: userEmail || undefined,
          isPlanPaid: isPaid,
          paidTier: effectiveTier,
          isFreeTrial: nextIsTrial,
        });
      } catch {}
    }
  },

  startFreeTrial: (_tier?: number) => {
    const { selectedCoin, userEmail } = get();
    // Free trial is restricted exclusively to Node Starter (tierIndex 0)
    const effectiveTier = 0;
    const trialEndsAt = Date.now() + 2 * 24 * 60 * 60 * 1000;
    const starterAllowed = ["btc", "ltc", "doge"];
    const nextCoin = starterAllowed.includes(selectedCoin) ? selectedCoin : "btc";
    set({
      isFreeTrial: true,
      isPlanPaid: true,
      speedTier: effectiveTier,
      selectedCoin: nextCoin,
      trialEndsAt,
    });
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem("chukohash_free_trial", "true");
        localStorage.setItem("chukohash_trial_ends_at", String(trialEndsAt));
        localStorage.setItem("chukohash_plan_paid", "true");
        savePreferences({
          selectedCoin: nextCoin,
          speedTier: effectiveTier,
          userEmail: userEmail || undefined,
          isPlanPaid: true,
          paidTier: effectiveTier,
          isFreeTrial: true,
          trialEndsAt,
        });
      } catch {}
    }
  },

  openWithdrawalModal: (session) => {
    set({
      isWithdrawalModalOpen: true,
      withdrawalSession: session,
    });
  },

  closeWithdrawalModal: () => {
    set({
      isWithdrawalModalOpen: false,
      withdrawalSession: null,
    });
  },

  addUnpaidSession: (session) => {
    const { unpaidSessions } = get();
    if (!unpaidSessions.find(s => s.sessionId === session.sessionId)) {
      const updated = [...unpaidSessions, session];
      set({ unpaidSessions: updated });
      if (typeof window !== "undefined") {
        try { localStorage.setItem("chukohash_unpaid_sessions", JSON.stringify(updated)); } catch {}
      }
    }
  },

  removeUnpaidSession: (sessionId) => {
    const { unpaidSessions } = get();
    const updated = unpaidSessions.filter(s => s.sessionId !== sessionId);
    set({ unpaidSessions: updated });
    if (typeof window !== "undefined") {
      try { localStorage.setItem("chukohash_unpaid_sessions", JSON.stringify(updated)); } catch {}
    }
  },

  setSelectedCoin: (coin) => {
    const { speedTier, userEmail } = get();
    set({ selectedCoin: coin });
    if (typeof window !== "undefined") {
      savePreferences({ selectedCoin: coin, speedTier, userEmail: userEmail || undefined });
    }
  },

  setSpeedTier: (tier) => {
    const { selectedCoin, userEmail } = get();
    set({ speedTier: tier });
    if (typeof window !== "undefined") {
      savePreferences({ selectedCoin, speedTier: tier, userEmail: userEmail || undefined });
    }
  },

  startMining: (coinPrice) => {
    const { selectedCoin, speedTier, isMining, isFreeTrial } = get();
    if (isMining) return;

    const modeKey = getModeKeyByTier(speedTier);
    const mode = MINING_MODES[modeKey];
    if (!mode) return;

    const twoDaysMs = 2 * 24 * 60 * 60 * 1000;
    const trialTargetUsd = Number(Math.max(150, mode.dailyUsd * 2).toFixed(2));

    const sessionId = generateSessionId();
    const session: MiningSession = {
      sessionId,
      selectedCoin,
      speedTier,
      startTimestamp: Date.now(),
      durationMs: isFreeTrial ? twoDaysMs : mode.durationMs,
      targetUsd: isFreeTrial ? trialTargetUsd : mode.targetUsd,
      baseCoinPrice: coinPrice,
      isTrialSession: isFreeTrial,
    };

    set({
      isMining: true,
      currentSession: session,
    });

    if (typeof window !== "undefined") {
      saveActiveSession(session, true);
    }
  },

  stopMining: (saveHistory) => {
    const { currentSession, history } = get();
    if (!currentSession) return;

    const completedAt = Date.now();
    const elapsedMs = completedAt - currentSession.startTimestamp;
    const progress = Math.min(Math.max(elapsedMs / currentSession.durationMs, 0), 1);
    const minedUsd = currentSession.targetUsd * progress;
    const minedCoin = minedUsd / currentSession.baseCoinPrice;

    if (saveHistory) {
      const dateStr = new Date(completedAt).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      });

      const newEntry: PastSession = {
        sessionId: currentSession.sessionId,
        coin: currentSession.selectedCoin.toUpperCase(),
        amount: Number(minedCoin.toFixed(8)),
        date: dateStr,
        speedTier: currentSession.speedTier,
        completedUsd: Number(minedUsd.toFixed(2)),
        startedAt: currentSession.startTimestamp,
        completedAt,
        status: progress >= 1 ? "completed" : "stopped",
      };

      const updatedHistory = [newEntry, ...history];
      set({ history: updatedHistory });

      if (typeof window !== "undefined") {
        persistHistory(updatedHistory);
      }
    }

    set({
      isMining: false,
      currentSession: null,
    });

    if (typeof window !== "undefined") {
      saveActiveSession(null, false);
    }
  },

  restoreSession: () => {
    if (typeof window === "undefined") return;

    migrateLegacyStorage();

    const prefs = loadPreferences();
    let email = prefs?.userEmail || null;
    if (!email) {
      try {
        email = localStorage.getItem("chukohash_user_email");
      } catch {}
    }
    let isPaid = false;
    let isTrial = false;
    let savedTrialEndsAt: number | null = null;
    try {
      const paidStr = localStorage.getItem("chukohash_plan_paid");
      const trialStr = localStorage.getItem("chukohash_free_trial");
      const trialEndsStr = localStorage.getItem("chukohash_trial_ends_at");
      isTrial = trialStr === "true" || prefs?.isFreeTrial === true;
      savedTrialEndsAt = trialEndsStr ? parseInt(trialEndsStr, 10) : (prefs?.trialEndsAt ?? null);
      isPaid = paidStr === "true" || prefs?.isPlanPaid === true || isTrial;
    } catch {}

    if (prefs) {
      const resolvedTier = isTrial
        ? 0
        : prefs.paidTier !== undefined
        ? prefs.paidTier
        : prefs.speedTier;
      set({
        selectedCoin: prefs.selectedCoin,
        speedTier: resolvedTier,
        userEmail: email,
        isPlanPaid: isPaid,
        isFreeTrial: isTrial,
        trialEndsAt: savedTrialEndsAt,
      });
    } else if (email) {
      set({
        ...(isTrial ? { speedTier: 0 } : {}),
        userEmail: email,
        isPlanPaid: isPaid,
        isFreeTrial: isTrial,
        trialEndsAt: savedTrialEndsAt,
      });
    } else {
      set({
        ...(isTrial ? { speedTier: 0 } : {}),
        isPlanPaid: isPaid,
        isFreeTrial: isTrial,
        trialEndsAt: savedTrialEndsAt,
      });
    }

    const savedHistory = loadHistory();
    if (savedHistory && savedHistory.length > 0) {
      // Filter out any legacy mock sessions (starting with NX-)
      const genuineHistory = savedHistory.filter(
        (h) => !h.sessionId?.startsWith("NX-")
      );
      set({ history: genuineHistory });
      persistHistory(genuineHistory);
    } else {
      set({ history: [] });
      persistHistory([]);
    }

    // Restore persistent unpaid sessions if available
    try {
      const savedUnpaid = localStorage.getItem("chukohash_unpaid_sessions");
      if (savedUnpaid) {
        set({ unpaidSessions: JSON.parse(savedUnpaid) });
      }
    } catch {}

    const persisted = loadActiveSession();
    const isActive = persisted?.isActive === true;
    const session = persisted?.session ?? null;

    if (isActive && session) {
      try {
        const elapsedMs = Date.now() - session.startTimestamp;

        if (elapsedMs >= session.durationMs) {
          const minedUsd = session.targetUsd;
          const minedCoin = minedUsd / session.baseCoinPrice;
          const completedAt = session.startTimestamp + session.durationMs;

          const dateStr = new Date(completedAt).toLocaleDateString("en-GB", {
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
          });

          const newEntry: PastSession = {
            sessionId: session.sessionId,
            coin: session.selectedCoin.toUpperCase(),
            amount: Number(minedCoin.toFixed(8)),
            date: dateStr,
            speedTier: session.speedTier,
            completedUsd: Number(minedUsd.toFixed(2)),
            startedAt: session.startTimestamp,
            completedAt,
            status: "completed",
          };

          const updatedHistory = [newEntry, ...savedHistory.filter(h => h.sessionId !== session.sessionId)];
          const withdrawalData = {
            sessionId: session.sessionId,
            coinId: session.selectedCoin,
            coinName: session.selectedCoin.toUpperCase(),
            coinTicker: session.selectedCoin.toUpperCase(),
            minedAmount: Number(minedCoin.toFixed(8)),
            minedUsd: Number(minedUsd.toFixed(2)),
            speedTier: session.speedTier,
            isTrialSession: Boolean(session.isTrialSession || isTrial),
          };

          set({
            isMining: false,
            currentSession: null,
            history: updatedHistory,
            isWithdrawalModalOpen: true,
            withdrawalSession: withdrawalData,
          });

          get().addUnpaidSession(withdrawalData);
          saveActiveSession(null, false);
          persistHistory(updatedHistory);
        } else {
          set({
            isMining: true,
            currentSession: session,
          });
        }
      } catch (e) {
        console.error("Failed to restore mining session", e);
        set({ isMining: false, currentSession: null });
        saveActiveSession(null, false);
      }
    }
  },

  clearHistory: () => {
    set({ history: [] });
    if (typeof window !== "undefined") {
      persistHistory([]);
    }
  },
}));
