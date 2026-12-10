import { getAdminClient } from "@/lib/supabase/admin";
import { getAllFallbackDeposits } from "@/lib/deposits/memoryStore";
import { DepositRecord } from "@/lib/types/deposit";
import { getMemoryActivity, ActivityEvent } from "@/lib/activity/activityStore";

export interface AdminUserRecord {
  id: string;
  email: string;
  username: string;
  selected_plan: string | null;
  selected_plan_price: number | null;
  selected_plan_at: string | null;
  free_trial_started: boolean;
  free_trial_plan: string | null;
  free_trial_started_at: string | null;
  free_trial_ends_at: string | null;
  last_page: string | null;
  last_action: string | null;
  last_seen_at: string | null;
  activity_trail: ActivityEvent[];
  created_at: string;
  email_verified: boolean;
  deposits: {
    total: number;
    pending: number;
    confirmed: number;
    rejected: number;
  };
}

export function getAdminEmails(): string[] {
  return (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function isAdminEmail(email: string | undefined | null): boolean {
  if (!email) return false;
  return getAdminEmails().includes(email.trim().toLowerCase());
}

/**
 * Loads all deposits, users, and activity events in a single server pass so /admin
 * renders completely populated on first load without client auth/fetch waterfalls.
 */
export async function loadAdminSnapshot(statusFilter?: string | null): Promise<{
  deposits: DepositRecord[];
  users: AdminUserRecord[];
  events: ActivityEvent[];
  error: string | null;
}> {
  const adminClient = getAdminClient();
  let dbDeposits: DepositRecord[] = [];
  let loadError: string | null = null;

  if (!adminClient) {
    loadError = "Supabase service role key is not configured on the server.";
  }

  // 1. Fetch deposits from DB (if configured)
  if (adminClient) {
    let query = adminClient
      .from("deposits")
      .select("*")
      .order("created_at", { ascending: false });

    if (statusFilter && ["pending", "confirmed", "rejected"].includes(statusFilter)) {
      query = query.eq("status", statusFilter);
    }

    const { data, error } = await query;
    if (error) {
      loadError = error.message;
    } else if (data) {
      dbDeposits = data as DepositRecord[];
    }
  }

  // Merge in-memory fallback deposits
  const fallbackDeposits = getAllFallbackDeposits().filter((d) => {
    if (!statusFilter || statusFilter === "all") return true;
    return d.status === statusFilter;
  });

  const seenDepositIds = new Set(dbDeposits.map((d) => d.id));
  const mergedDeposits: DepositRecord[] = [...dbDeposits];
  for (const fb of fallbackDeposits) {
    if (!seenDepositIds.has(fb.id)) {
      mergedDeposits.push(fb);
    }
  }
  mergedDeposits.sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );

  // Build deposit summary per user across ALL deposits (even when statusFilter is passed)
  let allDepositsForCounts = mergedDeposits;
  if (statusFilter && statusFilter !== "all" && adminClient) {
    const { data: countRows } = await adminClient.from("deposits").select("user_id, status");
    if (countRows) {
      allDepositsForCounts = countRows as DepositRecord[];
    }
  }

  const depositMap: Record<
    string,
    { total: number; pending: number; confirmed: number; rejected: number }
  > = {};
  for (const d of allDepositsForCounts) {
    const uid = d.user_id || "unknown";
    if (!depositMap[uid]) {
      depositMap[uid] = { total: 0, pending: 0, confirmed: 0, rejected: 0 };
    }
    depositMap[uid].total++;
    if (d.status === "pending") depositMap[uid].pending++;
    else if (d.status === "confirmed") depositMap[uid].confirmed++;
    else if (d.status === "rejected") depositMap[uid].rejected++;
  }

  // 2. Fetch all auth users ONCE
  let users: AdminUserRecord[] = [];
  const combinedEvents: ActivityEvent[] = [];
  const seenEventIds = new Set<string>();

  const pushUniqueEvent = (evt: ActivityEvent) => {
    if (!evt?.id || seenEventIds.has(evt.id)) return;
    seenEventIds.add(evt.id);
    combinedEvents.push(evt);
  };

  for (const evt of getMemoryActivity()) {
    pushUniqueEvent(evt);
  }

  if (adminClient) {
    const [authResult, activityResult] = await Promise.all([
      adminClient.auth.admin.listUsers({ page: 1, perPage: 1000 }),
      adminClient
        .from("user_activity")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(120),
    ]);

    if (authResult.error) {
      loadError = loadError || authResult.error.message;
    } else if (authResult.data?.users) {
      users = authResult.data.users.map((u) => {
        const trail = Array.isArray(u.user_metadata?.activity_trail)
          ? (u.user_metadata.activity_trail as ActivityEvent[])
          : [];

        for (const raw of trail) {
          pushUniqueEvent({
            ...raw,
            user_id: raw.user_id || u.id,
            user_email: raw.user_email || u.email || null,
          });
        }

        const trialEvent = trail.find((evt) => evt.action === "trial_started");
        const trialStartedAt: string | null =
          u.user_metadata?.free_trial_started_at || trialEvent?.created_at || null;
        const trialEndsAt: string | null =
          u.user_metadata?.free_trial_ends_at ||
          (trialStartedAt
            ? new Date(new Date(trialStartedAt).getTime() + 2 * 24 * 60 * 60 * 1000).toISOString()
            : null);

        return {
          id: u.id,
          email: u.email || "",
          username: u.user_metadata?.username || u.email?.split("@")[0] || "",
          selected_plan: u.user_metadata?.selected_plan || null,
          selected_plan_price: u.user_metadata?.selected_plan_price || null,
          selected_plan_at: u.user_metadata?.selected_plan_at || null,
          free_trial_started: Boolean(u.user_metadata?.free_trial_started || trialEvent),
          free_trial_plan:
            u.user_metadata?.free_trial_plan ||
            (typeof trialEvent?.details?.plan === "string" ? trialEvent.details.plan : null),
          free_trial_started_at: trialStartedAt,
          free_trial_ends_at: trialEndsAt,
          last_page: u.user_metadata?.last_page || null,
          last_action: u.user_metadata?.last_action || null,
          last_seen_at: u.user_metadata?.last_seen_at || null,
          activity_trail: trail,
          created_at: u.created_at,
          email_verified: Boolean(u.email_confirmed_at),
          deposits: depositMap[u.id] || { total: 0, pending: 0, confirmed: 0, rejected: 0 },
        };
      });
    }

    if (!activityResult.error && activityResult.data) {
      for (const row of activityResult.data as ActivityEvent[]) {
        pushUniqueEvent(row);
      }
    }
  }

  combinedEvents.sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );

  return {
    deposits: mergedDeposits,
    users,
    events: combinedEvents.slice(0, 120),
    error: loadError,
  };
}
