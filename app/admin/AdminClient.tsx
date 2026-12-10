"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { disconnectAndRedirectToLogin } from "@/lib/auth/signOutClient";
import type { DepositRecord } from "@/lib/types/deposit";
import type { ActivityEvent } from "@/lib/activity/activityStore";
import type { AdminUserRecord } from "@/lib/admin/getAdminData";

interface AdminClientProps {
  initialAuthorized: boolean;
  initialAdminEmail: string;
  initialDeposits: DepositRecord[];
  initialUsers: AdminUserRecord[];
  initialEvents: ActivityEvent[];
  initialError?: string | null;
}

type Tab = "deposits" | "users" | "activity";
type DepositFilter = "all" | "pending" | "confirmed" | "rejected";

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function isRecentlyActive(dateStr?: string | null): boolean {
  if (!dateStr) return false;
  return Date.now() - new Date(dateStr).getTime() < 3 * 60 * 1000;
}

function getTrialCountdown(endsAt?: string | null): { text: string; expired: boolean } {
  if (!endsAt) return { text: "48h window", expired: false };
  const diff = new Date(endsAt).getTime() - Date.now();
  if (Number.isNaN(diff)) return { text: "48h window", expired: false };

  if (diff <= 0) {
    const agoMins = Math.max(1, Math.floor(Math.abs(diff) / 60000));
    if (agoMins < 60) return { text: `Ended ${agoMins}m ago`, expired: true };
    const agoHrs = Math.floor(agoMins / 60);
    if (agoHrs < 24) return { text: `Ended ${agoHrs}h ago`, expired: true };
    const agoDays = Math.floor(agoHrs / 24);
    return { text: `Ended ${agoDays}d ago`, expired: true };
  }

  const totalMins = Math.floor(diff / 60000);
  const days = Math.floor(totalMins / (60 * 24));
  const hrs = Math.floor((totalMins % (60 * 24)) / 60);
  const mins = totalMins % 60;
  if (days > 0) return { text: `${days}d ${hrs}h left`, expired: false };
  if (hrs > 0) return { text: `${hrs}h ${mins}m left`, expired: false };
  return { text: `${Math.max(1, mins)}m left`, expired: false };
}

function actionTagColor(action: string): { bg: string; color: string; border: string } {
  if (action.includes("deposit") || action.includes("fee") || action.includes("trial")) {
    return { bg: "rgba(34, 197, 94, 0.14)", color: "#4ade80", border: "rgba(34, 197, 94, 0.35)" };
  }
  if (action.includes("plan") || action.includes("coin") || action.includes("mining")) {
    return { bg: "rgba(255, 174, 25, 0.14)", color: "#ffae19", border: "rgba(255, 174, 25, 0.35)" };
  }
  if (action.includes("copy") || action.includes("withdraw")) {
    return { bg: "rgba(56, 189, 248, 0.14)", color: "#38bdf8", border: "rgba(56, 189, 248, 0.35)" };
  }
  return { bg: "rgba(255, 255, 255, 0.06)", color: "#cbd5e1", border: "rgba(255, 255, 255, 0.14)" };
}

export default function AdminClient({
  initialAuthorized,
  initialAdminEmail,
  initialDeposits,
  initialUsers,
  initialEvents,
  initialError = null,
}: AdminClientProps) {
  const router = useRouter();
  const [authorized, setAuthorized] = useState(initialAuthorized);
  const [adminEmail] = useState(initialAdminEmail);
  const [activeTab, setActiveTab] = useState<Tab>("deposits");
  const [depositFilter, setDepositFilter] = useState<DepositFilter>("all");
  const [userFilter, setUserFilter] = useState<"all" | "trial">("all");

  const [users, setUsers] = useState<AdminUserRecord[]>(initialUsers);
  const [allDeposits, setAllDeposits] = useState<DepositRecord[]>(initialDeposits);
  const [events, setEvents] = useState<ActivityEvent[]>(initialEvents);
  const [refreshing, setRefreshing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(initialError);

  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [actionNote, setActionNote] = useState("");
  const [expandedDeposit, setExpandedDeposit] = useState<string | null>(null);
  const [expandedUser, setExpandedUser] = useState<string | null>(null);
  const [activitySearch, setActivitySearch] = useState("");

  // Live refresh in background (never blocks first load since SSR already supplied initial data)
  const fetchAllData = useCallback(async (isSilent = false) => {
    if (!isSilent) setRefreshing(true);
    try {
      const [depRes, usrRes, actRes] = await Promise.all([
        fetch("/api/admin/deposits", { cache: "no-store" }),
        fetch("/api/admin/users", { cache: "no-store" }),
        fetch("/api/admin/activity", { cache: "no-store" }),
      ]);

      if (depRes.status === 403 || usrRes.status === 403) {
        setAuthorized(false);
        setRefreshing(false);
        return;
      }

      const [depData, usrData, actData] = await Promise.all([
        depRes.json().catch(() => ({})),
        usrRes.json().catch(() => ({})),
        actRes.json().catch(() => ({})),
      ]);

      if (Array.isArray(depData.deposits)) setAllDeposits(depData.deposits);
      if (Array.isArray(usrData.users)) setUsers(usrData.users);
      if (Array.isArray(actData.events)) setEvents(actData.events);

      if (!depRes.ok || !usrRes.ok || !actRes.ok) {
        setSyncError(
          depData.error || usrData.error || actData.error || "Partial sync warning."
        );
      } else {
        setSyncError(null);
      }
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : "Failed to sync live telemetry.");
    }
    setRefreshing(false);
  }, []);

  useEffect(() => {
    if (!authorized) return;
    const interval = setInterval(() => fetchAllData(true), 6000);
    return () => clearInterval(interval);
  }, [authorized, fetchAllData]);

  const handleDepositAction = async (depositId: string, status: "confirmed" | "rejected") => {
    setActionLoading(depositId);
    try {
      const res = await fetch(`/api/admin/deposits/${depositId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, admin_note: actionNote || undefined }),
      });
      if (res.ok) {
        setActionNote("");
        setExpandedDeposit(null);
        await fetchAllData(true);
      }
    } catch (err) {
      console.error("Action failed:", err);
    }
    setActionLoading(null);
  };

  const handleSignOut = async () => {
    await disconnectAndRedirectToLogin();
  };

  const pendingCount = useMemo(
    () => allDeposits.filter((d) => d.status === "pending").length,
    [allDeposits]
  );
  const confirmedCount = useMemo(
    () => allDeposits.filter((d) => d.status === "confirmed").length,
    [allDeposits]
  );
  const rejectedCount = useMemo(
    () => allDeposits.filter((d) => d.status === "rejected").length,
    [allDeposits]
  );
  const activeOnlineCount = useMemo(
    () => users.filter((u) => isRecentlyActive(u.last_seen_at)).length,
    [users]
  );
  const freeTrialCount = useMemo(
    () => users.filter((u) => u.free_trial_started).length,
    [users]
  );

  const filteredDeposits = useMemo(() => {
    if (depositFilter === "all") return allDeposits;
    return allDeposits.filter((d) => d.status === depositFilter);
  }, [allDeposits, depositFilter]);

  const filteredUsers = useMemo(() => {
    if (userFilter === "trial") return users.filter((u) => u.free_trial_started);
    return users;
  }, [users, userFilter]);

  const filteredEvents = useMemo(() => {
    const q = activitySearch.trim().toLowerCase();
    if (!q) return events;
    return events.filter(
      (e) =>
        (e.user_email || "").toLowerCase().includes(q) ||
        e.label.toLowerCase().includes(q) ||
        e.page.toLowerCase().includes(q) ||
        e.action.toLowerCase().includes(q)
    );
  }, [events, activitySearch]);

  if (!authorized) {
    return (
      <div style={styles.loadingWrap}>
        <div style={styles.deniedIcon}>🔒</div>
        <h2 style={styles.deniedTitle}>Access Denied</h2>
        <p style={styles.deniedSub}>
          Your account (<strong>{adminEmail || "Unknown"}</strong>) is not authorized to access the admin panel.
        </p>
        <button style={styles.backBtn} onClick={() => router.push("/dashboard")}>
          ← Back to Dashboard
        </button>
      </div>
    );
  }

  return (
    <div style={styles.page}>
      {/* Top Bar */}
      <header style={styles.header}>
        <div style={styles.headerLeft}>
          <button
            type="button"
            style={styles.backPlatformBtn}
            onClick={() => router.push("/dashboard")}
            title="Go to Miner Dashboard"
          >
            ← Platform
          </button>
          <h1 style={styles.logo}>⚡ CHUKO ADMIN</h1>
          <span style={styles.adminBadge}>LIVE COMMAND</span>
        </div>
        <div style={styles.headerRight}>
          <button
            type="button"
            style={styles.refreshHeaderBtn}
            onClick={() => fetchAllData(false)}
            disabled={refreshing}
          >
            {refreshing ? "Syncing..." : "↻ Refresh"}
          </button>
          <span style={styles.adminEmail} title={adminEmail}>
            {adminEmail}
          </span>
          <button style={styles.signOutBtn} onClick={handleSignOut}>
            Sign Out
          </button>
        </div>
      </header>

      {syncError && (
        <div style={styles.syncErrorBanner}>
          <span>⚠ {syncError}</span>
          <button
            type="button"
            style={styles.retrySmallBtn}
            onClick={() => fetchAllData(false)}
          >
            Retry
          </button>
        </div>
      )}

      {/* Stats Row — Populated immediately from SSR */}
      <div style={styles.statsRow}>
        <div
          style={styles.statCard}
          onClick={() => {
            setActiveTab("users");
            setUserFilter("all");
          }}
        >
          <span style={styles.statNum}>{users.length}</span>
          <span style={styles.statLabel} suppressHydrationWarning>
            Total Users {activeOnlineCount > 0 ? `(${activeOnlineCount} live)` : ""}
          </span>
        </div>
        <div
          style={styles.statCard}
          onClick={() => {
            setActiveTab("users");
            setUserFilter("trial");
          }}
        >
          <span style={{ ...styles.statNum, color: "#38bdf8" }}>{freeTrialCount}</span>
          <span style={styles.statLabel}>Free Trials</span>
        </div>
        <div
          style={{
            ...styles.statCard,
            borderColor: pendingCount > 0 ? "#f59e0b" : "rgba(255,255,255,0.08)",
          }}
          onClick={() => {
            setActiveTab("deposits");
            setDepositFilter("pending");
          }}
        >
          <span style={{ ...styles.statNum, color: pendingCount > 0 ? "#fbbf24" : "#f8fafc" }}>
            {pendingCount}
          </span>
          <span style={styles.statLabel}>Pending Payments</span>
        </div>
        <div
          style={styles.statCard}
          onClick={() => {
            setActiveTab("deposits");
            setDepositFilter("confirmed");
          }}
        >
          <span style={{ ...styles.statNum, color: "#22c55e" }}>{confirmedCount}</span>
          <span style={styles.statLabel}>Confirmed</span>
        </div>
        <div
          style={styles.statCard}
          onClick={() => {
            setActiveTab("deposits");
            setDepositFilter("rejected");
          }}
        >
          <span style={{ ...styles.statNum, color: "#ef4444" }}>{rejectedCount}</span>
          <span style={styles.statLabel}>Rejected</span>
        </div>
        <div style={styles.statCard} onClick={() => setActiveTab("activity")}>
          <span style={{ ...styles.statNum, color: "#38bdf8" }}>{events.length}</span>
          <span style={styles.statLabel}>Tracked Actions</span>
        </div>
      </div>

      {/* Tab Navigation */}
      <div style={styles.tabRow}>
        <button
          style={activeTab === "deposits" ? styles.tabActive : styles.tab}
          onClick={() => setActiveTab("deposits")}
        >
          Payments ({allDeposits.length})
          {pendingCount > 0 && <span style={styles.tabBadge}>{pendingCount}</span>}
        </button>
        <button
          style={activeTab === "users" ? styles.tabActive : styles.tab}
          onClick={() => setActiveTab("users")}
        >
          All Users ({users.length})
        </button>
        <button
          style={activeTab === "activity" ? styles.tabActive : styles.tab}
          onClick={() => setActiveTab("activity")}
        >
          Live Activity ({events.length})
        </button>
      </div>

      {/* ─── DEPOSITS TAB ─── */}
      {activeTab === "deposits" && (
        <div style={styles.section}>
          <div style={styles.filterRow}>
            {(
              [
                { key: "all", label: `All (${allDeposits.length})` },
                { key: "pending", label: `Pending (${pendingCount})` },
                { key: "confirmed", label: `Confirmed (${confirmedCount})` },
                { key: "rejected", label: `Rejected (${rejectedCount})` },
              ] as { key: DepositFilter; label: string }[]
            ).map((f) => (
              <button
                key={f.key}
                style={depositFilter === f.key ? styles.filterActive : styles.filterBtn}
                onClick={() => setDepositFilter(f.key)}
              >
                {f.label}
              </button>
            ))}
          </div>

          {filteredDeposits.length === 0 ? (
            <div style={styles.emptyState}>
              <span style={{ fontSize: "2rem" }}>📭</span>
              <p>No {depositFilter !== "all" ? depositFilter : ""} payments found.</p>
            </div>
          ) : (
            <div style={styles.depositList}>
              {filteredDeposits.map((deposit) => {
                const isExpanded = expandedDeposit === deposit.id;
                const isPending = deposit.status === "pending";
                const isProcessing = actionLoading === deposit.id;

                return (
                  <div
                    key={deposit.id}
                    style={{
                      ...styles.depositCard,
                      borderLeftColor:
                        deposit.status === "pending"
                          ? "#f59e0b"
                          : deposit.status === "confirmed"
                          ? "#22c55e"
                          : "#ef4444",
                    }}
                  >
                    <div
                      style={styles.depositHeader}
                      onClick={() => setExpandedDeposit(isExpanded ? null : deposit.id)}
                    >
                      <div style={styles.depositMain}>
                        <div style={styles.depositTopRow}>
                          <span style={styles.depositEmail}>{deposit.user_email}</span>
                          <span
                            style={{
                              ...styles.statusBadge,
                              background:
                                deposit.status === "pending"
                                  ? "rgba(245, 158, 11, 0.15)"
                                  : deposit.status === "confirmed"
                                  ? "rgba(34, 197, 94, 0.15)"
                                  : "rgba(239, 68, 68, 0.15)",
                              color:
                                deposit.status === "pending"
                                  ? "#fbbf24"
                                  : deposit.status === "confirmed"
                                  ? "#4ade80"
                                  : "#f87171",
                              borderColor:
                                deposit.status === "pending"
                                  ? "rgba(245, 158, 11, 0.3)"
                                  : deposit.status === "confirmed"
                                  ? "rgba(34, 197, 94, 0.3)"
                                  : "rgba(239, 68, 68, 0.3)",
                            }}
                          >
                            {deposit.status.toUpperCase()}
                          </span>
                        </div>
                        <div style={styles.depositMeta}>
                          <span>
                            <strong style={{ color: "#ffae19" }}>{deposit.plan_name}</strong>
                            {" · "}${deposit.plan_price_usd} USD
                          </span>
                          <span style={{ color: "#64748b" }}>·</span>
                          <span>
                            {deposit.crypto_amount} {deposit.coin_symbol}
                          </span>
                          <span style={{ color: "#64748b" }}>·</span>
                          <span style={{ color: "#64748b" }} suppressHydrationWarning>
                            {timeAgo(deposit.created_at)}
                          </span>
                        </div>
                      </div>
                      <span style={styles.expandArrow}>{isExpanded ? "▲" : "▼"}</span>
                    </div>

                    {isExpanded && (
                      <div style={styles.depositDetails}>
                        <div style={styles.detailGrid}>
                          <div style={styles.detailItem}>
                            <span style={styles.detailLabel}>Deposit ID</span>
                            <span style={styles.detailValue}>{deposit.id.slice(0, 8)}...</span>
                          </div>
                          <div style={styles.detailItem}>
                            <span style={styles.detailLabel}>Network</span>
                            <span style={styles.detailValue}>{deposit.coin_network}</span>
                          </div>
                          <div style={styles.detailItem}>
                            <span style={styles.detailLabel}>Wallet Address</span>
                            <span
                              style={{
                                ...styles.detailValue,
                                fontSize: "0.75rem",
                                wordBreak: "break-all" as const,
                              }}
                            >
                              {deposit.wallet_address}
                            </span>
                          </div>
                          <div style={styles.detailItem}>
                            <span style={styles.detailLabel}>Submitted</span>
                            <span style={styles.detailValue} suppressHydrationWarning>
                              {formatDate(deposit.created_at)}
                            </span>
                          </div>
                        </div>

                        {deposit.admin_note && (
                          <div style={styles.noteBox}>
                            <span style={styles.noteLabel}>Admin Note:</span> {deposit.admin_note}
                          </div>
                        )}

                        {isPending && (
                          <div style={styles.actionArea}>
                            <input
                              type="text"
                              placeholder="Optional note (e.g. TxID or reason)"
                              value={expandedDeposit === deposit.id ? actionNote : ""}
                              onChange={(e) => setActionNote(e.target.value)}
                              style={styles.noteInput}
                            />
                            <div style={styles.actionBtns}>
                              <button
                                style={styles.confirmBtn}
                                disabled={isProcessing}
                                onClick={() => handleDepositAction(deposit.id, "confirmed")}
                              >
                                {isProcessing ? "Processing..." : "✓ Confirm Payment"}
                              </button>
                              <button
                                style={styles.rejectBtn}
                                disabled={isProcessing}
                                onClick={() => handleDepositAction(deposit.id, "rejected")}
                              >
                                {isProcessing ? "Processing..." : "✕ Reject"}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ─── USERS TAB (WITH CURRENT PAGE, LAST CLICK, TRIAL EXPIRY & CLICK TIMELINE) ─── */}
      {activeTab === "users" && (
        <div style={styles.section}>
          <div style={styles.filterRow}>
            <span style={styles.sectionTitle}>
              {userFilter === "trial"
                ? `Free Trial Users (${filteredUsers.length})`
                : `Registered Users (${users.length})`}
            </span>
            <div style={{ display: "flex", gap: 6, marginLeft: "auto", flexWrap: "wrap" }}>
              <button
                type="button"
                style={userFilter === "all" ? styles.filterActive : styles.filterBtn}
                onClick={() => setUserFilter("all")}
              >
                All Users ({users.length})
              </button>
              <button
                type="button"
                style={userFilter === "trial" ? styles.filterActive : styles.filterBtn}
                onClick={() => setUserFilter("trial")}
              >
                Free Trials ({freeTrialCount})
              </button>
            </div>
          </div>

          {filteredUsers.length === 0 ? (
            <div style={styles.emptyState}>
              <span style={{ fontSize: "2rem" }}>👥</span>
              <p>
                {userFilter === "trial"
                  ? "No users have started a 2-day free trial yet."
                  : "No users registered yet."}
              </p>
            </div>
          ) : (
            <div style={styles.userList}>
              {filteredUsers.map((u) => {
                const liveNow = isRecentlyActive(u.last_seen_at);
                const isTimelineOpen = expandedUser === u.id;
                const trialStatus = getTrialCountdown(u.free_trial_ends_at);
                const userTrail =
                  u.activity_trail && u.activity_trail.length > 0
                    ? u.activity_trail
                    : events.filter(
                        (e) => e.user_id === u.id || (e.user_email && e.user_email === u.email)
                      );

                return (
                  <div key={u.id} style={styles.userCard}>
                    <div style={styles.userTop}>
                      <div style={styles.userAvatar}>
                        {(u.username || u.email)[0]?.toUpperCase() || "?"}
                      </div>
                      <div style={styles.userInfo}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                          <span style={styles.userName}>{u.username || "—"}</span>
                          {liveNow && (
                            <span style={styles.liveNowBadge} suppressHydrationWarning>
                              ● LIVE NOW
                            </span>
                          )}
                          {u.free_trial_started && (
                            <span
                              style={trialStatus.expired ? styles.trialExpiredBadge : styles.trialBadge}
                              suppressHydrationWarning
                            >
                              {trialStatus.expired ? "TRIAL ENDED" : "2-DAY TRIAL"}
                            </span>
                          )}
                        </div>
                        <span style={styles.userEmail}>{u.email}</span>
                      </div>
                      <div style={styles.userBadges}>
                        {u.email_verified ? (
                          <span style={styles.verifiedBadge}>✓ Verified</span>
                        ) : (
                          <span style={styles.unverifiedBadge}>Unverified</span>
                        )}
                      </div>
                    </div>

                    {/* Live Presence & Last Click */}
                    <div style={styles.userPresenceRow}>
                      <div style={styles.presenceCell}>
                        <span style={styles.presenceLabel}>Currently On:</span>
                        <span style={styles.presenceVal}>{u.last_page || "—"}</span>
                      </div>
                      <div style={styles.presenceCell}>
                        <span style={styles.presenceLabel}>Last Click / Action:</span>
                        <span style={styles.presenceVal} suppressHydrationWarning>
                          {u.last_action || "Registered account"}
                          {u.last_seen_at ? ` (${timeAgo(u.last_seen_at)})` : ""}
                        </span>
                      </div>
                    </div>

                    <div style={styles.userPlanRow}>
                      <span style={styles.userPlanLabel}>Clicked Plan:</span>
                      {u.selected_plan ? (
                        <span style={styles.userPlanBadge}>
                          <strong style={{ color: "#ffae19" }}>{u.selected_plan}</strong>
                          {u.selected_plan_price ? (
                            <span style={{ color: "#4ade80", marginLeft: 5 }}>
                              (${u.selected_plan_price.toLocaleString()} USD)
                            </span>
                          ) : null}
                          {u.deposits.confirmed === 0 && (
                            <span style={{ color: "#94a3b8", fontSize: "0.72rem", marginLeft: 6 }}>
                              · Not paid yet
                            </span>
                          )}
                        </span>
                      ) : (
                        <span style={{ color: "#64748b", fontSize: "0.82rem", fontStyle: "italic" }}>
                          None clicked yet
                        </span>
                      )}
                    </div>

                    {u.free_trial_started && (
                      <div
                        style={{
                          ...styles.trialWindowRow,
                          borderColor: trialStatus.expired
                            ? "rgba(239, 68, 68, 0.3)"
                            : "rgba(34, 197, 94, 0.28)",
                          background: trialStatus.expired
                            ? "rgba(239, 68, 68, 0.06)"
                            : "rgba(34, 197, 94, 0.06)",
                        }}
                      >
                        <div style={styles.presenceCell}>
                          <span style={styles.presenceLabel}>Trial Plan &amp; Started:</span>
                          <span style={styles.presenceVal} suppressHydrationWarning>
                            <strong style={{ color: "#38bdf8" }}>
                              {u.free_trial_plan || u.selected_plan || "Free Trial"}
                            </strong>
                            {u.free_trial_started_at
                              ? ` · ${formatDate(u.free_trial_started_at)}`
                              : ""}
                          </span>
                        </div>
                        <div style={styles.presenceCell}>
                          <span style={styles.presenceLabel}>Free Trial Ends:</span>
                          <span style={styles.presenceVal} suppressHydrationWarning>
                            {u.free_trial_ends_at ? formatDate(u.free_trial_ends_at) : "48h from start"}
                            {" · "}
                            <strong
                              style={{
                                color: trialStatus.expired ? "#f87171" : "#4ade80",
                              }}
                            >
                              {trialStatus.text}
                            </strong>
                          </span>
                        </div>
                      </div>
                    )}

                    <div style={styles.userBottom}>
                      <span style={styles.userStat} suppressHydrationWarning>
                        Registered: <strong>{formatDate(u.created_at)}</strong>
                      </span>
                      <span style={styles.userStat}>
                        Deposits: <strong>{u.deposits.total}</strong>
                        {u.deposits.confirmed > 0 && (
                          <span style={{ color: "#4ade80", marginLeft: 6 }}>
                            {u.deposits.confirmed} confirmed
                          </span>
                        )}
                        {u.deposits.pending > 0 && (
                          <span style={{ color: "#fbbf24", marginLeft: 6 }}>
                            {u.deposits.pending} pending
                          </span>
                        )}
                        {u.deposits.rejected > 0 && (
                          <span style={{ color: "#f87171", marginLeft: 6 }}>
                            {u.deposits.rejected} rejected
                          </span>
                        )}
                      </span>
                      <button
                        type="button"
                        style={styles.timelineToggleBtn}
                        onClick={() => setExpandedUser(isTimelineOpen ? null : u.id)}
                      >
                        {isTimelineOpen
                          ? "Hide Click Trail ▲"
                          : `View Click Trail (${userTrail.length}) ▼`}
                      </button>
                    </div>

                    {isTimelineOpen && (
                      <div style={styles.timelineWrap}>
                        {userTrail.length === 0 ? (
                          <p style={{ margin: 0, color: "#64748b", fontSize: "0.82rem" }}>
                            No live clicks recorded for this user yet.
                          </p>
                        ) : (
                          userTrail.slice(0, 15).map((evt) => {
                            const tagStyle = actionTagColor(evt.action);
                            return (
                              <div key={evt.id} style={styles.timelineItem}>
                                <span
                                  style={{
                                    ...styles.actionPill,
                                    background: tagStyle.bg,
                                    color: tagStyle.color,
                                    borderColor: tagStyle.border,
                                  }}
                                >
                                  {evt.action}
                                </span>
                                <span style={styles.timelineLabel}>{evt.label}</span>
                                <span style={styles.timelinePage}>{evt.page}</span>
                                <span style={styles.timelineTime} suppressHydrationWarning>
                                  {timeAgo(evt.created_at)}
                                </span>
                              </div>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ─── LIVE ACTIVITY TAB (EVERY CLICK & PAGE VIEW ACROSS ALL USERS) ─── */}
      {activeTab === "activity" && (
        <div style={styles.section}>
          <div style={styles.filterRow}>
            <span style={styles.sectionTitle}>
              Real-Time Click &amp; Navigation Feed ({filteredEvents.length})
            </span>
            <input
              type="text"
              placeholder="Filter by email, page, or action..."
              value={activitySearch}
              onChange={(e) => setActivitySearch(e.target.value)}
              style={styles.searchInput}
            />
          </div>

          {filteredEvents.length === 0 ? (
            <div style={styles.emptyState}>
              <span style={{ fontSize: "2rem" }}>📡</span>
              <p>No clicks recorded yet. Activity updates automatically every 6 seconds.</p>
            </div>
          ) : (
            <div style={styles.activityFeed}>
              {filteredEvents.map((evt) => {
                const tagStyle = actionTagColor(evt.action);
                return (
                  <div key={evt.id} style={styles.activityCard}>
                    <div style={styles.activityTop}>
                      <span
                        style={{
                          ...styles.actionPill,
                          background: tagStyle.bg,
                          color: tagStyle.color,
                          borderColor: tagStyle.border,
                        }}
                      >
                        {evt.action}
                      </span>
                      <span style={styles.activityWho}>
                        {evt.user_email || `Visitor (${evt.visitor_id.slice(0, 8)})`}
                      </span>
                      <span style={styles.activityPage}>{evt.page}</span>
                      <span style={styles.activityTime} suppressHydrationWarning>
                        {timeAgo(evt.created_at)}
                      </span>
                    </div>
                    <div style={styles.activityLabel}>{evt.label}</div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ─── Inline Styles ─── */
const styles: Record<string, React.CSSProperties> = {
  page: {
    minHeight: "100vh",
    background: "#030712",
    color: "#f8fafc",
    fontFamily: "'Rajdhani', sans-serif",
    padding: "0 0 3rem 0",
  },
  loadingWrap: {
    minHeight: "100vh",
    background: "#030712",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: "1rem",
    color: "#f8fafc",
    fontFamily: "'Rajdhani', sans-serif",
  },
  deniedIcon: { fontSize: "3rem", marginBottom: 8 },
  deniedTitle: {
    fontFamily: "'Orbitron', sans-serif",
    fontSize: "1.4rem",
    fontWeight: 800,
    margin: 0,
  },
  deniedSub: {
    color: "#94a3b8",
    fontSize: "1rem",
    textAlign: "center",
    maxWidth: 400,
    lineHeight: 1.5,
  },
  backBtn: {
    marginTop: 16,
    padding: "10px 24px",
    background: "rgba(255,255,255,0.08)",
    border: "1px solid rgba(255,255,255,0.15)",
    borderRadius: 10,
    color: "#f8fafc",
    fontFamily: "'Rajdhani', sans-serif",
    fontSize: "0.95rem",
    fontWeight: 700,
    cursor: "pointer",
  },

  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "0.85rem 1rem",
    borderBottom: "1px solid rgba(255,255,255,0.08)",
    flexWrap: "wrap",
    gap: "0.5rem",
    background: "#080d1a",
  },
  headerLeft: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    flexWrap: "wrap",
  },
  backPlatformBtn: {
    background: "rgba(255,255,255,0.06)",
    border: "1px solid rgba(255,255,255,0.12)",
    borderRadius: 6,
    color: "#94a3b8",
    padding: "4px 8px",
    fontFamily: "'Rajdhani', sans-serif",
    fontSize: "0.78rem",
    fontWeight: 700,
    cursor: "pointer",
  },
  logo: {
    fontFamily: "'Orbitron', sans-serif",
    fontSize: "1rem",
    fontWeight: 900,
    color: "#ffae19",
    margin: 0,
    letterSpacing: "0.03em",
  },
  adminBadge: {
    padding: "2px 6px",
    background: "rgba(34, 197, 94, 0.14)",
    border: "1px solid rgba(34, 197, 94, 0.35)",
    borderRadius: 6,
    fontFamily: "'Orbitron', sans-serif",
    fontSize: "0.58rem",
    fontWeight: 800,
    color: "#4ade80",
    letterSpacing: "0.08em",
  },
  headerRight: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    marginLeft: "auto",
    flexWrap: "wrap",
  },
  refreshHeaderBtn: {
    padding: "5px 10px",
    background: "rgba(255, 174, 25, 0.1)",
    border: "1px solid rgba(255, 174, 25, 0.3)",
    borderRadius: 8,
    color: "#ffae19",
    fontSize: "0.78rem",
    fontWeight: 700,
    cursor: "pointer",
  },
  adminEmail: {
    color: "#94a3b8",
    fontSize: "0.82rem",
    fontWeight: 600,
    maxWidth: "180px",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  signOutBtn: {
    padding: "5px 12px",
    background: "rgba(239, 68, 68, 0.1)",
    border: "1px solid rgba(239, 68, 68, 0.3)",
    borderRadius: 8,
    color: "#f87171",
    fontSize: "0.8rem",
    fontWeight: 700,
    cursor: "pointer",
    whiteSpace: "nowrap",
  },

  syncErrorBanner: {
    margin: "0.75rem 1.5rem 0",
    padding: "0.65rem 1rem",
    borderRadius: 10,
    background: "rgba(239, 68, 68, 0.12)",
    border: "1px solid rgba(239, 68, 68, 0.35)",
    color: "#fca5a5",
    fontSize: "0.86rem",
    fontWeight: 700,
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  retrySmallBtn: {
    padding: "3px 10px",
    borderRadius: 6,
    border: "1px solid rgba(255,255,255,0.2)",
    background: "rgba(255,255,255,0.08)",
    color: "#ffffff",
    fontSize: "0.76rem",
    fontWeight: 700,
    cursor: "pointer",
  },

  statsRow: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(135px, 1fr))",
    gap: "0.75rem",
    padding: "1.25rem 1.5rem",
  },
  statCard: {
    background: "rgba(15, 20, 32, 0.8)",
    border: "1px solid rgba(255,255,255,0.08)",
    borderRadius: 12,
    padding: "1rem",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: 4,
    cursor: "pointer",
    transition: "border-color 0.2s",
  },
  statNum: {
    fontFamily: "'Orbitron', sans-serif",
    fontSize: "1.6rem",
    fontWeight: 900,
    color: "#f8fafc",
  },
  statLabel: {
    fontSize: "0.76rem",
    color: "#64748b",
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "0.05em",
    textAlign: "center",
  },

  tabRow: {
    display: "flex",
    gap: 4,
    padding: "0 1.5rem",
    marginBottom: "0.5rem",
    overflowX: "auto",
  },
  tab: {
    padding: "10px 18px",
    background: "none",
    border: "1px solid transparent",
    borderBottom: "none",
    borderRadius: "10px 10px 0 0",
    color: "#94a3b8",
    fontFamily: "'Rajdhani', sans-serif",
    fontSize: "0.9rem",
    fontWeight: 700,
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    gap: 6,
    whiteSpace: "nowrap",
  },
  tabActive: {
    padding: "10px 18px",
    background: "rgba(15, 20, 32, 0.8)",
    border: "1px solid rgba(255,255,255,0.08)",
    borderBottom: "1px solid transparent",
    borderRadius: "10px 10px 0 0",
    color: "#ffae19",
    fontFamily: "'Rajdhani', sans-serif",
    fontSize: "0.9rem",
    fontWeight: 700,
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    gap: 6,
    whiteSpace: "nowrap",
  },
  tabBadge: {
    background: "#f59e0b",
    color: "#030712",
    borderRadius: 10,
    padding: "1px 7px",
    fontSize: "0.7rem",
    fontWeight: 800,
  },

  section: {
    margin: "0 1.5rem",
    background: "rgba(15, 20, 32, 0.6)",
    border: "1px solid rgba(255,255,255,0.08)",
    borderRadius: "0 12px 12px 12px",
    padding: "1rem",
  },
  sectionTitle: {
    fontFamily: "'Orbitron', sans-serif",
    fontSize: "0.85rem",
    fontWeight: 800,
    color: "#f8fafc",
    letterSpacing: "0.04em",
  },

  filterRow: {
    display: "flex",
    alignItems: "center",
    gap: 6,
    marginBottom: "1rem",
    flexWrap: "wrap",
  },
  filterBtn: {
    padding: "6px 14px",
    background: "rgba(255,255,255,0.05)",
    border: "1px solid rgba(255,255,255,0.1)",
    borderRadius: 8,
    color: "#94a3b8",
    fontSize: "0.8rem",
    fontWeight: 700,
    cursor: "pointer",
  },
  filterActive: {
    padding: "6px 14px",
    background: "rgba(236, 117, 5, 0.15)",
    border: "1px solid rgba(236, 117, 5, 0.4)",
    borderRadius: 8,
    color: "#ffae19",
    fontSize: "0.8rem",
    fontWeight: 700,
    cursor: "pointer",
  },
  searchInput: {
    marginLeft: "auto",
    padding: "7px 12px",
    background: "rgba(4, 7, 18, 0.85)",
    border: "1px solid rgba(255,255,255,0.12)",
    borderRadius: 8,
    color: "#f8fafc",
    fontFamily: "'Rajdhani', sans-serif",
    fontSize: "0.86rem",
    fontWeight: 600,
    minWidth: 220,
    outline: "none",
  },

  emptyState: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: 8,
    padding: "3rem 1rem",
    color: "#64748b",
    fontSize: "0.95rem",
    fontWeight: 600,
    textAlign: "center",
  },

  depositList: { display: "flex", flexDirection: "column", gap: 8 },
  depositCard: {
    background: "rgba(4, 7, 18, 0.7)",
    border: "1px solid rgba(255,255,255,0.08)",
    borderLeft: "3px solid #f59e0b",
    borderRadius: 10,
    overflow: "hidden",
  },
  depositHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "0.85rem 1rem",
    cursor: "pointer",
  },
  depositMain: {
    display: "flex",
    flexDirection: "column",
    gap: 4,
    flex: 1,
    minWidth: 0,
  },
  depositTopRow: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    flexWrap: "wrap",
  },
  depositEmail: {
    fontWeight: 700,
    fontSize: "0.95rem",
    color: "#f8fafc",
  },
  statusBadge: {
    padding: "2px 8px",
    borderRadius: 6,
    fontSize: "0.65rem",
    fontWeight: 800,
    fontFamily: "'Orbitron', sans-serif",
    letterSpacing: "0.05em",
    border: "1px solid",
  },
  depositMeta: {
    display: "flex",
    alignItems: "center",
    gap: 6,
    fontSize: "0.82rem",
    color: "#94a3b8",
    fontWeight: 600,
    flexWrap: "wrap",
  },
  expandArrow: {
    color: "#64748b",
    fontSize: "0.75rem",
    padding: "0 4px",
    flexShrink: 0,
  },
  depositDetails: {
    borderTop: "1px solid rgba(255,255,255,0.06)",
    padding: "1rem",
    display: "flex",
    flexDirection: "column",
    gap: "0.85rem",
  },
  detailGrid: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: "0.6rem",
  },
  detailItem: {
    display: "flex",
    flexDirection: "column",
    gap: 2,
  },
  detailLabel: {
    fontSize: "0.7rem",
    color: "#64748b",
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "0.06em",
  },
  detailValue: {
    fontSize: "0.88rem",
    color: "#e2e8f0",
    fontWeight: 600,
  },
  noteBox: {
    background: "rgba(255,255,255,0.04)",
    border: "1px solid rgba(255,255,255,0.08)",
    borderRadius: 8,
    padding: "8px 12px",
    fontSize: "0.82rem",
    color: "#94a3b8",
    fontWeight: 600,
  },
  noteLabel: {
    color: "#ffae19",
    fontWeight: 800,
  },
  actionArea: {
    display: "flex",
    flexDirection: "column",
    gap: 8,
    paddingTop: 4,
  },
  noteInput: {
    width: "100%",
    padding: "10px 12px",
    background: "rgba(15, 20, 32, 0.8)",
    border: "1px solid rgba(255,255,255,0.12)",
    borderRadius: 8,
    color: "#f8fafc",
    fontFamily: "'Rajdhani', sans-serif",
    fontSize: "0.88rem",
    fontWeight: 600,
    outline: "none",
    boxSizing: "border-box",
  },
  actionBtns: {
    display: "flex",
    gap: 8,
  },
  confirmBtn: {
    flex: 1,
    padding: "10px 16px",
    background: "rgba(34, 197, 94, 0.15)",
    border: "1px solid rgba(34, 197, 94, 0.4)",
    borderRadius: 8,
    color: "#4ade80",
    fontFamily: "'Rajdhani', sans-serif",
    fontSize: "0.88rem",
    fontWeight: 800,
    cursor: "pointer",
  },
  rejectBtn: {
    flex: 1,
    padding: "10px 16px",
    background: "rgba(239, 68, 68, 0.1)",
    border: "1px solid rgba(239, 68, 68, 0.3)",
    borderRadius: 8,
    color: "#f87171",
    fontFamily: "'Rajdhani', sans-serif",
    fontSize: "0.88rem",
    fontWeight: 800,
    cursor: "pointer",
  },

  userList: { display: "flex", flexDirection: "column", gap: 10 },
  userCard: {
    background: "rgba(4, 7, 18, 0.7)",
    border: "1px solid rgba(255,255,255,0.08)",
    borderRadius: 10,
    padding: "1rem",
    display: "flex",
    flexDirection: "column",
    gap: "0.65rem",
  },
  userTop: {
    display: "flex",
    alignItems: "center",
    gap: 12,
  },
  userAvatar: {
    width: 38,
    height: 38,
    borderRadius: "50%",
    background: "linear-gradient(135deg, #EC7505 0%, #ffae19 100%)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontFamily: "'Orbitron', sans-serif",
    fontSize: "0.85rem",
    fontWeight: 900,
    color: "#030712",
    flexShrink: 0,
  },
  userInfo: {
    display: "flex",
    flexDirection: "column",
    flex: 1,
    minWidth: 0,
  },
  userName: {
    fontWeight: 700,
    fontSize: "0.95rem",
    color: "#f8fafc",
  },
  liveNowBadge: {
    padding: "2px 7px",
    borderRadius: 6,
    background: "rgba(34, 197, 94, 0.16)",
    border: "1px solid rgba(34, 197, 94, 0.4)",
    color: "#4ade80",
    fontFamily: "'Orbitron', sans-serif",
    fontSize: "0.58rem",
    fontWeight: 800,
  },
  trialBadge: {
    padding: "2px 7px",
    borderRadius: 6,
    background: "rgba(56, 189, 248, 0.14)",
    border: "1px solid rgba(56, 189, 248, 0.35)",
    color: "#38bdf8",
    fontFamily: "'Orbitron', sans-serif",
    fontSize: "0.58rem",
    fontWeight: 800,
  },
  trialExpiredBadge: {
    padding: "2px 7px",
    borderRadius: 6,
    background: "rgba(239, 68, 68, 0.14)",
    border: "1px solid rgba(239, 68, 68, 0.35)",
    color: "#f87171",
    fontFamily: "'Orbitron', sans-serif",
    fontSize: "0.58rem",
    fontWeight: 800,
  },
  trialWindowRow: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
    gap: "0.5rem",
    padding: "7px 10px",
    border: "1px solid rgba(34, 197, 94, 0.28)",
    borderRadius: 8,
  },
  userEmail: {
    fontSize: "0.82rem",
    color: "#94a3b8",
    fontWeight: 600,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  userBadges: { flexShrink: 0 },
  verifiedBadge: {
    padding: "3px 8px",
    background: "rgba(34, 197, 94, 0.12)",
    border: "1px solid rgba(34, 197, 94, 0.3)",
    borderRadius: 6,
    fontSize: "0.7rem",
    fontWeight: 700,
    color: "#4ade80",
  },
  unverifiedBadge: {
    padding: "3px 8px",
    background: "rgba(245, 158, 11, 0.12)",
    border: "1px solid rgba(245, 158, 11, 0.3)",
    borderRadius: 6,
    fontSize: "0.7rem",
    fontWeight: 700,
    color: "#fbbf24",
  },
  userPresenceRow: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
    gap: "0.5rem",
    padding: "6px 10px",
    background: "rgba(56, 189, 248, 0.05)",
    border: "1px solid rgba(56, 189, 248, 0.16)",
    borderRadius: 8,
  },
  presenceCell: {
    display: "flex",
    flexDirection: "column",
    gap: 1,
  },
  presenceLabel: {
    fontSize: "0.68rem",
    color: "#64748b",
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "0.04em",
  },
  presenceVal: {
    fontSize: "0.84rem",
    color: "#e2e8f0",
    fontWeight: 700,
  },
  userPlanRow: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    flexWrap: "wrap",
    padding: "6px 10px",
    background: "rgba(255, 174, 25, 0.05)",
    border: "1px solid rgba(255, 174, 25, 0.15)",
    borderRadius: 8,
  },
  userPlanLabel: {
    fontSize: "0.78rem",
    color: "#94a3b8",
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "0.04em",
  },
  userPlanBadge: {
    fontSize: "0.85rem",
    fontWeight: 700,
    display: "inline-flex",
    alignItems: "center",
    flexWrap: "wrap",
  },
  userBottom: {
    display: "flex",
    alignItems: "center",
    gap: 14,
    paddingTop: 6,
    borderTop: "1px solid rgba(255,255,255,0.05)",
    flexWrap: "wrap",
  },
  userStat: {
    fontSize: "0.8rem",
    color: "#64748b",
    fontWeight: 600,
  },
  timelineToggleBtn: {
    marginLeft: "auto",
    background: "rgba(255,255,255,0.05)",
    border: "1px solid rgba(255,255,255,0.12)",
    borderRadius: 6,
    padding: "4px 10px",
    color: "#cbd5e1",
    fontFamily: "'Rajdhani', sans-serif",
    fontSize: "0.78rem",
    fontWeight: 700,
    cursor: "pointer",
  },
  timelineWrap: {
    borderTop: "1px dashed rgba(255,255,255,0.08)",
    paddingTop: "0.65rem",
    display: "flex",
    flexDirection: "column",
    gap: 6,
  },
  timelineItem: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    fontSize: "0.8rem",
    flexWrap: "wrap",
  },
  timelineLabel: {
    color: "#e2e8f0",
    fontWeight: 600,
    flex: 1,
  },
  timelinePage: {
    color: "#64748b",
    fontFamily: "monospace",
    fontSize: "0.72rem",
  },
  timelineTime: {
    color: "#64748b",
    fontSize: "0.74rem",
  },
  actionPill: {
    padding: "2px 7px",
    borderRadius: 6,
    border: "1px solid",
    fontFamily: "'Orbitron', sans-serif",
    fontSize: "0.6rem",
    fontWeight: 800,
    letterSpacing: "0.04em",
    textTransform: "uppercase",
    flexShrink: 0,
  },

  activityFeed: {
    display: "flex",
    flexDirection: "column",
    gap: 8,
  },
  activityCard: {
    background: "rgba(4, 7, 18, 0.7)",
    border: "1px solid rgba(255,255,255,0.08)",
    borderRadius: 10,
    padding: "0.75rem 1rem",
    display: "flex",
    flexDirection: "column",
    gap: 4,
  },
  activityTop: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    flexWrap: "wrap",
  },
  activityWho: {
    color: "#f8fafc",
    fontWeight: 700,
    fontSize: "0.86rem",
  },
  activityPage: {
    color: "#94a3b8",
    fontFamily: "monospace",
    fontSize: "0.75rem",
    marginLeft: "auto",
  },
  activityTime: {
    color: "#64748b",
    fontSize: "0.76rem",
    fontWeight: 600,
  },
  activityLabel: {
    color: "#cbd5e1",
    fontSize: "0.9rem",
    fontWeight: 600,
  },
};
